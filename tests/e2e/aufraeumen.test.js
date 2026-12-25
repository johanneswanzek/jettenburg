'use strict';
// Scheitert der Start eines Browser-Tests, bleiben weder Browser noch Server offen. Läuft mit Attrappen, ohne echten Browser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { oeffneSpiel, oeffneOhneBild } = require('./harness.js');

function attrappen() {
  const aufrufe = [], zeitlimits = [], skripte = [];
  let seiteOffen = false;
  const page = { on() {}, async goto() {}, async waitForFunction() {}, async evaluate() {}, async screenshot() {} };
  const browser = {
    async newContext() {
      return {
        addInitScript: async skript => { skripte.push(skript); },
        setDefaultTimeout(ms) { zeitlimits.push({ ms, vorDerSeite: !seiteOffen }); },
        async newPage() { seiteOffen = true; return page; }
      };
    },
    async close() { aufrufe.push('close'); }
  };
  const web = {
    url: 'http://127.0.0.1:1/',
    async stop() { aufrufe.push('stop'); }
  };
  const browserTyp = { launch: async () => browser };
  const oeffnen = (optionen, wie = oeffneSpiel) => wie({ starteServer: async () => web, browserTyp, ...optionen });
  return { aufrufe, zeitlimits, skripte, page, browser, web, browserTyp, oeffnen };
}

for (const vorhanden of [false, true]) {
  test('Browserstart scheitert, fester Pfad ' + (vorhanden ? 'vorhanden' : 'fehlt'), async t => {
    const fest = '/opt/pw-browsers/chromium';
    const { existsSync } = fs;
    t.mock.method(fs, 'existsSync', pfad => pfad === fest ? vorhanden : existsSync(pfad));
    const { browserTyp, oeffnen, aufrufe } = attrappen();
    const erster = new Error('Start scheitert'), zweiter = new Error('Ersatzstart scheitert');
    const pfade = [];
    browserTyp.launch = async ({ executablePath }) => {
      pfade.push(executablePath);
      throw executablePath ? zweiter : erster;
    };
    await assert.rejects(oeffnen, e => e === (vorhanden ? zweiter : erster));
    assert.deepEqual(pfade, vorhanden ? [undefined, fest] : [undefined]);
    assert.deepEqual(aufrufe, ['stop']);
  });
}

for (const schritt of ['newContext', 'goto', 'waitForFunction']) {
  test(schritt + ' scheitert, Browser und Server schließen', async () => {
    const { browser, page, oeffnen, aufrufe } = attrappen();
    const fehler = new Error(schritt);
    const ziel = schritt === 'newContext' ? browser : page;
    ziel[schritt] = async () => { throw fehler; };
    await assert.rejects(oeffnen, e => e === fehler);
    assert.deepEqual(aufrufe, ['close', 'stop']);
  });
}

test('Fehler beim Aufräumen verdecken den Startfehler nicht', async () => {
  const { browser, web, page, oeffnen, aufrufe } = attrappen();
  const fehler = new Error('Navigation');
  page.goto = async () => { throw fehler; };
  browser.close = async () => { aufrufe.push('close'); throw new Error('Browser'); };
  web.stop = async () => { aufrufe.push('stop'); throw new Error('Server'); };
  await assert.rejects(oeffnen, e => e === fehler);
  assert.deepEqual(aufrufe, ['close', 'stop']);
});

test('schliessen stoppt den Server auch bei Fehler in browser.close', async () => {
  const { browser, oeffnen, aufrufe } = attrappen();
  const fehler = new Error('Browser');
  browser.close = async () => { aufrufe.push('close'); throw fehler; };
  const spiel = await oeffnen();
  await assert.rejects(spiel.schliessen(), e => e === fehler);
  assert.deepEqual(aufrufe, ['close', 'stop']);
});

test('zeitlimit gilt für den ganzen Kontext, ohne Angabe sind es zwei Minuten', async () => {
  const mit = attrappen();
  await mit.oeffnen({ zeitlimit: 240000 });
  assert.deepEqual(mit.zeitlimits, [{ ms: 240000, vorDerSeite: true }]);
  const ohne = attrappen();
  await ohne.oeffnen();
  assert.deepEqual(ohne.zeitlimits, [{ ms: 120000, vorDerSeite: true }]);
});

test('ohne Bild kommt kein Zeichenaufruf an, das Auslesen wirft, maleWieder stellt beides her', async t => {
  const arten = ['drawArrays', 'drawElements', 'drawRangeElements', 'drawArraysInstanced', 'drawElementsInstanced', 'readPixels'];
  const vorher = [globalThis.WebGL2RenderingContext, globalThis.Element, globalThis.window];
  t.after(() => { [globalThis.WebGL2RenderingContext, globalThis.Element, globalThis.window] = vorher; });
  // Führt die Startskripte an Attrappen der Browserklassen aus. Der Rückgabewert ruft alle Arten auf und nennt die, die ankommen.
  const starte = async wie => {
    const rufe = [];
    globalThis.WebGL2RenderingContext = class {};
    globalThis.Element = class {};
    globalThis.window = { requestAnimationFrame() {} };
    for (const art of arten) WebGL2RenderingContext.prototype[art] = () => { rufe.push(art); };
    const { oeffnen, skripte } = attrappen();
    await oeffnen({}, wie);
    for (const skript of skripte) skript();
    return liste => { rufe.length = 0; for (const art of liste) new WebGL2RenderingContext()[art](); return [...rufe]; };
  };
  assert.deepEqual((await starte(oeffneSpiel))(arten), arten, 'Vorgabe mit Bild');
  const rufe = await starte(oeffneOhneBild);
  assert.deepEqual(rufe(arten.slice(0, 5)), []);
  assert.throws(() => rufe(['readPixels']), /ohneBild/);
  window.maleWieder();
  assert.deepEqual(rufe(arten), arten, 'nach maleWieder');
});
