"""Erzeugt koepfe.js aus MakeHuman-Basismodell, Targets und System-Assets."""

import argparse
import base64
import json
from pathlib import Path
from zipfile import BadZipFile, ZipFile

import numpy as np


# Reihenfolge der Texturen und Gesprächsfiguren im Spiel.
HEADS = (
    ("female", 0.225, {"head-fat-incr": 0.163, "head-oval": 0.18, "nose-point-up": 0.12}),
    ("male", 0.32, {"head-square": 0.33, "nose-hump-incr": 0.22, "head-fat-incr": 0.15}),
    ("male", 0.59, {"head-rectangular": 0.38, "nose-curve-convex": 0.29, "nose-base-down": 0.16}),
    ("female", 0.55, {"head-oval": 0.24, "nose-hump-incr": 0.27, "head-age-incr": 0.14}),
    ("male", 0.145, {"head-rectangular": 0.18, "nose-point-up": 0.28}),
    ("female", 0.017, {"head-round": 0.35, "nose-point-up": 0.29}),
)
EXTRAS = {
    "kurz": "hair/short04/short04.obj",
    "lang": "hair/bob02/bob02.obj",
    "welle": "hair/short03/short03.obj",
    "braue": "eyebrows/eyebrow001/eyebrow001.obj",
    "auge": "eyes/low-poly/low-poly.obj",
}


def read_obj(source, *, head=False):
    vertices, uv, pairs, triangles = [], [], {}, []
    for line in source.splitlines():
        fields = line.partition("#")[0].split()
        if not fields:
            continue
        kind, *values = fields
        if kind == "g" and values and values[0].startswith("helper"):
            break
        if kind == "v":
            vertices.append([float(value) for value in values[:3]])
        elif kind == "vt":
            uv.append([float(value) for value in values[:2]])
        elif kind == "f":
            face = [tuple(int(index) - 1 for index in corner.split("/")[:2]) for corner in values]
            if head and min(vertices[index][1] for index, _ in face) < 5.96:
                continue
            corners = [pairs.setdefault(pair, len(pairs)) for pair in face]
            for i in range(2, len(corners)):
                triangles.extend((corners[0], corners[i - 1], corners[i]))
    if not triangles:
        raise ValueError("OBJ enthält keine passenden Flächen")
    vertex_indices, uv_indices = np.array(list(pairs)).T
    return np.array(vertices)[vertex_indices], np.array(uv)[uv_indices], triangles, vertex_indices


def encode(values):
    return base64.b64encode(np.rint(values * 10000).astype("<i2").tobytes()).decode("ascii")


def encode_positions(positions):
    return encode((positions - [0, 7.28415, 0.60]) * 0.103)


def read_target(path, vertex_indices):
    rows = np.loadtxt(path, ndmin=2)
    # Targets können auch Verschiebungen für Körper und MakeHuman-Hilfspunkte enthalten.
    vertex_count = max(int(vertex_indices.max()), int(rows[:, 0].max())) + 1
    delta = np.zeros((vertex_count, 3))
    delta[rows[:, 0].astype(int)] = rows[:, 1:4]
    return delta[vertex_indices]


def build_heads(source):
    positions, uv, triangles, original_indices = read_obj(
        (source / "form.obj").read_text(encoding="utf-8"), head=True
    )
    materials = source / "Rohstoffe"
    target_names = {target for _, _, traits in HEADS for target in traits}
    target_names.update(f"caucasian-{sex}-{age}" for sex in ("female", "male") for age in ("young", "old"))
    targets = {
        name: read_target(materials / f"{name}.target", original_indices)
        for name in sorted(target_names)
    }

    # Der Ausschnitt entspricht den vorhandenen Hauttexturen. Hals und Lidinnenseiten
    # verwenden eine schattierte Stelle auf derselben Textur.
    head_uv = uv.copy()
    head_uv[:, 0] = (uv[:, 0] - 0.63) / 0.37
    head_uv[:, 1] = uv[:, 1] / 0.83
    head_uv[uv[:, 0] < 0.6] = [0.486, 0.467]

    # Morphs bleiben am Augenansatz schwach und lassen Platz unter der Haube.
    x, y, z = positions.T
    eye = np.exp(-(((np.abs(x) - 0.325) / 0.265) ** 2
                   + ((y - 7.284) / 0.186) ** 2 + ((z - 1.395) / 0.31) ** 2))
    strength = (1 - eye) * np.clip((z + 0.38) / 1.44, 0.22, 1) * 0.86
    heads = []
    for sex, mix, traits in HEADS:
        delta = targets[f"caucasian-{sex}-young"] * (1 - mix) + targets[f"caucasian-{sex}-old"] * mix
        for name, weight in traits.items():
            delta += weight * targets[name]
        delta[:, 1:] -= delta[:4, 1:].mean(axis=0)
        heads.append(encode_positions(positions + delta * strength[:, None]))

    extras = {}
    with ZipFile(materials / "makehuman_system_assets.zip") as archive:
        for key, path in EXTRAS.items():
            extra_positions, extra_uv, indices, _ = read_obj(archive.read(path).decode("utf-8"))
            extras[key] = [encode_positions(extra_positions), encode(extra_uv), indices]
    return {"pos": heads, "uv": encode(head_uv), "tri": triangles, "extra": extras}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, metavar="SOURCE", help="Ordner mit form.obj und Rohstoffe/")
    parser.add_argument("output", type=Path, metavar="OUTPUT", help="Ausgabeordner für koepfe.js")
    args = parser.parse_args()
    try:
        heads = build_heads(args.source)
        # Die Kopfdatei der ursprünglichen Windows-Werkstatt verwendet hier CRLF.
        javascript = (
            "// MakeHuman hm08, CC0. Head UV islands and per-character base shapes.\r\n"
            + "const MH=" + json.dumps(heads, separators=(",", ":"), allow_nan=False) + ";"
        )
        args.output.mkdir(parents=True, exist_ok=True)
        output = args.output / "koepfe.js"
        with output.open("x", encoding="utf-8", newline="\n") as file:
            file.write(javascript)
    except (OSError, ValueError, KeyError, BadZipFile) as error:
        parser.exit(1, f"koepfe.py: {error}\n")
    print(output)


if __name__ == "__main__":
    main()
