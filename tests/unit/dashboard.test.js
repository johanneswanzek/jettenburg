'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const D = require('../../tools/dashboard.js');
const L = require('../../tools/agent-logik.js');
const konfig = require('../../tools/agent.config.json');

const JETZT = Date.parse('2026-01-02T12:00:00Z'), vor = minuten => new Date(JETZT - minuten * 60000).toISOString();
const wer = { login: konfig.eigentuemer };
const issue = (number, labels, mehr = {}) => ({ number, title: 'Paket ' + number, labels: labels.map(name => ({ name })), user: wer, updated_at: vor(60), body: '', ...mehr });
const pull = (number, ref, labels, paket, mehr = {}) => ({ number, title: 'PR ' + number, labels: labels.map(name => ({ name })), user: wer, updated_at: vor(5), body: paket ? 'Text\n\nCloses #' + paket : '', head: { ref, sha: 's' + number }, draft: false, ...mehr });
const statusIssue = (ki, rolle, mehr) => issue(konfig.rollen[rolle].statusIssues[ki], ['ki-status'], { body: L.schreibeStatus({ ki, rolle, zustand: 'aktiv', lauf: 'https://claude.ai/code/session_A', seit: vor(30), puls: vor(3), paket: 11, zweig: 'claude/a', notiz: 'x', ...mehr }, konfig) });
const werte = teil => D.werteAus({ issues: [], offenePulls: [], geschlossenePulls: [], jetzt: JETZT, ...teil });
const ordnerNeu = t => { const o = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-')); t.after(() => fs.rmSync(o, { recursive: true, force: true })); fs.mkdirSync(path.join(o, 'agenten')); return o; };
const lies = datei => JSON.parse(fs.readFileSync(datei, 'utf8'));

test('Jedes Paket landet in der Phase, die sein Pull Request und seine Labels sagen', () => {
  const github = werte({
    issues: [issue(10, ['idee']), issue(11, ['in-arbeit', 'prio:1', 'bereich:grafik']), issue(12, ['bereit', 'blockiert']), issue(13, ['bereit']), issue(14, ['in-arbeit']), issue(15, ['in-arbeit']), issue(16, ['in-arbeit']), issue(208, ['logbuch'])],
    offenePulls: [pull(21, 'claude/b', ['review:claude'], 14), pull(22, 'claude/c', ['aenderungen'], 15), pull(23, 'claude/d', [], 16), pull(24, 'claude/e', ['review:claude'], null)],
    pruefungen: { 21: { ci: 'gruen', konflikt: true } }
  });
  assert.deepEqual(Object.fromEntries(github.aufgaben.map(a => [a.nr, a.phase])), { 10: 'idee', 11: 'bau', 12: 'blockiert', 13: 'bereit', 14: 'pruefung', 15: 'nacharbeit', 16: 'bau', 24: 'pruefung' });
  assert.deepEqual(github.aufgaben.find(a => a.nr === 14).pr, { nr: 21, ci: 'gruen', konflikt: true, zweig: 'claude/b' });
  assert.equal(github.aufgaben.find(a => a.nr === 11).prio, 1);
});

test('Beiträge fremder Konten erscheinen nicht', () => {
  const fremd = { user: { login: 'jemand' } };
  const github = werte({ issues: [issue(10, ['bereit'], fremd)], offenePulls: [pull(21, 'x', ['review:claude'], null, fremd)], geschlossenePulls: [pull(9, 'y', [], null, { ...fremd, merged_at: vor(5) })] });
  assert.deepEqual([github.aufgaben, github.gemergt], [[], []]);
});

test('Gemergt zählt 24 Stunden, ohne Logbuch und ohne nur geschlossene PRs', () => {
  const zu = (nr, merged_at, title = 'PR') => pull(nr, 'z', [], 5, { merged_at, title });
  assert.deepEqual(werte({ geschlossenePulls: [zu(1, vor(90)), zu(2, vor(30)), zu(3, vor(25 * 60)), zu(4, null), zu(5, vor(1), 'Logbuch: Lauf')] }).gemergt.map(g => g.nr), [2, 1]);
});

test('Agenten werden über Lauf oder Zweig mit ihrer Aufgabe verbunden', () => {
  const github = werte({ issues: [issue(11, ['in-arbeit']), issue(14, ['in-arbeit']), statusIssue('claude', 'umsetzung')], offenePulls: [pull(21, 'claude/b', ['aenderungen'], 14)] });
  const m = (id, mehr) => ({ link: 'https://claude.ai/code/session_' + id, zustand: 'arbeitet', puls: vor(1), zweig: null, ...mehr });
  const liste = D.agentenListe([m('A'), m('B', { zweig: 'claude/b', zustand: 'wartet' }), m('C', { puls: vor(20) }), m('D', { puls: vor(25 * 60) })], github, JETZT);
  assert.deepEqual(liste.map(a => [a.link.slice(-1), a.zustand, a.rolle, a.aufgabe]), [['A', 'arbeitet', 'umsetzung', 11], ['C', 'still', null, null], ['B', 'wartet', null, 14]]);
});

test('Ein Lauf ohne eigene Meldung erscheint trotzdem, ein beendeter nicht', () => {
  const github = werte({ issues: [statusIssue('claude', 'leitung', { zustand: 'frei' }), statusIssue('chatgpt', 'leitung', { lauf: 'lauf-1' }), statusIssue('claude', 'umsetzung', { puls: vor(50) })] });
  assert.deepEqual(D.agentenListe([], github, JETZT).map(a => [a.ki, a.rolle, a.zustand, a.link]), [['chatgpt', 'leitung', 'arbeitet', null], ['claude', 'umsetzung', 'still', 'https://claude.ai/code/session_A']]);
});

test('Fällt GitHub aus, bleibt der letzte Stand samt seiner Zeit stehen', async t => {
  const ordner = ordnerNeu(t), datei = path.join(ordner, 'stand.json');
  await D.schreibeStand(ordner, JETZT, 0, async () => werte({ issues: [issue(13, ['bereit'])] }));
  await D.schreibeStand(ordner, JETZT + 600000, 0, async () => { throw new Error('kein Netz'); });
  const github = lies(path.join(ordner, 'github.json'));
  assert.equal(lies(datei).fehler, 'kein Netz');
  assert.equal(github.stand, new Date(JETZT).toISOString());
  assert.equal(github.aufgaben.length, 1);
});

test('GitHub wird innerhalb der Frist nicht erneut gefragt', async t => {
  const ordner = ordnerNeu(t);
  let rufe = 0;
  const hole = async jetzt => { rufe++; return werte({ jetzt }); };
  await D.schreibeStand(ordner, JETZT, 60000, hole);
  await D.schreibeStand(ordner, JETZT + 30000, 60000, hole);
  assert.equal(rufe, 1);
  await D.schreibeStand(ordner, JETZT + 60000, 60000, hole);
  assert.equal(rufe, 2);
});

test('Ein Befehl meldet Arbeit, der Puls der Wache behält Tätigkeit und Beginn, lauf ende meldet Warten', t => {
  const ordner = ordnerNeu(t), datei = path.join(ordner, 'agenten', 'session_X1.json');
  D.meldeAgent(ordner, 'session_X1', 'pr urteil', JETZT);
  D.meldeAgent(ordner, 'session_X1', null, JETZT + 60000);
  const a = lies(datei), zeit = ms => new Date(JETZT + ms).toISOString();
  assert.deepEqual([a.zustand, a.tut, a.beginn, a.befehlAm, a.puls], ['arbeitet', 'prüft Pull Requests', zeit(0), zeit(0), zeit(60000)]);
  assert.deepEqual([60, 119, 121].map(m => D.wacht({ ...a, imLauf: true }, JETZT + m * 60000)), [true, true, false], 'ohne neuen Befehl endet die Wache');
  assert.deepEqual([9, 11].map(m => D.wacht({ ...a, imLauf: false }, JETZT + m * 60000)), [true, false], 'im Gespräch ohne Lauf viel früher');
  D.meldeAgent(ordner, 'session_X1', 'lauf ende', JETZT + 120000);
  assert.deepEqual([lies(datei).zustand, lies(datei).tut], ['wartet', null]);
  assert.equal(D.wacht(lies(datei), JETZT + 120000), false);
  assert.equal(D.wacht(null, JETZT), false);
});

test('Die Meldung stört nie: ohne Projektordner Exit 0 ohne Ausgabe', t => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '../../tools/dashboard.js'), '--melde', 'lagebild'], { encoding: 'utf8', env: { ...process.env, JETTENBURG_DASHBOARD: path.join(ordnerNeu(t), 'fehlt', 'dashboard') } });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
});

test('Zwei offene PRs am selben Paket erscheinen beide', () => {
  const github = werte({ issues: [issue(14, ['in-arbeit'])], offenePulls: [pull(21, 'claude/b', ['review:claude'], 14), pull(22, 'claude/c', [], 14)] });
  assert.deepEqual(github.aufgaben.map(a => [a.nr, a.pr.nr]), [[14, 21], [22, 22]]);
});

test('Mehrere Umsetzer: Der jüngste eigene Anspruch am Paket verbindet Agent und Aufgabe', () => {
  const anspruch = (lauf, puls, login = konfig.eigentuemer) => ({ user: { login }, body: L.schreibeStatus({ ki: 'claude', rolle: 'umsetzung', zustand: 'aktiv', lauf: 'https://claude.ai/code/session_' + lauf, seit: vor(40), puls: vor(puls), paket: null, zweig: 'claude/' + lauf, notiz: '' }, konfig) });
  assert.equal(D.anspruchAus([{ user: wer, body: 'Text' }]), null);
  const ansprueche = { 14: D.anspruchAus([anspruch('Alt', 30), anspruch('B', 2), anspruch('Fremd', 1, 'jemand')]), 15: D.anspruchAus([anspruch('C', 3)]) };
  const github = werte({ issues: [issue(14, ['in-arbeit']), issue(15, ['in-arbeit']), statusIssue('claude', 'umsetzung', { lauf: 'https://claude.ai/code/session_B', paket: 99 })], ansprueche });
  assert.deepEqual(D.agentenListe([], github, JETZT).map(a => [a.link.slice(-1), a.aufgabe]), [['B', 14], ['C', 15]]);
});

test('Überlappende Schreiber: Ein älterer Abruf und ein später Fehlschlag überschreiben keinen jüngeren Stand', async t => {
  for (const spaet of [() => werte({ main: 'rot' }), () => { throw new Error('Zeitlimit'); }]) {
    const ordner = ordnerNeu(t);
    let weiter;
    const langsam = D.schreibeStand(ordner, JETZT, 0, async () => { await new Promise(r => { weiter = r; }); return spaet(); });
    await D.schreibeStand(ordner, JETZT + 1000, 0, async () => werte({ jetzt: JETZT + 1000, main: 'gruen' }));
    weiter();
    await langsam;
    assert.deepEqual([lies(path.join(ordner, 'github.json')).main, lies(path.join(ordner, 'stand.json')).fehler], ['gruen', null]);
  }
});

test('Gleichzeitige Sitzungen und ein Ausfall lösen nur einen Abruf je Frist aus', async t => {
  const ordner = ordnerNeu(t);
  let rufe = 0;
  const kaputt = async () => { rufe++; throw new Error('Limit'); };
  await Promise.all([1, 2, 3].map(n => D.schreibeStand(ordner, JETZT + n, 60000, kaputt)));
  assert.equal(rufe, 1);
  await D.schreibeStand(ordner, JETZT + 20000, 60000, kaputt);
  assert.equal(rufe, 1);
  assert.equal(lies(path.join(ordner, 'stand.json')).fehler, 'Limit');
});

test('Fertige Sitzungen verschwinden, wartende bleiben bei ihrer offenen Aufgabe', () => {
  const github = werte({ issues: [issue(14, ['in-arbeit'])], offenePulls: [pull(21, 'claude/b', ['review:claude'], 14)] });
  const m = (id, minuten, zweig) => ({ link: 'https://claude.ai/code/session_' + id, zustand: 'wartet', puls: vor(minuten), zweig });
  assert.deepEqual(D.agentenListe([m('A', 200, 'claude/fertig'), m('B', 200, 'claude/b'), m('C', 300, 'claude/b'), m('D', 10, null)], github, JETZT).map(a => a.link.slice(-1)), ['D', 'B']);
});

test('Zwei Pakete nacheinander in einer Sitzung: der jüngste laufende Anspruch gilt', () => {
  const s = mehr => ({ ki: 'claude', rolle: 'umsetzung', zustand: 'aktiv', lauf: 'https://claude.ai/code/session_A', seit: vor(200), puls: vor(1), paket: null, zweig: null, ...mehr });
  const aufgabe = teil => D.agentenListe([], werte(teil), JETZT).map(a => a.aufgabe);
  assert.deepEqual(aufgabe({ ansprueche: { 14: s({ puls: vor(100) }), 15: s() } }), [15]);
  assert.deepEqual(aufgabe({ ansprueche: { 14: s({ zustand: 'frei' }) }, issues: [statusIssue('claude', 'umsetzung', { paket: 15 })] }), [15]);
});

test('Wer selbst nicht fragt, fasst den Stand von GitHub nie an und leert bei einem Lesefehler nichts', async t => {
  const ordner = ordnerNeu(t), datei = n => path.join(ordner, n + '.json');
  await D.schreibeStand(ordner, JETZT, 0, async () => werte({ issues: [statusIssue('claude', 'umsetzung')] }));
  const vorher = [fs.statSync(datei('github')).mtimeMs, fs.readFileSync(datei('stand'), 'utf8')];
  fs.writeFileSync(path.join(ordner, 'versuch.json'), JSON.stringify({ am: new Date(JETZT).toISOString(), fehler: 'x' }));
  await D.schreibeStand(ordner, JETZT + 1000, 60000, async () => assert.fail('kein Abruf erwartet'));
  assert.equal(fs.statSync(datei('github')).mtimeMs, vorher[0]);
  const stand = fs.readFileSync(datei('stand'), 'utf8');
  fs.writeFileSync(datei('github'), '');
  await D.schreibeStand(ordner, JETZT + 2000, 60000, async () => assert.fail('kein Abruf erwartet'));
  assert.equal(fs.readFileSync(datei('stand'), 'utf8'), stand);
});

test('Ein fertiger Agent kommt nicht über seine vergessene Sperre als „arbeitet“ zurück', () => {
  const github = werte({ issues: [statusIssue('claude', 'leitung', { paket: null, puls: vor(35) })] });
  const m = minuten => [{ link: 'https://claude.ai/code/session_A', zustand: 'wartet', puls: vor(minuten), zweig: null }];
  assert.deepEqual(D.agentenListe(m(35), github, JETZT), []);
  assert.equal(D.agentenListe(m(10), github, JETZT)[0].wegAb, new Date(JETZT + 20 * 60000).toISOString());
});

test('Wer auf die Prüfung wartet, meldet Warten, auch nach einem Bericht', () => {
  assert.deepEqual([D.ruht('notiz', { zustand: 'wartet' }), D.ruht(null, { zustand: 'wartet' }), D.ruht('lauf ende', null) && D.ruht('pr anmelden', null), D.ruht('lauf puls', { zustand: 'aktiv' }), D.ruht('lagebild', null)], [true, true, true, false, false]);
  const wartend = { ki: 'claude', rolle: 'umsetzung', zustand: 'wartet', lauf: 'https://claude.ai/code/session_W', seit: vor(90), puls: vor(20), paket: 14, zweig: 'claude/b', notiz: '' };
  const github = werte({ issues: [issue(14, ['in-arbeit'])], ansprueche: { 14: wartend } });
  assert.deepEqual(D.agentenListe([], github, JETZT).map(a => [a.zustand, a.aufgabe]), [['wartet', 14]]);
});

test('Mehrere Prüfer: Jeder erscheint mit seinem Pull Request, neben dem wartenden Umsetzer', () => {
  const anspruch = (rolle, lauf, paket, zustand = 'aktiv') => ({ user: wer, body: L.schreibeStatus({ ki: 'claude', rolle, zustand, lauf: 'https://claude.ai/code/session_' + lauf, seit: vor(40), puls: vor(2), paket, zweig: null, notiz: '' }, konfig, true) });
  const amPull = [anspruch('umsetzung', 'U', 21), anspruch('leitung', 'P', 21)];
  assert.deepEqual([D.anspruchAus(amPull).lauf.slice(-1), D.anspruchAus(amPull, 'leitung').lauf.slice(-1)], ['U', 'P']);
  const github = werte({
    issues: [issue(14, ['in-arbeit']), issue(15, ['in-arbeit'])], offenePulls: [pull(21, 'claude/b', ['review:claude'], 14), pull(22, 'claude/c', ['review:claude'], 15)],
    pruefungen: { 21: { pruefer: D.anspruchAus(amPull, 'leitung') }, 22: { pruefer: D.anspruchAus([anspruch('leitung', 'Q', 22)], 'leitung'), umsetzer: D.anspruchAus([anspruch('umsetzung', 'V', 22)]) }, 23: { umsetzer: null, pruefer: null } }
  });
  assert.deepEqual(D.agentenListe([], github, JETZT).map(a => [a.link.slice(-1), a.rolle, a.aufgabe]), [['P', 'leitung', 14], ['V', 'umsetzung', 15], ['Q', 'leitung', 15]]);
  const m = (id, mehr) => ({ link: 'https://claude.ai/code/session_' + id, puls: vor(1), zweig: null, imLauf: true, ...mehr });
  const liste = D.agentenListe([m('R', { rolle: 'leitung', zustand: 'arbeitet', vorgang: 21 }), m('U', { rolle: 'umsetzung', zustand: 'wartet', vorgang: 14, puls: vor(90) }), m('F', { rolle: 'leitung', zustand: 'wartet', vorgang: 22, puls: vor(40) })], werte({ issues: [issue(14, ['in-arbeit']), issue(15, ['in-arbeit'])], offenePulls: [pull(21, 'claude/b', ['review:claude'], 14), pull(22, 'claude/c', ['review:claude'], 15)] }), JETZT);
  assert.deepEqual(liste.map(a => [a.link.slice(-1), a.aufgabe, a.wegAb]), [['R', 14, null], ['U', 14, null]], 'der Prüfer verdrängt den Umsetzer nicht, ein fertiger Prüfer geht');
});

test('Der eigene Vorgang der Sitzung gilt vor dem Stand von GitHub', () => {
  const github = werte({ issues: [issue(14, ['in-arbeit']), issue(15, ['in-arbeit']), statusIssue('claude', 'umsetzung', { paket: 14 })] });
  const aufgabe = mehr => D.agentenListe([{ link: 'https://claude.ai/code/session_A', zustand: 'arbeitet', puls: vor(1), zweig: null, imLauf: true, rolle: 'umsetzung', ...mehr }], github, JETZT)[0].aufgabe;
  assert.deepEqual([aufgabe({}), aufgabe({ vorgang: 15 }), aufgabe({ vorgang: null }), aufgabe({ vorgang: konfig.rollen.umsetzung.statusIssues.claude }), aufgabe({ vorgang: null, imLauf: false })], [14, 15, null, null, 14], 'ohne Marke, etwa in einem zweiten Klon, gilt GitHub');
});

test('Die Tätigkeit nennt, was der Lauf tut, nicht nur seinen Start', () => {
  const pruefer = { rolle: 'leitung', pruefung: 21 }, umsetzer = { rolle: 'umsetzung', vorgang: 14 };
  assert.deepEqual([D.taetigkeit('lauf start', pruefer), D.taetigkeit('lauf start', umsetzer), D.taetigkeit('lagebild', { rolle: 'leitung' }), D.taetigkeit('lauf start', { rolle: 'umsetzung', vorgang: konfig.rollen.umsetzung.statusIssues.claude })], ['prüft einen Pull Request', 'setzt um', 'plant', 'repariert main']);
  assert.deepEqual([D.taetigkeit('lagebild', null), D.taetigkeit('lauf puls', umsetzer, null), D.taetigkeit('pr mergen', pruefer), D.taetigkeit(null, umsetzer, 'schreibt einen Bericht')], ['liest das Lagebild', 'setzt um', 'mergt Pull Requests', 'schreibt einen Bericht']);
});

test('Die Meldung übernimmt den Vorgang aus der Marke, auch nach einem Rollenwechsel', t => {
  const ordner = ordnerNeu(t), datei = path.join(ordner, 'agenten', 'session_A.json');
  const melde = (befehl, marke) => { D.meldeAgent(ordner, 'session_A', befehl, JETZT, marke); return lies(datei); };
  const kurz = m => [m.rolle, m.vorgang, m.tut, m.imLauf];
  assert.deepEqual(kurz(melde('lauf start', { rolle: 'leitung', pruefung: 21 })), ['leitung', 21, 'prüft einen Pull Request', true]);
  const github = werte({ issues: [issue(14, ['in-arbeit'])], offenePulls: [pull(21, 'claude/b', ['review:claude'], null)], pruefungen: { 21: { pruefer: { ki: 'claude', rolle: 'leitung', zustand: 'aktiv', lauf: 'https://claude.ai/code/session_A', seit: vor(9), puls: vor(1), paket: 21, zweig: null } } } });
  const danach = melde('lauf start', { rolle: 'umsetzung', vorgang: 14 });
  assert.deepEqual(kurz(danach), ['umsetzung', 14, 'setzt um', true]);
  assert.deepEqual(D.agentenListe([danach], github, JETZT).map(a => [a.rolle, a.aufgabe]), [['umsetzung', 14]]);
  assert.deepEqual(kurz(melde('lauf ende', null)), ['umsetzung', null, null, false]);
});
