'use strict';
// Kleidung aus data/gewand.js und assets/modelle/gewand_*.bin: Netze sind vollständig, hängen am richtigen Gelenk und zeigen nach außen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const GEWAND = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../data/gewand.js'), 'utf8') + ';GEWAND');
const ARTEN = { p: Int16Array, n: Int8Array, j: Uint8Array, w: Uint8Array, ao: Uint8Array, rand: Uint8Array, f: Uint16Array };
const lies = (b, Art) => new Art(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const grob = (art, teil) => Object.fromEntries(Object.entries(ARTEN).map(([k, Art], i) => [k, lies(Buffer.from(GEWAND[art].teile[teil][i], 'base64'), Art)]));
// Aufbau der Dateien: siehe holeFeineNetze() in src/gewand.js.
function feine(art, fassung) {
  const roh = fs.readFileSync(path.join(__dirname, '../../assets/modelle/gewand_' + art + '_' + fassung + '.bin')), teile = Object.keys(GEWAND[art].teile), aus = {};
  let ab = teile.length * 28;
  teile.forEach((teil, t) => { aus[teil] = Object.fromEntries(Object.entries(ARTEN).map(([k, Art], i) => { const laenge = roh.readUInt32LE((t * 7 + i) * 4), liste = lies(roh.subarray(ab, ab + laenge), Art); ab += laenge + 3 & ~3; return [k, liste]; })); });
  assert.equal(ab, roh.length, art + ' ' + fassung + ': Länge der Datei');
  return aus;
}
const NAH = Object.fromEntries(Object.keys(GEWAND).map(art => [art, feine(art, 'nah')])), HANDY = Object.fromEntries(Object.keys(GEWAND).map(art => [art, feine(art, 'handy')]));

test('jedes Teil hat drei Stufen mit vollständigen Netzen', () => {
  for (const [art, { teile, names }] of Object.entries(GEWAND)) for (const teil of Object.keys(teile)) {
    const nah = NAH[art][teil], handy = HANDY[art][teil], fern = grob(art, teil);
    assert.ok(fern.f.length < nah.f.length / 2, teil + ': fern ist leichter');
    for (const k of [nah, fern, handy]) {
      const zahl = k.ao.length;
      assert.deepEqual([k.p.length, k.n.length, k.j.length, k.w.length, k.rand.length], [zahl * 3, zahl * 3, zahl * 4, zahl * 4, zahl], teil);
      assert.ok(k.f.every(i => i < zahl) && k.j.every(i => i < names.length), teil + ': Verweise');
      for (let i = 0; i < zahl; i++) assert.equal(k.w[i * 4] + k.w[i * 4 + 1] + k.w[i * 4 + 2] + k.w[i * 4 + 3], 255, teil + ': Gewichte');
    }
  }
});

test('das Handy bekommt höchstens 60 % der Dreiecke', () => {
  const summe = netze => Object.values(netze).reduce((s, k) => s + k.f.length, 0);
  for (const art of Object.keys(GEWAND)) assert.ok(summe(HANDY[art]) < summe(NAH[art]) * .6, art);
});

test('Bündchen folgen dem Arm und zeigen nach außen, nicht dem Rock', () => {
  // Einmal hingen sie mit den Gewichten des Rocks an der Hüfte und flogen beim Winken davon, einmal waren sie nach innen gewendet und schwarz.
  for (const [art, teil] of [['frau', 'aermel'], ['frau', 'hemd'], ['mann', 'kittel'], ['mann', 'wams']]) {
    const { names, pos } = GEWAND[art], k = NAH[art][teil], hand = pos[names.indexOf('LeftHand')];
    let punkte = 0, hell = 0;
    for (let i = 0; i < k.ao.length; i++) {
      const [x, y, z] = [0, 1, 2].map(q => k.p[i * 3 + q] / 12000);
      if (Math.hypot(x - hand[0], y - hand[1], z - hand[2]) > .06) continue;
      punkte++; hell += k.ao[i];
      assert.match(names[k.j[i * 4]], /^Left(ForeArm|Hand)$/, art + ' ' + teil);
    }
    assert.ok(punkte > 20 && hell / punkte > 90, art + ' ' + teil + ': ' + punkte + ' Punkte, Helligkeit ' + (hell / punkte).toFixed(0));
  }
});

test('der Rock trägt oben an der Hüfte und unten an den Waden', () => {
  const { names, taille } = GEWAND.frau, k = NAH.frau.rock;
  for (let i = 0; i < k.ao.length; i++) {
    const y = k.p[i * 3 + 1] / 12000, gelenk = names[k.j[i * 4]];
    if (y > taille) assert.equal(gelenk, 'Hips');
    if (y < .25) assert.match(gelenk, /^(Left|Right)Leg$/);
  }
});
