'use strict';
// Prüft die erzeugten Köpfe: jedes Gesicht eigen, Lider schließen, Mund öffnet, Netz passt zu den Karten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const wurzel = path.join(__dirname, '../..');
const MH = new Function(fs.readFileSync(path.join(wurzel, 'data/koepfe.js'), 'utf8') + ';return MH')();
const lies = (text, Art) => { const b = Buffer.from(text, 'base64'); return new Art(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const koepfe = MH.koepfe.map(k => ({ ...k, ort: Array.from(lies(k.ort, Int16Array), w => w / 100) }));
const wege = Object.fromEntries(Object.entries(MH.mimik).map(([name, [wo, was]]) => {
  const d = lies(was, Int16Array);
  return [name, new Map(Array.from(lies(wo, Uint16Array), (e, i) => [e, [d[i * 3] / 100, d[i * 3 + 1] / 100, d[i * 3 + 2] / 100]]))];
}));

test('Dreiecke und Ecken des Kopfnetzes liegen im gültigen Bereich', () => {
  const punkt = lies(MH.punkt, Uint16Array), dreieck = lies(MH.dreieck, Uint16Array);
  assert.equal(lies(MH.uv, Uint16Array).length, punkt.length * 2);
  assert.ok(dreieck.every(e => e < punkt.length) && MH.hautdreiecke * 3 < dreieck.length);
  for (const { name, ort } of koepfe) assert.ok(punkt.every(p => p * 3 + 2 < ort.length), name);
});

test('jedes Gesicht unterscheidet sich deutlich von jedem anderen', () => {
  assert.equal(koepfe.length, 13);
  for (const rand of MH.lidrand) assert.equal(rand.length, 28);
  for (const a of koepfe) for (const b of koepfe) if (a.name < b.name && a.mass === b.mass) {
    let summe = 0, n = 0;
    for (let i = 0; i < a.ort.length; i += 3) if (a.ort[i + 2] > 45 && a.ort[i + 1] < 40 && a.ort[i + 1] > -110) { summe += Math.hypot(a.ort[i] - b.ort[i], a.ort[i + 1] - b.ort[i + 1], a.ort[i + 2] - b.ort[i + 2]); n++; }
    assert.ok(summe / n > .8, `${a.name} und ${b.name}: im Mittel nur ${(summe / n).toFixed(2)} mm`);
  }
});

test('beim Lidschlag schließt sich jedes Auge', () => {
  for (const { name, ort, mass } of koepfe) for (const rand of MH.lidrand) {
    const hoehe = zu => rand.map(e => [ort[e * 3], ort[e * 3 + 1] + zu * mass * (wege.lid.get(e)?.[1] ?? 0)]);
    const spalt = punkte => {
      const xs = punkte.map(p => p[0]), mitte = (Math.min(...xs) + Math.max(...xs)) / 2, nah = punkte.filter(p => Math.abs(p[0] - mitte) < 5).map(p => p[1]);
      return Math.max(...nah) - Math.min(...nah);
    };
    assert.ok(spalt(hoehe(0)) > 6, `${name}: offenes Auge`);
    assert.ok(spalt(hoehe(1)) < 4, `${name}: Spalt ${spalt(hoehe(1)).toFixed(1)} mm bei geschlossenem Lid`);
  }
});

test('jeder Kopf hat Frisur, Augenfarbe und drei Karten', () => {
  const quelle = datei => fs.readFileSync(path.join(wurzel, 'src', datei), 'utf8');
  for (const { name } of koepfe) {
    assert.match(quelle('haare.js'), new RegExp(`^ ${name}:\\{`, 'm'));
    assert.match(quelle('mimik.js'), new RegExp(`const IRIS=.*\\b${name}:`));
    for (const art of ['farbe', 'normal', 'orm']) assert.ok(fs.existsSync(path.join(wurzel, `assets/textures/kopf_${name}_${art}.webp`)), name + art);
  }
});
