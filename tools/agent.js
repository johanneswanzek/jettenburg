#!/usr/bin/env node
'use strict';
// Koordinationswerkzeug für die beiden KIs. Ein Befehl je Schritt, damit kein Lauf die Regeln aus dem Kopf nachbauen muss.
// Spricht über `gh api` mit GitHub, ersatzweise direkt mit GH_TOKEN oder GITHUB_TOKEN. Regeln: docs/ZUSAMMENARBEIT.md.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const L = require('./agent-logik.js');
const G = require('./agent-git.js');
const konfig = require('./agent.config.json');

const WURZEL = path.resolve(__dirname, '..');
const R = 'repos/' + konfig.repo;
const HILFE = `Aufruf: node tools/agent.js <befehl> [--ki claude|chatgpt] [--rolle leitung|umsetzung]   (oder Umgebungsvariablen JETTENBURG_KI und JETTENBURG_ROLLE)

  lagebild                         (beide) Lage und empfohlene Schritte in Rangfolge. Immer zuerst. Ohne Rolle: je ein Block für Leitung und Umsetzung.
  lauf start [--lauf KENNUNG]      (beide) Lauf-Sperre der Rolle nehmen und Lagebild zeigen. Ohne Rolle gilt leitung. Exit 3: anderer Lauf dieser Rolle aktiv. Exit 4: Pause.
  lauf puls [--paket N] [--notiz T]  (beide) Herzschlag. Mindestens alle 20 Minuten (in Claude Code erledigt das ein Hook). Exit 3: Sperre verloren. Exit 4: Pause.
  lauf ende [--notiz T]            (beide) Eigene Sperre freigeben.
  paket neu "Titel" --text T [--fuer claude|chatgpt] [--bereich B] [--prio 1-3] [--idee|--frage]   (leitung, mit --idee oder --frage beide) Arbeitspaket als Issue anlegen. Ohne --idee und --frage nur, wenn der Text dem Paket-Standard genügt (docs/PAKETVORLAGE.md). --frage: Frage an den Eigentümer.
  paket ausarbeiten N --datei PFAD [--bereit]   (leitung) Text eines Pakets durch eine Fassung nach dem Paket-Standard ersetzen. Der Wortlaut des Eigentümers bleibt als Zitat erhalten. --bereit: aus idee wird bereit.
  paket nehmen N                   (umsetzung) Arbeitspaket übernehmen (Labels, Kommentar, Status). Nur, wenn es dem Paket-Standard genügt.
  paket abgeben N --grund T        (umsetzung) Paket zurück in den Vorrat.
  pr anmelden N [--risiko hoch]    (umsetzung) PR kennzeichnen und zum Review anmelden: review:<ki> nennt, wer prüft (PRs von Claude: Claude selbst, E-014). Die Wartezeit beginnt neu. Setzt risiko:hoch von selbst, wenn der PR CI, Merge-Regeln oder Auslieferung berührt.
  pr urteil N --freigabe --stand SHA --text T   (leitung) Freigabe am PR der anderen KI. SHA: der Commit, den du geprüft hast.
  pr urteil N --aenderungen --text T            (leitung) Änderungswünsche am PR der anderen KI. Am eigenen PR: Nacharbeit an die eigene Umsetzung (Label aenderungen, das Review-Label fällt weg bis zur neuen Anmeldung). Freigeben darf man eigene PRs nie.
  pr gegenlesung N --stand SHA --text T   (beide) Befund der unabhängigen Gegenlesung am eigenen PR festhalten (Pflicht vor --selbst und --notfall).
  pr mergen N [--selbst|--notfall] (leitung) PR nach den Regeln mergen (Squash). Prüft Herkunft, CI, Urteil, Gegenlesung, Wartezeit und Risiko. Wer in eigenpruefung steht (Claude, E-014), mergt eigene PRs mit --selbst nach den dort genannten Stunden, auch risiko:hoch. Sonst gilt die lange Wartezeit, kürzer und auch für risiko:hoch nur, wenn die andere KI abwesend ist (E-012).
  notiz "Betreff" --text T [--an claude|chatgpt|alle]   (beide) Eintrag in KOMMUNIKATION.md (sofort auf main).
  entscheidung "Titel" --text T    (leitung) Eintrag in docs/ENTSCHEIDUNGEN.md (sofort auf main).
  einrichten                       (beide) Labels und Status-Issues je KI und Rolle anlegen (einmalig, wiederholbar).

Texte lassen sich statt mit --text auch mit --datei PFAD übergeben. Die Lauf-Kennung kommt aus --lauf, sonst aus JETTENBURG_LAUF oder der Sitzung.
Die Rolle kommt aus --rolle, sonst aus JETTENBURG_ROLLE, sonst aus dem laufenden Lauf dieser Sitzung (lauf start merkt sie sich).`;

// ---------- Aufrufzeile ----------
const { opt, worte } = L.leseAufruf(process.argv.slice(2));
const ende = (code, text) => { if (text) (code ? console.error : console.log)(text); process.exitCode = code; process.exit(code); };
const ich = () => {
  const ki = opt.ki || process.env.JETTENBURG_KI;
  if (!konfig.kis[ki]) ende(1, 'Kennung fehlt. --ki claude oder --ki chatgpt angeben (oder JETTENBURG_KI setzen).');
  return ki;
};
// In welcher Rolle? Die Regel steht in rolleVon (tools/agent-logik.js). null: unbekannt.
const rolle = () => {
  const r = L.rolleVon({ angabe: opt.rolle, umgebung: process.env.JETTENBURG_ROLLE, marke: liesMarke(), sitzung: sitzungsKennung(), rollen: konfig.rollen, jetzt: Date.now(), minuten: konfig.sperreMinuten });
  if (r === undefined) ende(1, 'Unbekannte Rolle. Erlaubt: --rolle ' + Object.keys(konfig.rollen).join(' oder --rolle ') + ' (oder JETTENBURG_ROLLE).');
  return r;
};
const rollenName = r => konfig.rollen[r].name;
const text = () => opt.datei ? fs.readFileSync(opt.datei, 'utf8').trim() : typeof opt.text === 'string' ? opt.text.trim() : ende(1, '--text oder --datei fehlt.');
const liste = punkte => punkte.map(p => '  - ' + p).join('\n');
const signatur = ki => '\n\n— 🤖 ' + konfig.kis[ki].name + (ki === 'claude' ? '\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_' : '');
const warte = ms => new Promise(weiter => setTimeout(weiter, ms));
const git = (...args) => { const r = spawnSync('git', args, { cwd: WURZEL, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : ''; };

// ---------- GitHub ----------
// Für Tests: JETTENBURG_API leitet alle Anfragen an eine Attrappe auf dem eigenen Rechner um (tests/unit/github-attrappe.js).
// Andere Adressen werden abgewiesen, bevor etwas gesendet wird. So gehen weder Schreibzugriffe noch Zugangsdaten an einen fremden Server.
const attrappe = (() => {
  const roh = process.env.JETTENBURG_API;
  if (!roh) return null;
  let adresse = null;
  try { adresse = new URL(roh); } catch { /* wird unten abgewiesen */ }
  if (!adresse || !/^https?:$/.test(adresse.protocol) || !['127.0.0.1', 'localhost'].includes(adresse.hostname))
    ende(1, 'JETTENBURG_API gilt nur für Adressen auf dem eigenen Rechner (127.0.0.1 oder localhost). Es wurde nichts gesendet.');
  return adresse.href.replace(/\/?$/, '/');
})();
let ghVorhanden = attrappe ? false : null;
async function api(methode, pfad, daten) {
  if (ghVorhanden === null) ghVorhanden = spawnSync('gh', ['--version']).status === 0;
  if (ghVorhanden) {
    const args = ['api', '-X', methode, pfad];
    const r = spawnSync('gh', daten === undefined ? args : [...args, '--input', '-'], { input: daten === undefined ? undefined : JSON.stringify(daten), encoding: 'utf8', maxBuffer: 1 << 26 });
    if (r.status !== 0) {
      const fehler = new Error((r.stderr || r.stdout || 'gh api fehlgeschlagen').trim().slice(0, 500));
      fehler.status = Number(/HTTP (\d+)/.exec(r.stderr || '')?.[1]) || 0;
      throw fehler;
    }
    return r.stdout.trim() ? JSON.parse(r.stdout) : null;
  }
  const token = attrappe ? null : process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (!token && !attrappe) throw new Error('Weder die GitHub-CLI (gh) noch GH_TOKEN/GITHUB_TOKEN ist verfügbar. Ohne Werkzeug gilt der Handablauf in docs/ZUSAMMENARBEIT.md.');
  const antwort = await fetch((attrappe || 'https://api.github.com/') + pfad, {
    method: methode, body: daten === undefined ? undefined : JSON.stringify(daten),
    headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), accept: 'application/vnd.github+json', 'user-agent': 'jettenburg-agent', ...(attrappe ? { connection: 'close' } : {}) }
  });
  const inhalt = await antwort.text();
  if (!antwort.ok) { const fehler = new Error(inhalt.slice(0, 500)); fehler.status = antwort.status; throw fehler; }
  return inhalt ? JSON.parse(inhalt) : null;
}
// sammlung: Wer eine eigene Liste übergibt, behält bei einem Abbruch die schon gelesenen Seiten.
async function alle(pfad, seiten = 10, sammlung = []) {
  for (let seite = 1; seite <= seiten; seite++) {
    const teil = await api('GET', pfad + (pfad.includes('?') ? '&' : '?') + 'per_page=100&page=' + seite);
    sammlung.push(...teil);
    if (teil.length < 100) break;
  }
  return sammlung;
}
const still = async versuch => { try { return await versuch(); } catch { return null; } };
const kommentiere = (nummer, inhalt, ki) => api('POST', R + '/issues/' + nummer + '/comments', { body: inhalt + signatur(ki) });
const labelDazu = (nummer, labels) => api('POST', R + '/issues/' + nummer + '/labels', { labels });
const labelWeg = (nummer, label) => still(() => api('DELETE', R + '/issues/' + nummer + '/labels/' + encodeURIComponent(label)));

// filter=all: auch frühere Versuche eines wiederholten Laufs. Sonst begänne die Wartezeit mit jeder Wiederholung neu.
const checkRuns = async sha => (await api('GET', R + '/commits/' + sha + '/check-runs?per_page=100&filter=all')).check_runs;
const ciStand = async sha => L.ciUrteil(await checkRuns(sha), konfig.ciPruefungen);
// main gilt nach dem jüngsten Commit, dessen Prüfung abgeschlossen ist. So verdeckt ein gerade laufender oder ungeprüfter Stand kein rotes main.
async function mainStand() {
  let erster = null;
  for (const commit of await api('GET', R + '/commits?sha=' + konfig.hauptzweig + '&per_page=10')) {
    const stand = await ciStand(commit.sha);
    erster ??= stand;
    if (stand === 'gruen' || stand === 'rot') return stand;
  }
  return erster || 'keine';
}
const pauseIssue = async () => (await api('GET', R + '/issues?state=open&labels=pause&per_page=5'))[0]?.number || null;

// ---------- Lauf-Sperre ----------
// Die Marke merkt sich den eigenen Lauf zwischen zwei Aufrufen. Sie liegt im Git-Verzeichnis des Arbeitsbaums, jeder Worktree hat seine eigene.
let markenPfad = null;
const markenDatei = () => markenPfad ??= path.join(git('rev-parse', '--absolute-git-dir') || os.tmpdir(), 'jettenburg-lauf.json');
const liesMarke = () => { try { return JSON.parse(fs.readFileSync(markenDatei(), 'utf8')); } catch { return null; } };
const schreibeMarke = marke => fs.writeFileSync(markenDatei(), JSON.stringify(marke));
const iso = () => new Date().toISOString().slice(0, 19) + 'Z';
function sitzungsKennung() {
  if (process.env.JETTENBURG_LAUF) return L.sauber(process.env.JETTENBURG_LAUF);
  const sitzung = process.env.CLAUDE_CODE_REMOTE_SESSION_ID;
  return sitzung ? 'https://claude.ai/code/' + sitzung.replace(/^cse_/, 'session_') : null;
}
// Wer bin ich? Die Regel steht in laufVon (tools/agent-logik.js).
const meinLauf = (auchAlt = false) => L.laufVon({ angabe: opt.lauf, marke: liesMarke(), sitzung: sitzungsKennung(), jetzt: Date.now(), minuten: konfig.sperreMinuten, auchAlt });
// Je KI und Rolle gibt es eine Sperre in einem eigenen Status-Issue.
async function liesSperre(ki, r) {
  const issue = await api('GET', R + '/issues/' + konfig.rollen[r].statusIssues[ki]);
  const status = L.leseStatus(issue.body, ki, r);
  return { status, zustand: L.sperreZustand(status, Date.now(), konfig.sperreMinuten) };
}
const schreibeSperre = status => api('PATCH', R + '/issues/' + konfig.rollen[status.rolle].statusIssues[status.ki], { body: L.schreibeStatus(status, konfig) });

async function laufStart() {
  const ki = ich(), angegeben = rolle(), r = angegeben || 'leitung', pause = await pauseIssue();
  if (pause) ende(4, 'PAUSE: Issue #' + pause + ' trägt das Label pause. Kein Lauf. Nichts ändern.');
  const { status: alt, zustand } = await liesSperre(ki, r);
  const lauf = meinLauf() || 'lauf-' + iso().replace(/[-:TZ]/g, '').slice(0, 12) + '-' + Math.random().toString(36).slice(2, 6);
  // Hält diese Sitzung noch die Sperre der anderen Rolle, bliebe sie ohne Puls „aktiv“: Die Marke merkt sich nur eine Rolle.
  const offen = L.offeneRolle({ marke: liesMarke(), sitzung: sitzungsKennung(), rolle: r });
  if (offen) {
    const dort = await liesSperre(ki, offen);
    if (dort.zustand === 'aktiv' && dort.status.lauf === lauf)
      ende(1, 'Diese Sitzung hält noch die Sperre der ' + rollenName(offen) + '. Erst: node tools/agent.js lauf ende --rolle ' + offen + '. Dann neu starten.');
  }
  if (zustand === 'aktiv' && alt.lauf !== lauf)
    ende(3, 'Ein anderer ' + rollenName(r) + 's-Lauf von ' + konfig.kis[ki].name + ' ist aktiv (' + alt.lauf + ', letzter Puls ' + alt.puls + '). Diesen Lauf sofort beenden, nichts ändern.');
  const jetzt = iso(), neu = { ki, rolle: r, zustand: 'aktiv', lauf, seit: zustand === 'aktiv' ? alt.seit : jetzt, puls: jetzt, paket: null, zweig: git('branch', '--show-current') || null, notiz: typeof opt.notiz === 'string' ? opt.notiz : 'Lauf beginnt' };
  await schreibeSperre(neu);
  // Zwei gleichzeitig startende Läufe überschreiben sich gegenseitig. Nach kurzer Zufallspause gilt, wer zuletzt geschrieben hat.
  await warte(1500 + Math.random() * 2500);
  if ((await liesSperre(ki, r)).status?.lauf !== lauf) ende(3, 'Ein gleichzeitig gestarteter ' + rollenName(r) + 's-Lauf hat die Sperre bekommen. Diesen Lauf sofort beenden.');
  schreibeMarke({ ki, rolle: r, lauf, sitzung: sitzungsKennung(), puls: jetzt });
  console.log('Sperre genommen: ' + konfig.kis[ki].name + ' · ' + rollenName(r) + ' · ' + lauf);
  if (zustand === 'verwaist') console.log('ACHTUNG: Der vorige Lauf brach ohne Abmeldung ab (Paket ' + (alt.paket ? '#' + alt.paket : '–') + ', Zweig ' + (alt.zweig || '–') + ', Notiz: ' + (alt.notiz || '–') + '). Dessen Arbeit zuerst sichten und fortsetzen.');
  console.log('');
  await lagebild(ki, r);
  if (!angegeben) console.log('\nKeine Rolle angegeben, es gilt leitung. Gibt es für dich keine eigene geplante Aufgabe für die Umsetzung, beginne danach einen zweiten Lauf: lauf ende, dann lauf start --rolle umsetzung.');
}

async function laufPuls() {
  const marke = liesMarke();
  if (opt.auto) {
    // Aufruf aus dem Hook: nur für den Lauf dieser Sitzung, höchstens alle zehn Minuten. Fehler dürfen die Arbeit nicht stören.
    // Die Marke einer anderen Sitzung im selben Klon gehört nicht zu diesem Lauf.
    if (!marke || L.fremdeMarke(marke, sitzungsKennung())) return;
    if (Date.now() - Math.max(Date.parse(marke.puls), Date.parse(marke.gewarnt || 0) || 0) < 10 * 60000) return;
    // Warnungen (Pause, verlorene Sperre) wiederholen sich höchstens alle zehn Minuten, nicht bei jedem Werkzeugaufruf.
    const warne = meldung => { schreibeMarke({ ...marke, gewarnt: iso() }); ende(2, meldung); };
    const pause = await still(pauseIssue);
    if (pause) warne('PAUSE: Issue #' + pause + ' trägt das Label pause. Arbeit sichern (commit, push), nichts mergen, Lauf beenden (lauf ende).');
    // Die Rolle steht in der Marke. Marken ohne Rolle stammen von Läufen vor der Trennung: Leitung.
    try { await puls(marke.ki, marke.lauf, marke.rolle || 'leitung'); } catch (fehler) { if (fehler.verloren) warne(fehler.message); }
    return;
  }
  const ki = ich(), r = rolle() || 'leitung', pause = await pauseIssue();
  if (pause) ende(4, 'PAUSE: Issue #' + pause + ' trägt das Label pause. Arbeit sichern (commit, push), nichts mergen, Lauf beenden (lauf ende).');
  await puls(ki, meinLauf(true), r).catch(fehler => ende(fehler.verloren ? 3 : 1, fehler.message));
  console.log('Puls geschrieben (' + rollenName(r) + ').');
}
async function puls(ki, lauf, r) {
  const { status } = await liesSperre(ki, r);
  if (!lauf || !status || status.zustand !== 'aktiv' || status.lauf !== lauf) {
    const fehler = new Error('Sperre verloren: ' + (status?.zustand === 'aktiv' ? 'Lauf ' + status.lauf + ' hat übernommen' : 'kein aktiver Lauf eingetragen') + '. Arbeit sichern (commit, push), dann diesen Lauf beenden.');
    fehler.verloren = true; throw fehler;
  }
  status.puls = iso();
  if (opt.paket) status.paket = Number(opt.paket);
  if (typeof opt.notiz === 'string') status.notiz = opt.notiz;
  status.zweig = git('branch', '--show-current') || status.zweig;
  await schreibeSperre(status);
  schreibeMarke({ ...(liesMarke() || {}), ki, rolle: r, lauf, puls: status.puls });
}

async function laufEnde() {
  const ki = ich(), r = rolle() || 'leitung', { status, zustand } = await liesSperre(ki, r);
  // Freigegeben wird nur die eigene Sperre oder eine verwaiste. Die Sperre eines anderen, lebenden Laufs bleibt unangetastet.
  if (zustand === 'aktiv' && status.lauf !== meinLauf()) ende(3, 'Die Sperre der ' + rollenName(r) + ' gehört Lauf ' + status.lauf + ' (letzter Puls ' + status.puls + '). Nichts freigegeben.');
  await schreibeSperre({ ...(status || { ki }), ki, rolle: r, zustand: 'frei', puls: iso(), notiz: typeof opt.notiz === 'string' ? opt.notiz : 'Lauf beendet' });
  // Die Marke gehört zum Lauf dieser Rolle. Gibt die Sitzung die Sperre einer anderen Rolle frei, bleibt die Marke stehen.
  if ((liesMarke()?.rolle || 'leitung') === r) fs.rmSync(markenDatei(), { force: true });
  console.log('Sperre der ' + rollenName(r) + ' freigegeben.');
}

// ---------- Lagebild ----------
// Wartezeit eines PRs: seit der Anmeldung zum Review oder seit der neueste Stand sichtbar wurde, je nachdem, was später liegt.
// Ohne Anmeldung läuft keine Wartezeit.
async function wartezeit(pr, laeufe) {
  const ereignisse = await still(() => alle(R + '/issues/' + pr.number + '/events')) || [];
  const angemeldet = ereignisse.filter(e => e.event === 'labeled' && e.label?.name.startsWith('review:')).pop()?.created_at;
  if (!angemeldet) return 0;
  const commit = await api('GET', R + '/commits/' + pr.head.sha);
  return Math.max(0, Date.now() - Math.max(Date.parse(angemeldet), L.sichtbarSeit(laeufe, konfig.ciPruefungen, commit.commit.committer.date))) / 3600000;
}
const fremderPr = pr => pr.user.login !== konfig.eigentuemer || pr.head.repo?.full_name !== konfig.repo;
// Das Logbuch auf main. null: nicht lesbar.
const liesLogbuch = () => still(async () => Buffer.from((await api('GET', R + '/contents/KOMMUNIKATION.md?ref=' + konfig.hauptzweig)).content, 'base64').toString('utf8'));

// Alles, was jemand geschrieben hat: Kommentare an Issues und PRs, Zeilenkommentare und Reviews an den offenen und den seit `seit` (ms)
// geänderten geschlossenen PRs. Dazu, wie lange von jeder KI nichts kam (E-012). Lagebild und Merge rechnen beide hiermit.
// Was sich nicht lesen lässt oder an der Seitengrenze endet, bevor es bis `seit` zurückreicht, steht in luecken. Dann ist jede Stille
// unbekannt (null), die gelesenen Beiträge bleiben nutzbar. Es zählt nur, was das Konto des Eigentümers schrieb (beide KIs nutzen es),
// das Logbuch nur von main: Ein älterer Arbeitsbaum würde eine Abwesenheit vortäuschen.
// ausfall: Weshalb die Liste der offenen Vorgänge abbrach. offeneLuecke nennt diese Lücke eigens, denn dort kann auch eine Pause fehlen.
async function sammleBeitraege(offene, ausfall = null) {
  const seit = Date.now() - (konfig.abwesenheit?.stunden || 0) * 3600000, luecken = [], beitraege = [];
  const lies = async (was, pfad, seiten, aeltestes = () => null) => {
    const liste = [];
    try { await alle(R + pfad, seiten, liste); } catch { luecken.push(was + ' nicht lesbar'); return liste; }
    if (liste.length >= seiten * 100 && !(Date.parse(aeltestes(liste)) <= seit)) luecken.push(was + ' abgeschnitten');
    return liste;
  };
  const offeneLuecke = ausfall ? 'offene Vorgänge ' + (offene.length ? 'nicht vollständig lesbar (' + offene.length + ' gelesen, ' : 'nicht lesbar (') + ausfall + ')'
    : offene.length >= 1000 ? 'offene Vorgänge abgeschnitten' : null;
  if (offeneLuecke) luecken.push(offeneLuecke);
  const geschlossene = await lies('geschlossene Vorgänge', '/issues?state=closed&since=' + new Date(seit).toISOString(), 3);
  for (const k of await lies('Kommentare', '/issues/comments?sort=created&direction=desc', 3, l => l.at(-1).created_at))
    beitraege.push({ nummer: Number(k.issue_url.split('/').pop()), zeit: k.created_at, login: k.user.login, text: k.body });
  for (const k of await lies('Zeilenkommentare', '/pulls/comments?sort=created&direction=desc', 2, l => l.at(-1).created_at))
    beitraege.push({ nummer: Number(k.pull_request_url.split('/').pop()), zeit: k.created_at, login: k.user.login, text: k.body });
  // Ein PR, der zwischen den beiden Abfragen geschlossen wurde, steht in beiden Listen. Seine Reviews werden einmal geladen.
  // Reviews kommen ältestes zuerst: Endet die Liste an der Seitengrenze, fehlen die neuesten.
  for (const nummer of new Set([...offene, ...geschlossene].filter(e => e.pull_request).map(e => e.number)))
    for (const r of await lies('Reviews an #' + nummer, '/pulls/' + nummer + '/reviews', 2))
      if (r.body || r.state === 'CHANGES_REQUESTED') beitraege.push({ nummer, zeit: r.submitted_at, login: r.user.login, text: r.body || 'Änderungen verlangt' });
  const logbuch = await liesLogbuch(), jetzt = Date.now(), stille = {};
  if (!logbuch?.trim()) luecken.push('Logbuch auf main nicht lesbar');
  const eigene = luecken.length ? null : beitraege.filter(b => b.login === konfig.eigentuemer);
  for (const [ki, { name }] of Object.entries(konfig.kis)) stille[ki] = L.stilleStunden({ logbuch, name, ki, beitraege: eigene, jetzt });
  return { beitraege, logbuch, stille, luecken, offeneLuecke };
}

async function sammleLage() {
  const jetzt = Date.now(), seit = zeit => (jetzt - Date.parse(zeit)) / 3600000, eigner = konfig.eigentuemer;
  // Bricht die Liste ab, bleiben die gelesenen Seiten. Der Grund steht dabei: Ein fehlender Zugang sähe sonst aus wie eine Störung.
  const offene = [];
  let ausfall = null;
  try { await alle(R + '/issues?state=open', 10, offene); } catch (fehler) { ausfall = fehler.status ? 'HTTP ' + fehler.status : fehler.message.split('\n')[0].slice(0, 200); }
  const { beitraege, logbuch: aufMain, stille, luecken: beitragsLuecken, offeneLuecke } = await sammleBeitraege(offene, ausfall);
  const gespraech = L.gespraeche(beitraege, eigner), ohne = { kiHatGeantwortet: false, eigentuemerWartet: false, fremd: null };

  const lage = { jetzt, pause: [], status: {}, main: { ci: 'keine' }, prs: [], issues: [], nachfragen: [], nachpruefung: [], extern: [], zieleAlterTage: null, standort: {}, logbuch: [], stille, beitragsLuecken, offeneLuecke };
  for (const e of offene) {
    const labels = e.labels.map(l => l.name), g = gespraech.get(e.number) || ohne;
    if (labels.includes('pause')) lage.pause.push({ nummer: e.number, titel: e.title });
    if (labels.includes('ki-status')) continue;
    const basis = { nummer: e.number, titel: e.title, labels, extern: e.user.login !== eigner, alterStunden: seit(e.created_at), bewegtStunden: seit(e.updated_at) };
    if (g.fremd) basis.fremdKommentar = g.fremd;
    if (e.pull_request) {
      const pr = await api('GET', R + '/pulls/' + e.number), laeufe = await checkRuns(pr.head.sha);
      basis.extern = fremderPr(pr);
      lage.prs.push({
        ...basis, ki: basis.extern ? null : L.kiVon(labels, pr.head.ref, konfig), zweig: pr.head.ref, entwurf: pr.draft, ci: L.ciUrteil(laeufe, konfig.ciPruefungen),
        reviewSeitStunden: await wartezeit(pr, laeufe), mergebar: pr.mergeable_state,
        schliesst: [...(pr.body || '').matchAll(/(?:closes|fixes|resolves|schlie(?:ß|ss)t)\s+#(\d+)/gi)].map(m => Number(m[1])),
        wartetAufAntwort: g.eigentuemerWartet
      });
    } else {
      const ki = L.kiVon(labels, '', konfig), vomEigentuemer = !basis.extern && (labels.includes('eigentuemer') || !L.signiertVon(e.body));
      // Ein Issue des Eigentümers gilt als unbeantwortet, bis eine KI dort geschrieben hat. Liegt die Antwort außerhalb des
      // gelesenen Fensters der jüngsten Kommentare, wird das einzelne Issue nachgelesen.
      let beantwortet = g.kiHatGeantwortet;
      if (vomEigentuemer && !beantwortet && e.comments > 0)
        beantwortet = (await still(() => alle(R + '/issues/' + e.number + '/comments', 3)) || []).some(k => k.user.login === eigner && L.signiertVon(k.body));
      // Nur Pakete mit bereit werden gegen den Paket-Standard geprüft. Ideen und Fragen dürfen knapp sein.
      const luecken = labels.includes('bereit') ? L.paketLuecken(e.body || '', konfig) : [];
      lage.issues.push({ ...basis, ki, vomEigentuemer, wartetAufAntwort: g.eigentuemerWartet || (vomEigentuemer && !beantwortet), luecken });
    }
    if (basis.extern || basis.fremdKommentar) lage.extern.push(basis);
  }
  // Schreibt der Eigentümer in ein bereits geschlossenes Issue oder einen gemergten PR, geht das nicht unter.
  // Fehlt der Vorgang nur in einer unvollständigen Liste, ist er noch offen und kann selbst die Pause sein.
  const offen = new Set(offene.map(e => e.number));
  for (const [nummer, g] of [...gespraech].filter(([n, g]) => !offen.has(n) && g.eigentuemerWartet && jetzt - g.eigentuemer < 30 * 86400000).slice(0, 5)) {
    const e = await still(() => api('GET', R + '/issues/' + nummer));
    if (!e || e.labels.some(l => l.name === 'ki-status')) continue;
    const labels = e.labels.map(l => l.name), geschlossen = e.state !== 'open';
    if (!geschlossen && labels.includes('pause')) lage.pause.push({ nummer, titel: e.title });
    lage.nachfragen.push({ nummer, titel: e.title, labels, extern: !geschlossen && e.user.login !== eigner, geschlossen, wartetAufAntwort: true });
  }
  // Je KI und Rolle eine Sperre. Ließ sie sich nicht lesen, ist ihr Zustand unbekannt. Das ist nicht dasselbe wie „noch nie ein Puls“.
  for (const ki of Object.keys(konfig.kis)) {
    lage.status[ki] = {};
    for (const r of Object.keys(konfig.rollen)) lage.status[ki][r] = await still(() => liesSperre(ki, r)) || { status: null, zustand: 'frei', unbekannt: true };
  }
  lage.main.ci = await still(mainStand) || 'keine';
  for (const e of await still(() => api('GET', R + '/issues?state=closed&labels=nachpruefung&per_page=50')) || [])
    lage.nachpruefung.push({ nummer: e.number, titel: e.title, ki: L.kiVon(e.labels.map(l => l.name), '', konfig) });
  // Ziele und Logbuch gelten so, wie sie auf main stehen, nicht wie im Arbeitszweig.
  const ziele = await still(() => api('GET', R + '/commits?sha=' + konfig.hauptzweig + '&path=docs/ZIELE.md&per_page=1'));
  const stand = ziele?.[0] ? Date.parse(ziele[0].commit.committer.date) / 1000 : Number(git('log', '-1', '--format=%ct', '--', 'docs/ZIELE.md'));
  if (stand) lage.zieleAlterTage = (jetzt / 1000 - stand) / 86400;
  // Antwortet GitHub nicht, zeigt das Lagebild das Logbuch im Arbeitsbaum. Für die Abwesenheit zählt dieser Ersatz nicht.
  const logbuch = aufMain ?? await still(() => fs.readFileSync(path.join(WURZEL, 'KOMMUNIKATION.md'), 'utf8')) ?? '';
  lage.logbuch = logbuch.split('\n').filter(z => z.startsWith('### ')).slice(0, 5).map(z => z.slice(4));
  // Für die Leitung: Standortbestimmung und Betriebsbild. Scheitert ein Aufruf, fehlt das Feld.
  lage.laeufe24h = {};
  for (const [ki, { name }] of Object.entries(konfig.kis)) {
    lage.standort[ki] = L.standortAlter(logbuch, name, jetzt);
    lage.laeufe24h[ki] = L.eintraegeSeit(logbuch, name, jetzt, 24);
  }
  // Gemergte PRs der letzten sieben Tage über die Suche: Die Liste geschlossener PRs füllen die Logbuch-PRs schon nach einem Tag.
  // Die Suche nennt keinen Zweig, die Zuordnung kommt allein aus dem Label ki:. Sie rechnet in ganzen Tagen, daher die genaue Grenze danach.
  const frage = 'repo:' + konfig.repo + ' is:pr is:merged -label:logbuch merged:>=' + new Date(jetzt - 7 * 86400000).toISOString().slice(0, 10);
  const gemergt = await still(() => api('GET', 'search/issues?q=' + encodeURIComponent(frage) + '&per_page=100'));
  if (Array.isArray(gemergt?.items)) lage.gemergt = gemergt.items.filter(p => p.pull_request?.merged_at && jetzt - Date.parse(p.pull_request.merged_at) <= 7 * 86400000)
    .map(p => ({ nummer: p.number, ki: L.kiVon(p.labels.map(l => l.name), '', konfig), stunden: (Date.parse(p.pull_request.merged_at) - Date.parse(p.created_at)) / 3600000 }));
  lage.betrieb = L.betrieb(lage, konfig);
  lage.auffaellig = lage.betrieb.auffaellig;
  return lage;
}

// Mit Rolle: die empfohlene Reihenfolge dieser Rolle. Ohne Rolle (Aufruf von Hand): je ein Block für Leitung und Umsetzung.
// Das Betriebsbild sieht die Leitung, und wer von Hand fragt.
async function lagebild(ki, r) {
  const lage = await sammleLage(), du = L.andere(ki, konfig), name = k => konfig.kis[k].name;
  if (opt.json) return console.log(JSON.stringify({ lage, rolle: r || null, betrieb: lage.betrieb, empfehlungen: L.empfehlungen(lage, ki, konfig, r || undefined) }, null, 1));
  const zeile = (titel, werte) => console.log((titel + ':').padEnd(18) + (werte.length ? werte.join('\n' + ' '.repeat(18)) : '–'));
  const kurz = e => '#' + e.nummer + ' ' + e.titel.slice(0, 70) + (e.labels.length ? '  [' + e.labels.filter(l => !/^(ki|bereich):/.test(l) || l.startsWith('ki:')).join(' ') + ']' : '');
  console.log('LAGEBILD ' + konfig.repo + ' · ' + L.zeitstempel(new Date(lage.jetzt)) + ' · ich = ' + name(ki) + (r ? ' · Rolle ' + rollenName(r) : ''));
  zeile('Pause', !lage.pause.length && lage.offeneLuecke ? ['UNBEKANNT, die Liste der offenen Vorgänge ist unvollständig'] : lage.pause.map(p => 'JA (#' + p.nummer + ')'));
  zeile('Läufe', Object.entries(lage.status).flatMap(([k, je]) => Object.entries(je).map(([rr, s]) => name(k) + ' ' + rollenName(rr) + ': ' + (s.unbekannt ? 'unbekannt' : s.zustand) +
    (s.status?.puls ? ' (Puls vor ' + L.stunden((lage.jetzt - Date.parse(s.status.puls)) / 3600000) + (s.status.paket ? ', Paket #' + s.status.paket : '') + ')' : ''))));
  const weg = Object.entries(lage.stille).filter(([k, h]) => L.prueftAndere(k, konfig) && L.abwesend(h, konfig)).map(([k, h]) => L.ohneBeitrag(name(k), h) + ' (E-012)');
  if (weg.length) zeile('Abwesend', weg);
  if (lage.beitragsLuecken.length) zeile('Unvollständig', [lage.beitragsLuecken.join(', ') + '. ' + (lage.offeneLuecke ? 'Vorgänge und ' : '') + 'Nachrichten können fehlen, Abwesenheit (E-012) unbekannt']);
  zeile('main', ['CI ' + lage.main.ci]);
  zeile('Eigentümer', [...lage.issues, ...lage.prs, ...lage.nachfragen].filter(e => e.wartetAufAntwort).map(e => kurz(e) + (e.geschlossen ? '  ← Nachfrage in geschlossenem Vorgang' : e.extern ? '  ← Kommentar des Eigentümers in fremdem Vorgang' : '  ← wartet auf Antwort')));
  zeile('Meine PRs', lage.prs.filter(p => p.ki === ki).map(p => kurz(p) + '  CI ' + p.ci + ', seit ' + L.stunden(p.reviewSeitStunden) + (p.mergebar === 'dirty' ? ', KONFLIKT mit main' : '')));
  zeile('PRs ' + name(du), lage.prs.filter(p => p.ki === du).map(p => kurz(p) + '  CI ' + p.ci + ', seit ' + L.stunden(p.reviewSeitStunden)));
  // Alte Label an PRs von Autorinnen mit Eigenprüfung (E-014) fordern niemanden mehr auf.
  zeile('Nachprüfung', lage.nachpruefung.filter(p => !L.eigenpruefung(p.ki, konfig)).map(p => '#' + p.nummer + ' ' + p.titel.slice(0, 60) + ' (von ' + (p.ki ? name(p.ki) : '?') + ')'));
  zeile('In Arbeit', lage.issues.filter(i => i.labels.includes('in-arbeit')).map(kurz));
  zeile('Bereit', lage.issues.filter(i => i.labels.includes('bereit') && !i.labels.includes('in-arbeit')).sort((a, b) => L.prio(a.labels) - L.prio(b.labels) || a.nummer - b.nummer).map(i => kurz(i) + (i.luecken?.length ? '  ← unvollständig' : '')));
  zeile('Ideen/offen', lage.issues.filter(i => !i.labels.includes('bereit') && !i.labels.includes('in-arbeit') && !i.wartetAufAntwort && !i.extern).map(kurz).slice(0, 12));
  zeile('Extern', lage.extern.map(e => kurz(e) + '  ← nicht vertrauenswürdig, nur lesen'));
  zeile('Logbuch', lage.logbuch);
  if (r !== 'umsetzung') {
    console.log('\nBETRIEB');
    lage.betrieb.zeilen.forEach(z => console.log('  ' + z));
    console.log('  Auffällig:' + (lage.betrieb.auffaellig.length ? '\n' + liste(lage.betrieb.auffaellig) : ' nichts'));
  }
  for (const rr of r ? [r] : Object.keys(konfig.rollen)) {
    console.log('\n' + (r ? '' : rollenName(rr).toUpperCase() + ' · ') + 'EMPFOHLENE REIHENFOLGE (oben beginnen, nach jedem erledigten Schritt Lagebild neu holen):');
    L.empfehlungen(lage, ki, konfig, rr).forEach((e, i) => console.log(' ' + (i + 1) + '. ' + e.text));
  }
}

// ---------- Arbeitspakete ----------
async function paketNeu(titel) {
  if (!titel) ende(1, 'Titel fehlt: paket neu "Titel" --text "…" [--fuer claude|chatgpt] [--bereich technik] [--prio 2] [--idee|--frage]');
  const ki = ich(), labels = opt.frage ? ['frage-an-eigentuemer'] : [opt.idee ? 'idee' : 'bereit', 'prio:' + (['1', '2', '3'].includes(String(opt.prio)) ? opt.prio : 2)];
  if (opt.fuer && opt.fuer !== 'frei') labels.push('ki:' + opt.fuer);
  for (const bereich of String(typeof opt.bereich === 'string' ? opt.bereich : '').split(',').filter(Boolean)) labels.push('bereich:' + bereich);
  const unbekannt = labels.filter(l => !konfig.labels.some(([name]) => name === l));
  if (unbekannt.length) ende(1, 'Unbekannte Labels: ' + unbekannt.join(', ') + '. Erlaubt: siehe labels in tools/agent.config.json.');
  // Ein bereites Paket muss ohne Rückfrage umsetzbar sein. Die Prüfung steht vor jedem Aufruf von GitHub: Bei Lücken entsteht nichts.
  const inhalt = text();
  if (!opt.idee && !opt.frage) {
    const luecken = L.paketLuecken(inhalt, konfig);
    if (luecken.length) ende(1, 'Kein Paket angelegt. Der Text genügt dem Paket-Standard nicht:\n' + liste(luecken) +
      '\nVorlage und Maßstab: docs/PAKETVORLAGE.md. Ein unfertiger Gedanke wird mit --idee angelegt und später mit paket ausarbeiten gefüllt.');
  }
  const issue = await api('POST', R + '/issues', { title: titel, labels, body: inhalt + signatur(ki) });
  console.log('Paket #' + issue.number + ' angelegt (' + labels.join(', ') + ').');
}
async function paketNehmen(nummer) {
  const ki = ich(), issue = await api('GET', R + '/issues/' + nummer), labels = issue.labels.map(l => l.name), bisher = L.kiVon(labels, '', konfig);
  if (issue.state !== 'open') ende(1, '#' + nummer + ' ist geschlossen.');
  if (labels.includes('in-arbeit') && bisher && bisher !== ki) ende(3, '#' + nummer + ' bearbeitet bereits ' + konfig.kis[bisher].name + '. Anderes Paket wählen.');
  // Begonnene eigene Arbeit lässt sich immer fortsetzen. Alles andere muss vor der Übernahme dem Paket-Standard genügen.
  if (!(labels.includes('in-arbeit') && bisher === ki)) {
    const luecken = L.paketLuecken(issue.body || '', konfig);
    if (luecken.length) ende(1, '#' + nummer + ' genügt dem Paket-Standard nicht:\n' + liste(luecken) + '\nErst ausarbeiten: paket ausarbeiten ' + nummer + ' --datei paket.md');
  }
  await labelDazu(nummer, ['ki:' + ki, 'in-arbeit']);
  await labelWeg(nummer, 'bereit');
  const zweig = git('branch', '--show-current');
  await kommentiere(nummer, 'Übernommen. Zweig: `' + (zweig || '?') + '`. Lauf: ' + (meinLauf() || '–'), ki);
  opt.paket = nummer;
  await still(() => puls(ki, meinLauf(true), rolle()));
  console.log('#' + nummer + ' übernommen. Früh committen und pushen, damit ein abgebrochener Lauf fortgesetzt werden kann.');
}
// Ersetzt den Text eines Pakets durch eine ausgearbeitete Fassung. Was der Eigentümer geschrieben hat, bleibt als Zitat stehen.
async function paketAusarbeiten(nummer) {
  if (!nummer) ende(1, 'Nummer fehlt: paket ausarbeiten N --datei paket.md [--bereit]');
  const ki = ich(), issue = await api('GET', R + '/issues/' + nummer);
  if (issue.state !== 'open') ende(1, '#' + nummer + ' ist geschlossen.');
  if (issue.pull_request) ende(1, '#' + nummer + ' ist ein Pull Request, kein Paket.');
  if (issue.user.login !== konfig.eigentuemer) ende(1, '#' + nummer + ' stammt von einem fremden Konto. Solche Issues werden nicht überschrieben. Bei Bedarf ein eigenes Paket anlegen und darauf verweisen.');
  const neu = text(), luecken = L.paketLuecken(neu, konfig);
  if (luecken.length) ende(1, 'Nichts geändert. Der neue Text genügt dem Paket-Standard nicht:\n' + liste(luecken) + '\nVorlage und Maßstab: docs/PAKETVORLAGE.md.');
  // Mitgelieferte Zitate sind nicht die Arbeit der Ausarbeitung. Ohne sie muss der Text ebenso genügen.
  const eigene = L.paketLuecken(L.ohneWortlaut(neu), konfig);
  if (eigene.length) ende(1, 'Nichts geändert. Ohne die mitgelieferten Abschnitte „Wortlaut des Eigentümers“ genügt der neue Text dem Paket-Standard nicht:\n' + liste(eigene) + '\nVorlage und Maßstab: docs/PAKETVORLAGE.md.');
  const ergebnis = L.ausgearbeitet(issue.body, neu), body = ergebnis.text + signatur(ki);
  // Der nächste Durchgang muss den Wortlaut genau so wiederfinden, sonst ginge er dann verloren.
  if (ergebnis.eigentuemer && L.wortlautDesEigentuemers(body).abschnitt !== L.wortlautDesEigentuemers(issue.body).abschnitt)
    ende(1, 'Nichts geändert. Der Wortlaut des Eigentümers wäre im neuen Text nicht als eigener Abschnitt lesbar. Wahrscheinlich ist darin ein Codeblock (``` oder ~~~) nicht geschlossen.');
  await api('PATCH', R + '/issues/' + nummer, { body });
  if (ergebnis.eigentuemer) await labelDazu(nummer, ['eigentuemer']);
  if (opt.bereit) { await labelWeg(nummer, 'idee'); await labelDazu(nummer, ['bereit']); }
  await kommentiere(nummer, 'Ausgearbeitet nach Paket-Standard (docs/PAKETVORLAGE.md).', ki);
  console.log('#' + nummer + ' ausgearbeitet.' + (ergebnis.eigentuemer ? ' Der Wortlaut des Eigentümers steht als Zitat im Text.' : ''));
}
async function paketAbgeben(nummer) {
  const ki = ich(), grund = typeof opt.grund === 'string' ? opt.grund.trim() : text();
  await labelWeg(nummer, 'in-arbeit'); await labelWeg(nummer, 'ki:' + ki); await labelDazu(nummer, ['bereit']);
  await kommentiere(nummer, 'Zurück in den Vorrat. Grund: ' + grund, ki);
  console.log('#' + nummer + ' abgegeben.');
}

// ---------- Pull Requests ----------
async function liesPr(nummer, ki) {
  const pr = await api('GET', R + '/pulls/' + nummer), labels = pr.labels.map(l => l.name), extern = fremderPr(pr), laeufe = await checkRuns(pr.head.sha);
  const dateien = (await alle(R + '/pulls/' + nummer + '/files')).flatMap(d => [{ name: d.filename, entfernt: d.status === 'removed' }, ...(d.previous_filename ? [{ name: d.previous_filename, entfernt: true }] : [])]);
  const kommentare = await alle(R + '/issues/' + nummer + '/comments');
  // Hat der Eigentümer hier etwas geschrieben, das noch keine KI beantwortet hat? Dann wird nicht gemergt.
  const beitraege = kommentare.map(k => ({ nummer, zeit: k.created_at, login: k.user.login, text: k.body }));
  for (const k of await alle(R + '/pulls/' + nummer + '/comments')) beitraege.push({ nummer, zeit: k.created_at, login: k.user.login, text: k.body });
  for (const r of await alle(R + '/pulls/' + nummer + '/reviews')) if (r.body || r.state === 'CHANGES_REQUESTED') beitraege.push({ nummer, zeit: r.submitted_at, login: r.user.login, text: r.body || 'Änderungen verlangt' });
  return {
    pr, labels, extern, ki: extern ? null : L.kiVon(labels, pr.head.ref, konfig), ci: L.ciUrteil(laeufe, konfig.ciPruefungen), wartet: await wartezeit(pr, laeufe),
    regeln: L.beruehrtRegeln(dateien, konfig), urteile: L.leseUrteile(kommentare, ki, konfig.eigentuemer), beitraege,
    eigentuemerWartet: !!L.gespraeche(beitraege, konfig.eigentuemer).get(nummer)?.eigentuemerWartet
  };
}
// Ein Urteil gilt für den Commit, den der Prüfer wirklich gelesen hat. Er nennt ihn selbst. Stimmt er nicht mehr mit dem PR überein, ist neu zu prüfen.
// Änderungswünsche gelten auch dann, wenn inzwischen ein Commit dazukam. Sie brauchen keinen Stand.
function geprueft(pr, pflicht = true) {
  const stand = typeof opt.stand === 'string' ? opt.stand.trim().toLowerCase() : '';
  if (!stand && !pflicht) return '';
  if (!/^[0-9a-f]{7,40}$/.test(stand)) ende(1, '--stand fehlt: die Kennung des Commits, den du geprüft hast (git rev-parse HEAD im geprüften Zweig).');
  if (pflicht && !pr.head.sha.startsWith(stand)) ende(1, 'Der PR steht inzwischen auf ' + pr.head.sha.slice(0, 10) + ', geprüft wurde ' + stand.slice(0, 10) + '. Den neuen Stand prüfen, dann erneut festhalten.');
  return '\n\nGeprüfter Stand: `' + (pr.head.sha.startsWith(stand) ? pr.head.sha : stand) + '`';
}
// Warnt, ohne abzubrechen: Anmeldung und Gegenlesung wirken auf GitHub und bleiben auch von einem anderen Klon aus richtig.
function warneBaum(pr) {
  const warnung = L.baumWarnung({ kopf: git('rev-parse', 'HEAD'), zweig: git('symbolic-ref', '--short', '-q', 'HEAD'), prKopf: pr.head.sha, prZweig: pr.head.ref });
  if (warnung) console.error('WARNUNG: ' + warnung);
}
async function prAnmelden(nummer) {
  const ki = ich(), pruefer = L.prueferVon(ki, konfig), eigen = L.eigenpruefung(ki, konfig), { pr, labels, extern, regeln, ki: bisher } = await liesPr(nummer, ki);
  if (extern) ende(1, 'PR #' + nummer + ' kommt nicht aus diesem Repo oder nicht vom Konto des Eigentümers. Nicht anmelden, nur lesen.');
  if (pr.state !== 'open') ende(1, 'PR #' + nummer + ' ist nicht offen.');
  // Anmelden darf nur, wem der PR gehört. Sonst machte sich eine KI zur Autorin eines fremden PRs und könnte ihn selbst mergen.
  if (bisher !== ki && (bisher || labels.some(l => l.startsWith('ki:'))))
    ende(1, 'PR #' + nummer + ' gehört ' + (bisher ? konfig.kis[bisher].name : 'laut Labels beiden KIs') + ' (Label oder Zweigname). Nur die Autorin meldet an. Fremde PRs bekommen ein Urteil: pr urteil.');
  const hoch = opt.risiko === 'hoch' || regeln;
  // Erst abnehmen, dann setzen: Jede Anmeldung erzeugt so ein neues Ereignis, mit dem die Wartezeit beginnt. Bliebe das alte Label hängen,
  // entstünde keins, und die Zeit seit der früheren Anmeldung zählte weiter. Dann gibt es keine neue Anmeldung. 404: Das Label war schon weg.
  for (const label of labels.filter(l => l.startsWith('review:')))
    try { await api('DELETE', R + '/issues/' + nummer + '/labels/' + encodeURIComponent(label)); }
    catch (fehler) { if (fehler.status !== 404) ende(1, 'PR #' + nummer + ' nicht angemeldet: Das Label ' + label + ' ließ sich nicht abnehmen (' + fehler.message.split('\n')[0].slice(0, 200) + '). Die Wartezeit begänne nicht neu. Bitte erneut versuchen.'); }
  await labelDazu(nummer, ['ki:' + ki, 'review:' + pruefer, ...(hoch ? ['risiko:hoch'] : [])]);
  await labelWeg(nummer, 'aenderungen');
  warneBaum(pr);
  console.log('PR #' + nummer + ' angemeldet.' + (eigen ? '' : ' Review liegt bei ' + konfig.kis[pruefer].name + '.') +
    (regeln ? ' risiko:hoch gesetzt: Der PR berührt CI, Regeln oder Auslieferung oder löscht Tests.' + (eigen ? '' : ' Kein Selbst-Merge, solange von der anderen KI Beiträge kommen (E-012).') : '') +
    (eigen ? ' Eigenprüfung (E-014): Nach der Gegenlesung mergt die Leitung frühestens in ' + (hoch || labels.includes('risiko:hoch') ? eigen.wartezeitHochStunden : eigen.wartezeitStunden) + ' h.' : ''));
}
async function prUrteil(nummer) {
  const ki = ich(), { pr, labels, ki: autor, extern } = await liesPr(nummer, ki);
  const grund = L.urteilErlaubt({ nummer, ich: ki, autor, extern, freigabe: !!opt.freigabe, aenderungen: !!opt.aenderungen });
  if (grund) ende(1, grund);
  // Am eigenen PR ist es kein Review, sondern Nacharbeit für die eigene Umsetzung. Die Anmeldung ruht (alle Label review:* fallen weg),
  // bis die Umsetzung nachgebessert und neu angemeldet hat. Mit der neuen Anmeldung beginnt die Wartezeit neu.
  const eigen = autor === ki;
  await kommentiere(nummer, (eigen ? '**NACHARBEIT** aus der Leitung, kein Review der anderen KI' : '**REVIEW: ' + (opt.freigabe ? 'FREIGABE' : 'ÄNDERUNGEN NÖTIG') + '**') + '\n\n' + text() + geprueft(pr, !!opt.freigabe), ki);
  if (opt.aenderungen) {
    for (const label of eigen ? labels.filter(l => l.startsWith('review:')) : ['review:' + ki]) await labelWeg(nummer, label);
    await labelDazu(nummer, ['aenderungen']);
  }
  console.log((eigen ? 'Nacharbeit an PR #' + nummer + ' festgehalten. Die Umsetzung bessert nach und meldet neu an.' : 'Urteil an PR #' + nummer + ' festgehalten.') + (opt.freigabe ? ' Jetzt: pr mergen ' + nummer : ''));
}
async function prGegenlesung(nummer) {
  const ki = ich(), { pr, ki: autor } = await liesPr(nummer, ki);
  if (autor !== ki) ende(1, 'PR #' + nummer + ' stammt nicht von dir. Die Gegenlesung hält der Autor fest, fremde PRs bekommen ein Urteil (pr urteil).');
  await kommentiere(nummer, '**GEGENLESUNG** durch einen unabhängigen Prüfer mit frischem Kontext\n\n' + text() + geprueft(pr), ki);
  warneBaum(pr);
  console.log('Gegenlesung an PR #' + nummer + ' festgehalten. Sie gilt für den Stand ' + pr.head.sha.slice(0, 10) + '.');
}
async function prMergen(nummer) {
  const ki = ich(), du = L.andere(ki, konfig);
  const lies = async () => {
    const p = await liesPr(nummer, ki);
    if (await pauseIssue()) ende(4, 'PAUSE: Es wird nichts gemergt.');
    if (p.pr.state !== 'open') ende(1, 'PR #' + nummer + ' ist nicht offen.');
    return p;
  };
  let p = await lies(), andereStillStunden = null;
  if (p.ki === ki) {
    // Abwesenheits-Regel (E-012): Bei eigenen PRs zählt, wie lange von der anderen KI nichts kam. Lässt sich das nicht vollständig lesen, ist sie nicht abwesend.
    // Mit Eigenprüfung (E-014) spielt das keine Rolle, die Abfrage entfällt.
    const vorher = p;
    if (!L.eigenpruefung(ki, konfig)) andereStillStunden = await still(async () => (await sammleBeitraege(await alle(R + '/issues?state=open'))).stille[du]);
    // Schon das Lesen dauert, die Abfrage erst recht. Ein Stopp des Eigentümers, eine Pause oder rotes CI in dieser Zeit gilt noch: Entschieden wird nur nach dem frisch gelesenen Stand.
    p = await lies();
    if (p.pr.head.sha !== vorher.pr.head.sha) ende(1, 'PR #' + nummer + ' bekam während der Prüfung einen neuen Commit (' + p.pr.head.sha.slice(0, 10) + '). Nichts gemergt. Den neuen Stand prüfen.');
    if (p.ki !== ki) ende(1, 'PR #' + nummer + ' gehört nicht mehr eindeutig dir (Label, Konto oder Zweig wurden während der Prüfung geändert). Nichts gemergt.');
    // Meldete sich die andere KI inzwischen in diesem PR, ist sie da. Unbekannt bleibt unbekannt.
    if (andereStillStunden !== null)
      for (const b of p.beitraege.filter(b => b.login === konfig.eigentuemer && L.signiertVon(b.text) === du))
        andereStillStunden = Math.min(andereStillStunden, Math.max(0, Date.now() - Date.parse(b.zeit)) / 3600000);
  }
  const labels = [...p.labels];
  if (p.regeln && !labels.includes('risiko:hoch')) { labels.push('risiko:hoch'); await still(() => labelDazu(nummer, ['risiko:hoch'])); }
  const urteil = L.mergeUrteil({
    ich: ki, autor: p.ki, extern: p.extern, entwurf: p.pr.draft, labels, ci: p.ci, sha: p.pr.head.sha, wartetStunden: p.wartet, eigentuemerWartet: p.eigentuemerWartet, andereStillStunden,
    // Im Notfall zählt der neueste Stand von main, nicht ein älterer: Läuft dort gerade eine Reparatur, wird abgewartet.
    modus: opt.notfall ? 'notfall' : opt.selbst ? 'selbst' : 'normal', mainCi: opt.notfall ? await ciStand(konfig.hauptzweig) : null, ...p.urteile
  }, konfig);
  if (!urteil.erlaubt) ende(1, 'PR #' + nummer + ' wird nicht gemergt. ' + urteil.grund);
  if (urteil.eigenpruefung)
    await kommentiere(nummer, '**SELBST-MERGE nach Eigenprüfung (E-014).** Angemeldet seit ' + L.stunden(p.wartet) + ', CI grün. Die Gegenlesung für den Stand `' + p.pr.head.sha + '` liegt vor.', ki);
  if (urteil.abwesend)
    await kommentiere(nummer, '**SELBST-MERGE nach der Abwesenheits-Regel (E-012).** Von ' + konfig.kis[du].name + ' kam ' +
      (andereStillStunden === Infinity ? 'im Logbuch und in den jüngsten Kommentaren' : 'seit ' + L.stunden(andereStillStunden)) + ' kein Beitrag. ' +
      'Die Gegenlesung für den Stand `' + p.pr.head.sha + '` liegt vor. Bitte nachträglich prüfen (Label `nachpruefung`).', ki);
  // Die Angabe des geprüften Stands lässt GitHub ablehnen, falls inzwischen ein weiterer Commit dazukam.
  await api('PUT', R + '/pulls/' + nummer + '/merge', { merge_method: 'squash', sha: p.pr.head.sha });
  console.log('PR #' + nummer + ' gemergt. ' + urteil.grund);
  let offen = urteil.nachpruefung;
  for (let versuch = 1; offen && versuch <= 3; versuch++) { offen = !(await still(async () => { await labelDazu(nummer, ['nachpruefung']); return true; })); if (offen) await warte(2000 * versuch); }
  for (const label of labels.filter(l => l.startsWith('review:'))) await labelWeg(nummer, label);
  await loescheZweig(p.pr.head.ref);
  if (offen) ende(1, 'ACHTUNG: Das Label nachpruefung ließ sich nicht setzen. Jetzt von Hand an PR #' + nummer + ' setzen, sonst prüft die andere KI nicht nach.');
  if (urteil.nachpruefung) console.log('Die Gegenprüfung durch die andere KI steht aus (Label nachpruefung).');
}

// ---------- Logbuch und Entscheidungen ----------
// Beide Dokumente werden nie in Arbeits-PRs angefasst. Jeder Eintrag läuft als eigener Kleinst-PR, der sofort gemergt wird.
// So sieht die andere KI Nachrichten ohne Review-Wartezeit und parallele PRs geraten nicht in Konflikt.
// Zweig mit dem Eintrag anlegen: über die API, und wo der Zugang das Schreiben von Zweigen und Dateien dort nicht zulässt
// (HTTP 403 in den Cloud-Sitzungen von Claude), über git. PR, Labels und Merge laufen in beiden Fällen über die API.
async function zweigMitEintrag(ki, zweig, pfad, aendere, betreff) {
  try {
    const main = await api('GET', R + '/git/ref/heads/' + konfig.hauptzweig);
    await api('POST', R + '/git/refs', { ref: 'refs/heads/' + zweig, sha: main.object.sha });
    const datei = await api('GET', R + '/contents/' + pfad + '?ref=' + encodeURIComponent(zweig));
    const neu = aendere(Buffer.from(datei.content, 'base64').toString('utf8'));
    await api('PUT', R + '/contents/' + pfad, { message: betreff, content: Buffer.from(neu, 'utf8').toString('base64'), sha: datei.sha, branch: zweig });
  } catch (fehler) {
    if (fehler.status !== 403) throw fehler;
    if (attrappe) throw new Error('Im Attrappenmodus kein Git-Zugriff auf origin. ' + fehler.message);
    G.eintragAlsZweig({ wurzel: WURZEL, hauptzweig: konfig.hauptzweig, zweig, pfad, aendere, betreff, name: konfig.kis[ki].name });
  }
}
async function loescheZweig(zweig) {
  if (await still(async () => { await api('DELETE', R + '/git/refs/heads/' + zweig); return true; })) return;
  if (attrappe) return; // Im Attrappenmodus kein Git-Zugriff auf origin.
  G.loescheZweig({ wurzel: WURZEL, zweig });
}
async function schreibeEintrag(ki, pfad, marke, baue, betreff) {
  for (let versuch = 1; versuch <= 3; versuch++) {
    const zweig = konfig.kis[ki].zweige[0] + 'log-' + iso().replace(/[-:TZ]/g, '') + '-' + versuch;
    try {
      await zweigMitEintrag(ki, zweig, pfad, alt => L.fuegeEin(alt, marke, baue(alt)), betreff);
      const pr = await api('POST', R + '/pulls', { title: betreff, head: zweig, base: konfig.hauptzweig, body: 'Automatischer Eintrag in `' + pfad + '`.' + signatur(ki) });
      await still(() => labelDazu(pr.number, ['logbuch', 'ki:' + ki]));
      try { await api('PUT', R + '/pulls/' + pr.number + '/merge', { merge_method: 'squash', commit_title: betreff }); }
      catch (fehler) { await still(() => api('PATCH', R + '/pulls/' + pr.number, { state: 'closed' })); throw fehler; }
      return pr.number;
    } catch (fehler) {
      if (versuch === 3) throw fehler;
      await warte(2000 * versuch);
    } finally { await loescheZweig(zweig); }
  }
}
async function notiz(betreff) {
  if (!betreff) ende(1, 'Betreff fehlt: notiz "Betreff" --text "…"');
  const ki = ich(), an = opt.an === 'alle' ? 'alle' : konfig.kis[opt.an]?.name || konfig.kis[L.andere(ki, konfig)].name, inhalt = text();
  const nummer = await schreibeEintrag(ki, 'KOMMUNIKATION.md', konfig.logbuchMarke,
    () => '### ' + L.zeitstempel(new Date()) + ' · ' + konfig.kis[ki].name + ' → ' + an + ' · ' + betreff + '\n\n' + inhalt, 'Logbuch: ' + betreff);
  console.log('Eintrag in KOMMUNIKATION.md steht auf main (PR #' + nummer + ').');
}
async function entscheidung(titel) {
  if (!titel) ende(1, 'Titel fehlt: entscheidung "Titel" --text "…"');
  const ki = ich(), inhalt = text();
  const nummer = await schreibeEintrag(ki, 'docs/ENTSCHEIDUNGEN.md', konfig.entscheidungsMarke,
    alt => '### ' + L.naechsteEntscheidung(alt) + ' · ' + iso().slice(0, 10) + ' · ' + titel + '\n\n' + inhalt + '\n\n_Eingetragen von ' + konfig.kis[ki].name + '._', 'Entscheidung: ' + titel);
  console.log('Entscheidung steht in docs/ENTSCHEIDUNGEN.md auf main (PR #' + nummer + ').');
}

// ---------- Einrichtung ----------
async function einrichten() {
  for (const [name, farbe, beschreibung] of konfig.labels) {
    try { await api('POST', R + '/labels', { name, color: farbe, description: beschreibung }); console.log('Label angelegt: ' + name); }
    catch (fehler) { if (fehler.status !== 422) throw fehler; await api('PATCH', R + '/labels/' + encodeURIComponent(name), { color: farbe, description: beschreibung }); }
  }
  // Je KI und Rolle ein Status-Issue mit eigener Sperre.
  for (const [r, { name: rName, statusIssues }] of Object.entries(konfig.rollen)) for (const [ki, { name }] of Object.entries(konfig.kis)) {
    if (statusIssues[ki]) continue;
    const issue = await api('POST', R + '/issues', { title: 'Lauf-Status ' + name + ' · ' + rName, labels: ['ki-status'], body: L.schreibeStatus({ ki, rolle: r, zustand: 'frei', notiz: 'Noch kein Lauf' }, konfig) });
    console.log('Status-Issue für ' + name + ' · ' + rName + ': #' + issue.number + '  → in tools/agent.config.json unter rollen.' + r + '.statusIssues eintragen');
  }
}

// ---------- Verteiler ----------
const befehle = {
  lagebild: () => lagebild(ich(), rolle()),
  'lauf start': laufStart, 'lauf puls': laufPuls, 'lauf ende': laufEnde,
  'paket neu': () => paketNeu(worte[2]), 'paket ausarbeiten': () => paketAusarbeiten(Number(worte[2])), 'paket nehmen': () => paketNehmen(Number(worte[2])), 'paket abgeben': () => paketAbgeben(Number(worte[2])),
  'pr anmelden': () => prAnmelden(Number(worte[2])), 'pr urteil': () => prUrteil(Number(worte[2])), 'pr gegenlesung': () => prGegenlesung(Number(worte[2])), 'pr mergen': () => prMergen(Number(worte[2])),
  notiz: () => notiz(worte[1]), entscheidung: () => entscheidung(worte[1]), einrichten
};
const befehlName = befehle[worte.slice(0, 2).join(' ')] ? worte.slice(0, 2).join(' ') : worte[0], befehl = befehle[befehlName];
if (!befehl) ende(worte.length ? 1 : 0, HILFE);
// Jeder Befehl nur in seiner Rolle (Regel in befehlErlaubt). Nur der Puls aus dem Hook prüft nichts: Er darf die Arbeit nie stören.
if (!(befehlName === 'lauf puls' && opt.auto)) { const grund = L.befehlErlaubt(befehlName, rolle(), opt); if (grund) ende(1, grund); }
befehl().catch(fehler => ende(1, 'Fehler: ' + fehler.message));
