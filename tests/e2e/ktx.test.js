'use strict';
// Volle Karten liegen komprimiert im Grafikspeicher. Kennt die Grafikkarte kein Format, bleibt es bei WebP.
const test = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

for (const [fassung, angaben, format, grenze] of [['sparsame', { kerne: 4 }, 'bptc', 200], ['volle', { kerne: 8 }, 'bptc', 300], ['mobile', { mobil: true }, 'etc', 150]]) test(fassung + ' Fassung: Alle Karten außer dem Himmel sind komprimiert, der Grafikspeicher bleibt unter ' + grenze + ' MB', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, ...angaben });
  try {
    await spiel.page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 120000 });
    const s = await spiel.page.evaluate(() => jettenburg.kartenspeicher());
    console.log(fassung + ' Fassung: ' + JSON.stringify(s));
    assert.ok(s.format === format && s.komprimiert === s.karten - 1, JSON.stringify(s));
    assert.ok(s.bytes < grenze * 1024 * 1024, JSON.stringify(s));
    assert.ok(!spiel.protokoll.antworten.some(a => a.pfad.includes('assets/textures/') && !a.pfad.includes('himmel')), 'keine Karte lädt doppelt');
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('ohne komprimierte Formate lädt das Spiel die vollen Karten als WebP', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, vorab: () => {
    const echt = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function (name) { return /compress/.test(name) ? null : echt.call(this, name); };
  } });
  try {
    await spiel.page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 120000 });
    const s = await spiel.page.evaluate(() => jettenburg.kartenspeicher());
    assert.ok(s.format === null && s.komprimiert === 0, JSON.stringify(s));
    assert.ok(!spiel.protokoll.antworten.some(a => a.pfad.endsWith('.ktx2')) && spiel.protokoll.antworten.some(a => a.pfad.endsWith('textures/ph_biber.webp')));
    assert.deepEqual(spiel.protokoll.fehler, []);
  } finally { await spiel.schliessen(); }
});

test('versagt der Umwandler, kommen die vollen Karten als WebP', async () => {
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, vorab: () => {
    const echt = window.fetch;
    window.fetch = (ziel, ...rest) => String(ziel).endsWith('.wasm') ? Promise.resolve(new Response(new Uint8Array(8))) : echt(ziel, ...rest);
  } });
  try {
    await spiel.page.waitForFunction(() => !jettenburg.nachladen().offen, null, { timeout: 120000 });
    const s = await spiel.page.evaluate(() => ({ ...jettenburg.kartenspeicher(), ...jettenburg.nachladen() }));
    assert.ok(s.format && s.komprimiert === 0 && s.versuche === 0 && s.bytes > 300 * 1024 * 1024, JSON.stringify(s));
    assert.ok(spiel.protokoll.antworten.some(a => a.pfad.endsWith('textures/ph_biber.webp')));
  } finally { await spiel.schliessen(); }
});

test('Kleidung bekommt durch die Kompression keine Farbflecken', async () => {
  // Die Färbung rechnet genau die Zeile aus dem Shader der Kleidung, einmal aus der WebP-Karte und einmal aus der komprimierten.
  const zeile = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../src/schritte.js'), 'utf8').match(/float dye=(.+)\*mask;/)[1];
  const spiel = await oeffneSpiel({ breite: 320, hoehe: 180, nurStart: true });
  try {
    const werte = await spiel.page.evaluate(async zeile => {
      const { ladeKtx } = await import(new URL('src/ktx.js', location.href).href);
      const g = document.createElement('canvas').getContext('webgl2'), aus = [], etc = g.getExtension('WEBGL_compressed_texture_etc'), bptc = g.getExtension('EXT_texture_compression_bptc');
      const FORMAT = new Map([[THREE.RGBA_BPTC_Format, bptc.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT], [THREE.RGB_ETC2_Format, etc.COMPRESSED_SRGB8_ETC2], [THREE.RGBA_ETC2_EAC_Format, etc.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC]]);
      const programm = g.createProgram();
      for (const [art, text] of [[g.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}'], [g.FRAGMENT_SHADER, `precision highp float;uniform sampler2D karte;uniform int stufe;out vec4 bild;
        void main(){vec4 diffuseColor=texelFetch(karte,ivec2(gl_FragCoord.xy),stufe);vec3 c=diffuseColor.rgb;float lum=dot(c,vec3(.3,.55,.15));bild=vec4(${zeile},lum,0,1);}`]]) {
        const s = g.createShader(art); g.shaderSource(s, '#version 300 es\n' + text); g.compileShader(s); g.attachShader(programm, s);
      }
      g.linkProgram(programm); g.useProgram(programm);
      const faerbung = (kante, stufe) => {
        g.canvas.width = g.canvas.height = kante; g.viewport(0, 0, kante, kante);
        g.uniform1i(g.getUniformLocation(programm, 'stufe'), stufe); g.drawArrays(g.TRIANGLES, 0, 3);
        const p = new Uint8Array(kante * kante * 4); g.readPixels(0, 0, kante, kante, g.RGBA, g.UNSIGNED_BYTE, p); return p;
      };
      const neueKarte = () => { g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); };
      for (const kleid of ['kaufmann', 'kittel', 'leinen', 'tracht', 'wams', 'wirt']) {
        const bild = new Image(); bild.src = 'assets/textures/' + kleid + '_farbe.webp'; await bild.decode();
        for (const format of ['bptc', 'etc']) {
          const karte = await ladeKtx('assets/ktx/' + kleid + '_farbe.ktx2', format, { kante: 1024 }), { data, width } = karte.stufen[0];
          neueKarte(); g.compressedTexImage2D(g.TEXTURE_2D, 0, FORMAT.get(karte.format), width, width, 0, data);
          const neu = faerbung(width, 0);
          neueKarte(); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, bild); g.generateMipmap(g.TEXTURE_2D);
          const alt = faerbung(width, Math.log2(bild.width / width));
          // Gezählt werden helle, bisher ungefärbte Punkte (Färbung unter .1), und davon die, die um mehr als .2 zulegen. Ebenso gefärbte Punkte, die so viel verlieren.
          let hell = 0, flecken = 0, gefaerbt = 0, blass = 0;
          for (let i = 0; i < alt.length; i += 4) {
            if (alt[i] > 200) { gefaerbt++; if (alt[i] - neu[i] > 51) blass++; }
            if (alt[i] < 26 && alt[i + 1] > 8) { hell++; if (neu[i] - alt[i] > 51) flecken++; }
          }
          aus.push({ kleid, format, hell, flecken, gefaerbt, blass, fehler: g.getError() });
        }
      }
      return aus;
    }, zeile);
    for (const w of werte) {
      assert.ok(!w.fehler && w.hell > 1000 && w.gefaerbt > 1000, 'nichts gemessen: ' + JSON.stringify(w));
      assert.ok(w.flecken < Math.max(300, w.hell * .02), 'Farbflecken: ' + JSON.stringify(w));
      assert.ok(w.blass < w.gefaerbt * .05, 'Färbung verloren: ' + JSON.stringify(w));
    }
  } finally { await spiel.schliessen(); }
});
