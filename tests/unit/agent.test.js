'use strict';
// tools/agent.js gegen ein nachgestelltes GitHub (github-attrappe.js): Lauf-Sperre, Pause, Merge-Regeln, Logbuch, neue Pakete.
// Das Werkzeug läuft als Kindprozess, denn es ruft process.exit. Jeder Test arbeitet mit einer Kopie von tools/ in einem
// frischen git-Verzeichnis: Die Lauf-Marke landet nie im .git dieses Klons, zwei gleichzeitige Läufe haben zwei Marken.
// Kein Test erreicht das echte GitHub: starte() setzt JETTENBURG_API immer und entfernt alle Zugangsdaten aus der Umgebung.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { starteAttrappe, signiert } = require('./github-attrappe.js');
const konfig = require('../../tools/agent.config.json');

const QUELLE = path.resolve(__dirname, '../../tools');
const { LEER } = require('./git-umgebung.js');
const GEHEIM = ['CLAUDE_CODE_REMOTE_SESSION_ID', 'GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GH_HOST', 'JETTENBURG_KI', 'JETTENBURG_LAUF', 'JETTENBURG_ROLLE',
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy'];

function baueKopie(aufraeumen = () => {}, scheitern = false) {
  const wurzel = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-agent-'));
  aufraeumen(wurzel); // vor git init gemeldet: scheitert der Aufbau, löscht der Aufrufer den Ordner trotzdem
  fs.mkdirSync(path.join(wurzel, 'tools'));
  for (const datei of ['agent.js', 'agent-logik.js', 'agent-git.js', 'agent.config.json']) fs.copyFileSync(path.join(QUELLE, datei), path.join(wurzel, 'tools', datei));
  const r = spawnSync('git', ['init', '--quiet', '-b', 'main', wurzel], { encoding: 'utf8', env: { ...process.env, ...LEER, ...(scheitern ? { PATH: '' } : {}) } });
  assert.equal(r.status, 0, 'git init: ' + (r.stderr || r.error));
  return { wurzel, marke: path.join(wurzel, '.git', 'jettenburg-lauf.json') };
}

// Die einzige Stelle, die das Werkzeug startet. JETTENBURG_API ist immer gesetzt, Zugangsdaten und Proxys sind es nie.
function starte(kopie, args, { api, ki = 'claude', lauf = 'lauf-a', rolle = 'leitung', env: zusatz = {} }) {
  assert.ok(api, 'JETTENBURG_API muss immer gesetzt sein: kein Test darf das echte GitHub erreichen');
  const env = { ...process.env, ...LEER };
  for (const name of GEHEIM) delete env[name];
  Object.assign(env, zusatz, { JETTENBURG_API: api, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' });
  if (ki) env.JETTENBURG_KI = ki;
  if (lauf) env.JETTENBURG_LAUF = lauf;
  if (rolle) env.JETTENBURG_ROLLE = rolle;
  const kind = spawn(process.execPath, [path.join(kopie.wurzel, 'tools', 'agent.js'), ...(Array.isArray(args) ? args : args.split(' '))], { cwd: kopie.wurzel, env, timeout: 60000 });
  return new Promise(fertig => {
    let stdout = '', stderr = '';
    kind.stdout.on('data', t => stdout += t);
    kind.stderr.on('data', t => stderr += t);
    kind.on('close', (status, signal) => fertig({ status: status ?? signal, stdout, stderr }));
  });
}

// Eine Attrappe, eine Kopie je Bedarf. Am Ende darf die Attrappe keinen unbekannten Endpunkt gesehen haben (Kriterium h).
async function mitWelt(pruefe, { baue = melde => baueKopie(melde) } = {}) {
  const a = await starteAttrappe(), ordner = [];
  try {
    const welt = { a, kopie: () => { return baue(w => ordner.push(w), a); } };
    welt.standard = welt.kopie();
    welt.agent = (args, opt = {}) => starte(opt.kopie || welt.standard, args, { api: a.url, ...opt });
    await pruefe(welt);
    assert.deepEqual(a.unbekannt, [], 'Das Werkzeug rief Endpunkte auf, die die Attrappe nicht kennt');
    assert.deepEqual(a.defekt, [], 'Die Attrappe ist an einer Anfrage gescheitert');
  } finally {
    await a.schliesse();
    for (const w of ordner) fs.rmSync(w, { recursive: true, force: true });
  }
}
// Dieselbe Welt aus Sicht von ChatGPT. Für dessen eigene PRs gelten 6 Stunden und die Abwesenheits-Regel (E-012), denn es steht nicht in eigenpruefung.
const mitChatgpt = pruefe => mitWelt(w => pruefe({ ...w, agent: (args, opt = {}) => w.agent(args, { ki: 'chatgpt', ...opt }) }));
function erwarte(r, status, muster) {
  const ausgabe = r.stdout + r.stderr;
  assert.equal(r.status, status, 'Exit ' + r.status + ' statt ' + status + '\n' + ausgabe);
  if (muster) assert.match(ausgabe, muster);
}
const vorMinuten = m => new Date(Date.now() - m * 60000).toISOString();
const schreibeMarke = (kopie, felder) => fs.writeFileSync(kopie.marke, JSON.stringify({ ki: 'claude', lauf: 'lauf-a', sitzung: 'lauf-a', puls: vorMinuten(20), ...felder }));
const liesMarke = kopie => JSON.parse(fs.readFileSync(kopie.marke, 'utf8'));
const schreibend = a => a.anfragen.filter(r => r.methode !== 'GET');

// ---------- Lauf-Sperre ----------
test('lauf start: zwei gleichzeitige Läufe derselben KI, genau einer bekommt die Sperre', () => mitWelt(async ({ a, kopie, agent }) => {
  const [erst, zweit] = await Promise.all([agent('lauf start', { kopie: kopie(), lauf: 'lauf-a' }), agent('lauf start', { kopie: kopie(), lauf: 'lauf-b' })]);
  assert.deepEqual([erst.status, zweit.status].sort(), [0, 3], erst.stdout + erst.stderr + zweit.stdout + zweit.stderr);
  const [sieger, verlierer] = erst.status === 0 ? [erst, zweit] : [zweit, erst];
  assert.match(sieger.stdout, /Sperre genommen: Claude/);
  assert.match(verlierer.stderr, /gleichzeitig gestarteter Leitungs-Lauf|Ein anderer Leitungs-Lauf von Claude ist aktiv/);
  assert.equal(a.sperre('claude').lauf, erst.status === 0 ? 'lauf-a' : 'lauf-b', 'in der Sperre steht der Sieger');
  assert.equal(a.sperre('claude').zustand, 'aktiv');
  assert.equal(a.sperre('chatgpt').zustand, 'frei', 'die Sperre der anderen KI bleibt unberührt');
}));

test('lauf start: Sperre ohne Puls seit mehr als 45 Minuten gilt als verwaist und wird übernommen', () => mitWelt(async ({ a, kopie, agent }) => {
  a.setzeSperre('claude', { lauf: 'lauf-alt', vorMinuten: 46, paket: 7, notiz: 'halbfertig' });
  const k = kopie(), r = await agent('lauf start', { kopie: k, lauf: 'lauf-neu' });
  erwarte(r, 0, /ACHTUNG: Der vorige Lauf brach ohne Abmeldung ab \(Paket #7.*Notiz: halbfertig\)/);
  assert.equal(a.sperre('claude').lauf, 'lauf-neu');
  assert.equal(liesMarke(k).lauf, 'lauf-neu', 'der Lauf merkt sich seine Sperre');
}));

test('lauf start: frische Sperre eines anderen Laufs (44 Minuten) gibt Exit 3 und ändert nichts', () => mitWelt(async ({ a, kopie, agent }) => {
  a.setzeSperre('claude', { lauf: 'lauf-alt', vorMinuten: 44 });
  const k = kopie(), r = await agent('lauf start', { kopie: k, lauf: 'lauf-neu' });
  erwarte(r, 3, /Ein anderer Leitungs-Lauf von Claude ist aktiv \(lauf-alt/);
  assert.equal(a.sperre('claude').lauf, 'lauf-alt');
  assert.deepEqual(schreibend(a), [], 'nichts geschrieben');
  assert.equal(fs.existsSync(k.marke), false, 'keine Marke');
}));

test('Pause: offenes Issue mit Label pause stoppt Start, Puls und Merge', () => mitWelt(async ({ a, kopie, agent }) => {
  const pause = a.setzePause();
  const pr = a.neuerPr({ ki: 'chatgpt' });
  a.urteil(pr.nummer);
  erwarte(await agent('lauf start'), 4, new RegExp('PAUSE: Issue #' + pause + ' trägt das Label pause'));
  assert.equal(a.sperre('claude').zustand, 'frei');
  erwarte(await agent('lauf puls'), 4, /PAUSE/);
  erwarte(await agent(['pr', 'mergen', pr.nummer]), 4, /PAUSE: Es wird nichts gemergt/);
  assert.deepEqual(a.merges, []);
  // Aus dem Hook (--auto) gilt dasselbe als Warnung mit Exit 2, sobald der letzte Puls zehn Minuten zurückliegt.
  const k = kopie();
  schreibeMarke(k);
  erwarte(await agent('lauf puls --auto', { kopie: k }), 2, /PAUSE: Issue/);
  assert.deepEqual(schreibend(a), [], 'keine Schreibzugriffe unter Pause');
}));

test('lauf puls --auto: verlorene Sperre wird gemeldet, Exit 2, höchstens alle zehn Minuten', () => mitWelt(async ({ a, kopie, agent }) => {
  const k = kopie();
  a.setzeSperre('claude', { lauf: 'lauf-b', vorMinuten: 3 });
  schreibeMarke(k);
  const r = await agent('lauf puls --auto', { kopie: k });
  erwarte(r, 2, /Sperre verloren: Lauf lauf-b hat übernommen\. Arbeit sichern/);
  assert.ok(liesMarke(k).gewarnt, 'die Warnung ist in der Marke vermerkt');
  assert.equal(a.sperre('claude').lauf, 'lauf-b', 'die fremde Sperre bleibt unangetastet');
  erwarte(await agent('lauf puls --auto', { kopie: k }), 0);

  // Auch eine freigegebene Sperre ist für diesen Lauf verloren.
  a.setzeSperre('claude', { zustand: 'frei' });
  schreibeMarke(k);
  erwarte(await agent('lauf puls --auto', { kopie: k }), 2, /Sperre verloren: kein aktiver Lauf eingetragen/);
}));

test('lauf puls --auto: bei gehaltener Sperre schreibt der Puls, ein frischer Puls bleibt stumm', () => mitWelt(async ({ a, kopie, agent }) => {
  const k = kopie();
  a.setzeSperre('claude', { lauf: 'lauf-a', vorMinuten: 20 });
  schreibeMarke(k);
  const r = await agent('lauf puls --auto', { kopie: k });
  erwarte(r, 0);
  assert.equal(r.stdout + r.stderr, '');
  assert.ok(Date.now() - Date.parse(a.sperre('claude').puls) < 60000, 'Puls in der Sperre erneuert');
  assert.ok(Date.now() - Date.parse(liesMarke(k).puls) < 60000, 'Puls in der Marke erneuert');
  const vorher = schreibend(a).length;
  erwarte(await agent('lauf puls --auto', { kopie: k }), 0);
  assert.equal(schreibend(a).length, vorher, 'binnen zehn Minuten kein zweiter Schreibzugriff');
}));

test('lauf puls: schreibt Paket und Notiz, bei verlorener Sperre Exit 3', () => mitWelt(async ({ a, agent }) => {
  a.setzeSperre('claude', { lauf: 'lauf-a', vorMinuten: 5 });
  erwarte(await agent(['lauf', 'puls', '--paket', '7', '--notiz', 'Halbzeit']), 0, /Puls geschrieben/);
  assert.equal(a.sperre('claude').paket, 7);
  assert.equal(a.sperre('claude').notiz, 'Halbzeit');
  a.setzeSperre('claude', { lauf: 'lauf-b', vorMinuten: 1 });
  erwarte(await agent('lauf puls'), 3, /Sperre verloren: Lauf lauf-b hat übernommen/);
}));

// ---------- Merge ----------
test('pr mergen, PR der anderen KI: nur mit Freigabe für den aktuellen Stand', () => mitWelt(async ({ a, agent }) => {
  const frage = nummer => agent(['pr', 'mergen', nummer]);
  const nein = [
    ['ohne Freigabe', {}, null, /Deine Freigabe fehlt/],
    ['mit Entwurf', { entwurf: true }, 'frei', /Entwurf/],
    ['mit rotem CI', { ci: 'rot' }, 'frei', /CI ist rot/],
    ['mit laufendem CI', { ci: 'laeuft' }, 'frei', /CI ist laeuft/],
    ['mit übersprungenem CI (Zweig .../log-...)', { ci: 'uebersprungen' }, 'frei', /CI ist keine/],
    ['ohne jede Prüfung', { ci: null }, 'frei', /CI ist keine/],
    ['mit verlangten Änderungen', { labels: ['ki:chatgpt', 'review:claude', 'aenderungen'] }, 'frei', /Änderungen/],
    ['von fremdem Konto', { login: 'fremder' }, 'frei', /nicht aus diesem Repo/],
    ['aus fremdem Repo', { fremdRepo: true }, 'frei', /nicht aus diesem Repo/]
  ];
  for (const [name, optionen, freigabe, muster] of nein) {
    const pr = a.neuerPr({ ki: 'chatgpt', ...optionen });
    if (freigabe) a.urteil(pr.nummer);
    erwarte(await frage(pr.nummer), 1, muster);
    assert.equal(a.issues.get(pr.nummer).state, 'open', name);
  }
  // Wartet der Eigentümer auf Antwort, bleibt auch ein freigegebener PR liegen.
  const wartet = a.neuerPr({ ki: 'chatgpt' });
  a.urteil(wartet.nummer);
  a.kommentar(wartet.nummer, konfig.eigentuemer, 'Bitte erst die Tür öffnen.');
  erwarte(await frage(wartet.nummer), 1, /Der Eigentümer hat in diesem PR geschrieben/);
  // Eine Freigabe der falschen KI zählt nicht.
  const falsch = a.neuerPr({ ki: 'chatgpt' });
  a.urteil(falsch.nummer, { ki: 'chatgpt' });
  erwarte(await frage(falsch.nummer), 1, /Deine Freigabe fehlt/);
  assert.deepEqual(a.merges, []);
}));

test('pr mergen: Freigabe über pr urteil gilt für den geprüften Commit, ein neuer Commit entwertet sie', () => mitWelt(async ({ a, agent }) => {
  const pr = a.neuerPr({ ki: 'chatgpt', zweig: 'chatgpt/tuer' });
  erwarte(await agent(['pr', 'urteil', pr.nummer, '--freigabe', '--stand', 'deadbeef', '--text', 'x']), 1, /--stand fehlt|geprüft wurde/);
  erwarte(await agent(['pr', 'urteil', pr.nummer, '--freigabe', '--stand', pr.sha, '--text', 'Sieht gut aus']), 0, /Urteil an PR #\d+ festgehalten/);
  const neu = a.neuerCommit(pr.nummer);
  erwarte(await agent(['pr', 'mergen', pr.nummer]), 1, /Freigabe gilt für einen älteren Stand/);
  assert.deepEqual(a.merges, []);

  erwarte(await agent(['pr', 'urteil', pr.nummer, '--freigabe', '--stand', neu.slice(0, 10), '--text', 'Neuer Stand geprüft']), 0);
  const r = await agent(['pr', 'mergen', pr.nummer]);
  erwarte(r, 0, /gemergt\. Freigabe für den aktuellen Stand liegt vor/);
  assert.deepEqual(a.merges, [{ nummer: pr.nummer, sha: neu, methode: 'squash', titel: undefined }]);
  assert.equal(a.issues.get(pr.nummer).state, 'closed');
  assert.ok(!a.labels(pr.nummer).includes('nachpruefung'), 'mit Review gemergt, keine Nachprüfung');
  assert.ok(!a.labels(pr.nummer).includes('review:claude'), 'Review-Label abgenommen');
  assert.equal(a.refs.has('chatgpt/tuer'), false, 'Zweig gelöscht');
}));

test('pr mergen: Änderungswünsche per pr urteil sperren den PR bis zur neuen Anmeldung', () => mitWelt(async ({ a, agent }) => {
  const pr = a.neuerPr({ ki: 'chatgpt' });
  erwarte(await agent(['pr', 'urteil', pr.nummer, '--aenderungen', '--text', 'Bitte nachbessern']), 0);
  assert.ok(a.labels(pr.nummer).includes('aenderungen'));
  assert.ok(!a.labels(pr.nummer).includes('review:claude'));
  a.urteil(pr.nummer);
  erwarte(await agent(['pr', 'mergen', pr.nummer]), 1, /verlangt Änderungen/);
}));

test('pr mergen: ein PR, der nur Markdown ändert, gilt wie jeder andere (das CI-Gate bleibt der Job Tests)', () => mitWelt(async ({ a, agent }) => {
  // ci.yml lässt bei reinen Markdown-PRs nur die Browser-Tests entfallen. Der Job Tests läuft und wird grün, das Werkzeug verlangt ihn wie immer.
  a.letzterBeitrag('claude', 0.5); // Claude ist da: keine Abwesenheits-Regel (E-012)
  const gut = a.neuerPr({ ki: 'chatgpt', dateien: ['README.md', 'docs/NEU.md'] });
  erwarte(await agent(['pr', 'mergen', gut.nummer]), 1, /Deine Freigabe fehlt/);
  a.urteil(gut.nummer);
  erwarte(await agent(['pr', 'mergen', gut.nummer]), 0, /gemergt/);
  // Ohne grünen Job Tests ist auch ein Markdown-PR nicht mergebar.
  const ohne = a.neuerPr({ ki: 'chatgpt', dateien: ['README.md'], ci: 'uebersprungen' });
  a.urteil(ohne.nummer);
  erwarte(await agent(['pr', 'mergen', ohne.nummer]), 1, /CI ist keine/);
  // Markdown in den Regelpfaden ist trotzdem risiko:hoch: Die andere KI darf ihn nach Freigabe mergen, das Label setzt das Werkzeug.
  const regel = a.neuerPr({ ki: 'chatgpt', dateien: ['docs/ZUSAMMENARBEIT.md'] });
  a.urteil(regel.nummer);
  erwarte(await agent(['pr', 'mergen', regel.nummer]), 0, /gemergt/);
  assert.ok(a.labels(regel.nummer).includes('risiko:hoch'));
  // Eigener Markdown-PR: keine Sonderbehandlung bei der Wartezeit oder Gegenlesung.
  const eigen = a.neuerPr({ ki: 'chatgpt', dateien: ['README.md'] }), alsChatgpt = { ki: 'chatgpt' };
  erwarte(await agent(['pr', 'mergen', eigen.nummer, '--selbst'], alsChatgpt), 1, /Gegenlesung/);
  a.gegenlesung(eigen.nummer);
  erwarte(await agent(['pr', 'mergen', eigen.nummer, '--selbst'], alsChatgpt), 0, /Wartezeit abgelaufen, Gegenlesung liegt vor/);
}));

test('pr mergen, eigener PR von ChatGPT: Anmeldung, Wartezeit von 6 Stunden und Gegenlesung für den aktuellen Stand', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', 0.5); // Claude ist da: keine Abwesenheits-Regel (E-012)
  const pr = a.neuerPr({ ki: 'chatgpt', zweig: 'chatgpt/huehner', labels: ['ki:chatgpt'] });
  const mergen = (...flags) => agent(['pr', 'mergen', pr.nummer, ...flags]);
  erwarte(await mergen(), 1, /Eigener PR\. Erst nach abgelaufener Wartezeit/);
  erwarte(await mergen('--selbst'), 1, /nicht zum Review angemeldet/);

  erwarte(await agent(['pr', 'anmelden', pr.nummer], { rolle: 'umsetzung' }), 0, /angemeldet\. Review liegt bei Claude/);
  assert.ok(a.labels(pr.nummer).includes('review:claude'));
  assert.ok(!a.labels(pr.nummer).includes('risiko:hoch'));
  erwarte(await mergen('--selbst'), 1, /Die Wartezeit läuft noch/);
  a.datiereZurueck(pr.nummer, 5.5);
  erwarte(await mergen('--selbst'), 1, /Die Wartezeit läuft noch/);

  a.datiereZurueck(pr.nummer, 6.5);
  erwarte(await mergen('--selbst'), 1, /fehlt die unabhängige Gegenlesung/);
  // Eine Gegenlesung gilt nur für den Stand, den sie gelesen hat.
  erwarte(await agent(['pr', 'gegenlesung', pr.nummer, '--stand', pr.sha, '--text', 'Ohne Befund'], { rolle: 'umsetzung' }), 0, /Gegenlesung an PR #\d+ festgehalten/);
  const neu = a.neuerCommit(pr.nummer);
  a.datiereZurueck(pr.nummer, 6.5);
  erwarte(await mergen('--selbst'), 1, /fehlt die unabhängige Gegenlesung/);

  erwarte(await agent(['pr', 'gegenlesung', pr.nummer, '--stand', neu, '--text', 'Ohne Befund'], { rolle: 'umsetzung' }), 0);
  erwarte(await mergen('--selbst'), 0, /Wartezeit abgelaufen, Gegenlesung liegt vor/);
  assert.equal(a.merges.length, 1);
  assert.equal(a.merges[0].sha, neu);
  assert.ok(a.labels(pr.nummer).includes('nachpruefung'), 'ohne Review gemergt: die andere KI prüft nach');
  assert.ok(!a.labels(pr.nummer).includes('review:claude'));
  assert.equal(a.refs.has('chatgpt/huehner'), false);
}));

test('pr mergen, eigener PR von ChatGPT: risiko:hoch wird nie selbst gemergt, auch nicht im Notfall, solange von der anderen KI Beiträge kommen', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', 0.5); // Claude ist da: keine Abwesenheits-Regel (E-012)
  const hoch = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt', 'review:claude', 'risiko:hoch'] });
  a.gegenlesung(hoch.nummer);
  erwarte(await agent(['pr', 'mergen', hoch.nummer, '--selbst']), 1, /risiko:hoch: kein Selbst-Merge/);
  a.setzeMainCi('rot');
  erwarte(await agent(['pr', 'mergen', hoch.nummer, '--notfall']), 1, /risiko:hoch: kein Selbst-Merge/);

  // Ein PR, der Regeldateien berührt, bekommt das Label vom Werkzeug, auch ohne Anmeldung.
  const regeln = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt', 'review:claude'], dateien: ['tools/agent-logik.js'] });
  a.gegenlesung(regeln.nummer);
  erwarte(await agent(['pr', 'mergen', regeln.nummer, '--selbst']), 1, /risiko:hoch: kein Selbst-Merge/);
  assert.ok(a.labels(regeln.nummer).includes('risiko:hoch'));
  // Ebenso ein PR, der Tests löscht.
  const loescht = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt', 'review:claude'], dateien: [{ filename: 'tests/unit/x.test.js', status: 'removed' }] });
  a.gegenlesung(loescht.nummer);
  erwarte(await agent(['pr', 'mergen', loescht.nummer, '--selbst']), 1, /risiko:hoch/);
  assert.deepEqual(a.merges, []);

  // Der PR der anderen KI mit Freigabe darf es dagegen.
  const fremd = a.neuerPr({ ki: 'claude', labels: ['ki:claude', 'review:chatgpt', 'risiko:hoch'] });
  a.urteil(fremd.nummer);
  erwarte(await agent(['pr', 'mergen', fremd.nummer]), 0, /gemergt/);
}));

test('pr mergen, eigener PR: rotes CI blockiert auch mit Wartezeit und Gegenlesung', () => mitChatgpt(async ({ a, agent }) => {
  const pr = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt', 'review:claude'], ci: 'rot' });
  a.gegenlesung(pr.nummer);
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, /CI ist rot/);
  assert.deepEqual(a.merges, []);
}));

test('pr mergen --notfall: nur bei rotem main und mit Gegenlesung', () => mitChatgpt(async ({ a, agent }) => {
  const pr = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt'], alterStunden: 0 });
  const notfall = () => agent(['pr', 'mergen', pr.nummer, '--notfall']);
  a.setzeMainCi('rot');
  erwarte(await notfall(), 1, /fehlt die unabhängige Gegenlesung/);
  a.gegenlesung(pr.nummer);
  a.setzeMainCi('gruen');
  erwarte(await notfall(), 1, /--notfall gilt nur, solange der neueste Stand von main rot ist \(main: gruen\)/);
  a.setzeMainCi('laeuft');
  erwarte(await notfall(), 1, /Warten, bis das CI auf main fertig ist/);
  a.setzeMainCi('rot');
  erwarte(await notfall(), 0, /Notfall: main ist rot, Gegenlesung liegt vor/);
  assert.ok(a.labels(pr.nummer).includes('nachpruefung'));
}));

// ---------- Eigenprüfung (E-014): Claude mergt eigene PRs selbst ----------
// Ein PR von Claude mit Gegenlesung für den aktuellen Stand. ChatGPT hat vor zehn Minuten etwas beigetragen: Früher hielt das den Merge auf.
function prVonClaude(a, { angemeldet = 1.05, labels = ['ki:claude', 'review:claude'], gegenlesung = true, ...mehr } = {}) {
  a.letzterBeitrag('chatgpt', 1 / 6);
  const pr = a.neuerPr({ ki: 'claude', labels, alterStunden: angemeldet, ...mehr });
  if (gegenlesung) a.gegenlesung(pr.nummer);
  return pr;
}
const selbstKommentare = (a, nummer) => a.kommentare.filter(k => k.nummer === nummer && /SELBST-MERGE/.test(k.body)).map(k => k.body);

test('pr mergen, E-014: Claude mergt nach 1 Stunde selbst, auch wenn ChatGPT gerade beiträgt, ohne nachpruefung', () => mitWelt(async ({ a, agent }) => {
  const frisch = prVonClaude(a, { angemeldet: 59 / 60 });
  erwarte(await agent(['pr', 'mergen', frisch.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(59 min von 1 h, Eigenprüfung nach E-014\)/);
  assert.deepEqual(schreibend(a), [], 'eine Ablehnung schreibt nichts');
  const pr = prVonClaude(a);
  erwarte(await agent(['pr', 'mergen', pr.nummer]), 1, /Eigener PR\. Erst nach abgelaufener Wartezeit/);
  const r = await agent(['pr', 'mergen', pr.nummer, '--selbst']);
  erwarte(r, 0, /gemergt\. Eigenprüfung \(E-014\): Wartezeit von 1 h abgelaufen, Gegenlesung liegt vor/);
  assert.doesNotMatch(r.stdout, /nachpruefung|andere KI/);
  assert.deepEqual(a.merges.map(m => [m.nummer, m.sha]), [[pr.nummer, pr.sha]]);
  assert.deepEqual(a.labels(pr.nummer), ['ki:claude'], 'kein nachpruefung, Review-Label abgenommen');
  assert.equal(selbstKommentare(a, pr.nummer).length, 1);
  assert.match(selbstKommentare(a, pr.nummer)[0], new RegExp('E-014[^]*Gegenlesung für den Stand `' + pr.sha + '` liegt vor'));
  assert.doesNotMatch(selbstKommentare(a, pr.nummer)[0], /E-012|nachträglich|ChatGPT/);
}));

test('pr mergen, E-014: risiko:hoch erst nach 3 Stunden, nie mit --notfall', () => mitWelt(async ({ a, agent }) => {
  const hoch = ['ki:claude', 'review:claude', 'risiko:hoch'];
  const zwei = prVonClaude(a, { angemeldet: 2.95, labels: hoch });
  erwarte(await agent(['pr', 'mergen', zwei.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(3 h von 3 h/);
  // Ohne Label, aber mit Regeldateien: Das Werkzeug setzt risiko:hoch und verlangt die längere Wartezeit.
  const regeln = prVonClaude(a, { angemeldet: 2, dateien: ['tools/agent-logik.js'] });
  erwarte(await agent(['pr', 'mergen', regeln.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(2 h von 3 h/);
  assert.ok(a.labels(regeln.nummer).includes('risiko:hoch'));
  const pr = prVonClaude(a, { angemeldet: 3.05, labels: hoch });
  a.setzeMainCi('rot');
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--notfall']), 1, /risiko:hoch: kein Selbst-Merge mit --notfall/);
  a.letzterBeitrag('chatgpt', null);
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--notfall']), 1, /risiko:hoch: kein Selbst-Merge mit --notfall/);
  assert.deepEqual(a.merges, []);
  a.setzeMainCi('gruen');
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 0, /Wartezeit von 3 h abgelaufen/);
  assert.ok(!a.labels(pr.nummer).includes('nachpruefung'));
}));

test('pr mergen, E-014: --notfall bei rotem main ohne Wartezeit, mit Gegenlesung, ohne nachpruefung', () => mitWelt(async ({ a, agent }) => {
  const pr = prVonClaude(a, { angemeldet: 0, labels: ['ki:claude'], gegenlesung: false });
  a.setzeMainCi('rot');
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--notfall']), 1, /fehlt die unabhängige Gegenlesung/);
  a.gegenlesung(pr.nummer);
  a.setzeMainCi('gruen');
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--notfall']), 1, /--notfall gilt nur, solange/);
  a.setzeMainCi('rot');
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--notfall']), 0, /Notfall: main ist rot/);
  assert.deepEqual(a.labels(pr.nummer), ['ki:claude']);
}));

test('pr mergen, E-014: Jede übrige Bedingung verhindert den Merge weiterhin', () => mitWelt(async ({ a, agent }) => {
  const nein = [
    ['ohne Gegenlesung', { gegenlesung: false }, /fehlt die unabhängige Gegenlesung/],
    ['rotes CI', { ci: 'rot' }, /CI ist rot/], ['laufendes CI', { ci: 'laeuft' }, /CI ist laeuft/], ['ohne CI', { ci: null }, /CI ist keine/],
    ['Label aenderungen', { labels: ['ki:claude', 'review:claude', 'aenderungen'] }, /Label aenderungen/],
    ['nicht angemeldet', { labels: ['ki:claude'] }, /nicht zum Review angemeldet/],
    ['Entwurf', { entwurf: true }, /Entwurf/],
    ['fremdes Konto mit ki:claude und Zweig claude/', { login: 'fremder' }, /nicht aus diesem Repo/],
    ['Fork mit ki:claude und Zweig claude/', { fremdRepo: true }, /nicht aus diesem Repo/],
    ['Labels beider KIs', { labels: ['ki:claude', 'ki:chatgpt', 'review:claude'] }, /keine KI zugeordnet/],
    ['PR von ChatGPT mit Gegenlesung von Claude', { labels: ['ki:chatgpt', 'review:claude'] }, /Deine Freigabe fehlt/]
  ];
  for (const [wie, optionen, muster] of nein) {
    const pr = prVonClaude(a, { angemeldet: 10, ...optionen });
    erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, muster);
    assert.equal(a.issues.get(pr.nummer).state, 'open', wie);
  }
  const frage = prVonClaude(a, { angemeldet: 10 });
  a.kommentar(frage.nummer, konfig.eigentuemer, 'Bitte noch nicht.');
  erwarte(await agent(['pr', 'mergen', frage.nummer, '--selbst']), 1, /Der Eigentümer hat in diesem PR geschrieben/);
  // Ein neuer Commit braucht eine neue Gegenlesung, und die Wartezeit beginnt neu.
  const neu = prVonClaude(a, { angemeldet: 10 });
  a.neuerCommit(neu.nummer);
  erwarte(await agent(['pr', 'mergen', neu.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(0 min von 1 h/);
  a.datiereZurueck(neu.nummer, 2);
  erwarte(await agent(['pr', 'mergen', neu.nummer, '--selbst']), 1, /fehlt die unabhängige Gegenlesung/);
  // Lässt sich der Zeitpunkt der Anmeldung nicht lesen, ist keine Wartezeit abgelaufen.
  const blind = prVonClaude(a, { angemeldet: 10 });
  a.erzwinge('GET', new RegExp('^/issues/' + blind.nummer + '/events$'), 503);
  erwarte(await agent(['pr', 'mergen', blind.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(0 min/);
  a.setzePause();
  erwarte(await agent(['pr', 'mergen', prVonClaude(a, { angemeldet: 10 }).nummer, '--selbst']), 4, /PAUSE/);
  assert.deepEqual(a.merges, []);
}));

test('pr mergen, E-014: PR und Pause werden vor dem Merge ein zweites Mal gelesen', async () => {
  const faelle = [
    [(a, pr) => a.kommentar(pr.nummer, konfig.eigentuemer, 'Stopp'), 1, /Der Eigentümer hat in diesem PR geschrieben/],
    [a => a.setzePause(), 4, /PAUSE: Es wird nichts gemergt/],
    [(a, pr) => a.pruefung(pr.sha, 'rot'), 1, /CI ist rot/],
    [(a, pr) => a.neuerCommit(pr.nummer), 1, /während der Prüfung einen neuen Commit/],
    [(a, pr) => a.labelDazu(pr.nummer, 'aenderungen'), 1, /Label aenderungen/],
    [(a, pr) => a.labelDazu(pr.nummer, 'ki:chatgpt'), 1, /gehört nicht mehr/],
    [a => a.erzwinge('GET', /^\/issues$/, 503), 1, /Fehler/]
  ];
  for (const art of ['--selbst', '--notfall']) for (const [tue, status, muster] of faelle) await mitWelt(async ({ a, agent }) => {
    const pr = prVonClaude(a);
    a.setzeMainCi(art === '--notfall' ? 'rot' : 'gruen');
    // Der Einsprung liegt unmittelbar vor dem zweiten Lesen des PRs.
    const original = a.beantworte;
    let sprung = 0;
    a.beantworte = function (...args) {
      if (!sprung && args[0].method === 'GET' && args[0].url.split('?')[0] === PULLS + pr.nummer && gelesen(a, pr.nummer) === 1) { sprung++; tue(a, pr); }
      return original.apply(this, args);
    };
    const r = await agent(['pr', 'mergen', pr.nummer, art]);
    assert.equal(sprung, 1, 'der PR wird zweimal gelesen');
    erwarte(r, status, muster);
    assert.deepEqual(schreibend(a), [], 'kein Kommentar, kein Merge, kein Aufräumen');
  });
});

test('pr mergen, E-014: Scheitert der Merge, bleibt ein Stopp des Eigentümers unbeantwortet', () => mitWelt(async ({ a, agent }) => {
  const pr = prVonClaude(a);
  a.naechsterMergeSchlaegtFehl(405);
  a.kommentar(pr.nummer, konfig.eigentuemer, 'Älter', 2); a.kommentar(pr.nummer, konfig.eigentuemer, signiert('Antwort', 'claude'), 1.5);
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, /not mergeable/);
  const hinweis = a.kommentare.find(k => k.nummer === pr.nummer && /SELBST-MERGE/.test(k.body));
  // Der Stopp traf nach dem letzten Lesen und kurz vor dem Hinweis ein.
  a.kommentar(pr.nummer, konfig.eigentuemer, 'Stopp').created_at = new Date(Date.parse(hinweis.created_at) - 5).toISOString();
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, /Der Eigentümer hat in diesem PR geschrieben/);
  assert.deepEqual(a.merges, []);
}));

test('Übergang zu E-014: Ein PR mit altem Label review:chatgpt ist mergebar und steht nicht als Aufgabe im Lagebild von ChatGPT', () => mitWelt(async ({ a, agent }) => {
  const alt = ['ki:claude', 'review:chatgpt'];
  const pr = prVonClaude(a, { labels: alt }), frueh = prVonClaude(a, { angemeldet: 0.5, labels: alt }), hoch = prVonClaude(a, { angemeldet: 2, labels: [...alt, 'risiko:hoch'] });
  const gemergt = a.neuesIssue({ titel: 'Längst gemergt', labels: ['ki:claude', 'nachpruefung'] });
  a.setzeZustand(a.issues.get(gemergt), 'closed');
  a.neuesIssue({ titel: 'Freies Paket', labels: ['bereit'], body: signiert('Text', 'claude') });
  a.letzterBeitrag('chatgpt', 5);
  for (const rolle of ['leitung', 'umsetzung', null]) {
    const r = await agent('lagebild --json', { ki: 'chatgpt', rolle });
    erwarte(r, 0);
    assert.deepEqual(JSON.parse(r.stdout).empfehlungen.filter(e => !['planen', 'standort', 'leerlauf'].includes(e.art)), [], 'ChatGPT, Rolle ' + rolle);
    for (const ki of ['chatgpt', 'claude']) {
      const text = await agent('lagebild', { ki, rolle });
      erwarte(text, 0, /Nachprüfung:\s+–/);
      assert.doesNotMatch(text.stdout, /Abwesend:|abwesend/, 'auf ChatGPT wartet niemand');
    }
  }
  const leitung = JSON.parse((await agent('lagebild --json')).stdout);
  assert.deepEqual(leitung.empfehlungen.filter(e => e.ziel).map(e => [e.art, e.ziel]).slice(0, 1), [['selbst-merge', pr.nummer]], 'Claude bekommt den fälligen Merge genannt');
  assert.equal(leitung.empfehlungen.filter(e => e.art === 'selbst-merge').length, 1);
  a.letzterBeitrag('chatgpt', 1 / 6);
  erwarte(await agent(['pr', 'mergen', frueh.nummer, '--selbst']), 1, /30 min von 1 h/);
  erwarte(await agent(['pr', 'mergen', hoch.nummer, '--selbst']), 1, /2 h von 3 h/);
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 0, /E-014/);
  assert.deepEqual(a.labels(pr.nummer), ['ki:claude']);
}));

test('pr anmelden, E-014: Jede Anmeldung nimmt alte Review-Labels ab, setzt review:claude und beginnt die Wartezeit neu', () => mitWelt(async ({ a, agent }) => {
  const melde = nummer => agent(['pr', 'anmelden', nummer], { rolle: 'umsetzung' }), mergen = nummer => agent(['pr', 'mergen', nummer, '--selbst']);
  for (const review of [[], ['review:chatgpt'], ['review:claude'], ['review:chatgpt', 'review:claude', 'aenderungen']]) {
    const pr = prVonClaude(a, { angemeldet: 10, labels: ['ki:claude', ...review] });
    erwarte(await melde(pr.nummer), 0, /angemeldet\. Eigenprüfung \(E-014\): Nach der Gegenlesung mergt die Leitung frühestens in 1 h/);
    assert.deepEqual(a.labels(pr.nummer), ['ki:claude', 'review:claude'], 'vorher: ' + review.join(' '));
    erwarte(await mergen(pr.nummer), 1, /Die Wartezeit läuft noch \(0 min von 1 h/);
  }
  const hoch = prVonClaude(a, { angemeldet: 10, dateien: ['AGENTS.md'] });
  erwarte(await melde(hoch.nummer), 0, /risiko:hoch gesetzt[^]*frühestens in 3 h/);
  // Ein PR, der risiko:hoch schon trägt, bekommt auch ohne Regeldateien die richtige Angabe.
  erwarte(await melde(prVonClaude(a, { labels: ['ki:claude', 'risiko:hoch'] }).nummer), 0, /frühestens in 3 h/);

  // Lässt sich das alte Label nicht abnehmen, entstünde kein neues Ereignis und die alte Wartezeit liefe weiter. Dann gibt es keine Anmeldung.
  for (const labels of [['ki:claude', 'review:claude', 'aenderungen'], ['ki:claude', 'review:claude']]) {
    const fest = prVonClaude(a, { angemeldet: 10, labels });
    a.erzwinge('DELETE', new RegExp('^/issues/' + fest.nummer + '/labels/review'), 503);
    a.anfragen.length = 0;
    erwarte(await melde(fest.nummer), 1, /nicht angemeldet[^]*review:claude[^]*erneut/);
    assert.deepEqual(a.labels(fest.nummer), labels, 'nichts verändert');
    assert.deepEqual(schreibend(a).filter(s => s.methode !== 'DELETE'), []);
  }
  assert.deepEqual(a.merges, []);
}));

test('pr urteil --aenderungen am eigenen PR: die Anmeldung ruht, auch mit altem Label', () => mitWelt(async ({ a, agent }) => {
  const pr = prVonClaude(a, { angemeldet: 10, labels: ['ki:claude', 'review:chatgpt', 'review:claude'] });
  erwarte(await agent(['pr', 'urteil', pr.nummer, '--aenderungen', '--text', 'Test fehlt']), 0, /Nacharbeit an PR/);
  assert.deepEqual(a.labels(pr.nummer), ['ki:claude', 'aenderungen']);
  erwarte(await agent(['pr', 'urteil', pr.nummer, '--freigabe', '--stand', pr.sha, '--text', 'x']), 1, /Eigene PRs bekommen keine Freigabe/);
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, /Label aenderungen/);
}));

test('pr mergen: Ohne den Schlüssel eigenpruefung gilt für Claude die alte, strenge Regel', () => mitWelt(async ({ a, kopie, agent }) => {
  const alt = kopie(), datei = path.join(alt.wurzel, 'tools', 'agent.config.json');
  fs.writeFileSync(datei, JSON.stringify({ ...konfig, eigenpruefung: undefined }));
  const pr = prVonClaude(a, { angemeldet: 5, labels: ['ki:claude', 'review:chatgpt'] });
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst'], { kopie: alt }), 1, /5 h von 6 h/);
  const hoch = prVonClaude(a, { angemeldet: 50, labels: ['ki:claude', 'review:chatgpt', 'risiko:hoch'] });
  erwarte(await agent(['pr', 'mergen', hoch.nummer, '--selbst'], { kopie: alt }), 1, /solange von ChatGPT Beiträge kommen/);
  erwarte(await agent(['pr', 'anmelden', pr.nummer], { kopie: alt, rolle: 'umsetzung' }), 0, /Review liegt bei ChatGPT/);
}));

// ---------- Abwesenheit der anderen KI (E-012), gilt für PRs von ChatGPT ----------
// Ein eigener PR von ChatGPT, angemeldet vor angemeldet Stunden, auf Wunsch mit risiko:hoch und mit Gegenlesung für den aktuellen Stand.
function eigenerPr(a, { angemeldet, hoch = false, gegenlesung = true }) {
  const pr = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt', 'review:claude', ...(hoch ? ['risiko:hoch'] : [])], alterStunden: angemeldet });
  if (gegenlesung) a.gegenlesung(pr.nummer);
  return pr;
}
// Das Logbuch auf main ohne Einträge dieser KI.
const ohneLogbuchVon = (a, name) => { const baum = a.baeume.get(a.refs.get(konfig.hauptzweig)); baum.set('KOMMUNIKATION.md', baum.get('KOMMUNIKATION.md').replace('UTC · ' + name + ' →', 'UTC · Niemand →')); };
const abwesenheitsKommentar = (a, nummer) => a.kommentare.find(k => k.nummer === nummer && /SELBST-MERGE nach der Abwesenheits-Regel \(E-012\)/.test(k.body));

test('pr mergen, E-012: ohne Beitrag von Claude seit 4 Stunden genügt für den eigenen PR eine Wartezeit von 1 Stunde', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', 4);
  const frisch = eigenerPr(a, { angemeldet: 0.5 });
  erwarte(await agent(['pr', 'mergen', frisch.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(\d+ min von 1 h, verkürzt, weil Claude abwesend ist \(E-012\)\)/);
  const pr = eigenerPr(a, { angemeldet: 2 });
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 0, /Claude seit 4 h ohne Beitrag, Wartezeit von 1 h abgelaufen, Gegenlesung liegt vor/);
  assert.deepEqual(a.merges.map(m => m.nummer), [pr.nummer]);
  assert.match(abwesenheitsKommentar(a, pr.nummer)?.body || '', /Von Claude kam seit 4 h kein Beitrag\. Die Gegenlesung für den Stand `[0-9a-f]{40}` liegt vor/);
  assert.ok(a.labels(pr.nummer).includes('nachpruefung'), 'ohne Review gemergt: Claude prüft nach');
  assert.equal(a.issues.get(frisch.nummer).state, 'open');
  assert.equal(abwesenheitsKommentar(a, frisch.nummer), undefined);
}));

test('pr mergen, E-012: risiko:hoch nur mit --selbst, nach 3 Stunden und mit Gegenlesung, nie mit --notfall', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', null); // von Claude gar kein Beitrag, auch nicht im Logbuch
  ohneLogbuchVon(a, 'Claude');
  const zwei = eigenerPr(a, { angemeldet: 2, hoch: true });
  erwarte(await agent(['pr', 'mergen', zwei.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(2 h von 3 h/);
  const ohne = eigenerPr(a, { angemeldet: 4, hoch: true, gegenlesung: false });
  erwarte(await agent(['pr', 'mergen', ohne.nummer, '--selbst']), 1, /Gegenlesung/);
  const pr = eigenerPr(a, { angemeldet: 4, hoch: true });
  a.setzeMainCi('rot');
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--notfall']), 1, /risiko:hoch: kein Selbst-Merge mit --notfall\. Claude ohne erkennbaren Beitrag/);
  assert.deepEqual(a.merges, []);
  assert.equal(abwesenheitsKommentar(a, pr.nummer), undefined);
  a.setzeMainCi('gruen');
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 0, /Claude ohne erkennbaren Beitrag, Wartezeit von 3 h abgelaufen, Gegenlesung liegt vor/);
  assert.deepEqual(a.merges.map(m => m.nummer), [pr.nummer]);
  assert.match(abwesenheitsKommentar(a, pr.nummer)?.body || '', /im Logbuch und in den jüngsten Kommentaren kein Beitrag/);
  assert.ok(a.labels(pr.nummer).includes('nachpruefung'));
}));

test('pr mergen, E-012: ein frischer Puls ist kein Beitrag, eine nachgeahmte Signatur eines fremden Kontos auch nicht', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', 4);
  a.setzeSperre('claude', { rolle: 'leitung', vorMinuten: 1 });
  a.setzeSperre('claude', { rolle: 'umsetzung', vorMinuten: 1 });
  const fremd = a.neuerPr({ ki: 'claude' });
  a.kommentar(fremd.nummer, 'fremder', signiert('Ich bin da.', 'claude'), 0.1);
  a.review(fremd.nummer, 'fremder', signiert('Ich auch.', 'claude'), { vorStunden: 0.1 });
  a.zeilenkommentar(fremd.nummer, 'fremder', signiert('Und hier.', 'claude'), 0.1);
  const pr = eigenerPr(a, { angemeldet: 4, hoch: true });
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 0, /Claude seit 4 h ohne Beitrag/);
  assert.ok(abwesenheitsKommentar(a, pr.nummer));
}));

test('pr mergen, E-012: Reviews und Zeilenkommentare an anderen PRs zählen, auch kurz nach dem Schließen, und ein Lesefehler macht die Lage unklar', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', 5);
  const zweiter = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt', 'review:claude'] });
  const pr = eigenerPr(a, { angemeldet: 4, hoch: true });
  const mergen = () => agent(['pr', 'mergen', pr.nummer, '--selbst']);
  const nichtGemergt = () => { assert.deepEqual(a.merges, []); assert.equal(abwesenheitsKommentar(a, pr.nummer), undefined); };

  // Ein frischer Review von Claude an einem zweiten PR: Claude ist da.
  a.review(zweiter.nummer, konfig.eigentuemer, signiert('**REVIEW: ÄNDERUNGEN NÖTIG**', 'claude'), { vorStunden: 1 / 6, state: 'CHANGES_REQUESTED' });
  erwarte(await mergen(), 1, /kein Selbst-Merge, solange von Claude Beiträge kommen \(zuletzt vor 10 min/);
  // Lassen sich die Reviews des zweiten PR nicht lesen, ist die Lage unklar, nicht leer.
  a.erzwinge('GET', new RegExp('^/pulls/' + zweiter.nummer + '/reviews$'), 503);
  erwarte(await mergen(), 1, /letzter Beitrag unbekannt/);
  nichtGemergt();
  // Auch nach dem Schließen des zweiten PR zählt sein Review im Zeitfenster.
  a.erzwungen.length = 0;
  a.setzeZustand(a.issues.get(zweiter.nummer), 'closed', 0.1);
  erwarte(await mergen(), 1, /zuletzt vor 10 min/);
  nichtGemergt();

  // Dasselbe für Zeilenkommentare.
  a.letzterBeitrag('claude', 5);
  a.zeilenkommentar(zweiter.nummer, konfig.eigentuemer, signiert('Hier fehlt ein Test.', 'claude'), 1 / 6);
  erwarte(await mergen(), 1, /zuletzt vor 10 min/);
  a.erzwinge('GET', /^\/pulls\/comments$/, 503);
  erwarte(await mergen(), 1, /letzter Beitrag unbekannt/);
  nichtGemergt();

  // Mit vollständigen Daten und ohne Beitrag in den letzten 3 Stunden greift die Regel.
  a.erzwungen.length = 0;
  a.letzterBeitrag('claude', 5);
  erwarte(await mergen(), 0, /Claude seit 5 h ohne Beitrag, Wartezeit von 3 h abgelaufen/);
  assert.deepEqual(a.merges.map(m => m.nummer), [pr.nummer]);
  assert.ok(abwesenheitsKommentar(a, pr.nummer));
  assert.ok(a.labels(pr.nummer).includes('nachpruefung'));
}));

test('pr mergen, E-012: lässt sich das Logbuch auf main nicht lesen oder sind die Kommentare abgeschnitten, gilt Claude nicht als abwesend', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', null);
  const pr = eigenerPr(a, { angemeldet: 4, hoch: true });
  const normal = eigenerPr(a, { angemeldet: 2 });
  a.erzwinge('GET', /^\/contents\/KOMMUNIKATION\.md$/, 503);
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, /risiko:hoch: kein Selbst-Merge, solange von Claude Beiträge kommen \(letzter Beitrag unbekannt/);
  erwarte(await agent(['pr', 'mergen', normal.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(2 h von 6 h\)/);
  // Drei volle Seiten Kommentare, alle jünger als 3 Stunden: Ob Claude darin fehlt, lässt sich nicht sagen.
  a.erzwungen.length = 0;
  for (let n = 0; n < 300; n++) a.beitrag('chatgpt', 0.1);
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, /letzter Beitrag unbekannt/);
  assert.deepEqual(a.merges, []);
  assert.equal(abwesenheitsKommentar(a, pr.nummer), undefined);
}));

test('lagebild --rolle leitung: die Zeile „Abwesend“ nennt Claude erst nach 3 Stunden ohne Beitrag', () => mitChatgpt(async ({ a, agent }) => {
  const frisch = await agent('lagebild --rolle leitung');
  erwarte(frisch, 0, /LAGEBILD/);
  assert.doesNotMatch(frisch.stdout, /Abwesend:/);
  a.letzterBeitrag('claude', 4);
  erwarte(await agent('lagebild --rolle leitung'), 0, /Abwesend:\s+Claude seit 4 h ohne Beitrag \(E-012\)/);
}));

// ---------- Änderungen während der Abwesenheitsprüfung ----------
const PULLS = '/repos/' + konfig.repo + '/pulls/';
const gelesen = (a, nummer, zusatz = '') => a.anfragen.filter(r => r.methode === 'GET' && r.pfad.split('?')[0] === PULLS + nummer + zusatz).length;
// Führt tue einmal aus, sobald das Werkzeug nach dem ersten Lesen des Ziel-PRs das Logbuch holt, also mitten in der langen Abfrage.
function waehrendAbwesenheitsPruefung(a, nummer, tue) {
  const original = a.beantworte, sprung = { anzahl: 0 };
  a.beantworte = function (...args) {
    const [req] = args;
    if (!sprung.anzahl && req.method === 'GET' && req.url.split('?')[0].endsWith('/contents/KOMMUNIKATION.md') && gelesen(a, nummer) > 0) { sprung.anzahl++; tue(); }
    return original.apply(this, args);
  };
  return sprung;
}
// Ein grundsätzlich zulässiger Selbst-Merge, in den tue hineinplatzt. Der PR muss danach unberührt sein. Ohne weitere Angaben gilt E-012.
const mitEinsprung = (tue, status, muster, { stille = 4, angemeldet = 4, hoch = true, art = '--selbst', mainCi = 'gruen' } = {}) => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', stille);
  a.setzeMainCi(mainCi);
  const pr = eigenerPr(a, { angemeldet, hoch });
  let labels;
  const sprung = waehrendAbwesenheitsPruefung(a, pr.nummer, () => { tue(a, pr); labels = a.labels(pr.nummer); });
  const r = await agent(['pr', 'mergen', pr.nummer, art]);
  assert.equal(sprung.anzahl, 1, 'der Einsprung hat stattgefunden');
  assert.deepEqual(schreibend(a).map(s => s.methode + ' ' + s.pfad), [], 'kein Kommentar, kein Merge-PUT, kein Aufräumen');
  erwarte(r, status, muster);
  assert.deepEqual(a.merges, []);
  assert.equal(abwesenheitsKommentar(a, pr.nummer), undefined);
  assert.ok(a.refs.has(pr.zweig), 'der Zweig bleibt');
  assert.deepEqual(a.labels(pr.nummer), labels);
  assert.ok(labels.includes('review:claude'));
});

test('pr mergen, E-012: Stopp während Abwesenheitsprüfung hält den Merge an', () =>
  mitEinsprung((a, pr) => a.kommentar(pr.nummer, konfig.eigentuemer, 'Stopp'), 1, /Der Eigentümer hat in diesem PR geschrieben/));

test('pr mergen, E-012: Pause nach erster Prüfung hält den Merge an', () =>
  mitEinsprung(a => a.setzePause(), 4, /PAUSE: Es wird nichts gemergt/));

test('pr mergen: Stopp und Pause halten den Merge auch an, wenn Claude anwesend ist, mit --selbst nach voller Wartezeit und mit --notfall', async () => {
  for (const fall of [{ stille: 0.5, angemeldet: 7, hoch: false }, { stille: 0.5, angemeldet: 1, hoch: false, art: '--notfall', mainCi: 'rot' }]) {
    await mitEinsprung((a, pr) => a.kommentar(pr.nummer, konfig.eigentuemer, 'Stopp'), 1, /Der Eigentümer hat in diesem PR geschrieben/, fall);
    await mitEinsprung(a => a.setzePause(), 4, /PAUSE: Es wird nichts gemergt/, fall);
    // Gegenprobe: Ohne Stopp ist derselbe Merge zulässig.
    await mitChatgpt(async ({ a, agent }) => {
      a.letzterBeitrag('claude', fall.stille);
      a.setzeMainCi(fall.mainCi || 'gruen');
      const pr = eigenerPr(a, fall);
      erwarte(await agent(['pr', 'mergen', pr.nummer, fall.art || '--selbst']), 0);
      assert.deepEqual(a.merges.map(m => m.nummer), [pr.nummer]);
    });
  }
});

test('pr mergen, E-012: Kopf oder CI geändert, während die Abwesenheit geprüft wird', async () => {
  await mitEinsprung((a, pr) => a.pruefung(pr.sha, 'rot'), 1, /CI ist rot/);
  await mitEinsprung((a, pr) => a.pruefung(pr.sha, 'laeuft'), 1, /CI ist laeuft/);
  await mitEinsprung((a, pr) => a.neuerCommit(pr.nummer), 1, /während der Prüfung einen neuen Commit/);
  // Selbst ein neuer Kopf, der für sich alle Bedingungen erfüllt, wird in diesem Aufruf nicht übernommen.
  await mitEinsprung((a, pr) => { a.neuerCommit(pr.nummer); a.datiereZurueck(pr.nummer, 4); a.gegenlesung(pr.nummer); }, 1, /während der Prüfung einen neuen Commit/);
});

test('pr mergen, E-012: Zustand, Zuordnung, Label, Entwurf oder Beitrag von Claude geändert, während die Abwesenheit geprüft wird', async () => {
  await mitEinsprung((a, pr) => a.setzeZustand(a.issues.get(pr.nummer), 'closed'), 1, /nicht offen/);
  await mitEinsprung((a, pr) => a.labelDazu(pr.nummer, 'ki:claude'), 1, /gehört nicht mehr/);
  await mitEinsprung((a, pr) => { a.issues.get(pr.nummer).pull.fremdRepo = true; }, 1, /gehört nicht mehr/);
  await mitEinsprung((a, pr) => a.labelDazu(pr.nummer, 'aenderungen'), 1, /Label aenderungen/);
  await mitEinsprung((a, pr) => { a.issues.get(pr.nummer).pull.entwurf = true; }, 1, /Entwurf/);
  // Meldet sich Claude in diesem Augenblick im PR, ist es nicht abwesend.
  await mitEinsprung((a, pr) => a.kommentar(pr.nummer, konfig.eigentuemer, signiert('Ich prüfe gerade.', 'claude')), 1, /solange von Claude Beiträge kommen \(zuletzt vor 0 min/);
  // Lässt sich der PR oder die Pause nicht erneut lesen, gilt nicht der alte Stand.
  await mitEinsprung((a, pr) => a.erzwinge('GET', new RegExp('^/pulls/' + pr.nummer + '$'), 503), 1, /Fehler/);
  await mitEinsprung(a => a.erzwinge('GET', /^\/issues$/, 503), 1, /Fehler/);
});

test('pr mergen, E-012: werden während der Prüfung Regeldateien sichtbar, gilt die Wartezeit für risiko:hoch', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', 4);
  const pr = eigenerPr(a, { angemeldet: 2 });
  const sprung = waehrendAbwesenheitsPruefung(a, pr.nummer, () => a.dateien.set(pr.nummer, [{ filename: 'tools/agent.js', status: 'modified' }]));
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, /Die Wartezeit läuft noch \(2 h von 3 h/);
  assert.equal(sprung.anzahl, 1);
  assert.deepEqual(a.merges, []);
  assert.ok(a.labels(pr.nummer).includes('risiko:hoch'));
}));

test('pr mergen, E-012: unverändert zulässig heißt genau ein Merge der geprüften SHA, ein Hinweis und nachpruefung', () => mitChatgpt(async ({ a, agent }) => {
  a.letzterBeitrag('claude', 4);
  const zweiter = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt', 'review:claude'] });
  const pr = eigenerPr(a, { angemeldet: 4, hoch: true });
  const sprung = waehrendAbwesenheitsPruefung(a, pr.nummer, () => {});
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 0, /Claude seit 4 h ohne Beitrag/);
  assert.equal(sprung.anzahl, 1);
  assert.deepEqual(a.merges.map(m => [m.nummer, m.sha]), [[pr.nummer, pr.sha]]);
  assert.deepEqual(a.anfragen.filter(r => r.methode === 'PUT').map(r => r.body.sha), [pr.sha]);
  assert.equal(a.kommentare.filter(k => k.nummer === pr.nummer && /SELBST-MERGE/.test(k.body)).length, 1);
  assert.ok(a.labels(pr.nummer).includes('nachpruefung'));
  // Das Ziel wird vor und nach der Sammlung gelesen, die übrigen PRs nur einmal.
  assert.equal(gelesen(a, pr.nummer), 2);
  assert.equal(gelesen(a, zweiter.nummer, '/reviews'), 1);
}));

// ---------- Lagebild und Merge urteilen über dieselben Beiträge ----------
// Aus Sicht von ChatGPT: ein reifer eigener PR, ein zweiter eigener PR, ein PR von Claude und ein unvollständiges Paket, das im Lagebild als Aufgabe stehen bleiben muss.
function vergleichsWelt(a, agent) {
  a.letzterBeitrag('claude', 5);
  const zweiter = a.neuerPr({ ki: 'chatgpt', labels: ['ki:chatgpt', 'review:claude'], alterStunden: 0.6 });
  const fremd = a.neuerPr({ ki: 'claude', labels: ['ki:claude', 'review:chatgpt'] });
  const pr = eigenerPr(a, { angemeldet: 4, hoch: true });
  const paket = a.neuesIssue({ titel: 'Knapp', labels: ['bereit', 'ki:chatgpt'], body: signiert('Text', 'claude') });
  const lagebild = async () => { const r = await agent('lagebild --json --rolle leitung'); erwarte(r, 0); return JSON.parse(r.stdout); };
  const mergen = () => agent(['pr', 'mergen', pr.nummer, '--selbst']);
  const nichtAbwesend = async (muster, stille) => {
    const { lage, betrieb, empfehlungen } = await lagebild();
    if (stille === null) assert.equal(lage.stille.claude, null); else assert.ok(Math.abs(lage.stille.claude - stille) < 0.05, 'Stille: ' + lage.stille.claude);
    assert.ok(!empfehlungen.some(e => e.art === 'selbst-merge'), 'keine Empfehlung aus verkürzter Wartezeit');
    assert.ok(!betrieb.auffaellig.some(s => /abwesend/.test(s)), betrieb.auffaellig.join('\n'));
    assert.ok(empfehlungen.some(e => e.art === 'ausarbeiten' && e.ziel === paket), 'andere Aufgaben bleiben');
    erwarte(await mergen(), 1, muster);
    assert.deepEqual(a.merges, []);
    assert.equal(abwesenheitsKommentar(a, pr.nummer), undefined);
    return { lage, empfehlungen };
  };
  return { zweiter, fremd, pr, lagebild, mergen, nichtAbwesend };
}

test('Geschlossener Review im Lagebild: Ein frischer Review an einem geschlossenen PR verhindert die Abwesenheit im JSON und beim Merge', () => mitChatgpt(async ({ a, agent }) => {
  const w = vergleichsWelt(a, agent);
  a.review(w.zweiter.nummer, konfig.eigentuemer, signiert('**REVIEW: ÄNDERUNGEN NÖTIG**', 'claude'), { vorStunden: 0.5, state: 'CHANGES_REQUESTED' });
  a.setzeZustand(a.issues.get(w.zweiter.nummer), 'closed', 0.4);
  a.anfragen.length = 0;
  await w.nichtAbwesend(/kein Selbst-Merge, solange von Claude Beiträge kommen \(zuletzt vor 30 min/, 0.5);
  assert.equal(gelesen(a, w.zweiter.nummer, '/reviews'), 2, 'je Sammlung (Lagebild, Merge) einmal');

  // Eine Rückfrage des Eigentümers als Review am geschlossenen PR gehört zu diesem, nicht zum offenen.
  a.review(w.zweiter.nummer, konfig.eigentuemer, 'Warum so?', { vorStunden: 0.2 });
  a.review(w.zweiter.nummer, 'fremder', 'Hallo', { vorStunden: 0.2 });
  const { lage } = await w.lagebild();
  assert.deepEqual(lage.nachfragen.map(n => n.nummer), [w.zweiter.nummer]);
  assert.deepEqual(lage.prs.filter(p => p.wartetAufAntwort || p.fremdKommentar), []);

  // Gegenprobe: Ohne diesen Beitrag empfiehlt das Lagebild den Merge, und er gelingt.
  a.letzterBeitrag('claude', 5);
  const danach = await w.lagebild();
  assert.ok(danach.empfehlungen.some(e => e.art === 'selbst-merge' && e.ziel === w.pr.nummer));
  assert.deepEqual(danach.lage.beitragsLuecken, []);
  erwarte(await w.mergen(), 0, /Claude seit 5 h ohne Beitrag/);
}));

test('Lagebild und Merge, E-012: Bei HTTP 503 auf eine Quelle ist die Abwesenheit unbekannt, andere Aufgaben bleiben', () => mitChatgpt(async ({ a, agent, standard }) => {
  const w = vergleichsWelt(a, agent);
  a.setzeZustand(a.issues.get(w.zweiter.nummer), 'closed', 0.4);
  a.kommentar(w.fremd.nummer, konfig.eigentuemer, 'Bitte ansehen.', 0.1);
  // Ein lokales Logbuch ist nur Anzeige. Es begründet keine Abwesenheit.
  fs.writeFileSync(path.join(standard.wurzel, 'KOMMUNIKATION.md'), '### 2026-01-02 00:00 UTC · Claude → ChatGPT · Lokaler Ersatz\n\nText.\n');
  const quellen = [[/^\/pulls\/comments$/, /Zeilenkommentare/], [new RegExp('^/pulls/' + w.zweiter.nummer + '/reviews$'), /Reviews/], [new RegExp('^/pulls/' + w.fremd.nummer + '/reviews$'), /Reviews/],
    [/^\/contents\/KOMMUNIKATION\.md$/, /Logbuch/], [/^\/issues\/comments$/, /Kommentare/]];
  for (const [muster, luecke] of quellen) {
    a.erzwungen.length = 0;
    a.erzwinge('GET', muster, 503);
    const { lage } = await w.nichtAbwesend(/letzter Beitrag unbekannt/, null);
    assert.equal(lage.beitragsLuecken.length, 1);
    assert.match(lage.beitragsLuecken[0], luecke);
    assert.equal(lage.logbuch[0], /KOMM/.test(muster.source) ? '2026-01-02 00:00 UTC · Claude → ChatGPT · Lokaler Ersatz' : '2026-01-01 00:00 UTC · Claude → ChatGPT · Alter Eintrag');
    // Der Kommentar des Eigentümers bleibt sichtbar, solange die Kommentare lesbar sind.
    if (!/issues/.test(muster.source)) assert.equal(lage.prs.find(p => p.nummer === w.fremd.nummer).wartetAufAntwort, true);
    erwarte(await agent('lagebild --rolle leitung'), 0, /Unvollständig:\s+\S.*\n/);
  }
  // Nur die Liste der geschlossenen Vorgänge fällt aus, die der offenen nicht.
  a.erzwungen.length = 0;
  const route = a.route;
  a.route = function (methode, pfad, q, body) { return pfad.endsWith('/issues') && q.get('state') === 'closed' && q.has('since') ? [503, { message: 'Ausfall' }] : route.call(this, methode, pfad, q, body); };
  const { lage } = await w.nichtAbwesend(/letzter Beitrag unbekannt/, null);
  assert.match(lage.beitragsLuecken.join(), /geschlossene Vorgänge/);
}));

test('Lagebild und Merge, E-012: Bei abgeschnittener Liste ist die Abwesenheit unbekannt, andere Aufgaben bleiben', async () => {
  const faelle = {
    Kommentare: a => { for (let n = 0; n < 300; n++) a.beitrag('chatgpt', 0.1); },
    Zeilenkommentare: (a, w) => { for (let n = 0; n < 200; n++) a.zeilenkommentar(w.fremd.nummer, konfig.eigentuemer, signiert('Text', 'chatgpt'), 0.1); },
    Reviews: (a, w) => { for (let n = 0; n < 200; n++) a.review(w.zweiter.nummer, konfig.eigentuemer, signiert('Text', 'chatgpt'), { vorStunden: 0.2 }); a.setzeZustand(a.issues.get(w.zweiter.nummer), 'closed', 0.1); },
    'geschlossene Vorgänge': a => { for (let n = 0; n < 300; n++) a.setzeZustand(a.issues.get(a.neuesIssue({ body: signiert('Text', 'chatgpt') })), 'closed'); }
  };
  for (const [quelle, fuelle] of Object.entries(faelle)) await mitChatgpt(async ({ a, agent }) => {
    const w = vergleichsWelt(a, agent);
    fuelle(a, w);
    const { lage } = await w.nichtAbwesend(/letzter Beitrag unbekannt/, null);
    assert.equal(lage.beitragsLuecken.length, 1);
    assert.ok(lage.beitragsLuecken[0].startsWith(quelle) && /abgeschnitten/.test(lage.beitragsLuecken[0]), lage.beitragsLuecken[0]);
  });
});

// Mehr als 100 offene Vorgänge. Auf der ersten Seite (GitHub liefert die neuesten zuerst) stehen eine Aufgabe und ein PR der anderen KI
// mit einem fremden Review, auf der zweiten die ältesten: Pause (mit pause: true) und eine Idee, in der der Eigentümer auf Antwort wartet.
function vieleOffene(a, { anzahl = 110, pause = false } = {}) {
  a.letzterBeitrag('claude', 5);
  a.naechste = 100; // an den Status-Issues 42 und 43 vorbei
  const not = pause ? a.setzePause() : null, idee = a.neuesIssue({ titel: 'Alte Idee', labels: ['idee'], body: signiert('Text', 'chatgpt') });
  a.kommentar(idee, konfig.eigentuemer, 'Stopp, bitte erst mich fragen.', 0.2);
  const zu = a.neuesIssue({ titel: 'Erledigt', body: signiert('Text', 'chatgpt') });
  a.kommentar(zu, konfig.eigentuemer, 'Das klappt noch nicht.', 0.3);
  a.setzeZustand(a.issues.get(zu), 'closed', 0.4);
  for (let n = 0; n < anzahl; n++) a.neuesIssue({ titel: 'Idee ' + n, labels: ['idee'], body: signiert('Text', 'chatgpt') });
  const aufgabe = a.neuesIssue({ titel: 'Aufgabe', labels: ['in-arbeit', 'ki:chatgpt'], body: signiert('Text', 'chatgpt') });
  const fremd = a.neuerPr({ ki: 'claude', labels: ['ki:claude', 'review:chatgpt'] });
  a.review(fremd.nummer, 'fremder', 'Hallo', { vorStunden: 0.2 });
  const pr = eigenerPr(a, { angemeldet: 4, hoch: true });
  return { not, idee, zu, aufgabe, fremd, pr };
}
// Nur diese eine Seite der offenen Vorgänge fällt aus. Die Abfrage der Pause (labels=pause) bleibt lesbar.
function offeneSeiteFaelltAus(a, nummer) {
  const route = a.route;
  a.route = function (methode, pfad, q, body) {
    return methode === 'GET' && pfad.endsWith('/issues') && q.get('state') === 'open' && !q.has('labels') && q.get('page') === String(nummer) ? [503, { message: 'Ausfall' }] : route.call(this, methode, pfad, q, body);
  };
  return () => { a.route = route; };
}
const lagebildAls = async (agent, rolle) => { const r = await agent('lagebild --json', { rolle }); erwarte(r, 0); return JSON.parse(r.stdout); };
// Die Liste ist unklar: In jeder Rolle steht nur die Aufforderung zum Neuladen da, und nichts klingt nach „keine Pause“ oder „nichts zu tun“.
async function erwarteNeuLaden(agent, muster) {
  let lage;
  for (const rolle of ['leitung', 'umsetzung', null]) {
    const json = await lagebildAls(agent, rolle);
    lage = json.lage;
    assert.match(lage.offeneLuecke, muster);
    assert.deepEqual(lage.beitragsLuecken, [lage.offeneLuecke]);
    assert.deepEqual(lage.stille, { chatgpt: null, claude: null });
    assert.deepEqual(json.empfehlungen.map(e => e.art), ['neu-laden']);
    assert.match(json.empfehlungen[0].text, /unvollständig[^]*Pause[^]*Lagebild neu laden[^]*Vorher nichts ändern/);
    assert.match(json.betrieb.auffaellig[0], /offenen Vorgänge ist unvollständig/);
    const r = await agent('lagebild', { rolle });
    erwarte(r, 0, /\nPause:\s+UNBEKANNT/);
    assert.match(r.stdout, /\nUnvollständig:\s+offene Vorgänge/);
    assert.match(r.stdout, /REIHENFOLGE[^\n]*\n 1\. [^\n]*neu laden[^\n]*(\n\n|\n$)/, 'der einzige Schritt');
    assert.doesNotMatch(r.stdout, /[Nn]ichts zu tun|Auffällig: nichts|\(E-012\): Wartezeit/);
  }
  return lage;
}

test('Offene Vorgänge, Seite 2 fällt aus: Seite 1 bleibt sichtbar, jede Rolle soll erst neu laden', () => mitChatgpt(async ({ a, agent }) => {
  const w = vieleOffene(a, { pause: true }), heile = offeneSeiteFaelltAus(a, 2);
  const lage = await erwarteNeuLaden(agent, /^offene Vorgänge nicht vollständig lesbar \(100 gelesen, HTTP 503\)$/);
  assert.ok(lage.issues.some(i => i.nummer === w.aufgabe), 'die Aufgabe der ersten Seite');
  assert.equal(lage.prs.find(p => p.nummer === w.fremd.nummer).fremdKommentar, 'fremder');
  assert.equal(lage.issues.length + lage.prs.length, 100);
  // Die alte Idee steht auf der fehlenden Seite. Sie ist offen und darf nicht als geschlossen gelten.
  assert.deepEqual(lage.nachfragen.map(n => [n.nummer, n.geschlossen]), [[w.idee, false], [w.zu, true]]);
  const text = (await agent('lagebild --rolle leitung')).stdout;
  assert.match(text, new RegExp('#' + w.idee + ' Alte Idee[^\\n]*← wartet auf Antwort'));
  assert.match(text, new RegExp('#' + w.zu + ' Erledigt[^\\n]*← Nachfrage in geschlossenem Vorgang'));
  // lauf start fragt die Pause selbst ab und findet sie auch jetzt.
  erwarte(await agent('lauf start'), 4, new RegExp('PAUSE: Issue #' + w.not));
  assert.deepEqual(schreibend(a), [], 'nichts geschrieben');
  // Gegenprobe: Neu geladen zeigt das Lagebild die Pause.
  heile();
  const danach = await lagebildAls(agent, 'leitung');
  assert.equal(danach.lage.offeneLuecke, null);
  assert.deepEqual(danach.empfehlungen.map(e => e.art), ['pause']);
}));

test('Offene Vorgänge, Seite 2 fällt aus: eine sichtbare Pause geht vor', () => mitChatgpt(async ({ a, agent }) => {
  const w = vieleOffene(a);
  offeneSeiteFaelltAus(a, 2);
  // Ein nachgelesener offener Vorgang der fehlenden Seite zählt dabei mit.
  a.labelDazu(w.idee, 'pause');
  const nachgelesen = await lagebildAls(agent, 'umsetzung');
  assert.deepEqual(nachgelesen.lage.pause.map(p => p.nummer), [w.idee]);
  assert.deepEqual(nachgelesen.empfehlungen.map(e => e.art), ['pause']);
  const not = a.setzePause();
  for (const rolle of ['leitung', 'umsetzung', null]) {
    const { lage, empfehlungen } = await lagebildAls(agent, rolle);
    assert.ok(lage.offeneLuecke);
    assert.deepEqual(empfehlungen.map(e => e.art), ['pause']);
  }
  erwarte(await agent('lagebild --rolle leitung'), 0, new RegExp('\\nPause:\\s+JA \\(#' + not + '\\)'));
}));

test('Offene Vorgänge, schon Seite 1 fällt aus: keine leere Lage, sondern dieselbe Aufforderung', () => mitChatgpt(async ({ a, agent }) => {
  const w = vieleOffene(a);
  offeneSeiteFaelltAus(a, 1);
  const lage = await erwarteNeuLaden(agent, /^offene Vorgänge nicht lesbar \(HTTP 503\)$/);
  assert.deepEqual([lage.issues, lage.prs], [[], []]);
  assert.deepEqual(lage.nachfragen.map(n => [n.nummer, n.geschlossen]), [[w.idee, false], [w.zu, true]]);
  assert.deepEqual(schreibend(a), []);
}));

test('Offene Vorgänge, an der Seitengrenze abgeschnitten: dieselbe Aufforderung, kein verkürzter Merge', () => mitChatgpt(async ({ a, agent }) => {
  const w = vieleOffene(a, { anzahl: 1000 });
  const lage = await erwarteNeuLaden(agent, /^offene Vorgänge abgeschnitten$/);
  assert.ok(lage.issues.some(i => i.nummer === w.aufgabe));
  erwarte(await agent(['pr', 'mergen', w.pr.nummer, '--selbst']), 1, /letzter Beitrag unbekannt/);
  assert.deepEqual(a.merges, []);
}));

test('pr mergen, E-012: Fehlt eine Seite der offenen Vorgänge, gilt keine Abwesenheit und nichts wird gemergt', () => mitChatgpt(async ({ a, agent }) => {
  const { pr } = vieleOffene(a);
  for (const nummer of [1, 2]) {
    const heile = offeneSeiteFaelltAus(a, nummer);
    erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 1, /letzter Beitrag unbekannt/);
    heile();
  }
  assert.deepEqual(a.merges, []);
  assert.deepEqual(schreibend(a), []);
  // Gegenprobe: Mit vollständiger Liste ist derselbe Merge zulässig.
  erwarte(await agent(['pr', 'mergen', pr.nummer, '--selbst']), 0, /Claude seit 5 h ohne Beitrag/);
}));

// ---------- Logbuch ----------
test('notiz: scheitert der Merge einmal, versucht das Werkzeug es neu und hinterlässt keinen Zweig', () => mitWelt(async ({ a, agent }) => {
  a.naechsterMergeSchlaegtFehl(405);
  const r = await agent(['notiz', 'Hühnerstall', '--text', 'Der Stall steht.', '--an', 'alle']);
  erwarte(r, 0, /Eintrag in KOMMUNIKATION\.md steht auf main \(PR #4\)/);

  const logbuch = a.datei('KOMMUNIKATION.md');
  const eintrag = /\n## Logbuch \(neueste Einträge zuerst\)\n\n### \d{4}-\d\d-\d\d \d\d:\d\d UTC · Claude → alle · Hühnerstall\n\nDer Stall steht\.\n\n### 2026-01-01 00:00 UTC/;
  assert.match(logbuch, eintrag, 'der Eintrag steht direkt unter der Marke, der alte darunter');
  assert.equal(logbuch.match(/Hühnerstall/g).length, 1, 'nur ein Eintrag trotz zweier Versuche');
  assert.deepEqual([...a.refs.keys()], ['main'], 'kein Log-Zweig bleibt zurück');
  assert.equal(a.issues.get(3).state, 'closed');
  assert.equal(a.issues.get(3).pull.gemergt, false, 'der gescheiterte Versuch wurde geschlossen, nicht gemergt');
  assert.match(a.issues.get(3).pull.ref, /^claude\/log-\d+-1$/);
  assert.equal(a.issues.get(4).pull.gemergt, true);
  assert.match(a.issues.get(4).pull.ref, /^claude\/log-\d+-2$/);
  assert.deepEqual(a.labels(4), ['logbuch', 'ki:claude']);
  assert.deepEqual(a.merges.map(m => m.titel), ['Logbuch: Hühnerstall']);
}));

test('entscheidung: nummeriert fortlaufend und trägt unter der Marke ein', () => mitWelt(async ({ a, agent }) => {
  erwarte(await agent(['entscheidung', 'Brunnen', '--text', 'Der Brunnen bleibt.']), 0, /Entscheidung steht in docs\/ENTSCHEIDUNGEN\.md auf main/);
  const text = a.datei('docs/ENTSCHEIDUNGEN.md');
  assert.match(text, /\n## Entscheidungen \(neueste zuerst\)\n\n### E-005 · \d{4}-\d\d-\d\d · Brunnen\n\nDer Brunnen bleibt\.\n\n_Eingetragen von Claude\._\n\n### E-004/);
  assert.deepEqual([...a.refs.keys()], ['main']);
}));

// ---------- Arbeitspakete ----------
test('paket neu: unbekannter Bereich oder unbekannte KI bricht mit Exit 1 ab, ohne ein Issue anzulegen', () => mitWelt(async ({ a, agent }) => {
  const vorher = a.issues.size;
  erwarte(await agent(['paket', 'neu', 'Stall', '--text', 'x', '--bereich', 'technik,unsinn']), 1, /Unbekannte Labels: bereich:unsinn\. Erlaubt: siehe labels in tools\/agent\.config\.json/);
  erwarte(await agent(['paket', 'neu', 'Stall', '--text', 'x', '--fuer', 'gemini']), 1, /Unbekannte Labels: ki:gemini/);
  erwarte(await agent(['paket', 'neu', 'Stall', '--text', 'x', '--bereich', 'grafik', '--idee', '--frage']), 0, /angelegt \(frage-an-eigentuemer, bereich:grafik\)/);
  erwarte(await agent(['paket', 'neu', '--text', 'x']), 1, /Titel fehlt/);
  erwarte(await agent(['paket', 'neu', 'Stall']), 1, /--text oder --datei fehlt/);
  assert.equal(a.issues.size, vorher + 1, 'nur die Frage wurde angelegt');
  assert.deepEqual(schreibend(a).map(r => r.methode + ' ' + r.pfad.split('/jettenburg')[1]), ['POST /issues']);
}));

test('paket neu: Labels, Vorgaben und Signatur eines gültigen Pakets', () => mitWelt(async ({ a, agent }) => {
  const text = 'Ein Stall.\n\n' + ['## Ziel', '## Ausgangslage', '## Umsetzung', '## Abnahme', '## Tests', '## Nicht Teil des Pakets', '## Umsetzer']
    .map(k => k + '\n' + (k === '## Abnahme' ? '- [ ] Eins\n- [ ] Zwei\n- [ ] Drei' : k === '## Umsetzer' ? 'umsetzer' : 'Der Stall steht in `src/stall.js` und ist ' + 'ausführlich beschrieben. '.repeat(14))).join('\n\n');
  erwarte(await agent(['paket', 'neu', 'Stall bauen', '--text', text, '--fuer', 'chatgpt', '--bereich', 'technik,test', '--prio', '1']), 0, /Paket #3 angelegt \(bereit, prio:1, ki:chatgpt, bereich:technik, bereich:test\)/);
  assert.deepEqual(a.labels(3), ['bereit', 'prio:1', 'ki:chatgpt', 'bereich:technik', 'bereich:test']);
  assert.equal(a.issues.get(3).title, 'Stall bauen');
  assert.match(a.issues.get(3).body, /^Ein Stall\.\n\n## Ziel[\s\S]*\n\n— 🤖 Claude\n/);
  // Ungültige Priorität wird zu 2, "frei" setzt keine KI, --idee ersetzt bereit.
  erwarte(await agent(['paket', 'neu', 'Hof', '--text', 'x', '--prio', '7', '--fuer', 'frei', '--idee']), 0, /Paket #4 angelegt \(idee, prio:2\)/);
}));

// Ein Pakettext, der dem Mindestmaß genügt. Mit saetze = 1 ist er in der Form gültig, aber zu kurz.
const paketText = (saetze = 14) => ['Ziel', 'Ausgangslage', 'Umsetzung', 'Abnahme', 'Tests', 'Nicht Teil des Pakets', 'Umsetzer']
  .map(k => '## ' + k + '\n\n' + (k === 'Abnahme' ? '- [ ] Eins\n- [ ] Zwei\n- [ ] Drei' : k === 'Umsetzer' ? 'umsetzer' : 'Der Stall steht in `src/stall.js`.' + ' Er ist ausführlich beschrieben.'.repeat(saetze))).join('\n\n');
const WORTLAUT = '## Wortlaut des Eigentümers';

test('paket ausarbeiten bewahrt Original auch beim zweiten Durchgang', () => mitWelt(async ({ a, agent }) => {
  const nummer = a.neuesIssue({ titel: 'Brunnen', labels: ['idee'], body: 'Brunnen erhalten\r\n\r\n' + WORTLAUT + '\r\n\r\nGenau so.\r\n' });
  const fuss = '\n\n— 🤖 Claude\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_';
  const soll = paketText() + '\n\n' + WORTLAUT + '\n\n> Brunnen erhalten\n>\n> ' + WORTLAUT + '\n>\n> Genau so.' + fuss;
  const neu = paketText() + '\n\n' + WORTLAUT + '\n\n> Brunnen abreißen';
  erwarte(await agent(['paket', 'ausarbeiten', String(nummer), '--text', neu, '--bereit']), 0, /Der Wortlaut des Eigentümers steht als Zitat im Text/);
  assert.equal(a.issues.get(nummer).body, soll);
  assert.deepEqual(a.labels(nummer).sort(), ['bereit', 'eigentuemer']);
  // Vorlage des zweiten Durchgangs ist der Text aus GitHub samt Signatur, darin ein verfälschtes Zitat.
  erwarte(await agent(['paket', 'ausarbeiten', String(nummer), '--text', soll.replace('> Genau so.', '> Oder anders.')]), 0, /Der Wortlaut des Eigentümers steht als Zitat im Text/);
  assert.equal(a.issues.get(nummer).body, soll);
  assert.ok(a.labels(nummer).includes('eigentuemer'));
}));

test('Zitate füllen keine Mindestlänge', () => mitWelt(async ({ a, agent }) => {
  const body = 'Brunnen erhalten', nummer = a.neuesIssue({ titel: 'Brunnen', labels: ['idee'], body });
  const zitat = '\n\n' + WORTLAUT + '\n\n> ' + 'Der Eigentümer wünscht sich viel. '.repeat(60);
  const unveraendert = () => { assert.deepEqual(schreibend(a), []); assert.equal(a.issues.get(nummer).body, body); assert.deepEqual(a.labels(nummer), ['idee']); };
  erwarte(await agent(['paket', 'ausarbeiten', String(nummer), '--text', paketText(1) + zitat, '--bereit']), 1, /Nichts geändert\. Ohne die mitgelieferten Abschnitte „Wortlaut des Eigentümers“[\s\S]*Text hat \d+ Zeichen, verlangt sind mindestens 1500/);
  unveraendert();
  erwarte(await agent(['paket', 'ausarbeiten', String(nummer), '--text', paketText(1)]), 1, /Nichts geändert\. Der neue Text genügt dem Paket-Standard nicht/);
  unveraendert();
  // In einem offenen Codeblock fände der nächste Durchgang das Zitat nicht wieder.
  erwarte(await agent(['paket', 'ausarbeiten', String(nummer), '--text', paketText() + '\n\n```js\nlet offen;']), 1, /Nichts geändert\..*Codeblock/);
  unveraendert();
}));

// ---------- Lagebild ----------
test('lagebild --json: liest Issues, PRs, Kommentare und main aus der Attrappe und ordnet sie', () => mitWelt(async ({ a, agent }) => {
  const pr = a.neuerPr({ ki: 'chatgpt', titel: 'Fremder Fortschritt' });
  a.neuesIssue({ titel: 'Bereites Paket', labels: ['bereit', 'prio:1', 'ki:claude', 'bereich:technik'], body: 'Text.\n\n— 🤖 Claude' });
  const wunsch = a.neuesIssue({ titel: 'Wunsch', labels: ['eigentuemer'], body: 'Bitte mehr Hühner.' });
  const r = await agent('lagebild --json');
  erwarte(r, 0);
  const { lage, empfehlungen } = JSON.parse(r.stdout);
  assert.equal(lage.main.ci, 'gruen');
  assert.equal(lage.status.claude.leitung.zustand, 'frei');
  const gelesen = lage.prs.find(p => p.nummer === pr.nummer);
  assert.equal(gelesen.ci, 'gruen');
  assert.equal(gelesen.ki, 'chatgpt');
  assert.ok(Math.abs(gelesen.reviewSeitStunden - 8) < 0.1, 'Wartezeit seit der Anmeldung: ' + gelesen.reviewSeitStunden);
  assert.equal(lage.issues.find(i => i.nummer === wunsch).wartetAufAntwort, true);
  assert.deepEqual(lage.logbuch, ['2026-01-01 00:00 UTC · Claude → ChatGPT · Alter Eintrag']);
  const arten = empfehlungen.map(e => e.art);
  assert.ok(arten.indexOf('eigentuemer') < arten.indexOf('review') && arten.indexOf('review') < arten.indexOf('ausarbeiten'), arten.join(' '));
  assert.deepEqual(schreibend(a), [], 'das Lagebild liest nur');
}));

// ---------- Schutz der Umleitung ----------
test('JETTENBURG_API: andere Adressen als der eigene Rechner brechen ab, bevor etwas gesendet wird', () => mitWelt(async ({ a, agent }) => {
  const abgelehnt = [
    'https://example.com/', 'http://127.0.0.1.example.com/', 'http://localhost@example.com/', 'http://example.com:' + a.port + '/',
    'ftp://127.0.0.1/', 'kein-link',
    // Dieselbe Maschine, aber nicht in der Liste der erlaubten Namen: Käme eine Anfrage an, sähe die Attrappe sie.
    'http://0.0.0.0:' + a.port + '/'
  ];
  for (const adresse of abgelehnt) erwarte(await agent('lagebild', { api: adresse }), 1, /JETTENBURG_API gilt nur für Adressen auf dem eigenen Rechner.*Es wurde nichts gesendet/);
  assert.deepEqual(a.anfragen, [], 'bei der Attrappe ist keine Anfrage angekommen');
  // Erlaubt sind 127.0.0.1 und localhost, mit und ohne Schrägstrich am Ende.
  erwarte(await agent('lagebild', { api: a.url.slice(0, -1) }), 0, /LAGEBILD/);
  erwarte(await agent('lagebild', { api: 'http://localhost:' + a.port + '/' }), 0, /LAGEBILD/);
  assert.ok(a.anfragen.length > 0);
}));

// ---------- Aufräumen und kein Git-Fallback ----------
const alleOrdner = () => fs.readdirSync(os.tmpdir()).filter(n => n.startsWith('jettenburg-agent-')).sort();

test('mitWelt: scheitert der Aufbau, schließt die Attrappe und der Ordner wird gelöscht', async () => {
  const vorher = alleOrdner();
  let url = null;
  await assert.rejects(mitWelt(async () => assert.fail('darf nicht laufen'), { baue: (melde, a) => { url = a.url; return baueKopie(melde, true); } }), /git init/);
  assert.ok(url, 'der Aufbau lief');
  await assert.rejects(fetch(url + 'x', { headers: { connection: 'close' } }), 'die Attrappe lauscht nicht mehr');
  assert.deepEqual(alleOrdner(), vorher, 'kein Ordner jettenburg-agent-* bleibt liegen');
});

// Ein lokales nacktes Repo als origin der Kopie: Würde das Werkzeug über git schreiben, sähe man es dort.
function mitOrigin(kopie) {
  const nackt = fs.mkdtempSync(path.join(os.tmpdir(), 'jettenburg-origin-'));
  const g = (cwd, ...args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...LEER, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t.invalid' } }); assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr); return r.stdout; };
  g(nackt, 'init', '--quiet', '--bare', '-b', 'main');
  g(kopie.wurzel, 'remote', 'add', 'origin', nackt);
  fs.writeFileSync(path.join(kopie.wurzel, 'KOMMUNIKATION.md'), 'x\n');
  g(kopie.wurzel, 'add', 'KOMMUNIKATION.md'); g(kopie.wurzel, 'commit', '--quiet', '-m', 'start'); g(kopie.wurzel, 'push', '--quiet', 'origin', 'main');
  // GIT_TRACE hält jeden git-Aufruf des Werkzeugs fest, auch einen Löschversuch für einen Zweig, den es im Remote nicht gibt.
  const protokoll = path.join(nackt, 'git-trace.txt');
  return { nackt, trace: { GIT_TRACE: protokoll }, schreibversuche: () => (fs.existsSync(protokoll) ? fs.readFileSync(protokoll, 'utf8') : '').split('\n').filter(z => /\bgit\b.*\b(push|fetch)\b/.test(z)).join('\n'), zweige: () => g(nackt, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').trim().split('\n').filter(Boolean).sort(), g };
}

test('notiz: HTTP 403 beim Anlegen des Zweigs führt im Attrappenmodus nicht zu git push nach origin', () => mitWelt(async ({ a, agent, standard }) => {
  const o = mitOrigin(standard);
  try {
    a.erzwinge('POST', /^\/git\/refs$/, 403);
    const r = await agent(['notiz', 'Probe', '--text', 'Text', '--an', 'alle'], { env: o.trace });
    erwarte(r, 1, /Im Attrappenmodus kein Git-Zugriff auf origin/);
    assert.deepEqual(o.zweige(), ['main'], 'im Remote entstand kein Zweig');
    assert.equal(o.schreibversuche(), '', 'das Werkzeug schrieb nicht über git ins Remote');
  } finally { fs.rmSync(o.nackt, { recursive: true, force: true }); }
}));

test('notiz: scheitert das Löschen des Zweigs über die API, löscht das Werkzeug im Attrappenmodus nicht über git', () => mitWelt(async ({ a, agent, standard }) => {
  const o = mitOrigin(standard);
  try {
    a.erzwinge('DELETE', /^\/git\/refs\/heads\//, 403);
    erwarte(await agent(['notiz', 'Probe', '--text', 'Text', '--an', 'alle'], { env: o.trace }), 0);
    assert.equal(o.schreibversuche(), '', 'das Werkzeug schrieb nicht über git ins Remote (kein Löschen des Zweigs)');
  } finally { fs.rmSync(o.nackt, { recursive: true, force: true }); }
}));
