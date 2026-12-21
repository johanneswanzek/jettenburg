"""Erzeugt formen.js aus den Poly-Haven-Modellen der Werkstatt."""

import argparse
import base64
import json
from pathlib import Path
from urllib.parse import unquote

import numpy as np


MODELS = (
    ("baum", "tree_small_02", (0,)),
    ("strauch", "shrub_02", (1,)),
    ("gras", "grass_medium_01", (4,)),
    ("fass", "wooden_barrels_01", (0,)),
    ("licht", "wooden_lantern_01", (0, 1, 2)),
    ("eimer", "wooden_bucket_01", (0, 1)),
    ("korb", "wicker_basket_01", (0,)),
    ("leiter", "wooden_ladder", (0, 1)),
    ("kiste", "wooden_crate_01", (0, 1, 2)),
    ("krug", "jug_01", (0,)),
    ("topf", "ceramic_pot", (0,)),
)
COMPONENT_TYPES = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}
COMPONENT_COUNTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}


def read_accessor(document, buffers, index):
    accessor = document["accessors"][index]
    view = document["bufferViews"][accessor["bufferView"]]
    dtype = np.dtype(COMPONENT_TYPES[accessor["componentType"]])
    components = COMPONENT_COUNTS[accessor["type"]]
    return np.ndarray(
        (accessor["count"], components), dtype=dtype, buffer=buffers[view["buffer"]],
        offset=accessor.get("byteOffset", 0) + view.get("byteOffset", 0),
        strides=(view.get("byteStride", components * dtype.itemsize), dtype.itemsize),
    )


def encode(values, dtype):
    return base64.b64encode(values.astype(dtype).tobytes()).decode("ascii")


def simplify_tree(positions, triangles, material_index, simplify):
    points, remap = np.unique(np.round(positions, 5), axis=0, return_inverse=True)
    positions, triangles = simplify(
        points.astype("float64"), remap.ravel()[triangles].astype("int32"),
        target_count=1900 if material_index == 2 else 2650, agg=9,
    )
    normals = np.zeros_like(positions)
    uv = np.column_stack((np.arctan2(positions[:, 0], positions[:, 2]) * 0.27, positions[:, 1] * -0.65))
    return positions, normals, uv, triangles


def read_model(path, key, mesh_indices, simplify):
    document = json.loads(path.read_text(encoding="utf-8"))
    buffers = []
    for buffer in document["buffers"]:
        name = unquote(buffer["uri"])
        if Path(name).name != name or not name.lower().endswith(".bin") or ":" in name or "\\" in name:
            raise ValueError("Eine lokale BIN-Datei neben model.gltf wird benötigt")
        buffers.append((path.parent / name).read_bytes())
    groups = {}
    leaves = None
    for mesh_index in mesh_indices:
        for primitive in document["meshes"][mesh_index]["primitives"]:
            attributes = primitive["attributes"]
            positions = read_accessor(document, buffers, attributes["POSITION"])
            material_index = primitive["material"]
            if key == "baum" and material_index == 1:
                # Ein Blattcluster pro dicht belegter Zelle.
                cells = np.rint(positions / 0.29).astype("int16")
                _, first, counts = np.unique(cells, axis=0, return_index=True, return_counts=True)
                leaves = np.round(positions[first[counts > 220]], 3).tolist()
                continue

            triangles = read_accessor(document, buffers, primitive["indices"]).reshape(-1, 3)
            if key == "baum":
                geometry = simplify_tree(positions, triangles, material_index, simplify)
                texture = "baum"
            else:
                normals = read_accessor(document, buffers, attributes["NORMAL"])
                uv = read_accessor(document, buffers, attributes["TEXCOORD_0"])
                geometry = positions, normals, uv, triangles
                material = document["materials"][material_index]
                texture_index = material["pbrMetallicRoughness"]["baseColorTexture"]["index"]
                image_index = document["textures"][texture_index]["source"]
                texture = document["images"][image_index]["uri"].rsplit("/", 1)[-1]
            groups.setdefault(texture, []).append(geometry)
    return groups, leaves


def pack_model(key, groups):
    all_positions = np.concatenate([piece[0] for group in groups.values() for piece in group])
    lower = all_positions.min(axis=0)
    size = all_positions.max(axis=0) - lower
    height = size[1]
    if height <= 0:
        raise ValueError(f"{key} hat keine positive Höhe")
    center = lower + size / 2
    center[1] = lower[1]
    if key == "baum":
        center[:] = 0

    packed = []
    for group_index, pieces in enumerate(groups.values()):
        vertices, faces, offset = [], [], 0
        for positions, normals, uv, triangles in pieces:
            vertices.append(np.column_stack(((positions - center) / height * 10000, normals * 10000, uv * 4096)))
            faces.append(triangles.astype(np.int64) + offset)
            offset += len(positions)
        indices = np.concatenate(faces)
        if indices.min() < 0 or indices.max() > np.iinfo(np.uint16).max:
            raise ValueError(f"{key}: Dreiecksindizes passen nicht in Uint16")
        packed.append([f"obj_{key}{group_index}", encode(np.concatenate(vertices), "<i2"), encode(indices, "<u2")])
    return packed


def build_models(source, simplify):
    result = {}
    for key, name, mesh_indices in MODELS:
        path = source / "objekte" / name / "model.gltf"
        try:
            groups, leaves = read_model(path, key, mesh_indices, simplify)
            if leaves is not None:
                result["laub"] = leaves
            result[key] = pack_model(key, groups)
        except (OSError, KeyError, IndexError, ValueError, RuntimeError) as error:
            raise ValueError(f"{path}: {error}") from error
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, metavar="SOURCE", help="Ordner mit objekte/")
    parser.add_argument("output", type=Path, metavar="OUTPUT", help="Ausgabeordner für formen.js")
    args = parser.parse_args()
    try:
        from fast_simplification import simplify
    except ImportError as error:
        parser.exit(1, f"formen.py benötigt fast-simplification: {error}\n")
    try:
        models = build_models(args.source, simplify)
        javascript = "const MODELS=" + json.dumps(models, separators=(",", ":"), allow_nan=False) + ";"
        args.output.mkdir(parents=True, exist_ok=True)
        output = args.output / "formen.js"
        with output.open("x", encoding="utf-8", newline="\n") as file:
            file.write(javascript)
    except (OSError, ValueError) as error:
        parser.exit(1, f"formen.py: {error}\n")
    print(output)


if __name__ == "__main__":
    main()
