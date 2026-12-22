'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ritzFund } = require('../../src/ritzbild.js');

const beiWinkel = (grad, weit = 2.5) => [weit * Math.sin(grad * Math.PI / 180), weit * Math.cos(grad * Math.PI / 180)];

test('Fund nur am schrägen Schild', () => {
  for (const seite of [1.94, -1.94]) assert.equal(ritzFund(seite, 2.014, .99, false), true);
  const ohne = {
    'seitlich 0': [0, 2.014, .99, false], 'von hinten': [1.94, -2, .99, false], 'Blick daneben': [1.94, 2.014, .96, false], 'schon gefunden': [1.94, 2.014, .99, true],
    'zu nah': [...beiWinkel(45, 1.3), .99, false], 'zu fern': [...beiWinkel(45, 3.7), .99, false], '35°': [...beiWinkel(35), .99, false], '57°': [...beiWinkel(57), .99, false],
  };
  for (const zahl of [NaN, undefined, Infinity]) for (const k of [0, 1, 2]) {
    const werte = [1.94, 2.014, .99, false]; werte[k] = zahl; ohne[`Zahl ${k} ist ${zahl}`] = werte;
  }
  for (const [name, werte] of Object.entries(ohne)) assert.equal(ritzFund(...werte), false, name);
  for (const grad of [37, 55]) assert.equal(ritzFund(...beiWinkel(grad), .99, false), true, grad + '°');
});
