'use strict';
// Warteschlange nach dem Startknopf (src/nachladen.js) ohne Browser.
const test = require('node:test');
const assert = require('node:assert/strict');

global.requestAnimationFrame = tu => setImmediate(() => tu(performance.now()));
const { nachladen, spaeter, starteNachladen } = require('../../src/nachladen.js');
const bis = async wahr => { while (!wahr()) await new Promise(setImmediate); };

test('nichts lädt vor dem Start, danach das Nächste zuerst, ein Fehlschlag wird wiederholt', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const geholt = [], eingesetzt = [];
  let kaputt = 2;
  for (let i = 0; i < 20; i++) spaeter(() => 20 - i, async () => { geholt.push(i); return () => eingesetzt.push(i); });
  spaeter(() => 0, async () => { if (kaputt-- > 0) throw new Error('kein Netz'); return () => eingesetzt.push('spät'); });
  assert.deepEqual([geholt.length, nachladen.offen], [0, 21]);
  starteNachladen();
  await bis(() => nachladen.offen === 1);
  assert.deepEqual(geholt.slice(0, 11), [19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9]);
  assert.equal(eingesetzt.length, 20);
  assert.equal(nachladen.versuche, 1);
  t.mock.timers.tick(2000);
  await bis(() => nachladen.versuche === 2);
  t.mock.timers.tick(3999);
  await new Promise(setImmediate);
  assert.equal(nachladen.offen, 1, 'die zweite Pause ist doppelt so lang');
  t.mock.timers.tick(1);
  await bis(() => nachladen.offen === 0);
  assert.equal(eingesetzt.at(-1), 'spät');
});
