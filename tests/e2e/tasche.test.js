'use strict';
// Tasche und Ausrüstung: aufheben, anlegen, in der Hand sehen, essen, neu laden, alter Spielstand, Dinge der Aufträge.
// Ein Browser, eine Seite. Die Prüfungen bauen aufeinander auf. Am Ende steht das Handy mit echten Tipps.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneSpiel } = require('./harness.js');

let spiel;
before(async () => { spiel = await oeffneSpiel({ breite: 640, hoehe: 480 }); });
after(async () => { await spiel?.schliessen(); });

// Netze und Bilder der Gegenstände laden erst nach dem Betreten.
const geladen = () => spiel.page.waitForFunction(() => jettenburg.funde().every(f => f.sichtbar !== null), null, { timeout: 90000 });
const tasche = () => spiel.page.evaluate(() => jettenburg.tasche());
const haende = () => spiel.page.evaluate(() => jettenburg.haende());
const inFach = id => `#tasche [data-ding="${id}"]`;
// Stellt die Figur vor ein Fundstück, wartet auf das Angebot und greift zu.
async function hebeAuf(schluessel, seite = spiel.page) {
  await seite.waitForFunction(k => {
    const { x, z } = jettenburg.funde().find(f => f.schluessel === k), nah = jettenburg.nah();
    if (nah?.aktion?.endsWith(' nehmen')) return true;
    // Reihum von allen Seiten, bis keine Wand im Weg steht und kein Bewohner das Angebot verdrängt.
    window.seite = (window.seite || 0) + 1;
    const w = window.seite * 2.4, px = x + 1.3 * Math.cos(w), pz = z + 1.3 * Math.sin(w);
    jettenburg.versetze({ x: px, z: pz, yaw: Math.atan2(x - px, pz - z), pitch: -.4 });
    return false;
  }, schluessel, { timeout: 90000 });
  await seite.evaluate(() => jettenburg.benutze());
}

test('ein neuer Rundgang beginnt mit Kittel und Schuhen, alle Fundstücke liegen auf', async () => {
  const dateien = () => spiel.protokoll.antworten.filter(r => /\/ausruestung(_|\.json)/.test(r.pfad)).length;
  assert.equal(dateien(), 0, 'nichts davon lädt vor dem Startknopf');
  await spiel.betreten(); await geladen();
  assert.equal(dateien(), 5);
  const { dinge, an, funde, tempo } = await tasche();
  assert.deepEqual({ dinge, an, funde, tempo }, { dinge: { kittel: 1, bundschuhe: 1 }, an: { leib: 'kittel', fuss: 'bundschuhe' }, funde: [], tempo: 1 });
  assert.equal(await haende(), null, 'ohne Ausrüstung keine Hände im Bild');
  for (const f of await spiel.page.evaluate(() => jettenburg.funde())) {
    assert.equal(f.sichtbar, true, f.schluessel);
    // Stab und Spieß lehnen im Gras am Fass, das Beil steckt im Klotz.
    const tief = { stab: .06, spiess: .07, beil: .04 }[f.schluessel] || .012;
    assert.ok(f.tiefe <= .03 && f.tiefe >= -tief, f.schluessel + ' liegt ' + f.tiefe.toFixed(3) + ' m über seiner Unterlage');
  }
});

test('nur nahe Fundstücke werden gezeichnet, und wer zurückkommt, sieht sie wieder', async () => {
  const { page } = spiel;
  // Beil und Messer liegen weit auseinander.
  for (const [da, fern] of [['beil', 'messer'], ['messer', 'beil'], ['beil', 'messer']]) {
    await page.evaluate(k => { const { x, z } = jettenburg.funde().find(f => f.schluessel === k); jettenburg.versetze({ x: x + 2, z: z + 2 }); }, da);
    await page.waitForFunction(([a, b]) => { const f = Object.fromEntries(jettenburg.funde().map(o => [o.schluessel, o])); return f[a].gezeichnet && !f[b].gezeichnet && f[b].sichtbar; }, [da, fern]);
  }
});

test('aufheben legt den Stab in die freie Hand, das Fundstück verschwindet und ist gesichert', async () => {
  await hebeAuf('stab');
  const t = await tasche();
  assert.equal(t.an.rechts, 'wanderstab');
  assert.ok(t.tempo > 1, 'mit dem Stab geht es rascher');
  // Die Hand greift erst danach, dann ist der Stab von seinem Platz verschwunden.
  await spiel.page.waitForFunction(() => !jettenburg.funde().find(f => f.schluessel === 'stab').sichtbar, null, { timeout: 120000 });
  assert.deepEqual((await spiel.gespeichert()).progress.tasche.funde, ['stab']);
  await spiel.page.waitForFunction(() => jettenburg.haende()?.rechts === 'wanderstab');
  assert.equal(await spiel.page.evaluate(() => document.getElementById('beutel').classList.contains('neu')), true, 'der Knopf zeigt etwas Neues an');
  // Dieselbe Stelle gibt nichts mehr her.
  await spiel.page.waitForFunction(() => !jettenburg.nah()?.aktion?.includes('Wanderstab'));
});

test('was man trägt, verdrängt ein Fundstück nicht, und Äpfel zählen', async () => {
  await hebeAuf('beil');
  await hebeAuf('aepfelOst');
  const t = await tasche();
  assert.equal(t.an.rechts, 'wanderstab');
  assert.deepEqual([t.dinge.beil, t.dinge.apfel], [1, 3]);
});

test('im Fenster anlegen, ablegen und essen, mit Maus und Tastatur', async () => {
  const { page } = spiel;
  await page.keyboard.press('i');
  await page.waitForFunction(() => document.getElementById('tasche').open);
  assert.equal((await spiel.zustand()).playing, false, 'das Spiel ruht');
  await page.click(inFach('beil'));
  assert.match(await page.textContent('#dingWahl'), /Handbeil.*Waffe/);
  await page.click('#dingTat');
  assert.equal((await tasche()).an.rechts, 'beil');
  assert.equal(await page.textContent('#dingTat'), 'Ablegen');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'dingTat', 'der Fokus bleibt am Knopf');
  await page.keyboard.press('Enter');
  assert.equal((await tasche()).an.rechts, undefined);
  await page.click(inFach('apfel'));
  await page.click('#dingTat');
  const t = await tasche();
  assert.equal(t.dinge.apfel, 2);
  assert.ok(t.tempo > 1, 'die Speise wirkt');
  await page.click(inFach('beil')); await page.click('#dingTat');
  await page.keyboard.press('i');
  await page.waitForFunction(() => jettenburg.zustand().playing && jettenburg.haende().rechts === 'beil');
  await spiel.spule(31);
  assert.equal((await tasche()).tempo, 1, 'die Wirkung endet');
});

test('Spieß braucht beide Hände, die Laterne leuchtet', async () => {
  await hebeAuf('laterne');
  await spiel.page.waitForFunction(() => { const h = jettenburg.haende(); return h.links === 'laterne' && h.rechts === 'beil' && h.licht && h.hell > 1; }, null, { timeout: 90000 });
  // Grüßen senkt die Laterne kurz, ihr Licht bleibt.
  const dunkelste = await spiel.page.evaluate(() => new Promise(fertig => {
    let hell = Infinity;
    jettenburg.spieleHandlung('gruessen', null, .1);
    const sieh = () => { hell = Math.min(hell, jettenburg.haende().hell); if (jettenburg.handlung().art) requestAnimationFrame(sieh); else fertig(hell); };
    requestAnimationFrame(sieh);
  }));
  assert.ok(dunkelste > 1, 'beim Grüßen leuchtet die Laterne weiter: ' + dunkelste);
  await hebeAuf('spiess');
  assert.deepEqual([(await tasche()).an.rechts, (await tasche()).an.links], ['beil', 'laterne'], 'das Fundstück räumt keine volle Hand');
  await spiel.page.keyboard.press('i');
  await spiel.page.click(inFach('spiess')); await spiel.page.click('#dingTat');
  await spiel.page.keyboard.press('i');
  await spiel.page.waitForFunction(() => { const h = jettenburg.haende(); return h.rechts === 'spiess' && h.links === null && !h.licht; });
});

test('Gespräch und Fotomodus zeigen keine Hände', async () => {
  const { page } = spiel;
  await page.evaluate(() => jettenburg.foto(true));
  await page.waitForFunction(() => !jettenburg.haende().sichtbar);
  await page.evaluate(() => jettenburg.foto(false));
  await page.waitForFunction(() => jettenburg.haende().sichtbar);
  await spiel.beginneGespraech(0);
  await page.waitForFunction(() => jettenburg.zustand().film && !jettenburg.haende().sichtbar);
  await page.keyboard.press('i');
  assert.equal(await page.evaluate(() => document.getElementById('tasche').open), false, 'im Gespräch bleibt die Tasche zu');
  await page.evaluate(() => jettenburg.ueberspringe());
  assert.equal((await tasche()).dinge.brotlaib, 1, 'Agnes hat den Laib übergeben');
});

test('nach dem Neuladen ist alles noch da, und der Auftrag nimmt seinen Gegenstand', async () => {
  const vorher = await tasche();
  await spiel.neuLaden();
  await spiel.betreten(); await geladen();
  assert.deepEqual({ ...await tasche(), tempo: 1 }, { ...vorher, tempo: 1 });
  // Konrads Laib braucht beide Arme: Der angelegte Spieß bleibt weg, bis der Laib übergeben ist.
  await spiel.page.waitForFunction(() => jettenburg.tragelaib()?.sichtbar && jettenburg.haende()?.sichtbar && jettenburg.haende().rechts === null);
  assert.equal((await tasche()).an.rechts, 'spiess', 'angelegt bleibt er trotzdem');
  // Auch das Bild der Pause zeigt ihn nicht neben dem Laib.
  assert.equal(await spiel.page.evaluate(() => { document.getElementById('stop').click(); return jettenburg.haende().rechts; }), null);
  await spiel.page.evaluate(() => document.getElementById('start').click());
  // Ebenso die Laterne samt ihrem Licht.
  const lege = async id => {
    await spiel.page.keyboard.press('i');
    await spiel.page.click(inFach(id)); await spiel.page.click('#dingTat');
    await spiel.page.keyboard.press('i');
  };
  await lege('laterne');
  assert.equal((await tasche()).an.links, 'laterne');
  // `licht` meldet, dass die Lampe bereitsteht. Trotzdem ist sie dunkel.
  await spiel.page.waitForFunction(() => { const h = jettenburg.haende(); return h.licht && h.hell < .05 && h.links === null; }, null, { timeout: 90000 });
  await lege('spiess');
  await spiel.spieleBis(3);
  await spiel.page.waitForFunction(() => jettenburg.haende().rechts === 'spiess' && !jettenburg.tragelaib().sichtbar);
  const { dinge } = await tasche();
  assert.equal('brotlaib' in dinge, false);
  assert.equal(dinge.fladen, 1);
  await spiel.spieleBis(4);
  await spiel.erledigeStationen(1);
  assert.equal((await tasche()).dinge.bachminze, 1, 'je Station ein Zweig');
});

test('Geben und Nehmen für andere Aufträge', async () => {
  const lauf = await spiel.page.evaluate(() => {
    jettenburg.gibDing('burgnagel', 2);
    return [jettenburg.nimmDing('burgnagel', 3), jettenburg.nimmDing('burgnagel', 2), jettenburg.nimmDing('burgnagel', 1)];
  });
  assert.deepEqual(lauf, [false, true, false]);
  await assert.rejects(spiel.page.evaluate(() => jettenburg.gibDing('zauberstab')), /Kein Gegenstand/);
});

test('ein Spielstand ohne Tasche bekommt, was seine Aufträge gegeben haben', async () => {
  const { page } = spiel;
  const alt = JSON.stringify({ v: 1, settings: {}, progress: { stage: 9, done: [false, false, false], player: { x: -36, z: -14, yaw: 0, pitch: 0 } } });
  await page.evaluate(text => window.addEventListener('pagehide', () => localStorage.setItem(jettenburg.standSchluessel(), text)), alt);
  await spiel.neuLaden();
  await spiel.betreten(); await geladen();
  assert.deepEqual((await tasche()).dinge, { kittel: 1, bundschuhe: 1, fladen: 1, leinen: 1, minzkrug: 1 });
  assert.ok((await page.evaluate(() => jettenburg.funde())).every(f => f.sichtbar), 'die Fundstücke liegen wieder im Dorf');
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('„Neu beginnen“ leert die Tasche', async () => {
  const { page } = spiel;
  await hebeAuf('stab');
  await spiel.pausieren();
  await page.click('#fresh'); await page.click('#reset');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  assert.deepEqual((await tasche()).dinge, { kittel: 1, bundschuhe: 1 });
  await page.waitForFunction(() => jettenburg.haende().rechts === null);
});

test('„Neu beginnen“ auf dem Titelbild lädt die Gegenstände ebenso', async () => {
  const { page } = spiel;
  await spiel.neuLaden();
  await page.click('#fresh'); await page.click('#reset');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  await geladen();
});

test('dicht vor einer Wand bleibt die Waffe im Bild', async () => {
  const { page } = spiel;
  await page.evaluate(() => jettenburg.gibDing('bauernwehr'));
  await page.keyboard.press('i'); await page.click(inFach('bauernwehr')); await page.click('#dingTat');
  await page.click('#tasche .close');
  await page.waitForFunction(() => jettenburg.haende()?.rechts === 'bauernwehr');
  // Näher als .29 m kommt die Figur an kein Hindernis. Die Klinge ragt am weitesten vor.
  await page.waitForFunction(() => { const { vor } = jettenburg.haende(); return vor > .1 && vor < .29; });
});

test('am Handy per Tipp: öffnen, anlegen, schließen, und die Faust bleibt im Hochformat im Bild', async () => {
  await spiel.schliessen();
  spiel = await oeffneSpiel({ mobil: true, breite: 390, hoehe: 844 });
  const { page } = spiel;
  await page.tap('#start');
  await page.waitForFunction(() => jettenburg.zustand().playing); await geladen();
  await hebeAuf('beil');
  await page.waitForFunction(() => jettenburg.haende()?.rechts === 'beil');
  await page.tap('#beutel');
  await page.waitForFunction(() => document.getElementById('tasche').open);
  await page.tap(inFach('beil')); await page.tap('#dingTat');
  assert.equal((await tasche()).an.rechts, undefined);
  await page.tap('#dingTat');
  assert.equal((await tasche()).an.rechts, 'beil');
  const breit = await page.evaluate(() => { const d = document.getElementById('tasche'); return [d.scrollWidth, d.clientWidth, ...[...d.querySelectorAll('.fach:not(:disabled), #dingTat')].map(b => Math.min(b.offsetWidth, b.offsetHeight))]; });
  assert.ok(breit[0] <= breit[1], 'nichts ragt seitlich aus dem Fenster');
  assert.ok(Math.min(...breit.slice(2)) >= 44, 'jedes Ziel ist groß genug für den Daumen: ' + breit.slice(2));
  await page.tap('#tasche .close');
  await page.waitForFunction(() => jettenburg.zustand().playing);
  // Nach dem Anlegen hebt sich die Hand erst ins Bild. Die Lage allein genügt nicht: Bis zum nächsten Bild steht dort noch die von vorher.
  await page.waitForFunction(() => jettenburg.haende().gehoben);
  const lage = await page.evaluate(() => jettenburg.haende().faust);
  assert.ok(Math.abs(lage[0]) < .95 && Math.abs(lage[1]) < .95, 'Faust im Bild: ' + lage);
  assert.deepEqual(spiel.protokoll.fehler, []);
});
