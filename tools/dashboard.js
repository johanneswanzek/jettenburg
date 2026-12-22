#!/usr/bin/env node
'use strict';
// Schreibt den Stand für das Dashboard des Eigentümers: welcher Agent arbeitet woran, und wie weit ist jedes Paket.
// Läuft als Hook in jeder Claude-Sitzung (.claude/settings.json) und schreibt nach /mnt/project-files/dashboard. Fehlt dieser Ordner, geschieht nichts.
// Liest GitHub nur. Ein Fehler hier darf keine Arbeit stören: Der Hook endet immer mit 0 und ohne Ausgabe.
//   node tools/dashboard.js          Stand sofort neu schreiben
//   node tools/dashboard.js --hook   Aufruf aus dem Hook, Ereignis als JSON auf stdin
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs');
const path = require('node:path');
const L = require('./agent-logik.js');
const konfig = require('./agent.config.json');

const MINUTE = 60000, STUNDE = 60 * MINUTE;
const TAKT = { agent: 20000, github: MINUTE, githubEilig: 10000 };
// Ein Lauf ohne eigene Meldung und ohne Puls ist nach zwei Stunden keine Nachricht mehr.
const STILL_NACH = 15 * MINUTE, AGENT_VERGESSEN = 24 * STUNDE, LAUF_VERGESSEN = 2 * STUNDE, FERTIG_VERGESSEN = 30 * MINUTE;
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

// Halten mehrere Umsetzer je ein Paket, steht ihr Stand als Kommentar am Paket, in derselben Tabelle wie in den Status-Issues. Der jüngste gilt.
function anspruchAus(kommentare) {
  const eigene = kommentare.filter(k => k.user?.login === konfig.eigentuemer && /^##\s*🤖\s*Claude\s*·\s*Umsetzung\s*·/u.test(k.body || ''));
  return eigene.map(k => L.leseStatus(k.body, 'claude', 'umsetzung')).filter(Boolean).sort((a, b) => Date.parse(b.puls) - Date.parse(a.puls))[0] || null;
}

// issues und pulls: Antworten der GitHub-API. pruefungen: je PR-Nummer { ci, konflikt }. ansprueche: je Paket das Ergebnis von anspruchAus.
function werteAus({ issues, offenePulls, geschlossenePulls, pruefungen = {}, ansprueche = {}, main = null, jetzt }) {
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
  for (const p of prs) if (!aufgaben.some(a => a.nr === p.paket))
    aufgaben.push({ nr: p.nr, art: 'pull', titel: p.titel, phase: phase([], p), prio: null, bereich: null, ki: wert(p.labels, 'ki'), frage: false, seit: p.seit, pr: kurz(p) });
  const gemergt = geschlossenePulls.filter(p => eigene(p) && p.merged_at && jetzt - Date.parse(p.merged_at) < 24 * STUNDE && !/^(Logbuch|Entscheidung):/.test(p.title))
    .sort((a, b) => Date.parse(b.merged_at) - Date.parse(a.merged_at)).map(p => ({ nr: p.number, titel: p.title, paket: paketAus(p.body), am: p.merged_at }));
  const lauf = (status, paket) => status && { ki: status.ki, rolle: status.rolle, zustand: L.sperreZustand(status, jetzt, konfig.sperreMinuten), lauf: status.lauf, paket: status.paket || paket, zweig: status.zweig, puls: status.puls, seit: status.seit };
  const amPaket = Object.entries(ansprueche).map(([nummer, status]) => lauf(status, Number(nummer))).filter(Boolean);
  const imStatusIssue = Object.entries(konfig.rollen).flatMap(([rolle, r]) => Object.entries(r.statusIssues).map(([ki, nummer]) => lauf(L.leseStatus(issues.find(i => i.number === nummer)?.body, ki, rolle), null)));
  // Bearbeitet eine Sitzung zwei Pakete nacheinander, gilt der jüngste Puls. Ein beendeter Anspruch verdeckt nie einen laufenden.
  const laeufe = [];
  for (const l of [...amPaket, ...imStatusIssue].filter(l => l && l.zustand !== 'frei').sort((a, b) => Date.parse(b.puls) - Date.parse(a.puls) || (b.paket ? 1 : 0) - (a.paket ? 1 : 0)))
    if (!laeufe.some(a => a.lauf === l.lauf)) laeufe.push(l);
  return { stand: new Date(jetzt).toISOString(), main, pause: issues.some(i => namen(i.labels).includes('pause')), aufgaben, gemergt, laeufe };
}

const zeitpunkt = ms => new Date(ms).toISOString();
// Verbindet die Meldungen der Sitzungen mit den Läufen und Paketen aus GitHub.
function agentenListe(meldungen, github, jetzt) {
  const laeufe = github?.laeufe || [], aufgaben = github?.aufgaben || [];
  const aufgabeVon = (paket, zweig) => (paket && aufgaben.find(a => a.nr === paket || a.pr?.nr === paket)) || (zweig && aufgaben.find(a => a.pr?.zweig === zweig)) || null;
  const liste = meldungen.filter(m => jetzt - Date.parse(m.puls) < AGENT_VERGESSEN).map(m => {
    const lauf = laeufe.find(l => l.lauf === m.link), stillAb = Date.parse(m.puls) + STILL_NACH;
    const zustand = m.zustand === 'arbeitet' && jetzt > stillAb ? 'still' : m.zustand;
    return { ...m, zustand, stillAb: zeitpunkt(stillAb), ki: 'claude', rolle: lauf?.rolle || m.rolle || null, aufgabe: aufgabeVon(lauf?.paket, m.zweig)?.nr || lauf?.paket || null };
  }).map((a, i, alle) => {
    // Wer nicht mehr arbeitet, bleibt nur stehen, solange seine Aufgabe offen ist, je Aufgabe der jüngste. Sonst ist er nach kurzer Zeit fertig.
    // Die Seite wertet wegAb selbst aus, denn nach der letzten Sitzung schreibt hier niemand mehr.
    const hatOffene = aufgaben.some(x => x.nr === a.aufgabe) && !alle.some(b => b !== a && b.aufgabe === a.aufgabe && Date.parse(b.puls) > Date.parse(a.puls));
    return { ...a, wegAb: a.zustand === 'arbeitet' || hatOffene ? null : zeitpunkt(Date.parse(a.puls) + FERTIG_VERGESSEN) };
  }).filter(a => !a.wegAb || jetzt < Date.parse(a.wegAb));
  // Läufe ohne eigene Meldung: ChatGPT und Sitzungen, die vor diesem Hook begannen.
  for (const l of laeufe) if (!meldungen.some(m => m.link === l.lauf) && jetzt - Date.parse(l.puls) < LAUF_VERGESSEN)
    liste.push({ sitzung: null, link: /^https:\/\/claude\.ai\//.test(l.lauf || '') ? l.lauf : null, zweig: l.zweig, zustand: l.zustand === 'aktiv' ? 'arbeitet' : 'still', stillAb: zeitpunkt(Date.parse(l.puls) + konfig.sperreMinuten * MINUTE), beginn: l.seit, puls: l.puls, tut: null, helfer: null, ki: l.ki, rolle: l.rolle, aufgabe: aufgabeVon(l.paket, l.zweig)?.nr || l.paket });
  const rang = { arbeitet: 0, still: 1, wartet: 2 };
  return liste.sort((a, b) => rang[a.zustand] - rang[b.zustand] || Date.parse(b.puls) - Date.parse(a.puls));
}

const WERKZEUGE = { Read: 'liest Dateien', Grep: 'sucht im Code', Glob: 'sucht im Code', Edit: 'ändert Dateien', Write: 'schreibt Dateien', Agent: 'beauftragt einen Helfer', Task: 'beauftragt einen Helfer', Skill: 'lädt eine Anleitung' };
function taetigkeit(ereignis) {
  const name = ereignis.tool_name || '';
  if (name === 'Bash') return String(ereignis.tool_input?.description || 'führt einen Befehl aus').slice(0, 100);
  return WERKZEUGE[name] || null;
}
// Ändert dieser Aufruf vermutlich etwas auf GitHub? Dann soll das Dashboard nicht bis zum nächsten Takt warten.
const eilig = ereignis => ereignis.hook_event_name !== 'PostToolUse' || /agent\.js\s+(paket|pr|lauf (start|ende))|git push|gh api .*-X (POST|PUT|PATCH|DELETE)/.test(ereignis.tool_input?.command || '');

// ---------- Dateien ----------
const lies = datei => { try { return JSON.parse(fs.readFileSync(datei, 'utf8')); } catch { return null; } };
// Erst daneben schreiben, dann umbenennen: So liest das Dashboard nie eine halbe Datei.
function schreibe(datei, inhalt) {
  const neben = datei + '.' + (sitzung() || 'ohne') + '-' + process.pid + '.neu';
  fs.writeFileSync(neben, JSON.stringify(inhalt));
  fs.renameSync(neben, datei);
}
const sitzung = () => (process.env.CLAUDE_CODE_REMOTE_SESSION_ID || '').replace(/^cse_/, 'session_').replace(/[^\w-]/g, '') || null;

function meldeAgent(ordner, ereignis, jetzt) {
  const id = sitzung();
  if (!id) return false;
  const datei = path.join(ordner, 'agenten', id + '.json');
  const alt = lies(datei), ruht = ereignis.hook_event_name === 'Stop';
  if (!ruht && alt?.zustand === 'arbeitet' && jetzt - Date.parse(alt.puls) < TAKT.agent) return false;
  const kopf = (() => { try { return fs.readFileSync(path.join(__dirname, '..', '.git', 'HEAD'), 'utf8'); } catch { return ''; } })();
  const zeit = new Date(jetzt).toISOString();
  schreibe(datei, {
    sitzung: id, link: 'https://claude.ai/code/' + id, rolle: marke(id)?.rolle || alt?.rolle || null,
    zweig: /^ref: refs\/heads\/(.+)/.exec(kopf)?.[1] || null, zustand: ruht ? 'wartet' : 'arbeitet', beginn: alt?.beginn || zeit, puls: zeit,
    tut: ruht ? null : taetigkeit(ereignis), helfer: ruht ? null : ereignis.agent_type || null
  });
  return true;
}
const marke = id => { const m = lies(path.join(__dirname, '..', '.git', 'jettenburg-lauf.json')); return m?.lauf?.endsWith(id) ? m : null; };

// ---------- GitHub ----------
const rufe = promisify(execFile);
const api = async pfad => JSON.parse((await rufe('gh', ['api', 'repos/' + konfig.repo + pfad], { maxBuffer: 1 << 26, timeout: 20000 })).stdout);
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
    return [p.number, { ci, konflikt: einzeln?.mergeable_state === 'dirty' }];
  })));
  const inArbeit = issues.filter(i => !i.pull_request && namen(i.labels).includes('in-arbeit'));
  // Zeitlich aufsteigend, je 100: Die jüngsten stehen auf der letzten Seite.
  const ansprueche = Object.fromEntries(await Promise.all(inArbeit.map(async i => [i.number, anspruchAus(await api('/issues/' + i.number + '/comments?per_page=100&page=' + Math.max(1, Math.ceil(i.comments / 100))))])));
  return werteAus({ issues, offenePulls, geschlossenePulls, pruefungen, ansprueche, main, jetzt });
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

async function haupt() {
  const ordner = wurzel(), hook = process.argv.includes('--hook');
  if (!fs.existsSync(path.dirname(ordner))) return hook ? undefined : console.log('Kein Projektordner, nichts geschrieben.');
  const ereignis = hook ? JSON.parse(fs.readFileSync(0, 'utf8') || '{}') : {};
  fs.mkdirSync(path.join(ordner, 'agenten'), { recursive: true });
  const jetzt = Date.now(), sofort = !hook || eilig(ereignis);
  const gemeldet = hook && meldeAgent(ordner, ereignis, jetzt);
  if (!gemeldet && !sofort) return;
  await schreibeStand(ordner, jetzt, !hook ? 0 : sofort ? TAKT.githubEilig : TAKT.github);
  if (!hook) console.log('Stand geschrieben: ' + path.join(ordner, 'stand.json'));
}

if (require.main === module) haupt().catch(fehler => { if (process.argv.includes('--hook')) return; console.error(fehler.message); process.exitCode = 1; });

module.exports = { phase, anspruchAus, werteAus, agentenListe, taetigkeit, eilig, paketAus, meldeAgent, schreibeStand };
