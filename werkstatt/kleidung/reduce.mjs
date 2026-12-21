import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

const { targets, retryError } = JSON.parse(process.argv[2]);
await MeshoptSimplifier.ready;

function readArray(path, Type) {
  const buffer = fs.readFileSync(path);
  return new Type(buffer.buffer, buffer.byteOffset, buffer.byteLength / Type.BYTES_PER_ELEMENT);
}

const indices = readArray('faces.bin', Uint32Array);
const vertices = readArray('v.bin', Float32Array);
const attributes = readArray('attr.bin', Float32Array);
const levels = ['nah', 'fern'];

for (const [index, level] of levels.entries()) {
  const target = targets[index];
  let [triangles, error] = MeshoptSimplifier.simplifyWithAttributes(
    indices, vertices, 3, attributes, 5, [0.25, 0.25, 0.25, 0.9, 0.9],
    null, target * 3, 0.095, ['Prune', 'RegularizeLight'],
  );
  if (triangles.length > target * 4 || (retryError !== null && error > retryError)) {
    [triangles, error] = MeshoptSimplifier.simplifyWithAttributes(
      indices, vertices, 3, attributes, 5, [0.16, 0.16, 0.16, 0.7, 0.7],
      null, target * 3, 0.22, ['Prune', 'Permissive'],
    );
  }
  console.log(level, triangles.length / 3, error);
  fs.writeFileSync(
    level + '.bin',
    Buffer.from(triangles.buffer, triangles.byteOffset, triangles.byteLength),
  );
}
