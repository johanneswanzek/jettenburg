'use strict';
// Kleidung aus data/gewand.js: Netze sind vollständig, hängen am richtigen Gelenk und zeigen nach außen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const GEWAND = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../data/gewand.js'), 'utf8') + ';GEWAND');
const lies = (text, Art) => { const b = Buffer.from(text, 'base64'); return new Art(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const netz = ([p, n, j, w, ao, f]) => ({ p: lies(p, Int16Array), n: lies(n, Int8Array), j: lies(j, Uint8Array), w: lies(w, Uint8Array), ao: lies(ao, Uint8Array), f: lies(f, Uint16Array) });

test('jedes Teil hat drei Stufen mit vollständigen Netzen', () => {
  for (const [art, { teile, names }] of Object.entries(GEWAND)) for (const [teil, stufen] of Object.entries(teile)) {
    assert.equal(stufen.length, 3, art + ' ' + teil);
    const [nah, fern, handy] = stufen.map(netz);
    assert.ok(fern.f.length < nah.f.length / 2, teil + ': fern ist leichter');
    assert.ok(handy.f.length < nah.f.length * .6, teil + ': das Handy bekommt ein leichteres Netz');
    for (const k of [nah, fern, handy]) {
      const zahl = k.ao.length;
      assert.deepEqual([k.p.length, k.n.length, k.j.length, k.w.length], [zahl * 3, zahl * 3, zahl * 4, zahl * 4], teil);
      assert.ok(k.f.every(i => i < zahl) && k.j.every(i => i < names.length), teil + ': Verweise');
      for (let i = 0; i < zahl; i++) assert.equal(k.w[i * 4] + k.w[i * 4 + 1] + k.w[i * 4 + 2] + k.w[i * 4 + 3], 255, teil + ': Gewichte');
    }
  }
});

test('Bündchen folgen dem Arm und zeigen nach außen, nicht dem Rock', () => {
  // Einmal hingen sie mit den Gewichten des Rocks an der Hüfte und flogen beim Winken davon, einmal waren sie nach innen gewendet und schwarz.
  for (const [art, teil] of [['frau', 'aermel'], ['frau', 'hemd'], ['mann', 'kittel'], ['mann', 'wams']]) {
    const { teile, names, pos } = GEWAND[art], k = netz(teile[teil][0]), hand = pos[names.indexOf('LeftHand')];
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
  const { teile, names, taille } = GEWAND.frau, k = netz(teile.rock[0]);
  for (let i = 0; i < k.ao.length; i++) {
    const y = k.p[i * 3 + 1] / 12000, gelenk = names[k.j[i * 4]];
    if (y > taille) assert.equal(gelenk, 'Hips');
    if (y < .25) assert.match(gelenk, /^(Left|Right)Leg$/);
  }
});
