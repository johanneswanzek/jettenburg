'use strict';
// Beim ersten Glockenschlag nach Konrads Übergabe fliegen die Turmschwalben auf, auch stumm, und nur einmal.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneOhneBild(); await spiel.betreten(); });
after(async () => { await spiel?.schliessen(); });

const schwalben = () => spiel.page.evaluate(() => jettenburg.schwalben());
// Spult vor den nächsten Schlag und wartet ein paar Bilder, in denen er fällt.
const schlage = async () => {
  await spiel.spule(2);
  await spiel.page.evaluate(() => new Promise(fertig => { let n = 3; const bild = () => n-- ? requestAnimationFrame(bild) : fertig(); bild(); }));
};

test('drei Glockenschläge scheuchen die Schwalben genau einmal auf, auch stumm', async () => {
  const { page } = spiel;
  await page.click('#mute');
  assert.equal((await spiel.zustand()).stumm, true);
  await spiel.sprichMit(0);
  assert.deepEqual(await schwalben(), { schrecks: 0, beginn: null }, 'vor der Übergabe fliegen sie ruhig');
  await spiel.sprichMit(2);
  assert.equal((await spiel.zustand()).stage, 2);
  for (let k = 0; k < 4; k++) await schlage();
  const nachher = await schwalben();
  assert.equal(nachher.schrecks, 1);
  assert.ok(nachher.beginn > 0, 'der Schreck hat einen Beginn auf der Uhr der Vögel');
  // „Neu beginnen“ in derselben Sitzung vergisst den Schreck.
  await spiel.pausieren();
  await page.click('#fresh');
  await page.click('#reset');
  assert.equal((await schwalben()).beginn, null);
  // Zurück zum Stand nach der Übergabe, für das Neuladen.
  await spiel.sprichMit(0);
  await spiel.sprichMit(2);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('ein geladener Stand wiederholt den Schreck nicht', async () => {
  await spiel.neuLaden();
  await spiel.betreten();
  assert.equal((await spiel.zustand()).stage, 2);
  for (let k = 0; k < 2; k++) await schlage();
  assert.deepEqual(await schwalben(), { schrecks: 0, beginn: null });
});
