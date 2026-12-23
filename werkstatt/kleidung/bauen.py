import argparse
import base64
import json
import struct
import subprocess
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from scipy.spatial.transform import Rotation


@dataclass(frozen=True)
class Outfit:
    key: str
    model: str
    collar: float


@dataclass(frozen=True)
class Collection:
    folder: str
    script: str
    prefix: str
    suffix: str
    triangles: tuple[int, int]
    outfits: tuple[Outfit, ...]
    retry_error: float | None = None


COLLECTIONS = (
    Collection(
        "Figuren5", "schneider.js", "const KLEID=", ";", (43000, 8400),
        (Outfit("tracht", "witch", 1.293), Outfit("kittel", "mann", 1.446),
         Outfit("wams", "leather-armor-warrior", 1.53)),
    ),
    Collection(
        "Figuren6", "kleider6.js", "Object.assign(KLEID,", ");", (25000, 6000),
        (Outfit("kaufmann", "king", 1.517), Outfit("wirt", "pirate", 1.411),
         Outfit("leinen", "queen", 1.45)),
        retry_error=0.024,
    ),
)

COMPONENTS = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
LODS = ("nah", "fern")


@dataclass
class Glb:
    document: dict
    binary: memoryview

    @classmethod
    def read(cls, path):
        raw = path.read_bytes()
        if len(raw) < 28 or struct.unpack_from("<4sII", raw) != (b"glTF", 2, len(raw)):
            raise ValueError(f"{path}: GLB-2-Header erwartet")
        json_length, json_type = struct.unpack_from("<I4s", raw, 12)
        bin_start = 20 + json_length
        if json_type != b"JSON" or bin_start + 8 > len(raw):
            raise ValueError(f"{path}: JSON- oder BIN-Chunk fehlt")
        bin_length, bin_type = struct.unpack_from("<I4s", raw, bin_start)
        if bin_type != b"BIN\0" or bin_start + 8 + bin_length > len(raw):
            raise ValueError(f"{path}: Ungültiger BIN-Chunk")
        return cls(json.loads(raw[20:bin_start]),
                   memoryview(raw)[bin_start + 8:bin_start + 8 + bin_length])

    def accessor(self, index):
        accessor = self.document["accessors"][index]
        view = self.document["bufferViews"][accessor["bufferView"]]
        dtype = np.dtype(COMPONENTS[accessor["componentType"]])
        width = WIDTHS[accessor["type"]]
        return np.ndarray(
            (accessor["count"], width),
            dtype,
            self.binary,
            view.get("byteOffset", 0) + accessor.get("byteOffset", 0),
            strides=(view.get("byteStride", width * dtype.itemsize), dtype.itemsize),
        )


def build_rig(glb):
    document = glb.document
    skin = document["skins"][0]
    joints = skin["joints"]
    joint_indices = {node: index for index, node in enumerate(joints)}
    nodes = document["nodes"]
    names = [nodes[node]["name"] for node in joints]
    parents = [-1] * len(joints)
    for parent, node in enumerate(joints):
        for child in nodes[node].get("children", []):
            if child in joint_indices:
                parents[joint_indices[child]] = parent

    inverse_binds = glb.accessor(skin["inverseBindMatrices"]).reshape(-1, 4, 4)
    binds = np.linalg.inv(inverse_binds.transpose(0, 2, 1)).astype(np.float64)
    positions = binds[:, :3, 3]
    bases = binds[:, :3, :3] * 100
    tracks = {}
    for animation in document["animations"]:
        samplers = animation["samplers"]
        count = len(glb.accessor(samplers[0]["input"]))
        rotations = np.zeros((len(joints), count, 4))
        translations = np.zeros((len(joints), count, 3))
        for channel in animation["channels"]:
            target = channel["target"]
            joint = joint_indices.get(target["node"])
            path = target["path"]
            if joint is None or path not in ("rotation", "translation"):
                continue
            sampler = samplers[channel["sampler"]]
            times = glb.accessor(sampler["input"])[:, 0]
            values = glb.accessor(sampler["output"])
            frames = np.linspace(0, times[-1], count)
            sampled = np.array([np.interp(frames, times, column) for column in values.T]).T
            if path == "rotation":
                rotations[joint] = sampled
            else:
                translations[joint] = sampled

        shape = (len(joints), count, 3, 3)
        local = Rotation.from_quat(rotations.reshape(-1, 4)).as_matrix().reshape(shape)
        world = np.zeros_like(local)
        quaternions = np.zeros_like(rotations)
        for joint, parent in enumerate(parents):
            if parent < 0:
                world[joint] = local[joint]
                restored = world[joint] @ bases[joint].T
            else:
                world[joint] = world[parent] @ local[joint]
                restored = world[joint] @ bases[joint].T
                restored = bases[parent] @ world[parent].transpose(0, 2, 1) @ restored
            quaternions[joint] = Rotation.from_matrix(restored).as_quat()

        offset = translations[0] * 0.01 - positions[0]
        offset[:, [0, 2]] -= offset[:, [0, 2]].mean(axis=0)
        tracks[animation["name"]] = {
            "r": quaternions.transpose(1, 0, 2).round(5).tolist(),
            "off": offset.round(5).tolist(),
        }
    return {"names": names, "parents": parents, "pos": positions.round(5).tolist(),
            "tracks": tracks}


def garment_faces(outfit, positions, triangles):
    x, y, _ = positions.T
    keep = y < outfit.collar
    if outfit.model == "pirate":
        # Schwertscheide und Griff aus dem Mesh schneiden.
        keep &= ~((x > 0.247) & (x < 0.345) & (y > 0.45) & (y < 0.94))
        keep &= ~((x > 0.166) & (x < 0.29) & (y > 0.947) & (y < 1.053))
    if outfit.model == "queen":
        # Den Saum des Leinenkleids verlängern.
        skirt = np.clip((0.985 - y) / 0.34, 0, 1) * np.clip((y - 0.355) / 0.23, 0, 1)
        positions[:, 1] -= 0.118 * skirt
    return triangles[keep[triangles].all(axis=1)]


def encode_lod(indices, positions, normals, uv, joints, weights):
    vertices, remapped = np.unique(indices, return_inverse=True)
    if not 0 < len(vertices) < 65536:
        raise ValueError(f"Unerwartete Punktzahl für 16-Bit-Indizes: {len(vertices)}")
    arrays = (
        np.rint(positions[vertices] * 12000).astype("<i2"),
        np.rint(normals[vertices] * 126).astype("i1"),
        np.rint(uv[vertices] * 30000).astype("<i2"),
        joints[vertices].astype("u1"),
        np.rint(weights[vertices] * 255).astype("u1"),
        remapped.astype("<u2"),
    )
    return [array.tobytes() for array in arrays]


def pack_lod(parts):
    """Sechs Längen in Byte, dann jedes Teil auf vier Byte aufgefüllt. Gelesen von schnitt() in src/schritte.js."""
    return struct.pack("<6I", *map(len, parts)) + b"".join(part + bytes(-len(part) % 4) for part in parts)


def build_outfit(path, collection, outfit, scratch):
    glb = Glb.read(path)
    primitive = glb.document["meshes"][0]["primitives"][0]
    attributes = primitive["attributes"]
    positions, normals, uv, joints, weights = (
        glb.accessor(attributes[name])
        for name in ("POSITION", "NORMAL", "TEXCOORD_0", "JOINTS_0", "WEIGHTS_0")
    )
    positions = positions.copy()
    triangles = glb.accessor(primitive["indices"]).reshape(-1, 3)
    rig = build_rig(glb)
    faces = garment_faces(outfit, positions, triangles)
    faces.astype("<u4").tofile(scratch / "faces.bin")
    positions.astype("<f4").tofile(scratch / "v.bin")
    np.column_stack((normals, uv)).astype("<f4").tofile(scratch / "attr.bin")

    print(f"{collection.folder}/{path.name} -> {outfit.key}", flush=True)
    reducer = Path(__file__).with_name("reduce.mjs").resolve()
    options = json.dumps({"targets": collection.triangles, "retryError": collection.retry_error})
    subprocess.run(["node", str(reducer), options], cwd=scratch, check=True)
    for lod in LODS:
        indices = np.fromfile(scratch / (lod + ".bin"), "<u4")
        rig[lod] = encode_lod(indices, positions, normals, uv, joints, weights)
    return rig


def build(source, output):
    if output.exists():
        raise FileExistsError(f"Ausgabeordner existiert bereits: {output}")
    inputs = {
        (collection.folder, outfit.model): source / collection.folder / (outfit.model + ".glb")
        for collection in COLLECTIONS for outfit in collection.outfits
    }
    for path in inputs.values():
        if not path.is_file():
            raise FileNotFoundError(f"GLB fehlt: {path}")

    scripts, meshes = {}, {}
    with TemporaryDirectory(prefix="jettenburg-kleidung-") as directory:
        scratch = Path(directory)
        for collection in COLLECTIONS:
            outfits = {
                outfit.key: build_outfit(inputs[(collection.folder, outfit.model)], collection,
                                         outfit, scratch)
                for outfit in collection.outfits
            }
            # Das feine Netz lädt das Spiel erst nach dem Startknopf, deshalb liegt es in eigenen Dateien.
            for key, rig in outfits.items():
                meshes[f"kleid_{key}.bin"] = pack_lod(rig.pop("nah"))
                rig["fern"] = [base64.b64encode(part).decode("ascii") for part in rig["fern"]]
            data = json.dumps(outfits, separators=(",", ":"), allow_nan=False)
            scripts[collection.script] = collection.prefix + data + collection.suffix

    output.mkdir(parents=True)
    for name, script in scripts.items():
        (output / name).write_text(script, encoding="utf-8")
    for name, mesh in meshes.items():
        (output / name).write_bytes(mesh)


def main():
    parser = argparse.ArgumentParser(description="Jettenburg-Kleidung aus Grab3D-GLBs erzeugen.")
    parser.add_argument("source", type=Path, help="Quellordner mit Figuren5/ und Figuren6/")
    parser.add_argument("output", type=Path, help="Neuer Ausgabeordner")
    args = parser.parse_args()
    try:
        build(args.source, args.output)
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Fehler beim Kleidungsbau: {error}\n")


if __name__ == "__main__":
    main()
