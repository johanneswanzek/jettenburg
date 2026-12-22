#!/usr/bin/env node
'use strict';
// Schreibt den Stand für das Dashboard des Eigentümers: welcher Agent arbeitet woran, und wie weit ist jedes Paket.
// tools/agent.js startet dieses Skript abgekoppelt nach jedem gelungenen Befehl. Danach meldet es die Sitzung jede Minute, solange ihr Container läuft.
// Ein Hook taugt dafür nicht: Sitzungen im Claude-Projekt starten außerhalb des Repos und laden .claude/settings.json nicht.
// Ziel ist /mnt/project-files/dashboard. Fehlt der Projektordner, geschieht nichts. Liest GitHub nur.
//   node tools/dashboard.js                     Stand sofort neu schreiben
//   node tools/dashboard.js --melde "<Befehl>"  Aufruf aus tools/agent.js, ohne Ausgabe und immer mit Exit 0
const { execFile, spawnSync } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const L = require('./agent-logik.js');
const konfig = require('./agent.config.json');

const MINUTE = 60000, STUNDE = 60 * MINUTE;
const TAKT = { puls: MINUTE, github: 55000, githubEilig: 30000 };
// Ein Lauf ohne eigene Meldung und ohne Puls ist nach zwei Stunden keine Nachricht mehr.
// Ohne neuen Befehl von agent.js endet die Wache nach zwei Stunden. Ein Gespräch ohne Lauf ruft agent.js nur beiläufig auf und meldet sich nie ab, dort viel früher.
const WACHE_HOECHSTENS = 2 * STUNDE, WACHE_OHNE_LAUF = 10 * MINUTE;
const STILL_NACH = 5 * MINUTE, AGENT_VERGESSEN = 24 * STUNDE, LAUF_VERGESSEN = 2 * STUNDE, FERTIG_VERGESSEN = 30 * MINUTE;
const wurzel = () => process.env.JETTENBURG_DASHBOARD || '/mnt/project-files/dashboard';

// ---------- Reine Logik (tests/unit/dashboard.test.js) ----------
const namen = labels => (labels || []).map(l => l.name || l);
const wert = (labels, art) => labels.find(l => l.startsWith(art + ':'))?.slice(art.length + 1) || null;
const paketAus = body => Number(/(?:closes|fixes|resolves|schließt|schliesst)\s+#(\d+)/i.exec(body || '')?.[1]) || null;

// Ein PR sagt mehr über den Stand als die Labels am Paket: Deshalb gilt er zuerst.
function phase(labels, pr) {
  if (pr) {
    if (pr.labels.includes('aenderungen')) return 'nacharbeit';
    return pr.labels.some(l => l.startsWith('review:')) && !pr.entwurf ? 'pruefung' : 'bau';
  }
  if (labels.includes('in-arbeit')) return 'bau';
  if (labels.includes('blockiert')) return 'blockiert';
  if (labels.includes('bereit')) return 'bereit';
  return 'idee';
}

// Ein Umsetzer hält sein Paket und ein Prüfer seinen PR mit einem Kommentar dort, in derselben Tabelle wie in den Status-Issues. Der jüngste gilt.
function anspruchAus(kommentare, rolle = 'umsetzung') {
  const kopf = new RegExp('^##\\s*🤖\\s*Claude\\s*·\\s*' + konfig.rollen[rolle].name + '\\s*·', 'u');
  const eigene = kommentare.filter(k => k.user?.login === konfig.eigentuemer && kopf.test(k.body || ''));
  return eigene.map(k => L.leseStatus(k.body, 'claude', rolle)).filter(Boolean).sort((a, b) => Date.parse(b.puls) - Date.parse(a.puls))[0] || null;
}

// issues und pulls: Antworten der GitHub-API. pruefungen: je PR-Nummer { ci, konflikt }. ansprueche: je Paket oder PR der Umsetzer, pruefer: je PR der Prüfer, beides aus anspruchAus.
function werteAus({ issues, offenePulls, geschlossenePulls, pruefungen = {}, ansprueche = {}, pruefer = {}, main = null, jetzt }) {
  const eigene = x => x.user?.login === konfig.eigentuemer;
  const prs = offenePulls.filter(eigene).map(p => ({
    nr: p.number, titel: p.title, zweig: p.head.ref, entwurf: !!p.draft, labels: namen(p.labels), paket: paketAus(p.body), seit: p.updated_at,
    ci: pruefungen[p.number]?.ci || null, konflikt: !!pruefungen[p.number]?.konflikt
  }));
  const statusNummern = new Set(Object.values(konfig.rollen).flatMap(r => Object.values(r.statusIssues)));
  const kurz = p => p && { nr: p.nr, ci: p.ci, konflikt: p.konflikt, zweig: p.zweig };
  const verwaltung = ['ki-status', 'logbuch', 'pause', 'extern'];
  const aufgaben = issues.filter(i => !i.pull_request && eigene(i) && !statusNummern.has(i.number) && !namen(i.labels).some(l => verwaltung.includes(l))).map(i => {
    const labels = namen(i.labels), pr = prs.find(p => p.paket === i.number);
    return { nr: i.number, art: 'issues', titel: i.title, phase: phase(labels, pr), prio: Number(wert(labels, 'prio')) || null, bereich: wert(labels, 'bereich'), ki: wert(labels, 'ki'), frage: labels.includes('frage-an-eigentuemer'), seit: pr?.seit || i.updated_at, pr: kurz(pr) || null };
  });
  // PRs ohne offenes Paket sind eigene Vorgänge, zum Beispiel aus einem Gespräch mit dem Eigentümer.
  for (const p of prs) if (!aufgaben.some(a => a.pr?.nr === p.nr))
    aufgaben.push({ nr: p.nr, art: 'pull', titel: p.titel, phase: phase([], p), prio: null, bereich: null, ki: wert(p.labels, 'ki'), frage: false, seit: p.seit, pr: kurz(p) });
  const gemergt = geschlossenePulls.filter(p => eigene(p) && p.merged_at && jetzt - Date.parse(p.merged_at) < 24 * STUNDE && !/^(Logbuch|Entscheidung):/.test(p.title))
    .sort((a, b) => Date.parse(b.merged_at) - Date.parse(a.merged_at)).map(p => ({ nr: p.number, titel: p.title, paket: paketAus(p.body), am: p.merged_at }));
  const lauf = (status, paket) => status && { ki: status.ki, rolle: status.rolle, zustand: status.zustand === 'wartet' ? 'wartet' : L.sperreZustand(status, jetzt, konfig.sperreMinuten), lauf: status.lauf, paket: status.paket || paket, zweig: status.zweig, puls: status.puls, seit: status.seit };
  const amPaket = [ansprueche, pruefer].flatMap(Object.entries).map(([nummer, status]) => lauf(status, Number(nummer))).filter(Boolean);
  const imStatusIssue = Object.entries(konfig.rollen).flatMap(([rolle, r]) => Object.entries(r.statusIssues).map(([ki, nummer]) => lauf(L.leseStatus(issues.find(i => i.number === nummer)?.body, ki, rolle), null)));
  // Bearbeitet eine Sitzung zwei Pakete nacheinander, gilt der jüngste Puls. Ein beendeter Anspruch verdeckt nie einen laufenden.
  const laeufe = [];
  for (const l of [...amPaket, ...imStatusIssue].filter(l => l && l.zustand !== 'frei').sort((a, b) => Date.parse(b.puls) - Date.parse(a.puls) || (b.paket ? 1 : 0) - (a.paket ? 1 : 0)))
    if (!laeufe.some(a => a.lauf === l.lauf)) laeufe.push(l);
  return { stand: new Date(jetzt).toISOString(), main, pause: issues.some(i => namen(i.labels).includes('pause')), aufgaben, gemergt, laeufe };
}

// Wer main repariert, hält statt eines Pakets das Status-Issue der Umsetzung.
const MAIN_REPARATUR = new Set(Object.values(konfig.rollen.umsetzung.statusIssues));
const zeitpunkt = ms => new Date(ms).toISOString();
// Verbindet die Meldungen der Sitzungen mit den Läufen und Paketen aus GitHub.
function agentenListe(meldungen, github, jetzt) {
  const laeufe = github?.laeufe || [], aufgaben = github?.aufgaben || [];
  const aufgabeVon = (paket, zweig) => (paket && aufgaben.find(a => a.nr === paket || a.pr?.nr === paket)) || (zweig && aufgaben.find(a => a.pr?.zweig === zweig)) || null;
  const liste = meldungen.filter(m => jetzt - Date.parse(m.puls) < AGENT_VERGESSEN).map(m => {
    const lauf = laeufe.find(l => l.lauf === m.link), stillAb = Date.parse(m.puls) + STILL_NACH;
    const zustand = m.zustand === 'arbeitet' && jetzt > stillAb ? 'still' : m.zustand;
    // Die Sitzung kennt ihren Vorgang selbst, GitHub hinkt hinterher. Nur Meldungen älterer Werkzeuge nennen keinen.
    const vorgang = m.vorgang === undefined ? lauf?.paket : m.vorgang, rolle = (m.imLauf && m.rolle) || lauf?.rolle || m.rolle || null;
    return { ...m, zustand, stillAb: zeitpunkt(stillAb), ki: 'claude', rolle, aufgabe: MAIN_REPARATUR.has(vorgang) ? null : aufgabeVon(vorgang, m.zweig)?.nr || vorgang || null };
  }).map((a, i, alle) => {
    // Wer nicht mehr arbeitet, bleibt nur stehen, solange seine Aufgabe offen ist, je Aufgabe der jüngste Umsetzer. Prüfer warten auf nichts. Sonst ist er nach kurzer Zeit fertig.
    // Die Seite wertet wegAb selbst aus, denn nach der letzten Sitzung schreibt hier niemand mehr.
    const hatOffene = a.rolle !== 'leitung' && aufgaben.some(x => x.nr === a.aufgabe) && !alle.some(b => b !== a && b.aufgabe === a.aufgabe && b.rolle !== 'leitung' && Date.parse(b.puls) > Date.parse(a.puls));
    return { ...a, wegAb: a.zustand === 'arbeitet' || hatOffene ? null : zeitpunkt(Date.parse(a.puls) + FERTIG_VERGESSEN) };
  }).filter(a => !a.wegAb || jetzt < Date.parse(a.wegAb));
  // Läufe ohne eigene Meldung: ChatGPT und Sitzungen, die vor diesem Hook begannen.
  for (const l of laeufe) if (!meldungen.some(m => m.link === l.lauf) && jetzt - Date.parse(l.puls) < LAUF_VERGESSEN)
    liste.push({ sitzung: null, link: /^https:\/\/claude\.ai\//.test(l.lauf || '') ? l.lauf : null, zweig: l.zweig, zustand: { aktiv: 'arbeitet', wartet: 'wartet' }[l.zustand] || 'still', stillAb: zeitpunkt(Date.parse(l.puls) + konfig.sperreMinuten * MINUTE), beginn: l.seit, puls: l.puls, tut: null, commit: null, ki: l.ki, rolle: l.rolle, aufgabe: aufgabeVon(l.paket, l.zweig)?.nr || l.paket });
  const rang = { arbeitet: 0, still: 1, wartet: 2 };
  return liste.sort((a, b) => rang[a.zustand] - rang[b.zustand] || Date.parse(b.puls) - Date.parse(a.puls));
}

const TAETIGKEIT = {
  lagebild: 'liest das Lagebild', 'lauf start': 'beginnt einen Lauf', 'paket nehmen': 'baut ein Paket', 'paket ausarbeiten': 'arbeitet Pakete aus', 'paket neu': 'legt ein Paket an', 'paket abgeben': 'gibt ein Paket zurück',
  'pr gegenlesung': 'hält die Gegenlesung fest', 'pr anmelden': 'hat einen Pull Request zur Prüfung angemeldet', 'pr urteil': 'prüft Pull Requests', 'pr mergen': 'mergt Pull Requests', notiz: 'schreibt einen Bericht', entscheidung: 'hält eine Entscheidung fest'
};
// Start und Lagebild sagen nicht, was danach geschieht. Das sagt der Vorgang, den die Marke des Laufs nennt.
function taetigkeit(befehl, marke, bisher) {
  const imLauf = !marke ? null : marke.pruefung ? 'prüft einen Pull Request' : MAIN_REPARATUR.has(marke.vorgang) ? 'repariert main' : marke.vorgang ? 'setzt um' : marke.rolle === 'leitung' ? 'plant' : null;
  return (['lauf start', 'lagebild'].includes(befehl) && imLauf) || TAETIGKEIT[befehl] || bisher || imLauf;
}
// Wer seinen Pull Request angemeldet hat, wartet auf die Prüfung, auch wenn danach noch ein Bericht folgt. Das steht in der Marke des Laufs.
const ruht = (befehl, marke) => befehl === 'lauf ende' || befehl === 'pr anmelden' || marke?.zustand === 'wartet';

// ---------- Dateien ----------
const lies = datei => { try { return JSON.parse(fs.readFileSync(datei, 'utf8')); } catch { return null; } };
// Erst daneben schreiben, dann umbenennen: So liest das Dashboard nie eine halbe Datei.
function schreibe(datei, inhalt) {
  const neben = datei + '.' + (sitzung() || 'ohne') + '-' + process.pid + '.neu';
  fs.writeFileSync(neben, JSON.stringify(inhalt));
  fs.renameSync(neben, datei);
}
const sitzung = () => (process.env.CLAUDE_CODE_REMOTE_SESSION_ID || '').replace(/^cse_/, 'session_').replace(/[^\w-]/g, '') || null;

const git = (...args) => { const r = spawnSync('git', args, { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 5000 }); return r.status === 0 ? r.stdout.trim() : ''; };
const marke = id => { const m = lies(path.join(git('rev-parse', '--absolute-git-dir') || os.tmpdir(), 'jettenburg-lauf.json')); return m?.lauf?.endsWith(id) ? m : null; };
const agentenDatei = (ordner, id) => path.join(ordner, 'agenten', id + '.json');

// befehl null: Puls der Wache. Er ändert nur, was sich ohne neuen Befehl ändern kann.
function meldeAgent(ordner, id, befehl, jetzt) {
  const datei = agentenDatei(ordner, id), alt = lies(datei), zeit = zeitpunkt(jetzt), lauf = marke(id), ende = ruht(befehl, lauf);
  const neu = {
    sitzung: id, link: 'https://claude.ai/code/' + id, rolle: lauf?.rolle || alt?.rolle || null, zweig: git('branch', '--show-current') || null,
    zustand: ende ? 'wartet' : 'arbeitet', beginn: alt?.beginn || zeit, puls: zeit, befehlAm: befehl === null ? alt?.befehlAm || zeit : zeit,
    vorgang: lauf?.pruefung || lauf?.vorgang || null, tut: ende ? null : taetigkeit(befehl, lauf, alt?.tut), commit: git('log', '-1', '--format=%s', 'origin/' + konfig.hauptzweig + '..HEAD').slice(0, 120) || null, imLauf: !!lauf
  };
  // Kam während dieses Pulses ein Befehl, etwa lauf ende, gilt der.
  if (befehl === null && alt && lies(datei)?.befehlAm !== alt.befehlAm) return;
  schreibe(datei, neu);
}
// Soll die Wache weiter melden? Nein, sobald der Lauf beendet ist oder lange kein Befehl mehr kam.
const wacht = (agent, jetzt) => agent?.zustand === 'arbeitet' && jetzt - Date.parse(agent.befehlAm) < (agent.imLauf ? WACHE_HOECHSTENS : WACHE_OHNE_LAUF);

// ---------- GitHub ----------
const rufe = promisify(execFile);
const api = async pfad => JSON.parse((await rufe('gh', ['api', 'repos/' + konfig.repo + pfad], { maxBuffer: 1 << 26, timeout: 8000 })).stdout);
// Zeitlich aufsteigend, je 100: Die jüngsten stehen auf der letzten Seite.
const juengsteKommentare = (nummer, anzahl) => api('/issues/' + nummer + '/comments?per_page=100&page=' + Math.max(1, Math.ceil(anzahl / 100)));
async function holeGithub(jetzt) {
  const offeneIssues = async () => {
    const alle = [];
    for (let seite = 1; seite <= 5; seite++) { const teil = await api('/issues?state=open&per_page=100&page=' + seite); alle.push(...teil); if (teil.length < 100) break; }
    return alle;
  };
  const ciVon = async ref => L.ciUrteil((await api('/commits/' + ref + '/check-runs?per_page=100&filter=all')).check_runs, konfig.ciPruefungen);
  const [issues, offenePulls, geschlossenePulls, main] = await Promise.all([
    offeneIssues(), api('/pulls?state=open&per_page=100'), api('/pulls?state=closed&sort=updated&direction=desc&per_page=60'), ciVon(konfig.hauptzweig).catch(() => null)
  ]);
  const pruefungen = Object.fromEntries(await Promise.all(offenePulls.map(async p => {
    const [ci, einzeln] = await Promise.all([ciVon(p.head.sha).catch(() => null), api('/pulls/' + p.number).catch(() => null)]);
    const kommentare = einzeln?.comments ? await juengsteKommentare(p.number, einzeln.comments).catch(() => []) : [];
    return [p.number, { ci, konflikt: einzeln?.mergeable_state === 'dirty', umsetzer: anspruchAus(kommentare), pruefer: anspruchAus(kommentare, 'leitung') }];
  })));
  const inArbeit = issues.filter(i => !i.pull_request && namen(i.labels).includes('in-arbeit'));
  const ansprueche = Object.fromEntries(await Promise.all(inArbeit.map(async i => [i.number, anspruchAus(await juengsteKommentare(i.number, i.comments))])));
  const amPull = feld => Object.fromEntries(Object.entries(pruefungen).map(([nr, p]) => [nr, p[feld]]));
  return werteAus({ issues, offenePulls, geschlossenePulls, pruefungen, ansprueche: { ...ansprueche, ...amPull('umsetzer') }, pruefer: amPull('pruefer'), main, jetzt });
}

// Getrennte Dateien, damit sich gleichzeitige Sitzungen nichts überschreiben: github.json schreibt nur, wer gerade abgefragt hat,
// stand.json mit den Agenten schreibt jede Sitzung.
async function schreibeStand(ordner, jetzt, frist, hole = holeGithub) {
  const datei = name => path.join(ordner, name + '.json');
  // Der Versuch zählt, nicht der Erfolg: So fragen gleichzeitige Sitzungen nicht alle zugleich, und ein Ausfall löst keine Dauerabfrage aus.
  const alt = lies(datei('versuch'));
  if (jetzt - Date.parse(alt?.am || 0) >= frist) {
    const am = zeitpunkt(jetzt);
    schreibe(datei('versuch'), { am, fehler: alt?.fehler || null });
    let eigener = null, fehler = null;
    try { eigener = await hole(jetzt); } catch (e) { fehler = String(e.stderr || e.message).slice(0, 200); }
    // Während des Abrufs kann eine andere Sitzung einen jüngeren Stand geschrieben haben. Der jüngere gilt.
    // Ein Ausfall von GitHub löscht nichts: Der letzte Stand bleibt stehen, samt seiner Zeit.
    if (eigener && !(Date.parse(lies(datei('github'))?.stand || 0) > jetzt)) schreibe(datei('github'), eigener);
    if (!(Date.parse(lies(datei('versuch'))?.am || 0) > jetzt)) schreibe(datei('versuch'), { am, fehler });
  }
  const agentenOrdner = path.join(ordner, 'agenten'), meldungen = [];
  for (const name of fs.readdirSync(agentenOrdner).filter(n => n.endsWith('.json'))) {
    const m = lies(path.join(agentenOrdner, name));
    if (m && jetzt - Date.parse(m.puls) > 2 * AGENT_VERGESSEN) fs.rmSync(path.join(agentenOrdner, name), { force: true });
    else if (m) meldungen.push(m);
  }
  const github = lies(datei('github'));
  // Ist die Datei nur gerade nicht lesbar, fehlte jedem Agenten seine Aufgabe. Dann lieber den vorigen Stand stehen lassen.
  if (!github && fs.existsSync(datei('github'))) return;
  schreibe(datei('stand'), { version: 2, stand: zeitpunkt(jetzt), repo: konfig.repo, fehler: lies(datei('versuch'))?.fehler || null, agenten: agentenListe(meldungen, github, jetzt) });
}

// Je Container wacht ein Prozess. Der spätere tritt zurück, wenn der frühere noch lebt.
function wirdWache(id) {
  const datei = path.join(os.tmpdir(), 'jettenburg-leitstand-' + id + '.pid'), pid = Number((() => { try { return fs.readFileSync(datei, 'utf8'); } catch { return 0; } })());
  if (pid) try { process.kill(pid, 0); return false; } catch { /* lebt nicht mehr */ }
  fs.writeFileSync(datei, String(process.pid));
  return true;
}
async function melde(ordner, befehl) {
  const id = sitzung();
  if (!id) return;
  meldeAgent(ordner, id, befehl, Date.now());
  const lesend = ['lagebild', 'lauf puls'].includes(befehl);
  await schreibeStand(ordner, Date.now(), lesend ? TAKT.github : TAKT.githubEilig);
  if (!wacht(lies(agentenDatei(ordner, id)), Date.now()) || !wirdWache(id)) return;
  for (let blind = 0;;) {
    await new Promise(weiter => setTimeout(weiter, TAKT.puls));
    const agent = lies(agentenDatei(ordner, id));
    if (!agent && ++blind < 5) continue;
    if (!wacht(agent, Date.now())) return;
    blind = 0;
    // Ein einzelner Fehlschlag, etwa am Netzlaufwerk, beendet die Wache nicht.
    try { meldeAgent(ordner, id, null, Date.now()); await schreibeStand(ordner, Date.now(), TAKT.github); } catch { /* nächster Puls */ }
  }
}

async function haupt() {
  const ordner = wurzel(), stelle = process.argv.indexOf('--melde');
  if (!fs.existsSync(path.dirname(ordner))) return stelle > 0 ? undefined : console.log('Kein Projektordner, nichts geschrieben.');
  fs.mkdirSync(path.join(ordner, 'agenten'), { recursive: true });
  if (process.argv.includes('--hook')) return; // Sitzungen mit den Einstellungen aus #232
  if (stelle > 0) return melde(ordner, process.argv[stelle + 1] || '');
  await schreibeStand(ordner, Date.now(), 0);
  console.log('Stand geschrieben: ' + path.join(ordner, 'stand.json'));
}

if (require.main === module) haupt().catch(fehler => { if (process.argv.includes('--melde')) return; console.error(fehler.message); process.exitCode = 1; });

module.exports = { phase, anspruchAus, werteAus, agentenListe, paketAus, taetigkeit, meldeAgent, ruht, wacht, schreibeStand };
