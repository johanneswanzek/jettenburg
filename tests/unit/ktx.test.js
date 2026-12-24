'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ASTC, FORMATE, feinAlsAstc, ktxFormat } = require('../../src/ktx.js');

test('am Rechner zuerst BC7, am Handy zuerst ETC2, sonst was da ist, ohne alles WebP', () => {
  const ASTC = 'WEBGL_compressed_texture_astc', ETC = 'WEBGL_compressed_texture_etc', S3TC = 'WEBGL_compressed_texture_s3tc', BPTC = 'EXT_texture_compression_bptc';
  const waehle = (handy, ...namen) => ktxFormat(name => namen.includes(name), handy);
  assert.equal(waehle(false, ETC, S3TC, BPTC), 'bptc');
  assert.equal(waehle(true, ASTC, ETC, BPTC), 'etc');
  assert.equal(waehle(true, S3TC), 's3tc');
  assert.equal(waehle(false, S3TC, ETC), 'etc');
  assert.equal(waehle(true, ASTC), null);
  assert.equal(feinAlsAstc(name => name === ASTC, 'etc'), true);
  assert.equal(feinAlsAstc(name => name === ASTC, 'bptc'), false);
  assert.equal(feinAlsAstc(() => false, 'etc'), false);
});

test('der Umwandler liefert je Format genau die Bytes, die die Grafikkarte erwartet', async () => {
  // Bytes je Block aus 4 × 4 Punkten. Passt die Länge nicht, verwirft WebGL die Karte, und die Fläche bleibt schwarz.
  const BLOCK = { RGBA_BPTC_Format: 16, RGB_ETC2_Format: 8, RGBA_ETC2_EAC_Format: 16, RGB_S3TC_DXT1_Format: 8, RGBA_S3TC_DXT5_Format: 16, RGBA_ASTC_4x4_Format: 16 };
  const wurzel = path.resolve(__dirname, '../..'), lies = name => fs.readFileSync(path.join(wurzel, name));
  const basis = await require('../../vendor/basis/basis_transcoder.js')({ wasmBinary: lies('vendor/basis/basis_transcoder.wasm') });
  basis.initializeBasis();
  const arten = [...Object.values(FORMATE).flatMap(([, ...paar]) => paar), ASTC[1]];
  for (const [karte, deckkraft, fein] of [['ph_biber_arm', false, false], ['pfl_klee', true, false], ['kopf_agnes_farbe', false, true]]) {
    const k = new basis.KTX2File(new Uint8Array(lies('assets/ktx/' + karte + '.ktx2')));
    assert.ok(k.startTranscoding());
    assert.deepEqual([!!k.getHasAlpha(), !!k.isUASTC()], [deckkraft, fein], karte);
    for (const [art, name] of arten) {
      const bloecke = Math.ceil(k.getWidth() / 4) * Math.ceil(k.getHeight() / 4), daten = new Uint8Array(k.getImageTranscodedSizeInBytes(0, 0, 0, art));
      assert.equal(daten.length, bloecke * BLOCK[name], karte + ' als ' + name);
      if (name !== 'RGBA_ASTC_4x4_Format' || fein) assert.ok(k.transcodeImage(daten, 0, 0, 0, art, 0, -1, -1), karte + ' als ' + name);
    }
    k.close(); k.delete();
  }
});
