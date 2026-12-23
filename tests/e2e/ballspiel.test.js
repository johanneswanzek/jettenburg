'use strict';
// Das Ballspiel der Kinder am Dorfbrunnen mit dem Spieler: Pass zurück, liegen lassen, weggehen, im Weg stehen, Vorrang des Auftragsziels.
// Ein Browser, eine Seite. Die Prüfungen bauen aufeinander auf. Wartezeiten rechnet warte() in Schritten vor,
// ohne zu zeichnen: Im CI dauert ein Bild bis zu einer Sekunde. Nur was die Anzeige braucht, wartet mit warteBild() auf echte Bilder.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { oeffneOhneBild } = require('./harness.js');

const ZEIT = { timeout: 180000 }, TRINE = 0, HAENSCHEN = 1;
let spiel, plaetze;
before(async () => {
  spiel = await oeffneOhneBild({ breite: 480, hoehe: 270 });
  await spiel.stelle('quality', 'low');
  plaetze = (await ballspiel()).kinder.map(({ x, z }) => ({ x, z }));
  await spiel.page.evaluate(orte => {
    const brunnen = () => jettenburg.kinder().find(g => g.spiel === 'Ball');
    window.probe = { brunnen, bilder: [] };
    // Zeichnet jedes Bild und jeden Schritt auf. Daran zeigen sich Sprünge und ein schwebender Ball, die zwischen zwei Abfragen verschwänden.
    const merke = () => { const { t } = jettenburg.zustand(), b = brunnen(); window.probe.bilder.push({ t, mit: b.mit, runden: b.runden, ball: b.ball, hoehe: b.ball[1] - .122 - b.boden, kinder: b.kinder }); };
    window.probe.schritt = () => { jettenburg.rechne(.05); merke(); };
    const f = () => { merke(); requestAnimationFrame(f); };
    f();
    // Standplätze am Rand, aus der Lage der Kinder berechnet: neben der Bahn, näher an dem Kind, das einlädt.
    window.probe.raender = i => {
      const o = orte[i], p = orte[1 - i], d = Math.hypot(p.x - o.x, p.z - o.z), u = { x: (p.x - o.x) / d, z: (p.z - o.z) / d }, liste = [];
      for (const quer of [2, 1.6, 2.4]) for (const laengs of [1.2, .6, 0]) for (const seite of [1, -1]) {
        const x = o.x + u.x * laengs + u.z * quer * seite, z = o.z + u.z * laengs - u.x * quer * seite;
        liste.push({ x, z, yaw: Math.atan2(o.x - x, z - o.z), pitch: -.2 });
      }
      return liste.filter(ort => { jettenburg.versetze(ort); return !jettenburg.steheFest(); });
    };
  }, plaetze);
});
after(async () => { await spiel?.schliessen(); });

const ballspiel = () => spiel.page.evaluate(() => jettenburg.kinder().find(g => g.spiel === 'Ball'));
const warteBild = (f, arg) => spiel.page.waitForFunction(f, arg, ZEIT).then(h => h.jsonValue());
// Rechnet Spieluhr und Treiben in Schritten von .05 s weiter, bis f etwas liefert.
const warte = (f, arg) => spiel.page.evaluate(([quelle, wert]) => {
  const pruefe = (0, eval)('(' + quelle + ')');
  for (let k = 0; k < 3600; k++) { const ergebnis = pruefe(wert); if (ergebnis) return ergebnis; window.probe.schritt(); }
  throw new Error('nach 180 s Spielzeit nicht eingetreten: ' + quelle + ' ' + JSON.stringify(window.probe.brunnen()));
}, [String(f), arg]);
const wartetAuf = mit => warte(m => { const b = window.probe.brunnen(); return b.mit === m && b; }, mit);
// Wartet, bis die Kinder wieder allein spielen, und tritt im selben Bild beiseite. Sonst käme womöglich gleich die nächste Einladung.
const zuZweit = () => warte(p => {
  const b = window.probe.brunnen();
  if (b.mit) return false;
  jettenburg.versetze({ x: p.x + 6, z: p.z + 6 });
  return b;
}, plaetze[HAENSCHEN]);
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const zuBall = (kind, ball) => Math.hypot(kind.x - ball[0], kind.z - ball[2]);
const aufPlaetzen = b => b.kinder.forEach((k, i) => assert.ok(abstand(k, plaetze[i]) < .15, k.name + ' steht ' + abstand(k, plaetze[i]).toFixed(2) + ' m neben dem Platz'));

// Stellt sich an den Rand und wartet auf den Ball. Geht dort jemand vorbei, laden die Kinder nicht ein, dann kommt der nächste Platz dran.
// Mit bleib wartet der Spieler, wo er gerade steht, mit orte nur an diesen Plätzen.
async function lassDichEinladen({ bleib = false, orte = null } = {}) {
  const { zusammen } = await ballspiel(), lader = zusammen > 1 ? TRINE : HAENSCHEN;
  // Alles in einem Aufruf: Zwischen Vorspulen und neuem Standplatz käme sonst die Einladung an den alten.
  const mit = await spiel.page.evaluate(([i, steh, orte]) => {
    const p = window.probe, { mit } = p.brunnen();
    p.plaetze = steh ? [{}] : orte || p.raender(i); p.n = 0; p.seit = -Infinity;
    if (!steh) { jettenburg.versetze(p.plaetze[0]); jettenburg.spule(12); }
    return mit;
  }, [lader, bleib, orte]);
  assert.equal(mit, null, 'die Kinder spielen allein');
  const einladung = await warte(() => {
    const p = window.probe, b = p.brunnen(), { t } = jettenburg.zustand();
    if (b.mit) return b;
    if (t - p.seit > 7) { jettenburg.versetze(p.plaetze[p.n++ % p.plaetze.length]); p.seit = t; }
    return false;
  });
  assert.equal(einladung.mit, 'zumSpieler');
  assert.deepEqual(einladung.kinder.map(k => k.winkt), [lader === TRINE, lader === HAENSCHEN], 'wer einlädt, winkt');
  const da = await wartetAuf('amFuss'), { x, z } = await spiel.zustand();
  assert.ok(Math.abs(zuBall({ x, z }, da.ball) - .8) < .05, 'der Ball liegt .8 m vor dem Spieler: ' + zuBall({ x, z }, da.ball));
  return da;
}
// Sieht das Kind an, bis die Taste den Pass zu ihm anbietet.
const zieleAuf = async i => {
  const { kinder } = await ballspiel(), name = kinder[i].name.split(' ')[0];
  await warteBild(([k, aktion]) => {
    if (jettenburg.nah()?.aktion === aktion) return true;
    const o = window.probe.brunnen().kinder[k], { x, z } = jettenburg.zustand();
    jettenburg.versetze({ yaw: Math.atan2(o.x - x, z - o.z) });
    return false;
  }, [i, 'Zu ' + name + ' spielen']);
};
function pruefeZuspiel(vorher, nachher, i) {
  assert.ok(zuBall(nachher.kinder[i], nachher.ball) < .4, nachher.kinder[i].name + ' hat den Ball');
  assert.equal(nachher.runden, vorher.runden + 1);
  assert.equal(nachher.zusammen, vorher.zusammen + 1);
  aufPlaetzen(nachher);
}

test('mit Taste E geht der Ball zu dem Kind, das der Spieler ansieht, ein Doppeldruck zählt einmal', async () => {
  const { page } = spiel;
  // Am Startpunkt steht Hänschen zwischen Spieler und Trine. Er macht Platz, bevor der Ball zu ihr fliegt.
  await spiel.betreten();
  let vorher = await lassDichEinladen({ bleib: true });
  await zieleAuf(TRINE);
  assert.match(await page.textContent('#use'), /^E\s+·\s+Zu Trine spielen$/);
  await page.keyboard.press('KeyE');
  assert.equal((await ballspiel()).mit, 'zurueck');
  pruefeZuspiel(vorher, await zuZweit(), TRINE);
  const naechster = await page.evaluate(() => Math.min(...window.probe.bilder.filter(b => b.mit === 'zurueck').map(b => Math.hypot(b.ball[0] - b.kinder[1].x, b.ball[2] - b.kinder[1].z))));
  assert.ok(naechster > .25, 'der Ball fliegt an Hänschen vorbei, nicht durch ihn hindurch: ' + naechster);

  vorher = await lassDichEinladen();
  await zieleAuf(HAENSCHEN);
  const danach = await page.evaluate(() => { const zahl = []; for (let k = 0; k < 2; k++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); zahl.push(window.probe.brunnen().mit); } return { zahl, direct: jettenburg.gespraech().direct }; });
  assert.deepEqual(danach, { zahl: ['zurueck', 'zurueck'], direct: false });
  pruefeZuspiel(vorher, await zuZweit(), HAENSCHEN);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('nach zwei Pässen lädt Trine ein. Bleibt der Ball liegen, holt ihn Hänschen, und die Kinder spielen allein weiter', async () => {
  const da = await lassDichEinladen();
  await spiel.spule(4);
  assert.equal((await ballspiel()).mit, 'amFuss', 'nach gut 4 s wartet er noch');
  const holt = await wartetAuf('holen');
  assert.ok(Math.hypot(holt.ball[0] - da.ball[0], holt.ball[2] - da.ball[2]) < .01, 'bis dahin liegt der Ball still');
  const zurueck = await zuZweit();
  assert.ok(zuBall(zurueck.kinder[TRINE], zurueck.ball) < .4, 'Trine hat den Ball');
  assert.equal(zurueck.zusammen, da.zusammen, 'das war kein gemeinsamer Pass');
  aufPlaetzen(zurueck);
  const lief = await spiel.page.evaluate(() => window.probe.bilder.some(b => b.mit === 'holen' && b.kinder[1].läuft));
  assert.ok(lief, 'Hänschen läuft zum Ball');
  await warte(r => { const b = window.probe.brunnen(); return b.runden > r && !b.mit; }, zurueck.runden);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('hinter Trine liegen gelassen, versperren sich die Kinder auf dem Heimweg nicht den Weg', async () => {
  assert.ok((await ballspiel()).zusammen > 1, 'Trine lädt ein');
  // Trine macht hier Platz und Hänschen kommt bis zu ihr. Danach wollen beide aneinander vorbei nach Hause.
  const [p, o] = plaetze, d = abstand(p, o), u = { x: (o.x - p.x) / d, z: (o.z - p.z) / d };
  const orte = [[1.29, .05], [1.29, -.05], [1.6, .1], [1.6, -.1]].map(([weit, quer]) => {
    const x = p.x - u.x * weit + u.z * quer, z = p.z - u.z * weit - u.x * quer;
    return { x, z, yaw: Math.atan2(p.x - x, z - p.z), pitch: -.2 };
  });
  for (let k = 0; k < 2; k++) {
    await lassDichEinladen({ orte: orte.slice(2 * k) });
    // Weiter als 3 m vom Ball, näher als 8 m bei Hänschen und mit Blick auf Trine: So setzt sich nichts von selbst zurück.
    const fort = { x: p.x - u.x * 1.3 + u.z * 3.2, z: p.z - u.z * 1.3 - u.x * 3.2 };
    await spiel.page.evaluate(ort => jettenburg.versetze(ort), { ...fort, yaw: Math.atan2(p.x - fort.x, fort.z - p.z) });
    await wartetAuf('holen');
    const von = (await spiel.zustand()).t;
    aufPlaetzen(await zuZweit());
    const dauer = (await spiel.zustand()).t - von;
    assert.ok(dauer < 30, 'nach ' + dauer.toFixed(1) + ' s spielen sie wieder allein');
  }
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('weggehen beendet das Warten. Im Weg stehen hält Hänschen auf, bis der Spieler wegschaut', async () => {
  const { page } = spiel, { ball } = await lassDichEinladen(), { t } = await spiel.zustand();
  const hans = plaetze[HAENSCHEN], weite = Math.hypot(hans.x - ball[0], hans.z - ball[2]);
  // Vom Ball aus gesehen hinter dem eigenen Standplatz, mit Blick auf Hänschen.
  const fort = { x: ball[0] - (hans.x - ball[0]) / weite * 3.2, z: ball[2] - (hans.z - ball[2]) / weite * 3.2 };
  await page.evaluate(o => jettenburg.versetze(o), { ...fort, yaw: Math.atan2(hans.x - fort.x, fort.z - hans.z) });
  await wartetAuf('holen');
  assert.ok((await spiel.zustand()).t - t < 4, 'er wartet nicht erst sechs Sekunden');
  await page.evaluate(o => jettenburg.versetze(o), { x: ball[0], z: ball[2] });
  // Er wartet 5 s reglos unterwegs. Ein Passant kann ihn vorher schon aufhalten, deshalb zählt erst der Stillstand vor dem Spieler.
  await warte(([p, b]) => {
    const { bilder } = window.probe, { t } = bilder.at(-1), reihe = bilder.filter(o => t - o.t < 5), hier = reihe[0].kinder[1];
    if (reihe.at(-1).mit !== 'holen') throw new Error('Das Spiel springt zurück, solange der Spieler zusieht');
    return Math.hypot(hier.x - p.x, hier.z - p.z) > .3 && Math.hypot(hier.x - b.x, hier.z - b.z) < 1.3 && reihe.length > 60 &&
      reihe.every(o => o.kinder[1].x === hier.x && o.kinder[1].z === hier.z);
  }, [hans, { x: ball[0], z: ball[2] }]);
  await page.evaluate(() => { window.probe.sprung = window.probe.bilder.length; jettenburg.versetze({ yaw: jettenburg.zustand().yaw + Math.PI }); });
  const danach = await zuZweit();
  aufPlaetzen(danach);
  assert.ok(zuBall(danach.kinder[HAENSCHEN], danach.ball) < .4, 'Hänschen hat den Ball');
  await warte(r => window.probe.brunnen().runden > r, danach.runden);
  assert.deepEqual(spiel.protokoll.fehler, []);
});

test('Ball und Kinder springen nie, am Boden berührt der Ball die Erde', async () => {
  const { bilder, sprung } = await spiel.page.evaluate(() => window.probe);
  assert.ok(bilder.length > 200 && sprung > 0);
  for (let i = 1; i < bilder.length; i++) {
    const a = bilder[i - 1], b = bilder[i], stelle = 'Bild ' + i + ', ' + a.mit + ' → ' + b.mit;
    assert.ok(b.hoehe > -.01, stelle + ': Unterkante ' + b.hoehe);
    if (b.mit === 'amFuss') assert.ok(Math.abs(b.hoehe) <= .01, stelle + ': schwebt ' + b.hoehe);
    // Vor dem ersten Bild einer Runde und nach dem letzten liegt der Ball beim Kind.
    if (b.mit === 'zurueck' && b.runden > a.runden) assert.ok(Math.abs(b.hoehe) <= .01, stelle + ': rollt aus ' + b.hoehe);
    if (i >= sprung && a.mit && !b.mit) continue;   // Das Zurücksetzen hinter dem Rücken des Spielers.
    // Ein Bild dauert höchstens .072 s. Der schnellste Pass legt darin .5 m zurück, ein Kind im Lauf .16 m.
    assert.ok(Math.hypot(b.ball[0] - a.ball[0], b.ball[2] - a.ball[2]) < .5, stelle + ': der Ball springt');
    b.kinder.forEach((k, n) => assert.ok(abstand(k, a.kinder[n]) < .3, stelle + ': ' + k.name + ' springt'));
  }
});

test('Agnes als Auftragsziel geht in der Blickmitte vor. Ein Kartensprung bricht das Spiel ab', async () => {
  const { page } = spiel;
  assert.equal((await spiel.zustand()).stage, 0, 'Agnes ist das Ziel');
  // Agnes geht ihre Runde. Die Uhr läuft vor, bis sie in der Nähe von Trine stehen bleibt, die inzwischen einlädt.
  await page.evaluate(() => { window.probe.agnes = []; });
  await warteBild(p => {
    const orte = window.probe.agnes, a = jettenburg.personen()[0], steht = orte.slice(-3);
    if (steht.length === 3 && steht.every(o => Math.hypot(o.x - a.x, o.z - a.z) < .3) && Math.hypot(a.x - p.x, a.z - p.z) < 2.7) return true;
    orte.push({ x: a.x, z: a.z }); jettenburg.spule(3);
    return false;
  }, plaetze[TRINE]);
  await page.evaluate(() => jettenburg.spule(-12));
  const { ball } = await lassDichEinladen();
  // 1,2 m neben dem Ball, wo Agnes nah und Jakob, ihr Gesprächspartner, möglichst weit weg ist. Der Blick geht erst zu ihr, dann 40° daneben.
  const gesehen = await page.evaluate(b => new Promise(fertig => {
    const liste = []; let k = 0;
    const f = () => {
      const [a, jakob] = jettenburg.personen(), weit = (o, p) => Math.hypot(o.x - p.x, o.z - p.z);
      const ringsum = Array.from({ length: 24 }, (_, i) => ({ x: b[0] + 1.2 * Math.cos(i * Math.PI / 12), z: b[2] + 1.2 * Math.sin(i * Math.PI / 12) }));
      const { x, z } = ringsum.filter(p => weit(p, a) < 3.3).sort((p, q) => weit(q, jakob) - weit(q, a) - weit(p, jakob) + weit(p, a))[0] || ringsum[0];
      if (k && k % 3 === 0) liste.push({ ...jettenburg.nah(), d: weit(jettenburg.zustand(), a), mit: window.probe.brunnen().mit });
      if (k === 6) return fertig(liste);
      const daneben = k++ < 3 ? 0 : 40 * Math.PI / 180;
      jettenburg.versetze({ x, z, yaw: Math.atan2(a.x - x, z - a.z) + daneben });
      requestAnimationFrame(f);
    };
    f();
  }), ball);
  assert.deepEqual(gesehen.map(g => g.mit), ['amFuss', 'amFuss']);
  assert.ok(gesehen[0].d < 3.4, 'Agnes ist in Hörweite: ' + gesehen[0].d);
  assert.deepEqual([gesehen[0].name, gesehen[0].aktion], ['Agnes Beck', null]);
  assert.match(String(gesehen[1].aktion), /^Zu (Trine|Hänschen) spielen$/);

  const danach = await page.evaluate(p => {
    const weit = jettenburg.orte().map((o, i) => ({ i, d: Math.hypot(o.x - p.x, o.z - p.z) })).sort((a, b) => b.d - a.d)[0].i;
    jettenburg.besuche(weit);
    return window.probe.brunnen();
  }, plaetze[TRINE]);
  assert.equal(danach.mit, null);
  aufPlaetzen(danach);
  assert.ok(zuBall(danach.kinder[HAENSCHEN], danach.ball) < .4, 'Hänschen hat den Ball');
  await warte(r => window.probe.brunnen().runden > r, danach.runden);
  // „Neu beginnen“ vergisst die gemeinsamen Pässe, danach lädt wieder Hänschen ein.
  assert.ok(danach.zusammen > 1);
  await page.evaluate(() => document.getElementById('reset').click());
  assert.equal((await ballspiel()).zusammen, 0);
  assert.deepEqual(spiel.protokoll.fehler, []);
});
