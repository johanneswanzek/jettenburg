'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { alsSkript } = require('../../tools/module.js');

// Führt begruenen() ohne Browser aus und sammelt die Wiesenpflanzen. `stamm` steht als Hindernis im Weg.
function wiesenpflanzen(stamm) {
  const orte = [], farbe = { multiplyScalar() { return this; } };
  const welt = vm.createContext({
    Math, orte, sin: Math.sin, cos: Math.cos, tau: Math.PI * 2, small: false, region: '', leaf: {},
    batches: new Map(), assets: { baum: [[{}]] }, T: { PlaneGeometry: class { constructor() { this.userData = {}; } } },
    maskCtx: { getImageData: () => ({ data: new Uint8Array(2048 * 2048 * 4) }) },
    intersects: (x, z, r) => !!stamm && Math.hypot(x - stamm[0], z - stamm[1]) < r + .5,
    onRoad: () => false, hausTest: () => false, waterAt: () => [0, 0, 2], H: () => 0, C: () => farbe,
    laubstoff: () => ({}), draw: () => {}, pflanze: (art, x, y, z) => orte.push(art + ' ' + x + ' ' + z)
  });
  vm.runInContext(`let seed=1;
    function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    const range=(a,b)=>a+rand()*(b-a),pick=l=>l[Math.floor(rand()*l.length)],setzeWelt={seed:w=>seed=w,region:w=>region=w};`, welt);
  vm.runInContext(alsSkript(fs.readFileSync(path.join(__dirname, '../../src/gruen.js'), 'utf8')) + ';begruenen()', welt);
  return orte;
}

test('Ein neuer Stamm verschiebt keine Wiesenpflanzen (#158)', () => {
  const ohne = wiesenpflanzen(), bleibt = new Set(ohne);
  assert.ok(ohne.length > 5000, 'Pflanzen: ' + ohne.length);
  // Der Stamm steht mitten in der Wiese. Er darf nur die Pflanzen in seiner Nähe kosten.
  for (const stamm of [[-16.67, 5.19], [0, 0], [-40, 30]]) {
    const mit = wiesenpflanzen(stamm);
    assert.ok(mit.every(p => bleibt.has(p)), 'verschoben bei Stamm ' + stamm);
    assert.ok(ohne.length - mit.length < 100, 'verloren bei Stamm ' + stamm + ': ' + (ohne.length - mit.length));
  }
});
