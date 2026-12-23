#!/usr/bin/env node
'use strict';
// Koordinationswerkzeug für die beiden KIs. Ein Befehl je Schritt, damit kein Lauf die Regeln aus dem Kopf nachbauen muss.
// Spricht über `gh api` mit GitHub, ersatzweise direkt mit GH_TOKEN oder GITHUB_TOKEN. Regeln: docs/ZUSAMMENARBEIT.md.
const { spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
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
  lauf start [--lauf KENNUNG]      (leitung) Den nächsten angemeldeten PR ohne Prüfer übernehmen. Gibt es keinen: Sperre der Planung nehmen und Lagebild zeigen. Ohne Rolle gilt leitung. Exit 3: kein PR frei, und geplant wird schon. Exit 4: Pause.
  lauf start --rolle umsetzung [--paket N]   (umsetzung) Den nächsten freien Vorgang beanspruchen, mit --paket genau diesen. Exit 3: kein Platz oder kein passendes Paket. Exit 4: Pause.
  lauf puls [--paket N] [--notiz T]  (beide) Herzschlag. Mindestens alle 20 Minuten (lauf start und lauf puls starten dafür eine Wache im Hintergrund). Umsetzung: nach dem Warten zuerst aufrufen, mit --paket auch in einem neuen Klon. Exit 3: Sperre oder Vorgang verloren. Exit 4: Pause.
  lauf ende [--notiz T]            (beide) Eigene Sperre, eigenen PR oder eigenen Vorgang freigeben. Die Leitung erfährt, was jetzt anzustoßen ist.
  paket neu "Titel" --text T [--fuer claude|chatgpt] [--bereich B] [--vorhaben V] [--prio 1-3] [--idee|--frage]   (leitung, mit --idee oder --frage beide) Arbeitspaket als Issue anlegen. Ohne --idee und --frage nur, wenn der Text dem Paket-Standard samt Einstufung (Umfang, Wirkung, Modell, Risiko) genügt (docs/PAKETVORLAGE.md). Die Labels für Vorhaben, Modell und Risiko folgen aus der Einstufung. --frage: Frage an den Eigentümer.
  paket ausarbeiten N --datei PFAD [--vorhaben V] [--bereit]   (leitung) Text eines Pakets durch eine Fassung nach dem Paket-Standard ersetzen. Der Wortlaut des Eigentümers bleibt als Zitat erhalten. --bereit: aus idee wird bereit.
  paket nehmen N                   (umsetzung) Wie lauf start --rolle umsetzung --paket N.
  paket abgeben N --grund T        (umsetzung) Paket zurück an die Leitung (Label unklar), der Vorgang ist frei.
  pr anmelden N [--risiko hoch]    (umsetzung) PR kennzeichnen und zur Prüfung durch die Leitung von Claude anmelden. Der Vorgang wartet dann, der Platz ist frei für andere. Setzt risiko:hoch von selbst, wenn der PR Spielstand, CI, Regeln oder Auslieferung berührt. Nennt das Paket Risiko normal, gilt sonst die kurze Prüfung ohne Gegenlesung.
  pr urteil N --freigabe --stand SHA --text T   (leitung von claude) Freigabe nach eigener Prüfung. SHA: der Commit, den du geprüft hast.
  pr urteil N --aenderungen --text T            (leitung von claude) Mängel zurück an die Umsetzung (Label aenderungen, bis zur neuen Anmeldung).
  pr gegenlesung N --stand SHA --text T   (beide) Befund der unabhängigen Gegenlesung am eigenen PR festhalten (Pflicht vor dem Merge, außer bei kurzer Prüfung).
  pr auffrischen N                 (leitung) Neuestes main in den Zweig des PRs mischen, wenn es ohne Konflikt geht. Freigabe und Gegenlesung bleiben gültig, das CI läuft neu.
  pr mergen N [--warten]           (leitung von claude) PR mergen (Squash). Verlangt grünes CI und Freigabe für den aktuellen Stand, außer bei kurzer Prüfung auch die Gegenlesung. Keine Wartezeit (E-016). --warten: läuft das CI noch, bis zu 9 Minuten darauf warten (Zeitlimit des Aufrufs auf 10 Minuten setzen).
  notiz "Betreff" --text T [--zu N] [--an claude|chatgpt|alle]   (beide) Bericht als Kommentar: mit --zu am Issue oder PR N, sonst im Logbuch-Issue.
  entscheidung "Titel" --text T    (leitung) Eintrag in docs/ENTSCHEIDUNGEN.md (eigener kleiner PR, sofort auf main).
  einrichten                       (beide) Labels und Status-Issues je KI und Rolle anlegen (einmalig, wiederholbar).

Texte lassen sich statt mit --text auch mit --datei PFAD übergeben. Die Lauf-Kennung kommt aus --lauf, sonst aus JETTENBURG_LAUF oder der Sitzung.
Die Rolle kommt aus --rolle, sonst aus JETTENBURG_ROLLE, sonst aus dem laufenden Lauf dieser Sitzung (lauf start merkt sie sich).`;

// ---------- Aufrufzeile ----------
const { opt, worte } = L.leseAufruf(process.argv.slice(2));
// Mit ende() hört ein Befehl auf, auch mitten in einem Ausdruck. Es wirft nur, Ausgabe und Exitcode setzt allein abschluss().
// Der Prozess läuft danach von selbst aus: Ein erzwungenes Ende bei noch offener Verbindung stürzt unter Windows mit Node 24 ab (#154).
// Wer Fehler abfängt, wirft einen Abbruch weiter. Sonst liefe der Befehl nach einer Pause oder einer verlorenen Sperre weiter.
class Abbruch extends Error { constructor(code, text) { super(text); this.code = code; this.text = text; } }
const ende = (code, text) => { throw new Abbruch(code, text); };
// beendet: Gleichzeitig laufende Abfragen senden danach nichts mehr.
let beendet = null;
function abschluss(fehler) {
  beendet = fehler;
  const { code, text } = fehler instanceof Abbruch ? fehler : { code: 1, text: 'Fehler: ' + fehler.message };
  (code ? console.error : console.log)(text);
  process.exitCode = code;
}
const ich = () => {
  const ki = opt.ki || process.env.JETTENBURG_KI;
  if (!konfig.kis[ki]) ende(1, 'Kennung fehlt. --ki claude oder --ki chatgpt angeben (oder JETTENBURG_KI setzen).');
  return ki;
};
// In welcher Rolle? Die Regel steht in rolleVon (tools/agent-logik.js). null: unbekannt.
const rolle = () => {
  const r = L.rolleVon({ angabe: opt.rolle, umgebung: process.env.JETTENBURG_ROLLE, marke: liesMarke(), sitzung: sitzungsKennung(), rollen: konfig.rollen, jetzt: Date.now(), minuten: konfig.sperreMinuten });
  // Ein Umsetzer meldet sich nach dem Warten oft aus einem frischen Klon ohne Marke zurück. --paket sagt, wer er ist.
  if (r === null && opt.paket && worte[0] === 'lauf') return 'umsetzung';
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
const UNZULAESSIG = 'unzulässige Adresse'; // haupt() bricht damit ab. Nie null: Das hieße, GitHub selbst anzusprechen.
const attrappe = (() => {
  const roh = process.env.JETTENBURG_API;
  if (!roh) return null;
  let adresse = null;
  try { adresse = new URL(roh); } catch { /* wird unten abgewiesen */ }
  if (!adresse || !/^https?:$/.test(adresse.protocol) || !['127.0.0.1', 'localhost'].includes(adresse.hostname)) return UNZULAESSIG;
  return adresse.href.replace(/\/?$/, '/');
})();
let ghVorhanden = attrappe ? false : null;
// Höchstens acht Aufrufe von gh gleichzeitig: Das Lagebild besteht aus Dutzenden kleiner Abfragen.
let ghOffen = 0;
const ghWartende = [];
async function gh(args, daten) {
  if (ghOffen >= 8) await new Promise(weiter => ghWartende.push(weiter)); else ghOffen++;
  try {
    if (beendet) throw beendet;
    return await new Promise(fertig => {
      const kind = spawn('gh', args, { timeout: 45000 }), aus = [], fehler = [];
      kind.stdout.on('data', t => aus.push(t));
      kind.stderr.on('data', t => fehler.push(t));
      kind.on('error', e => fertig({ status: 1, stdout: '', stderr: e.message }));
      kind.on('close', status => fertig({ status, stdout: Buffer.concat(aus).toString('utf8'), stderr: Buffer.concat(fehler).toString('utf8') }));
      kind.stdin.on('error', () => {});
      kind.stdin.end(daten === undefined ? '' : JSON.stringify(daten));
    });
  } finally { const naechster = ghWartende.shift(); if (naechster) naechster(); else ghOffen--; }
}
async function api(methode, pfad, daten) {
  if (beendet) throw beendet;
  if (ghVorhanden === null) ghVorhanden = spawnSync('gh', ['--version']).status === 0;
  if (ghVorhanden) {
    const args = ['api', '-X', methode, pfad];
    const r = await gh(daten === undefined ? args : [...args, '--input', '-'], daten);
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
const still = async versuch => { try { return await versuch(); } catch (fehler) { if (fehler instanceof Abbruch) throw fehler; return null; } };
const kommentiere = (nummer, inhalt, ki) => api('POST', R + '/issues/' + nummer + '/comments', { body: inhalt + signatur(ki) });
const labelNamen = e => e.labels.map(l => l.name);
const labelDazu = (nummer, labels) => api('POST', R + '/issues/' + nummer + '/labels', { labels });
const labelWeg = (nummer, label) => still(() => api('DELETE', R + '/issues/' + nummer + '/labels/' + encodeURIComponent(label)));

// filter=all: auch frühere Versuche eines wiederholten Laufs. Sonst sähe ein PR nach jeder Wiederholung wie eben erst angemeldet aus.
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
// Erst daneben schreiben, dann umbenennen: Wache und Befehle lesen gleichzeitig. Eine halb geschriebene Marke gälte als „kein Lauf“.
function schreibeMarke(marke) {
  const datei = markenDatei(), neben = datei + '.' + process.pid + '.neu';
  fs.writeFileSync(neben, JSON.stringify(marke));
  // Windows verweigert das Umbenennen, solange ein anderer Prozess die Marke offen hält. Das dauert nur Millisekunden.
  for (let versuch = 1; ; versuch++) {
    try { return fs.renameSync(neben, datei); } catch (fehler) {
      if (versuch === 20 || ['EPERM', 'EACCES', 'EBUSY'].includes(fehler.code) === false) { fs.rmSync(neben, { force: true }); throw fehler; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
}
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

const neueKennung = () => 'lauf-' + iso().replace(/[-:TZ]/g, '').slice(0, 12) + '-' + Math.random().toString(36).slice(2, 6);
async function laufStart() {
  const ki = ich(), angegeben = rolle(), r = angegeben || 'leitung', pause = await pauseIssue();
  if (pause) ende(4, 'PAUSE: Issue #' + pause + ' trägt das Label pause. Kein Lauf. Nichts ändern.');
  if (r === 'umsetzung') return umsetzungStart(ki, opt.paket ? Number(opt.paket) : null);
  let { status: alt, zustand } = await liesSperre(ki, r);
  const lauf = meinLauf() || neueKennung();
  // Hält diese Sitzung noch die Sperre der anderen Rolle, bliebe sie ohne Puls „aktiv“: Die Marke merkt sich nur eine Rolle.
  const offen = L.offeneRolle({ marke: liesMarke(), sitzung: sitzungsKennung(), rolle: r });
  if (offen) {
    const dort = offen === 'umsetzung' ? await meinAnspruch(lauf, liesMarke()?.vorgang) : await liesSperre(ki, offen).then(s => s.zustand === 'aktiv' && s.status.lauf === lauf);
    if (dort) ende(1, 'Diese Sitzung hält noch ' + (offen === 'umsetzung' ? 'einen Vorgang der Umsetzung' : 'die Sperre der ' + rollenName(offen)) + '. Erst: node tools/agent.js lauf ende --rolle ' + offen + '. Dann neu starten.');
  }
  // Prüfen läuft gleichzeitig, je PR ein Lauf. Nur Planen, Antworten und Entscheiden bleibt bei einem einzigen, sonst entstünde es doppelt.
  if (ki === konfig.pruefer && !(zustand === 'aktiv' && alt.lauf === lauf) && await pruefungStart(ki, lauf, zustand)) return;
  // Die Suche nach einem PR dauert. Wer inzwischen plant, steht erst im frischen Stand.
  ({ status: alt, zustand } = await liesSperre(ki, r));
  if (zustand === 'aktiv' && alt.lauf !== lauf)
    ende(3, (ki === konfig.pruefer ? 'Kein PR wartet auf einen Prüfer, oder es prüfen schon ' + konfig.parallel.pruefer + ', und geplant wird schon. ' : '') + 'Ein anderer ' + rollenName(r) + 's-Lauf von ' + konfig.kis[ki].name + ' ist aktiv (' + alt.lauf + ', letzter Puls ' + alt.puls + '). Diesen Lauf sofort beenden, nichts ändern.');
  const jetzt = iso(), neu = { ki, rolle: r, zustand: 'aktiv', lauf, seit: zustand === 'aktiv' ? alt.seit : jetzt, puls: jetzt, paket: null, zweig: git('branch', '--show-current') || null, notiz: typeof opt.notiz === 'string' ? opt.notiz : 'Lauf beginnt' };
  await schreibeSperre(neu);
  // Zwei gleichzeitig startende Läufe überschreiben sich gegenseitig. Nach kurzer Zufallspause gilt, wer zuletzt geschrieben hat.
  await warte(1500 + Math.random() * 2500);
  if ((await liesSperre(ki, r)).status?.lauf !== lauf) ende(3, 'Ein gleichzeitig gestarteter ' + rollenName(r) + 's-Lauf hat die Sperre bekommen. Diesen Lauf sofort beenden.');
  schreibeMarke({ ki, rolle: r, lauf, sitzung: sitzungsKennung(), puls: jetzt });
  starteWache();
  console.log('Sperre genommen: ' + konfig.kis[ki].name + ' · ' + rollenName(r) + ' · ' + lauf);
  if (zustand === 'verwaist') console.log('ACHTUNG: Der vorige Lauf brach ohne Abmeldung ab (Paket ' + (alt.paket ? '#' + alt.paket : '–') + ', Zweig ' + (alt.zweig || '–') + ', Notiz: ' + (alt.notiz || '–') + '). Dessen Arbeit zuerst sichten und fortsetzen.');
  zeigeAnleitung(r);
  console.log('');
  await lagebild(ki, r);
  if (!angegeben) console.log('\nKeine Rolle angegeben, es gilt leitung.');
  console.log(SCHLUSS);
}

// ---------- Einarbeitung ----------
// Die letzte Zeile jedes gelungenen Starts. Fehlt sie, hat die Sitzung die Ausgabe abgeschnitten.
const SCHLUSS = '\n===== ENDE DER AUSGABE =====';
// Die Anleitung der Rolle steht nur in docs/rollen/ und kommt erst mit der Arbeit: Wer nichts bekommt, liest sie nicht.
function zeigeAnleitung(r) {
  const datei = 'docs/rollen/' + r + '.md';
  try { console.log('\n===== ANLEITUNG (' + datei + ') =====\n' + fs.readFileSync(path.join(WURZEL, datei), 'utf8').trim() + '\n===== ENDE DER ANLEITUNG ====='); }
  catch { console.log('\nAnleitung ' + datei + ' fehlt in diesem Klon. Zuerst origin/main einmischen und sie lesen.'); }
}
// Text und Kommentare eines Vorgangs, bei einem PR auch Reviews und Zeilenkommentare. Scheitert das Lesen, gilt der Anspruch trotzdem.
async function zeigeVorgang(nummer, art) {
  const pfade = ['/issues/' + nummer + '/comments', ...(art === 'PULL REQUEST' ? ['/pulls/' + nummer + '/reviews', '/pulls/' + nummer + '/comments'] : [])];
  const [vorgang, listen] = await Promise.all([still(() => api('GET', R + '/issues/' + nummer)), still(() => Promise.all(pfade.map(p => alle(R + p))))]);
  if (!vorgang) return console.log('\n' + art + ' #' + nummer + ' ließ sich nicht lesen. Vor dem nächsten Schritt nachholen: gh api ' + R + '/issues/' + nummer + ' --jq .body   (Kommentare: ' + R + '/issues/' + nummer + '/comments --paginate)');
  console.log('\n' + L.vorgangText(vorgang, listen && listen.flat().filter(k => k.body).map(k => ({ ...k, created_at: k.created_at || k.submitted_at })), art, konfig));
}

// ---------- Mehrere Prüfer: je PR ein Anspruch ----------
// Nimmt den nächsten angemeldeten PR, den niemand prüft. false: Es gibt keinen, oder der Eigentümer wartet und niemand plant gerade.
// Was nur der Planer erledigt.
const PLANUNG = ['eigentuemer', 'einordnen', 'bewerten', 'ausarbeiten', 'planen', 'standort', 'ziele'];
async function pruefungStart(ki, lauf, planung) {
  const marke = liesMarke(), eigene = L.fremdeMarke(marke || {}, sitzungsKennung()) ? null : marke?.pruefung;
  if (eigene && await meinAnspruch(lauf, eigene, 'leitung')) ende(1, 'Diese Sitzung prüft schon PR #' + eigene + '. Ein Prüfer, ein PR: erst lauf ende, dann neu starten.');
  const gescheitert = new Set();
  for (let versuch = 0; versuch < 6; versuch++) {
    const lage = await sammleLage(), liste = L.empfehlungen({ ...lage, pruefung: null, plant: false }, ki, konfig, 'leitung', Infinity);
    if (planung !== 'aktiv' && liste.some(e => ['eigentuemer', 'einordnen'].includes(e.art))) return false;
    if (lage.pruefungLuecke) ende(3, 'Wer welchen PR prüft, ließ sich nicht lesen. Es wird nichts vergeben. Diesen Lauf sofort beenden.');
    if (!L.prueferPlatz(lage, konfig, lauf)) return false;
    // Ungeprüfte zuerst: Ein freigegebener PR, der noch nicht mergebar ist, käme sonst immer wieder zum selben Prüfer zurück.
    const wartet = e => L.wartetAufMerge(lage.prs.find(p => p.nummer === e.ziel));
    const offen = liste.filter(e => L.PRUEF_ARTEN.includes(e.art) && !gescheitert.has(e.ziel)).sort((x, y) => wartet(x) - wartet(y)), schritt = offen[0];
    if (!schritt) return false;
    // Ein freigegebener PR, der sich noch nicht mergen lässt, verdrängt keine fällige Planung. Der Planer holt für ihn einen Prüfer.
    if (planung !== 'aktiv' && offen.every(e => e.art === 'mergen') && liste.some(e => PLANUNG.includes(e.art))) return false;
    const jetzt = iso(), a = { ki, rolle: 'leitung', nummer: schritt.ziel, zustand: 'aktiv', lauf, seit: jetzt, puls: jetzt, zweig: null, notiz: 'Prüfung' };
    a.kommentar = (await api('POST', R + '/issues/' + a.nummer + '/comments', { body: anspruchText(a) })).id;
    await warte(attrappe ? 300 : 3000);
    // Der frühere lebende Kommentar gilt. Ansprüche abgebrochener Prüfer enden hier.
    const gelesen = await still(() => liesAnsprueche([a.nummer], 'leitung'));
    if (!gelesen) { await loescheAnspruch(a); ende(3, 'Wer PR #' + a.nummer + ' prüft, ließ sich nicht lesen. Diesen Lauf sofort beenden.'); }
    // Hat der vorige Prüfer den PR eben gemergt oder zurückgegeben? Das Lagebild davor kann älter sein.
    const jetztPr = await still(() => api('GET', R + '/pulls/' + a.nummer)), jetztLabels = jetztPr?.labels.map(l => l.name) || [];
    if (jetztPr?.state !== 'open' || jetztLabels.includes('aenderungen') || !jetztLabels.some(l => l.startsWith('review:'))) { await loescheAnspruch(a); gescheitert.add(a.nummer); continue; }
    const andere = gelesen.filter(b => b.kommentar !== a.kommentar && b.zustand !== 'frei');
    if (andere.some(b => b.lauf !== lauf && b.kommentar < a.kommentar && L.sperreZustand(b, Date.now(), konfig.sperreMinuten) === 'aktiv')) { await loescheAnspruch(a); gescheitert.add(a.nummer); continue; }
    for (const b of andere.filter(b => b.kommentar < a.kommentar)) await still(() => schreibeAnspruch({ ...b, zustand: 'frei', notiz: 'Übernommen von ' + lauf }));
    merkeAnspruch(a);
    starteWache();
    console.log('PR #' + a.nummer + ' gehört dir zur Prüfung (' + konfig.kis[ki].name + ' · Leitung · ' + lauf + ').');
    zeigeAnleitung('leitung');
    console.log('\nDEIN AUFTRAG: ' + schritt.text + '\nNur diesen PR. Du planst nichts. Nach Merge oder Rückgabe: lauf ende. Es nennt, ob du in dieser Sitzung den nächsten PR prüfst.');
    lage.prs.find(p => p.nummer === a.nummer).pruefung = lauf;
    if (offen.length > 1 && L.prueferPlatz(lage, konfig)) console.log('\nVor dem Prüfen: „Jettenburg · Claude-Leitung“ einmal anstoßen (ohne Prüfer: ' + offen.slice(1).map(e => '#' + e.ziel).join(', ') + ').');
    // Der Prüfer braucht den PR und die Abnahme des Pakets.
    for (const n of new Set(lage.prs.find(p => p.nummer === a.nummer)?.schliesst.filter(n => lage.issues.some(i => i.nummer === n && !i.extern)))) await zeigeVorgang(n, 'PAKET');
    await zeigeVorgang(a.nummer, 'PULL REQUEST');
    console.log(SCHLUSS);
    return true;
  }
  return false;
}

// ---------- Mehrere Umsetzer: je Vorgang ein Anspruch ----------
// Der Anspruch ist ein eigener Kommentar am Vorgang (Paket, PR ohne Paket, Status-Issue der Umsetzung für die Reparatur von main).
const liesAnsprueche = async (nummern, r) => (await Promise.all([...new Set(nummern)].map(async n => L.leseAnsprueche(await alle(R + '/issues/' + n + '/comments'), n, konfig, r)))).flat();
const anspruchText = a => L.schreibeStatus({ ...a, rolle: a.rolle || 'umsetzung', paket: a.nummer }, konfig, true) + signatur(a.ki);
const schreibeAnspruch = a => api('PATCH', R + '/issues/comments/' + a.kommentar, { body: anspruchText(a) });
// Lässt sich der Kommentar nicht löschen, wird er wenigstens beendet. Sonst belegte er weiter einen Platz.
const loescheAnspruch = a => api('DELETE', R + '/issues/comments/' + a.kommentar).catch(() => still(() => schreibeAnspruch({ ...a, zustand: 'frei', notiz: 'Nicht zum Zug gekommen' })));
// Der jüngste nicht beendete Anspruch dieses Laufs an einem Vorgang, sonst null.
const meinAnspruch = async (lauf, nummer, r) => lauf && nummer ? (await liesAnsprueche([nummer], r)).filter(a => a.lauf === lauf && a.zustand !== 'frei').pop() || null : null;
const merkeAnspruch = a => schreibeMarke({ wache: liesMarke()?.wache, geurteilt: liesMarke()?.lauf === a.lauf ? liesMarke().geurteilt : undefined, ki: a.ki, rolle: a.rolle || 'umsetzung', lauf: a.lauf, sitzung: sitzungsKennung(), puls: a.puls, [a.rolle === 'leitung' ? 'pruefung' : 'vorgang']: a.nummer, zustand: a.zustand });
// Das Status-Issue der Umsetzung sperrt nichts mehr. Es zeigt nur, wann zuletzt jemand umgesetzt hat.
// Übergang: Hält dort ein Lauf mit dem früheren Werkzeug noch die alte Sperre, bleibt sie stehen. Sonst verlöre er sein Paket.
const merkeLetzten = a => still(async () => { if ((await liesSperre(a.ki, 'umsetzung')).zustand !== 'aktiv') await schreibeSperre({ ...a, rolle: 'umsetzung', zustand: 'frei', paket: a.nummer }); });

async function umsetzungStart(ki, wunsch) {
  const lauf = meinLauf() || neueKennung(), marke = liesMarke(), gescheitert = new Map();
  if (marke && L.offeneRolle({ marke, sitzung: sitzungsKennung(), rolle: 'umsetzung' })) {
    const dort = await liesSperre(ki, 'leitung');
    if (dort.zustand === 'aktiv' && dort.status.lauf === lauf) ende(1, 'Diese Sitzung hält noch die Sperre der Leitung. Erst: node tools/agent.js lauf ende --rolle leitung. Dann neu starten.');
  }
  if (marke?.pruefung && !L.fremdeMarke(marke, sitzungsKennung()) && await meinAnspruch(lauf, marke.pruefung, 'leitung'))
    ende(1, 'Diese Sitzung prüft noch PR #' + marke.pruefung + '. Erst: node tools/agent.js lauf ende --rolle leitung. Dann neu starten.');
  const schon = marke?.rolle === 'umsetzung' && await meinAnspruch(lauf, marke.vorgang);
  if (schon) ende(1, 'Diese Sitzung hält schon Vorgang #' + schon.nummer + '. Ein Umsetzer, ein Vorgang: weiter mit lauf puls oder beenden mit lauf ende.');
  // Verliert der Anspruch gegen einen gleichzeitig gestarteten Umsetzer, kommt mit frischer Lage der nächste Vorgang an die Reihe.
  for (let versuch = 0; versuch < 8; versuch++) {
    const lage = await sammleLage();
    if (lage.umsetzerLuecke) ende(3, 'Die Ansprüche der anderen Umsetzer ließen sich nicht lesen. Es wird nichts vergeben. Diesen Lauf sofort beenden.');
    const moeglich = L.empfehlungen(lage, ki, konfig, 'umsetzung', Infinity), voll = lage.umsetzer.filter(a => a.lebend === 'aktiv' && a.lauf !== lauf).length >= konfig.parallel.umsetzer;
    const schritt = moeglich.find(e => L.VORGANG_ARTEN.includes(e.art) && !gescheitert.has(e.vorgang) && (!wunsch || e.vorgang === wunsch) && (!voll || e.art === 'main-rot'));
    if (!schritt) {
      const gruende = [...gescheitert.values()], sonst = voll ? 'Alle ' + konfig.parallel.umsetzer + ' Plätze sind besetzt.' : moeglich.find(e => !L.VORGANG_ARTEN.includes(e.art))?.text;
      ende(3, 'Kein Vorgang ' + (wunsch ? '#' + wunsch + ' ' : '') + 'zu vergeben. ' + (gruende.join('. ') || (wunsch && L.warumNicht(lage, wunsch, ki, konfig)) || sonst || 'Nichts davon passt gerade zu diesem Lauf.') + ' Diesen Lauf sofort beenden, nichts ändern.');
    }
    const nummer = schritt.vorgang, paket = lage.issues.find(i => i.nummer === nummer), pr = lage.prs.find(p => p.nummer === schritt.ziel), neu = schritt.art === 'paket';
    // Erst das Label, dann der Anspruch: So findet jeder gleichzeitig startende Umsetzer diesen Vorgang in der Liste „in Arbeit“.
    if (neu) await labelDazu(nummer, ['ki:' + ki, 'in-arbeit']);
    const jetzt = iso(), a = { ki, nummer, zustand: 'aktiv', lauf, seit: jetzt, puls: jetzt, zweig: git('branch', '--show-current') || null, notiz: schritt.art };
    a.kommentar = (await api('POST', R + '/issues/' + nummer + '/comments', { body: anspruchText(a) })).id;
    // Kurz warten, bis die Ansprüche der anderen sichtbar sind. Dann gilt für alle dieselbe Reihenfolge.
    await warte(attrappe ? 300 : 3000);
    const inArbeit = await alle(R + '/issues?state=open&labels=in-arbeit'), module = Object.fromEntries(lage.issues.concat(lage.prs).map(e => [e.nummer, e.module]));
    const frisch = (await liesAnsprueche([nummer, konfig.rollen.umsetzung.statusIssues[ki], ...lage.umsetzer.map(u => u.nummer), ...inArbeit.map(i => i.number)]))
      .map(u => ({ ...u, lebend: L.anspruchZustand(u, lage.prs, Date.now(), konfig), module: [...(module[u.nummer] || []), ...(L.prZu(u, lage.prs)?.module || [])] }));
    const verloren = L.anspruchVerloren({ meiner: a, alle: frisch, module: paket?.module, neu, dringend: schritt.art === 'main-rot', pr }, konfig);
    if (verloren) {
      // Erst das Label, dann der Anspruch: Danach kann ein anderer das Paket gewinnen und das Label neu setzen.
      if (neu && verloren.grund !== 'vergeben') await labelWeg(nummer, 'in-arbeit');
      await loescheAnspruch(a);
      gescheitert.set(nummer, verloren.text);
      continue;
    }
    // Auch wer den PR eines Pakets übernimmt, hält das Paket. Das Label nach dem Gewinn setzen: Ein Unterlegener kann es eben abgenommen haben.
    // Was die Leitung nie freigegeben hat, bleibt als idee erkennbar: Daran sieht die Anmeldung, dass sein Risiko nicht eingestuft ist.
    const freigegeben = paket?.labels.some(l => ['bereit', 'in-arbeit'].includes(l));
    if (paket) { await labelDazu(nummer, ['ki:' + ki, 'in-arbeit', ...(freigegeben ? [] : ['idee'])]); await labelWeg(nummer, 'bereit'); }
    // Verwaiste Ansprüche am selben Vorgang oder am selben PR beenden, auch einen eigenen aus einem abgebrochenen Start. Wacht der frühere Umsetzer doch noch auf, sieht er: nicht mehr meiner.
    const zuvor = frisch.filter(u => u.kommentar !== a.kommentar && u.zustand !== 'frei' && (u.nummer === nummer || (pr && L.prZu(u, [pr])))), alte = zuvor.filter(u => u.lauf !== lauf);
    for (const u of zuvor) await still(() => schreibeAnspruch({ ...u, zustand: 'frei', notiz: 'Übernommen von ' + lauf }));
    merkeAnspruch(a);
    starteWache();
    await merkeLetzten(a);
    console.log('Vorgang #' + nummer + ' gehört dir (' + konfig.kis[ki].name + ' · Umsetzung · ' + lauf + ').');
    zeigeAnleitung('umsetzung');
    if (alte.length) console.log('ACHTUNG: Du übernimmst ihn von ' + alte.at(-1).lauf + ' (Zweig ' + (alte.at(-1).zweig || '–') + ', Notiz: ' + (alte.at(-1).notiz || '–') + '). Dessen Arbeit zuerst sichten und fortsetzen.');
    console.log('\nDEIN AUFTRAG: ' + schritt.text + (paket && schritt.ziel !== nummer ? '\nPaket: #' + nummer + ' ' + paket.titel : '') + (pr ? '\nZweig des PRs: ' + pr.zweig : ''));
    const andere_ = lage.umsetzer.filter(L.lebt).filter(u => u.nummer !== nummer);
    if (andere_.length) console.log('Gleichzeitig in Arbeit: ' + andere_.map(u => '#' + u.nummer + (u.module.length ? ' (' + u.module.join(', ') + ')' : '')).join(' · ') + '. Halte dich an die Dateien deines Pakets.');
    // Wer ein bestimmtes Paket bekam, gehört zu einer Gruppe, die ein Mensch oder die Leitung gestartet hat. Er zieht niemanden nach.
    if (!wunsch) console.log('\nVor dem Bauen: ' + await anstossHinweis(ki));
    // Alles, was der Umsetzer zum Anfangen braucht, in einer Ausgabe. Jede weitere Leserunde kostet jeden Umsetzer Zeit und Kontext.
    // Die Texte stehen am Ende: Schneidet die Sitzung eine lange Ausgabe ab, bleiben Auftrag und Anstoß erhalten.
    if (paket) await zeigeVorgang(nummer, 'PAKET');
    if (pr) await zeigeVorgang(pr.nummer, 'PULL REQUEST');
    console.log(SCHLUSS);
    return;
  }
  ende(3, 'Kein Vorgang bekommen, andere Umsetzer waren jedes Mal schneller: ' + [...gescheitert.values()].join('. ') + '. Diesen Lauf sofort beenden.');
}
// Die Wache und die Befehle desselben Laufs lesen, ändern und schreiben denselben Eintrag. Eine Sperrdatei je Lauf reiht sie auf, auch über
// mehrere Klone im selben Container. Sonst schriebe ein Puls, der noch unterwegs ist, „aktiv“ über ein „wartet“ oder „frei“.
// Nach fünf Minuten gilt sie als liegengeblieben: Länger braucht kein Schreibvorgang, gh bricht nach 45 Sekunden ab.
async function nacheinander(lauf, tun) {
  const datei = path.join(os.tmpdir(), 'jettenburg-' + createHash('sha1').update(String(lauf)).digest('hex').slice(0, 16) + '.lock');
  for (;;) {
    try { fs.writeFileSync(datei, String(process.pid), { flag: 'wx' }); break; } catch (fehler) { if (fehler.code !== 'EEXIST') throw fehler; }
    try { if (Date.now() - fs.statSync(datei).mtimeMs > 5 * 60000) fs.rmSync(datei, { force: true }); } catch { /* eben freigegeben */ }
    await warte(50);
  }
  const frei = () => fs.rmSync(datei, { force: true });
  process.once('exit', frei);
  try { return await tun(); } finally { process.off('exit', frei); frei(); }
}
// Den eigenen Anspruch ändern (Puls, Warten, Ende). Wurde er übernommen oder beendet, gibt es einen Fehler mit verloren = true.
const aendereAnspruch = (ki, lauf, ...rest) => nacheinander(lauf, () => aendereAnspruchJetzt(ki, lauf, ...rest));
async function aendereAnspruchJetzt(ki, lauf, nummer, felder, gilt = () => true, r = 'umsetzung') {
  const a = await meinAnspruch(lauf, nummer, r);
  if (!a) { const fehler = new Error('Vorgang ' + (nummer ? '#' + nummer + ' ' : '') + 'verloren: Dieser Lauf hält ihn nicht mehr. Arbeit sichern (commit, push), dann diesen Lauf beenden.'); fehler.verloren = true; throw fehler; }
  const gelesen = a.zustand;
  // Ein frischer Klon steht auf main. Das ist nie der Zweig der Arbeit.
  const zweig = git('branch', '--show-current');
  Object.assign(a, { ki, puls: iso(), zweig: zweig && zweig !== konfig.hauptzweig ? zweig : a.zweig }, felder);
  // Die Wache weckt niemanden auf: Hat dieselbe Sitzung aus einem anderen Klon „wartet“ geschrieben, bleibt es dabei.
  if (gilt.wache && gelesen === 'wartet') { const fehler = new Error('Der Vorgang wartet auf die Prüfung.'); fehler.verloren = true; throw fehler; }
  if (!gilt()) return a;
  merkeAnspruch(a);
  await schreibeAnspruch(a);
  return a;
}
// Braucht ein eben angemeldeter PR eine neue Sitzung der Leitung? Prüfen schon genug, nimmt ihn der nächste von ihnen mit. Unlesbar heißt: anstoßen.
async function prueferHinweis() {
  const halter = await still(async () => liesAnsprueche((await alle(R + '/issues?state=open')).filter(p => p.pull_request && p.labels.some(l => l.name.startsWith('review:'))).map(p => p.number), 'leitung'));
  const pruefen = new Set((halter || []).filter(a => L.sperreZustand(a, Date.now(), konfig.sperreMinuten) === 'aktiv').map(a => a.nummer)).size;
  return pruefen < konfig.parallel.pruefer ? '„Jettenburg · Claude-Leitung“ einmal anstoßen.' : '„Jettenburg · Claude-Leitung“ nicht anstoßen: ' + pruefen + ' Prüfer arbeiten schon, der nächste freie nimmt diesen PR.';
}
// Was ist nach diesem Schritt anzustoßen? Die Leitung prüft, weitere Umsetzer starten nur, wenn Platz und passende Arbeit da sind.
// Immer nur einer: Jeder neue Umsetzer stößt nach seinem Start den nächsten an. So füllen sich alle Plätze ohne Läufe, die leer ausgehen.
async function anstossHinweis(ki, gelesen) {
  // Neue Umsetzer startet dann der Projekt-Chat: Läufe der geplanten Aufgabe nehmen im Projekt nicht das eingestellte Modell.
  if (!konfig.parallel.anstoss) return '„Jettenburg · Claude-Umsetzung“ nicht anstoßen, neue Umsetzer startet der Projekt-Chat.';
  const lage = gelesen || await still(sammleLage);
  if (!lage || lage.umsetzerLuecke) return 'Freie Vorgänge ließen sich nicht lesen. Einmal `lagebild` holen und „Jettenburg · Claude-Umsetzung“ einmal anstoßen, wenn „Startbar“ etwas nennt.';
  const wahl = L.startbar(lage, ki, konfig);
  return wahl.length ? '„Jettenburg · Claude-Umsetzung“ einmal anstoßen (frei: ' + wahl.map(w => '#' + w.vorgang).join(', ') + ').' : '„Jettenburg · Claude-Umsetzung“ nicht anstoßen (kein Platz oder keine passende Arbeit).';
}

// Rolle für lauf puls und lauf ende ohne --rolle: Gehört die Marke zu diesem Lauf, gilt ihre Rolle auch nach langer Stille.
const rolleDerMarke = () => { const marke = liesMarke(); return marke && marke.lauf === meinLauf(true) && marke.rolle || 'leitung'; };
async function laufPuls() {
  const marke = liesMarke();
  if (opt.auto) {
    // Aufruf aus dem Hook: nur für den Lauf dieser Sitzung, höchstens alle zehn Minuten. Fehler dürfen die Arbeit nicht stören.
    // Die Marke einer anderen Sitzung im selben Klon gehört nicht zu diesem Lauf.
    if (!marke || L.fremdeMarke(marke, sitzungsKennung())) return;
    // Wer auf die Prüfung wartet, hat keinen Puls. Er meldet sich mit lauf puls zurück.
    if (marke.zustand === 'wartet') return;
    if (Date.now() - Math.max(Date.parse(marke.puls), Date.parse(marke.gewarnt || 0) || 0) < 10 * 60000) return;
    // Warnungen (Pause, verlorene Sperre) wiederholen sich höchstens alle zehn Minuten, nicht bei jedem Werkzeugaufruf.
    const warne = meldung => { schreibeMarke({ ...marke, gewarnt: iso() }); ende(2, meldung); };
    const pause = await still(pauseIssue);
    if (pause) warne('PAUSE: Issue #' + pause + ' trägt das Label pause. Arbeit sichern (commit, push), nichts mergen, Lauf beenden (lauf ende).');
    // Die Rolle steht in der Marke. Marken ohne Rolle stammen von Läufen vor der Trennung: Leitung.
    try { await puls(marke.ki, marke.lauf, marke.rolle || 'leitung'); } catch (fehler) { if (fehler instanceof Abbruch) throw fehler; if (fehler.verloren) warne(fehler.message); }
    return;
  }
  const ki = ich(), r = rolle() || rolleDerMarke(), pause = await pauseIssue();
  if (pause) ende(4, 'PAUSE: Issue #' + pause + ' trägt das Label pause. Arbeit sichern (commit, push), nichts mergen, Lauf beenden (lauf ende).');
  await puls(ki, meinLauf(true), r).catch(fehler => { if (fehler instanceof Abbruch) throw fehler; ende(fehler.verloren ? 3 : 1, fehler.message); });
  starteWache();
  console.log('Puls geschrieben (' + rollenName(r) + ').');
}
// ---------- Wache ----------
// Sitzungen in einem Projekt-Thread starten oberhalb des Repos. Dort greift der Hook aus .claude/settings.json nicht, und ein Lauf verlöre nach
// 45 Minuten Bauen seinen Vorgang. Deshalb hält ein eigener Prozess den Puls, solange der Container lebt und die Marke diesen Lauf als aktiv zeigt.
// Er endet mit lauf ende, beim Warten auf die Prüfung, bei verlorener Sperre und spätestens nach zwei Stunden.
// Jeder Aufruf von lauf puls beginnt die Frist neu. Ein abgestürzter Lauf blockiert so nicht den ganzen Tag.
const WACHE_MS = Number(process.env.JETTENBURG_WACHE_MS) || (attrappe ? 0 : 10 * 60000);
const WACHE_BIS = 2 * 3600000;
function starteWache() {
  const marke = liesMarke();
  // Immer eine frische: Eine frühere sieht in der Marke, dass sie abgelöst ist, und endet beim nächsten Takt.
  if (!WACHE_MS || !marke) return;
  const kind = spawn(process.execPath, [__filename, 'lauf', 'wache'], { cwd: WURZEL, detached: true, stdio: 'ignore' });
  kind.on('error', () => {});
  if (kind.pid) schreibeMarke({ ...marke, wache: kind.pid });
  kind.unref();
}
async function laufWache() {
  const { lauf } = liesMarke() || {}, bis = Date.now() + WACHE_BIS;
  const meine = () => { const m = liesMarke(); return m && m.lauf === lauf && m.wache === process.pid && m.zustand !== 'wartet' ? m : null; };
  while (lauf && Date.now() < bis) {
    await warte(WACHE_MS);
    const marke = meine();
    if (!marke) return;
    try { await puls(marke.ki, lauf, marke.rolle || 'leitung', Object.assign(() => !!meine(), { wache: true })); } catch (fehler) { if (fehler instanceof Abbruch) throw fehler; if (fehler.verloren) return; }
  }
}
async function puls(ki, lauf, r, gilt = () => true) {
  if (r === 'umsetzung') return aendereAnspruch(ki, lauf, liesMarke()?.vorgang || Number(opt.paket) || null, { zustand: 'aktiv', ...(typeof opt.notiz === 'string' ? { notiz: opt.notiz } : {}) }, gilt);
  // Ein Prüfer hält nur seinen PR, nicht die Sperre der Planung.
  const marke = liesMarke();
  if (marke?.pruefung && marke.lauf === lauf) return aendereAnspruch(ki, lauf, marke.pruefung, {}, gilt, 'leitung');
  return nacheinander(lauf, () => leitungsPuls(ki, lauf, r, gilt));
}
async function leitungsPuls(ki, lauf, r, gilt) {
  const { status } = await liesSperre(ki, r);
  if (!lauf || !status || status.zustand !== 'aktiv' || status.lauf !== lauf) {
    const fehler = new Error('Sperre verloren: ' + (status?.zustand === 'aktiv' ? 'Lauf ' + status.lauf + ' hat übernommen' : 'kein aktiver Lauf eingetragen') + '. Arbeit sichern (commit, push), dann diesen Lauf beenden.');
    fehler.verloren = true; throw fehler;
  }
  status.puls = iso();
  if (opt.paket) status.paket = Number(opt.paket);
  if (typeof opt.notiz === 'string') status.notiz = opt.notiz;
  status.zweig = git('branch', '--show-current') || status.zweig;
  if (!gilt()) return;
  await schreibeSperre(status);
  schreibeMarke({ ...(liesMarke() || {}), ki, rolle: r, lauf, puls: status.puls });
}

async function laufEnde() {
  const ki = ich(), r = rolle() || rolleDerMarke(), { pruefung: geprueft_, geurteilt } = r === 'leitung' ? liesMarke() || {} : {};
  await nacheinander(meinLauf(true), () => laufEndeJetzt(ki, r));
  if (r !== 'leitung' || ki !== konfig.pruefer) return;
  const lage = await still(sammleLage);
  console.log('Zum Schluss: ' + await anstossHinweis(ki, lage));
  if (!lage || lage.pruefungLuecke) return;
  // Ein Prüfer macht selbst mit dem nächsten PR weiter, ohne neue Sitzung. Der Planer holt einen Prüfer, aber nur für PRs, die länger liegen:
  // Für einen eben angemeldeten hat es der Umsetzer getan.
  // Der eigene PR und freigegebene, die sich noch nicht mergen lassen, zählen nie: Sonst stießen sich Läufe ohne Ende an. Sie holt der stündliche Takt.
  const schritte = L.empfehlungen({ ...lage, pruefung: null, plant: false }, ki, konfig, 'leitung', Infinity);
  // Wer seinen PR ohne eigenes Urteil offen zurücklässt, stößt niemanden an. Der nächste Lauf bekäme denselben PR.
  // Ist er schon freigegeben, geht es nur mit dem nächsten PR weiter: Der kommt vor ihm dran.
  const prVon = nummer => lage.prs.find(p => p.nummer === nummer);
  const ohneUrteil = geprueft_ && geurteilt !== geprueft_ && schritte.some(e => L.PRUEF_ARTEN.includes(e.art) && e.ziel === geprueft_);
  if (ohneUrteil && !L.wartetAufMerge(prVon(geprueft_))) return;
  const liegt = !L.prueferPlatz(lage, konfig) ? [] : schritte.filter(e => e.art === 'review' && e.ziel !== geprueft_ && (geprueft_ ? !L.wartetAufMerge(prVon(e.ziel)) : prVon(e.ziel).reviewSeitStunden * 60 >= 5));
  if (geprueft_ && liegt.length) return console.log('Weiter in dieser Sitzung: node tools/agent.js lauf start --rolle leitung (ohne Prüfer: ' + liegt.map(e => '#' + e.ziel).join(', ') + '). Für den nächsten PR niemanden anstoßen.');
  // Prüfer planen nicht. Steht Planung an und niemand plant, holt der Prüfer die Leitung, der Planer selbst nie.
  // Wartet noch ein PR auf seine Prüfung, bekäme der neue Lauf ihn statt der Planung, und die Anstöße hörten nicht auf.
  const planung = geprueft_ && !ohneUrteil && !schritte.some(e => e.art === 'review') && lage.status[ki].leitung.zustand !== 'aktiv' && schritte.some(e => PLANUNG.includes(e.art));
  if (liegt.length || planung) console.log('Dazu „Jettenburg · Claude-Leitung“ einmal anstoßen (' + [liegt.length && 'ohne Prüfer: ' + liegt.map(e => '#' + e.ziel).join(', '), planung && 'Planung steht an'].filter(Boolean).join(', ') + ').');
}
async function laufEndeJetzt(ki, r) {
  if (r === 'umsetzung') {
    const nummer = Number(opt.paket) || liesMarke()?.vorgang, a = await meinAnspruch(meinLauf(true), nummer);
    // Ohne Marke endet auch die Wache.
    if ((liesMarke()?.rolle || 'leitung') === r) fs.rmSync(markenDatei(), { force: true });
    if (a) { Object.assign(a, { ki, zustand: 'frei', puls: iso(), notiz: typeof opt.notiz === 'string' ? opt.notiz : 'Lauf beendet' }); await schreibeAnspruch(a); await merkeLetzten(a); }
    console.log(a ? 'Vorgang #' + nummer + ' freigegeben.' : 'Kein eigener Vorgang eingetragen, nichts freizugeben.');
    return;
  }
  const marke = liesMarke();
  if (marke?.pruefung && marke.lauf === meinLauf(true)) {
    const a = await meinAnspruch(marke.lauf, marke.pruefung, 'leitung');
    fs.rmSync(markenDatei(), { force: true });
    if (a) await schreibeAnspruch({ ...a, ki, zustand: 'frei', puls: iso(), notiz: 'Prüfung beendet' });
    console.log('PR #' + marke.pruefung + ' freigegeben.');
    return;
  }
  const { status, zustand } = await liesSperre(ki, r);
  // Freigegeben wird nur die eigene Sperre oder eine verwaiste. Die Sperre eines anderen, lebenden Laufs bleibt unangetastet.
  if (zustand === 'aktiv' && status.lauf !== meinLauf()) ende(3, 'Die Sperre der ' + rollenName(r) + ' gehört Lauf ' + status.lauf + ' (letzter Puls ' + status.puls + '). Nichts freigegeben.');
  if ((liesMarke()?.rolle || 'leitung') === r) fs.rmSync(markenDatei(), { force: true });
  await schreibeSperre({ ...(status || { ki }), ki, rolle: r, zustand: 'frei', puls: iso(), notiz: typeof opt.notiz === 'string' ? opt.notiz : 'Lauf beendet' });
  console.log('Sperre der ' + rollenName(r) + ' freigegeben.');
}

// ---------- Lagebild ----------
// Wie lange wartet ein PR schon auf die Prüfung? Seit der Anmeldung oder seit der neueste Stand sichtbar wurde, je nachdem, was später liegt.
async function wartetSeit(pr, laeufe) {
  const ereignisse = await still(() => alle(R + '/issues/' + pr.number + '/events')) || [];
  const angemeldet = ereignisse.filter(e => e.event === 'labeled' && e.label?.name.startsWith('review:')).pop()?.created_at;
  if (!angemeldet) return 0;
  const commit = await api('GET', R + '/commits/' + pr.head.sha);
  return Math.max(0, Date.now() - Math.max(Date.parse(angemeldet), L.sichtbarSeit(laeufe, konfig.ciPruefungen, commit.commit.committer.date))) / 3600000;
}
const fremderPr = pr => pr.user.login !== konfig.eigentuemer || pr.head.repo?.full_name !== konfig.repo;
// Das alte Logbuch auf main (bis 22.12.2026, seither schreibt notiz Kommentare). null: nicht lesbar, '': es gibt keines.
const liesLogbuch = () => still(async () => {
  try { return Buffer.from((await api('GET', R + '/contents/KOMMUNIKATION.md?ref=' + konfig.hauptzweig)).content, 'base64').toString('utf8'); }
  catch (fehler) { if (fehler.status === 404) return ''; throw fehler; }
});

// Alles, was jemand geschrieben hat: Kommentare an Issues und PRs, Zeilenkommentare und Reviews an den offenen und den zuletzt geänderten
// geschlossenen PRs. Was sich nicht lesen lässt oder an der Seitengrenze endet, bevor es einen Tag zurückreicht, steht in luecken.
// Die gelesenen Beiträge bleiben nutzbar.
// ausfall: Weshalb die Liste der offenen Vorgänge abbrach. offeneLuecke nennt diese Lücke eigens, denn dort kann auch eine Pause fehlen.
async function sammleBeitraege(offene, ausfall = null) {
  const vor = h => new Date(Date.now() - h * 3600000).toISOString(), luecken = [], beitraege = [];
  const lies = async (was, pfad, seiten, aeltestes = () => null) => {
    const liste = [];
    try { await alle(R + pfad, seiten, liste); } catch { luecken.push(was + ' nicht lesbar'); return liste; }
    if (liste.length >= seiten * 100 && !(Date.parse(aeltestes(liste)) <= Date.parse(vor(24)))) luecken.push(was + ' abgeschnitten');
    return liste;
  };
  const offeneLuecke = ausfall ? 'offene Vorgänge ' + (offene.length ? 'nicht vollständig lesbar (' + offene.length + ' gelesen, ' : 'nicht lesbar (') + ausfall + ')'
    : offene.length >= 1000 ? 'offene Vorgänge abgeschnitten' : null;
  if (offeneLuecke) luecken.push(offeneLuecke);
  const geschlossene = await lies('geschlossene Vorgänge', '/issues?state=closed&since=' + vor(12), 3);
  // Das Logbuch-Issue eigens: Dort steht die letzte Standortbestimmung, auch wenn sie aus dem Fenster der jüngsten Kommentare gerutscht ist.
  const kommentare = [...await lies('Kommentare', '/issues/comments?sort=created&direction=desc', 4, l => l.at(-1).created_at),
    ...await lies('Logbuch', '/issues/' + konfig.logbuchIssue + '/comments?since=' + vor(7 * 24), 10)];
  for (const k of new Map(kommentare.map(k => [k.id, k])).values())
    beitraege.push({ nummer: Number(k.issue_url.split('/').pop()), zeit: k.created_at, login: k.user.login, text: k.body });
  for (const k of await lies('Zeilenkommentare', '/pulls/comments?sort=created&direction=desc', 2, l => l.at(-1).created_at))
    beitraege.push({ nummer: Number(k.pull_request_url.split('/').pop()), zeit: k.created_at, login: k.user.login, text: k.body });
  // Ein PR, der zwischen den beiden Abfragen geschlossen wurde, steht in beiden Listen. Seine Reviews werden einmal geladen.
  // Reviews kommen ältestes zuerst: Endet die Liste an der Seitengrenze, fehlen die neuesten.
  const zuLesen = [...offene, ...geschlossene].filter(e => e.pull_request);
  const reviews = await Promise.all([...new Set(zuLesen.map(e => e.number))].map(async nummer => [nummer, await lies('Reviews an #' + nummer, '/pulls/' + nummer + '/reviews', 2)]));
  for (const [nummer, liste] of reviews)
    for (const r of liste)
      if (r.body || r.state === 'CHANGES_REQUESTED') beitraege.push({ nummer, zeit: r.submitted_at, login: r.user.login, text: r.body || 'Änderungen verlangt' });
  return { beitraege, luecken, offeneLuecke };
}

// Eine Umbenennung zählt als neue und als gelöschte Datei.
const geaendert = dateien => dateien.flatMap(d => [{ name: d.filename, entfernt: d.status === 'removed' }, ...(d.previous_filename ? [{ name: d.previous_filename, entfernt: true }] : [])]);
async function sammleLage() {
  const jetzt = Date.now(), seit = zeit => (jetzt - Date.parse(zeit)) / 3600000, eigner = konfig.eigentuemer;
  // Bricht die Liste ab, bleiben die gelesenen Seiten. Der Grund steht dabei: Ein fehlender Zugang sähe sonst aus wie eine Störung.
  const offene = [];
  let ausfall = null;
  try { await alle(R + '/issues?state=open', 10, offene); } catch (fehler) { ausfall = fehler.status ? 'HTTP ' + fehler.status : fehler.message.split('\n')[0].slice(0, 200); }
  const { beitraege, luecken: beitragsLuecken, offeneLuecke } = await sammleBeitraege(offene, ausfall);
  const gespraech = L.gespraeche(beitraege, eigner, konfig.automaten), ohne = { kiHatGeantwortet: false, eigentuemerWartet: false, fremd: null, automat: 0 };

  const lage = { jetzt, pause: [], status: {}, main: { ci: 'keine' }, prs: [], issues: [], nachfragen: [], extern: [], zieleAlterTage: null, standort: {}, logbuch: [], beitragsLuecken, offeneLuecke };
  // Was je PR nötig ist, wird gleichzeitig geladen.
  const zuPr = new Map(await Promise.all(offene.filter(e => e.pull_request).map(async e => {
    // Fällt ein einzelner PR aus, fehlt nur er. Die Lücke steht in der Zeile „Unvollständig“, und bis er wieder lesbar ist, wird
    // nichts vergeben: Ohne ihn sähe sein Paket verwaist aus und bekäme einen zweiten PR.
    return [e.number, await still(async () => {
      const pr = await api('GET', R + '/pulls/' + e.number), laeufe = await checkRuns(pr.head.sha);
      return { pr, laeufe, wartet: await wartetSeit(pr, laeufe), dateien: fremderPr(pr) ? [] : await still(() => alle(R + '/pulls/' + e.number + '/files')) || [] };
    })];
  })));
  for (const e of offene) {
    const labels = e.labels.map(l => l.name), g = gespraech.get(e.number) || ohne;
    if (labels.includes('pause')) lage.pause.push({ nummer: e.number, titel: e.title });
    if (labels.includes('ki-status')) continue;
    const basis = { nummer: e.number, titel: e.title, labels, extern: e.user.login !== eigner, alterStunden: seit(e.created_at), bewegtStunden: seit(e.updated_at) };
    if (g.fremd) basis.fremdKommentar = g.fremd;
    if (g.automat) basis.automat = g.automat;
    if (e.pull_request && !zuPr.get(e.number)) {
      beitragsLuecken.push('PR #' + e.number + ' nicht lesbar');
      (lage.prLuecken ||= []).push(e.number);
      lage.umsetzerLuecke = true;
      // Was der Eigentümer dort schrieb, ist gelesen und darf nicht mit dem PR verschwinden.
      if (g.eigentuemerWartet) lage.nachfragen.push({ nummer: e.number, titel: e.title, labels, extern: basis.extern, geschlossen: false, wartetAufAntwort: true });
      continue;
    }
    if (e.pull_request) {
      const { pr, laeufe, wartet, dateien } = zuPr.get(e.number), rot = laeufe.filter(c => konfig.ciPruefungen.includes(c.name) && c.completed_at).map(c => c.completed_at).sort().pop();
      basis.extern = fremderPr(pr);
      const kommentare = beitraege.filter(b => b.nummer === e.number).sort((a, b) => Date.parse(a.zeit) - Date.parse(b.zeit)).map(b => ({ user: { login: b.login }, body: b.text }));
      const urteile = L.leseUrteile(kommentare, konfig.pruefer, eigner), { review, gegenlesung } = urteile;
      const pakete = L.schliesst(pr.body).map(n => offene.find(i => i.number === n && !i.pull_request) || null);
      const kurz = L.kurzGeprueft(labels, L.pruefungsart({ pakete, regeln: L.beruehrtRegeln(geaendert(dateien), konfig) }, konfig));
      const frueher = !basis.extern && !pr.draft && labels.some(l => l.startsWith('review:')) ? eingemischt(pr.head.sha, urteile) : [];
      const gilt = sha => !!sha && (pr.head.sha.startsWith(sha) || frueher.includes(sha));
      lage.prs.push({
        ...basis, ki: basis.extern ? null : L.kiVon(labels, pr.head.ref, konfig), zweig: pr.head.ref, entwurf: pr.draft, ci: L.ciUrteil(laeufe, konfig.ciPruefungen),
        reviewSeitStunden: wartet, rotSeitStunden: rot ? seit(rot) : null, freigegeben: review?.art === 'freigabe' && gilt(review.sha), kurz, gegengelesen: kurz ? null : gilt(gegenlesung?.sha), mergebar: pr.mergeable_state,
        module: L.moduleAus(dateien.map(d => d.filename), konfig),
        schliesst: L.schliesst(pr.body),
        wartetAufAntwort: g.eigentuemerWartet
      });
    } else {
      const ki = L.kiVon(labels, '', konfig), vomEigentuemer = !basis.extern && (labels.includes('eigentuemer') || !L.signiertVon(e.body));
      // Ein Issue des Eigentümers gilt als unbeantwortet, bis eine KI dort geschrieben hat. Liegt die Antwort außerhalb des
      // gelesenen Fensters der jüngsten Kommentare, wird das einzelne Issue nachgelesen.
      let beantwortet = g.kiHatGeantwortet;
      if (vomEigentuemer && !beantwortet && e.comments > 0)
        beantwortet = (await still(() => alle(R + '/issues/' + e.number + '/comments', 3)) || []).some(k => k.user.login === eigner && L.istAntwort(k.body));
      // Hat die Leitung einen Vorschlag der anderen KI schon bewertet? Dann stammt der jüngste signierte Kommentar von ihr.
      // Schreibt die andere KI danach einen Nachtrag, wird er erneut vorgelegt.
      const vorschlagVon = basis.extern ? null : L.signiertVon(e.body);
      let bewertet = true;
      if (vorschlagVon && vorschlagVon !== konfig.pruefer && L.istVorschlag({ labels })) {
        const juengste = liste => liste.sort((a, b) => Date.parse(a.zeit) - Date.parse(b.zeit)).map(b => L.signiertVon(b.text)).filter(Boolean).pop();
        const letzte = juengste(beitraege.filter(b => b.nummer === e.number && b.login === eigner)) ||
          (e.comments > 0 ? juengste((await still(() => alle(R + '/issues/' + e.number + '/comments', 3)) || []).filter(k => k.user.login === eigner).map(k => ({ zeit: k.created_at, text: k.body }))) : null);
        bewertet = letzte === konfig.pruefer;
      }
      // Nur Pakete mit bereit werden gegen den Paket-Standard geprüft. Ideen und Fragen dürfen knapp sein.
      const luecken = labels.includes('bereit') ? L.paketLuecken(e.body || '', konfig) : [];
      lage.issues.push({ ...basis, ki, vomEigentuemer, vorschlagVon, bewertet, wartetAufAntwort: g.eigentuemerWartet || (vomEigentuemer && !beantwortet), luecken, module: L.paketModule(e.body, konfig) });
    }
    if (basis.extern || basis.fremdKommentar) lage.extern.push(basis);
  }
  // Schreibt der Eigentümer in ein bereits geschlossenes Issue oder einen gemergten PR, geht das nicht unter.
  // Fehlt der Vorgang nur in einer unvollständigen Liste, ist er noch offen und kann selbst die Pause sein.
  const offen = new Set(offene.map(e => e.number));
  for (const [nummer, g] of [...gespraech].filter(([n, g]) => !offen.has(n) && g.eigentuemerWartet && jetzt - g.eigentuemer < 30 * 86400000).slice(0, 5)) {
    const e = await still(() => api('GET', R + '/issues/' + nummer));
    if (!e || e.labels.some(l => l.name === 'ki-status')) continue;
    // Eine Antwort kann älter sein als das gelesene Fenster der jüngsten Kommentare. Deshalb zählt hier der ganze Vorgang.
    const ganz = await still(() => alle(R + '/issues/' + nummer + '/comments', 10));
    if (ganz && ganz.some(k => k.user.login === eigner && L.istAntwort(k.body) && Date.parse(k.created_at) > g.eigentuemer)) continue;
    const labels = e.labels.map(l => l.name), geschlossen = e.state !== 'open';
    if (!geschlossen && labels.includes('pause')) lage.pause.push({ nummer, titel: e.title });
    lage.nachfragen.push({ nummer, titel: e.title, labels, extern: !geschlossen && e.user.login !== eigner, geschlossen, wartetAufAntwort: true });
  }
  // Je KI und Rolle eine Sperre. Ließ sie sich nicht lesen, ist ihr Zustand unbekannt. Das ist nicht dasselbe wie „noch nie ein Puls“.
  for (const ki of Object.keys(konfig.kis)) {
    lage.status[ki] = {};
    for (const r of Object.keys(konfig.rollen)) lage.status[ki][r] = await still(() => liesSperre(ki, r)) || { status: null, zustand: 'frei', unbekannt: true };
  }
  // Wer setzt gerade was um? Die Ansprüche stehen an den begonnenen Paketen, an PRs und an den Status-Issues der Umsetzung.
  // Ein Umsetzer hängt seinen Anspruch auch an ein Paket ohne in-arbeit, wenn er dessen PR übernimmt. Deshalb zählen auch die Pakete der PRs.
  // Lassen sie sich nicht lesen, vergibt das Werkzeug nichts: Sonst sähe vergebene Arbeit frei aus.
  const reparatur = Object.values(konfig.rollen.umsetzung.statusIssues);
  const halten = await still(() => liesAnsprueche([...lage.issues.filter(i => i.labels.includes('in-arbeit')).map(i => i.nummer), ...lage.prs.filter(p => p.ki).flatMap(p => [p.nummer, ...p.schliesst.filter(n => lage.issues.some(i => i.nummer === n))]), ...reparatur]));
  if (!halten) lage.umsetzerLuecke = true;
  lage.umsetzer = (halten || []).map(a => ({ ...a, lebend: L.anspruchZustand(a, lage.prs, jetzt, konfig), module: [...new Set([...(lage.issues.find(i => i.nummer === a.nummer)?.module || []), ...(L.prZu(a, lage.prs)?.module || [])])] }));
  // Übergang: Ein Lauf mit dem früheren Werkzeug hält noch die eine Sperre der Umsetzung und nennt dort sein Paket.
  for (const ki of Object.keys(konfig.kis)) {
    const { zustand, status } = lage.status[ki].umsetzung;
    if (zustand === 'aktiv' && status.paket) lage.umsetzer.push({ ...status, nummer: status.paket, kommentar: 0, lebend: 'aktiv', module: lage.issues.find(i => i.nummer === status.paket)?.module || [] });
    const pulse = [status?.puls, ...lage.umsetzer.filter(a => a.ki === ki).map(a => a.puls)].filter(Boolean).sort();
    if (status && pulse.length) lage.status[ki].umsetzung = { zustand: lage.umsetzer.some(a => a.ki === ki && a.lebend === 'aktiv') ? 'aktiv' : 'frei', status: { ...status, puls: pulse.at(-1), paket: null } };
  }
  lage.lauf = meinLauf(true);
  // Wer prüft welchen PR? Unlesbar heißt: Es wird nichts vergeben.
  const pruefer = await still(() => liesAnsprueche(lage.prs.filter(p => p.ki).map(p => p.nummer), 'leitung'));
  if (!pruefer) lage.pruefungLuecke = true;
  for (const a of pruefer || []) if (L.sperreZustand(a, jetzt, konfig.sperreMinuten) === 'aktiv') lage.prs.find(p => p.nummer === a.nummer).pruefung ??= a.lauf;
  const marke = liesMarke();
  if (marke && marke.lauf === lage.lauf && marke.rolle === 'leitung') lage[marke.pruefung ? 'pruefung' : 'plant'] = marke.pruefung || true;
  lage.main.ci = await still(mainStand) || 'keine';
  // Die Ziele gelten so, wie sie auf main stehen, nicht wie im Arbeitszweig.
  const ziele = await still(() => api('GET', R + '/commits?sha=' + konfig.hauptzweig + '&path=docs/ZIELE.md&per_page=1'));
  const stand = ziele?.[0] ? Date.parse(ziele[0].commit.committer.date) / 1000 : Number(git('log', '-1', '--format=%ct', '--', 'docs/ZIELE.md'));
  if (stand) lage.zieleAlterTage = (jetzt / 1000 - stand) / 86400;
  // Berichte stehen als Kommentare an Issues und PRs. Ältere Einträge kommen aus dem alten Logbuch auf main.
  const alt = await liesLogbuch();
  const logbuch = [...L.berichte(beitraege, eigner), alt || ''].join('\n');
  lage.logbuch = logbuch.split('\n').filter(z => z.startsWith('### ')).slice(0, 5).map(z => z.slice(4));
  // Für die Leitung: Standortbestimmung und Betriebsbild. Scheitert ein Aufruf, fehlt das Feld.
  // Lässt sich die Kommentarliste nicht lesen, ist die letzte Standortbestimmung unbekannt und nicht überfällig.
  const blind = alt === null || beitragsLuecken.some(l => /^(Kommentare|Logbuch) nicht lesbar/.test(l));
  if (blind) lage.standort = null;
  lage.laeufe24h = {};
  for (const [ki, { name }] of Object.entries(konfig.kis)) {
    if (!blind) lage.standort[ki] = L.standortAlter(logbuch, name, jetzt);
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
  zeile('Umsetzer', lage.umsetzerLuecke ? ['UNBEKANNT, die Ansprüche ließen sich nicht lesen. Es wird nichts vergeben'] : lage.umsetzer.filter(a => a.lebend !== 'frei').map(a => '#' + a.nummer + ' ' + { aktiv: 'baut', wartet: 'wartet auf die Prüfung', verwaist: 'VERWAIST' }[a.lebend] + ' (' + (a.lauf === lage.lauf ? 'du' : a.lauf) + ', Puls vor ' + L.stunden((lage.jetzt - Date.parse(a.puls)) / 3600000) + ')'));
  zeile('Prüfer', lage.pruefungLuecke ? ['UNBEKANNT, die Ansprüche ließen sich nicht lesen'] : lage.prs.filter(p => p.pruefung).map(p => 'PR #' + p.nummer + ' (' + (p.pruefung === lage.lauf ? 'du' : p.pruefung) + ')'));
  if (ki === konfig.pruefer) { const wahl = L.startbar(lage, ki, konfig); zeile('Startbar', wahl.length ? [wahl.length + ' weitere Umsetzer: ' + wahl.map(w => '#' + w.vorgang).join(', ')] : []); }
  if (lage.beitragsLuecken.length) zeile('Unvollständig', [lage.beitragsLuecken.join(', ') + '. ' + (lage.offeneLuecke ? 'Vorgänge und ' : '') + 'Nachrichten können fehlen']);
  zeile('main', ['CI ' + lage.main.ci]);
  zeile('Eigentümer', [...(lage.beitragsLuecken.length ? ['UNVOLLSTÄNDIG, Nachrichten können fehlen. Vor jedem Merge das Lagebild neu holen'] : []), ...[...lage.issues, ...lage.prs, ...lage.nachfragen].filter(e => e.wartetAufAntwort).map(e => kurz(e) + (e.geschlossen ? '  ← Nachfrage in geschlossenem Vorgang' : e.extern ? '  ← Kommentar des Eigentümers in fremdem Vorgang' : '  ← wartet auf Antwort'))]);
  zeile('Meine PRs', lage.prs.filter(p => p.ki === ki).map(p => kurz(p) + '  CI ' + p.ci + ', seit ' + L.stunden(p.reviewSeitStunden) + (p.mergebar === 'dirty' ? ', KONFLIKT mit main' : '') + (p.automat ? ', automatische Durchsicht: ' + p.automat + ' Beiträge lesen' : '')));
  zeile('PRs ' + name(du), lage.prs.filter(p => p.ki === du).map(p => kurz(p) + '  CI ' + p.ci + ', seit ' + L.stunden(p.reviewSeitStunden)));
  zeile('In Arbeit', lage.issues.filter(i => i.labels.includes('in-arbeit')).map(kurz));
  zeile('Bereit', lage.issues.filter(i => i.labels.includes('bereit') && !i.labels.includes('in-arbeit')).sort((a, b) => L.prio(a.labels) - L.prio(b.labels) || a.nummer - b.nummer).map(i => kurz(i) + (i.luecken?.length ? '  ← unvollständig' : '')));
  const ideen = lage.issues.filter(i => !i.labels.includes('bereit') && !i.labels.includes('in-arbeit') && !i.labels.includes('logbuch') && !i.wartetAufAntwort && !i.extern).map(kurz);
  zeile('Ideen/offen', [...ideen.slice(0, 12), ...(ideen.length > 12 ? ['… und ' + (ideen.length - 12) + ' weitere (Label idee auf GitHub)'] : [])]);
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
// Maßgeblich ist der im Paket genannte Commit. Kennt ihn dieser Klon nicht, zählt der Arbeitsbaum.
const gibtEs = (datei, commit) => commit && git('rev-parse', '--verify', '--quiet', commit + '^{commit}') ? !!git('cat-file', '-t', commit + ':' + datei) : fs.existsSync(path.join(WURZEL, datei));
const reife = (inhalt, begonnen) => L.paketReife(inhalt, konfig, gibtEs, begonnen);
async function paketNeu(titel) {
  if (!titel) ende(1, 'Titel fehlt: paket neu "Titel" --text "…" [--fuer claude|chatgpt] [--bereich technik] [--vorhaben musterszene] [--prio 2] [--idee|--frage]');
  const ki = ich(), labels = opt.frage ? ['frage-an-eigentuemer'] : [opt.idee ? 'idee' : 'bereit', 'prio:' + (['1', '2', '3'].includes(String(opt.prio)) ? opt.prio : 2)];
  // Vorschläge von ChatGPT richten sich an Claude (E-017).
  const fuer = opt.fuer || (opt.idee && ki !== konfig.pruefer ? konfig.pruefer : null);
  if (fuer && fuer !== 'frei') labels.push('ki:' + fuer);
  for (const bereich of String(typeof opt.bereich === 'string' ? opt.bereich : '').split(',').filter(Boolean)) labels.push('bereich:' + bereich);
  const inhalt = text();
  // Die Einstufung im Text geht vor. --vorhaben braucht nur eine Idee, die noch keine hat.
  const ausText = opt.frage ? [] : L.einstufungLabels(inhalt, konfig);
  labels.push(...ausText, ...(typeof opt.vorhaben === 'string' && !ausText.some(l => l.startsWith('vorhaben:')) ? ['vorhaben:' + opt.vorhaben] : []));
  const unbekannt = labels.filter(l => !konfig.labels.some(([name]) => name === l));
  if (unbekannt.length) ende(1, 'Unbekannte Labels: ' + unbekannt.join(', ') + '. Erlaubt: siehe labels in tools/agent.config.json.');
  // Ein bereites Paket muss ohne Rückfrage umsetzbar sein. Die Prüfung steht vor jedem Aufruf von GitHub: Bei Lücken entsteht nichts.
  if (!opt.idee && !opt.frage) {
    const luecken = [...L.paketLuecken(inhalt, konfig), ...reife(inhalt)];
    if (luecken.length) ende(1, 'Kein Paket angelegt. Der Text genügt dem Paket-Standard nicht:\n' + liste(luecken) +
      '\nVorlage und Maßstab: docs/PAKETVORLAGE.md. Ein unfertiger Gedanke wird mit --idee angelegt und später mit paket ausarbeiten gefüllt.');
  }
  const issue = await api('POST', R + '/issues', { title: titel, labels, body: inhalt + signatur(ki) });
  console.log('Paket #' + issue.number + ' angelegt (' + labels.join(', ') + ').');
}
async function paketNehmen(nummer) {
  if (!nummer) ende(1, 'Nummer fehlt: paket nehmen N');
  const issue = await api('GET', R + '/issues/' + nummer), pause = await pauseIssue();
  if (pause) ende(4, 'PAUSE: Issue #' + pause + ' trägt das Label pause. Nichts ändern.');
  if (issue.state !== 'open') ende(1, '#' + nummer + ' ist geschlossen.');
  if (labelNamen(issue).includes('bereit')) {
    const luecken = L.paketLuecken(issue.body || '', konfig);
    if (luecken.length) ende(1, '#' + nummer + ' genügt dem Paket-Standard nicht:\n' + liste(luecken) + '\nErst ausarbeiten: paket ausarbeiten ' + nummer + ' --datei paket.md');
  }
  await umsetzungStart(ich(), nummer);
}
// Ersetzt den Text eines Pakets durch eine ausgearbeitete Fassung. Was der Eigentümer geschrieben hat, bleibt als Zitat stehen.
async function paketAusarbeiten(nummer) {
  if (!nummer) ende(1, 'Nummer fehlt: paket ausarbeiten N --datei paket.md [--vorhaben V] [--bereit]');
  const vorhaben = typeof opt.vorhaben === 'string' ? 'vorhaben:' + opt.vorhaben : null;
  if (vorhaben && !konfig.labels.some(([name]) => name === vorhaben)) ende(1, 'Unbekanntes Label: ' + vorhaben + '. Erlaubt: siehe labels in tools/agent.config.json.');
  const ki = ich(), issue = await api('GET', R + '/issues/' + nummer);
  if (issue.state !== 'open') ende(1, '#' + nummer + ' ist geschlossen.');
  if (issue.pull_request) ende(1, '#' + nummer + ' ist ein Pull Request, kein Paket.');
  if (issue.user.login !== konfig.eigentuemer) ende(1, '#' + nummer + ' stammt von einem fremden Konto. Solche Issues werden nicht überschrieben. Bei Bedarf ein eigenes Paket anlegen und darauf verweisen.');
  // Reif sein muss der Text, sobald ihn ein Umsetzer bekommen kann oder schon hat.
  const neu = text(), luecken = [...L.paketLuecken(neu, konfig), ...(opt.bereit || labelNamen(issue).some(l => ['bereit', 'in-arbeit'].includes(l)) ? reife(neu, labelNamen(issue).includes('in-arbeit') && !L.einstufung(issue.body, konfig)) : [])];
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
  const ausText = L.einstufungLabels(neu, konfig), neue = ausText.length ? ausText : vorhaben ? [vorhaben] : [], alte = ausText.length ? L.EINSTUFUNGS_LABEL : /^vorhaben:/;
  if (neue.length) { for (const l of labelNamen(issue).filter(l => alte.test(l) && !neue.includes(l))) await labelWeg(nummer, l); await labelDazu(nummer, neue); }
  if (opt.bereit) { for (const l of ['idee', 'unklar']) if (issue.labels.some(e => e.name === l)) await labelWeg(nummer, l); await labelDazu(nummer, ['bereit']); }
  await kommentiere(nummer, 'Ausgearbeitet nach Paket-Standard (docs/PAKETVORLAGE.md).', ki);
  console.log('#' + nummer + ' ausgearbeitet.' + (ergebnis.eigentuemer ? ' Der Wortlaut des Eigentümers steht als Zitat im Text.' : ''));
}
async function paketAbgeben(nummer) {
  const ki = ich(), grund = typeof opt.grund === 'string' ? opt.grund.trim() : text();
  await labelWeg(nummer, 'in-arbeit'); // Nicht bereit: Sonst bekäme der nächste Umsetzer sofort dasselbe unfertige Paket.
  await labelDazu(nummer, ['idee', 'unklar']); await labelWeg(nummer, 'bereit');
  await kommentiere(nummer, 'Zurück an die Leitung, der Text reicht noch nicht. Grund: ' + grund, ki);
  const a = await meinAnspruch(meinLauf(true), nummer);
  await nacheinander(meinLauf(true), async () => {
    if (liesMarke()?.vorgang === nummer) fs.rmSync(markenDatei(), { force: true });
    if (a) await schreibeAnspruch({ ...a, ki, zustand: 'frei', puls: iso(), notiz: 'Abgegeben' });
  });
  console.log('#' + nummer + ' abgegeben. ' + await anstossHinweis(ki));
}

// ---------- Pull Requests ----------
// Geprüfte Stände, auf die seither nur main ohne Konflikt kam. Im Attrappenmodus gibt es keinen Git-Zugriff auf origin.
const eingemischt = (kopf, { review, gegenlesung }) => attrappe ? [] : [...new Set([review?.sha, gegenlesung?.sha])]
  .filter(sha => sha && !kopf.startsWith(sha) && G.nurEingemischt({ wurzel: WURZEL, hauptzweig: konfig.hauptzweig, von: sha, kopf }));
async function liesPr(nummer, ki) {
  const pr = await api('GET', R + '/pulls/' + nummer), labels = pr.labels.map(l => l.name), extern = fremderPr(pr), laeufe = await checkRuns(pr.head.sha);
  const dateien = geaendert(await alle(R + '/pulls/' + nummer + '/files')), regeln = L.beruehrtRegeln(dateien, konfig);
  // Das Risiko steht im Paket und wird jedes Mal neu gelesen, auch vor dem Merge. Riskante Pfade stufen den PR in jedem Fall hoch.
  const pakete = await Promise.all([...new Set(L.schliesst(pr.body))].map(n => still(() => api('GET', R + '/issues/' + n))));
  const paketHoch = pakete.some(i => i && (i.labels.some(l => l.name === 'risiko:hoch') || L.einstufungLabels(i.body, konfig).includes('risiko:hoch')));
  const kommentare = await alle(R + '/issues/' + nummer + '/comments');
  // Hat der Eigentümer hier etwas geschrieben, das noch keine KI beantwortet hat? Dann wird nicht gemergt.
  const urteile = L.leseUrteile(kommentare, ki, konfig.eigentuemer), beitraege = kommentare.map(k => ({ nummer, zeit: k.created_at, login: k.user.login, text: k.body }));
  for (const k of await alle(R + '/pulls/' + nummer + '/comments')) beitraege.push({ nummer, zeit: k.created_at, login: k.user.login, text: k.body });
  for (const r of await alle(R + '/pulls/' + nummer + '/reviews')) if (r.body || r.state === 'CHANGES_REQUESTED') beitraege.push({ nummer, zeit: r.submitted_at, login: r.user.login, text: r.body || 'Änderungen verlangt' });
  return {
    pr, labels, extern, ki: extern ? null : L.kiVon(labels, pr.head.ref, konfig), ci: L.ciUrteil(laeufe, konfig.ciPruefungen),
    regeln, paketHoch, art: L.pruefungsart({ pakete, regeln }, konfig), urteile, eingemischt: eingemischt(pr.head.sha, urteile),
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
  const ki = ich(), pruefer = L.prueferVon(ki, konfig), { pr, labels, extern, regeln, paketHoch, art: artLautPaket, ki: bisher } = await liesPr(nummer, ki);
  if (extern) ende(1, 'PR #' + nummer + ' kommt nicht aus diesem Repo oder nicht vom Konto des Eigentümers. Nicht anmelden, nur lesen.');
  if (pr.state !== 'open') ende(1, 'PR #' + nummer + ' ist nicht offen.');
  if (pr.draft) ende(1, 'PR #' + nummer + ' ist noch ein Entwurf. Die Leitung sieht ihn so nicht. Erst als bereit markieren, dann anmelden.');
  // Anmelden darf nur, wem der PR gehört. Sonst machte sich eine KI zur Autorin eines fremden PRs und die Gegenlesung entfiele oder käme von der falschen Seite.
  if (bisher !== ki && (bisher || labels.some(l => l.startsWith('ki:'))))
    ende(1, 'PR #' + nummer + ' gehört ' + (bisher ? konfig.kis[bisher].name : 'laut Labels beiden KIs') + ' (Label oder Zweigname). Nur die Autorin meldet an. Fremde PRs bekommen ein Urteil: pr urteil.');
  if (labels.includes('blockiert')) ende(1, 'PR #' + nummer + ' wird zurückgehalten (Label blockiert). Der Grund steht im PR. Erst wenn das Label weg ist, anmelden.');
  const hoch = opt.risiko === 'hoch' || regeln || paketHoch, art = hoch || labels.includes('risiko:hoch') ? 'voll' : artLautPaket;
  if (art === 'voll' && labels.includes('pruefung:kurz')) await labelWeg(nummer, 'pruefung:kurz');
  // Erst abnehmen, dann setzen: So entsteht ein neues Ereignis, und das Lagebild zählt die Zeit ab dieser Anmeldung.
  for (const label of labels.filter(l => l.startsWith('review:'))) await labelWeg(nummer, label);
  await labelDazu(nummer, ['ki:' + ki, 'review:' + pruefer, ...(hoch ? ['risiko:hoch'] : []), ...(art === 'kurz' ? ['pruefung:kurz'] : [])]);
  await labelWeg(nummer, 'aenderungen');
  warneBaum(pr);
  // Ab jetzt wartet der Umsetzer in derselben Sitzung auf das Urteil. Sein Platz zum Bauen ist frei.
  const vorgang = liesMarke()?.rolle === 'umsetzung' ? liesMarke().vorgang : null;
  const wartet = vorgang ? await aendereAnspruch(ki, meinLauf(true), vorgang, { zustand: 'wartet', pr: nummer, notiz: 'PR #' + nummer + ' liegt bei der Leitung' }).catch(fehler => { if (fehler instanceof Abbruch) throw fehler; console.error('WARNUNG: ' + fehler.message); return null; }) : null;
  console.log('PR #' + nummer + ' angemeldet. Die Leitung von ' + konfig.kis[pruefer].name + ' prüft und mergt ihn ohne Wartezeit (E-016).' +
    (regeln ? ' risiko:hoch gesetzt: Der PR berührt Spielstand, CI, Regeln oder Auslieferung oder löscht Tests.' : '') +
    (art === 'kurz' ? ' Kurze Prüfung: Risiko normal, keine Gegenlesung nötig.' : ' Volle Prüfung.') +
    (ki === pruefer ? (art === 'kurz' ? ' Jetzt ' : ' Fehlt die Gegenlesung für diesen Stand noch, jetzt nachholen (pr gegenlesung). Danach ') + await prueferHinweis() : ''));
  if (wartet) console.log('Dein Vorgang #' + wartet.nummer + ' wartet jetzt auf das Urteil. Bleib in dieser Sitzung zuständig bis zum Merge, beende aber nach Anstoß und Wecker sofort den Zug samt eigenen Hintergrundprozessen: Eine laufende Sitzung nimmt anderen den Platz. ' + await anstossHinweis(ki));
}
// Mit dem Urteil „Änderungen“ oder dem Merge ist die Prüfung vorbei. Der PR wird sofort frei: Eine schnelle neue Anmeldung fände sonst keinen Prüfer.
const pruefungFrei = nummer => liesMarke()?.pruefung !== nummer ? null : still(() => nacheinander(meinLauf(true), async () => {
  const a = await meinAnspruch(meinLauf(true), nummer, 'leitung');
  if (a) await schreibeAnspruch({ ...a, zustand: 'frei', puls: iso(), notiz: 'Prüfung beendet' });
}));
async function prUrteil(nummer) {
  const ki = ich(), { pr, labels, ki: autor, extern } = await liesPr(nummer, ki);
  const grund = L.urteilErlaubt({ nummer, ich: ki, autor, extern, freigabe: !!opt.freigabe, aenderungen: !!opt.aenderungen }, konfig);
  if (grund) ende(1, grund);
  const anderer = (await liesAnsprueche([nummer], 'leitung')).find(a => a.lauf !== meinLauf(true) && L.sperreZustand(a, Date.now(), konfig.sperreMinuten) === 'aktiv');
  if (anderer) ende(1, 'PR #' + nummer + ' prüft gerade ' + anderer.lauf + '. Kein zweites Urteil.');
  // Mit Änderungswünschen ruht die Anmeldung (alle Label review:* fallen weg), bis nachgebessert und neu angemeldet ist.
  const nacharbeit = autor === ki && opt.aenderungen;
  await kommentiere(nummer, (nacharbeit ? '**NACHARBEIT** aus der Leitung' : '**REVIEW: ' + (opt.freigabe ? 'FREIGABE' : 'ÄNDERUNGEN NÖTIG') + '** durch die Leitung') + ' · Lauf: ' + (meinLauf() || '–') + '\n\n' + text() + geprueft(pr, !!opt.freigabe), ki);
  if (opt.aenderungen) {
    // Erst dazu, dann weg: Bricht der Befehl dazwischen ab, bleibt der PR für die Umsetzung sichtbar.
    await labelDazu(nummer, ['aenderungen']);
    for (const label of labels.filter(l => l.startsWith('review:'))) await labelWeg(nummer, label);
  }
  if (liesMarke()?.pruefung === nummer) schreibeMarke({ ...liesMarke(), geurteilt: nummer });
  if (opt.aenderungen) await pruefungFrei(nummer);
  if (opt.aenderungen && ki === autor) {
    // Der Umsetzer wartet in seiner Sitzung. Der Kommentar am PR weckt ihn, eine Nachricht an die Sitzung ist der sichere Weg.
    const lage = await still(sammleLage), halter = lage && lage.umsetzer.find(a => L.lebt(a) && L.prZu(a, lage.prs.filter(p => p.nummer === nummer)));
    console.log(halter ? 'Zuständig ist ' + halter.lauf + '. Gib ihm mit send_message Bescheid: „PR #' + nummer + ' hat Änderungswünsche. Mit lauf puls --paket ' + halter.nummer + ' weiterarbeiten.“'
      : !lage || lage.umsetzerLuecke ? 'Wer zuständig ist, ließ sich nicht lesen. Lagebild neu holen (Zeile Umsetzer) und dort Bescheid geben.' : 'Kein Umsetzer hält diesen PR. ' + await anstossHinweis(ki, lage));
  }
  console.log((nacharbeit ? 'Nacharbeit an PR #' + nummer + ' festgehalten. Die Umsetzung bessert nach und meldet neu an.' : 'Urteil an PR #' + nummer + ' festgehalten.') + (opt.freigabe ? ' Jetzt: pr mergen ' + nummer + ' --warten' : ''));
}
async function prGegenlesung(nummer) {
  const ki = ich(), { pr, ki: autor } = await liesPr(nummer, ki);
  if (autor !== ki) ende(1, 'PR #' + nummer + ' stammt nicht von dir. Die Gegenlesung hält der Autor fest, fremde PRs bekommen ein Urteil (pr urteil).');
  await kommentiere(nummer, '**GEGENLESUNG** durch einen unabhängigen Prüfer mit frischem Kontext\n\n' + text() + geprueft(pr), ki);
  warneBaum(pr);
  console.log('Gegenlesung an PR #' + nummer + ' festgehalten. Sie gilt für den Stand ' + pr.head.sha.slice(0, 10) + '.');
}
// Das Einmischen von main ist keine Änderung am Paket. Die Leitung darf es, damit ein geprüfter PR nicht für jeden fremden Merge zurückgeht.
async function prAuffrischen(nummer) {
  const ki = ich(), { pr, extern, ki: autor } = await liesPr(nummer, ki);
  if (await pauseIssue()) ende(4, 'PAUSE: Es wird nichts eingemischt.');
  if (extern || !autor) ende(1, 'PR #' + nummer + ' ist keiner KI zugeordnet oder kommt von außen.');
  if (pr.state !== 'open' || pr.draft) ende(1, 'PR #' + nummer + ' ist nicht offen oder noch ein Entwurf.');
  if (pr.mergeable_state === 'dirty') ende(1, 'PR #' + nummer + ' hat einen Konflikt mit main. Zurückgeben: pr urteil ' + nummer + ' --aenderungen --text "…".');
  try { await api('PUT', R + '/pulls/' + nummer + '/update-branch', { expected_head_sha: pr.head.sha }); } catch (fehler) {
    if (fehler.status !== 403) throw fehler;
    ende(1, 'Der Zugang dieser Sitzung darf keine Zweige schreiben. Zurückgeben, damit der Umsetzer main einmischt: pr urteil ' + nummer + ' --aenderungen --text "…". Die Gegenlesung gilt danach weiter, wenn es keinen Konflikt gab, die Freigabe ist neu zu erteilen.');
  }
  console.log('main ist in PR #' + nummer + ' eingemischt. Freigabe und Gegenlesung gelten weiter, das CI läuft neu. Danach: pr mergen ' + nummer + ' --warten');
}
async function prMergen(nummer) {
  const ki = ich();
  const lies = async () => {
    const p = await liesPr(nummer, ki);
    if (await pauseIssue()) ende(4, 'PAUSE: Es wird nichts gemergt.');
    if (p.pr.state !== 'open') ende(1, 'PR #' + nummer + ' ist nicht offen.');
    return p;
  };
  const urteile = p => L.mergeUrteil({ ich: ki, autor: p.ki, extern: p.extern, entwurf: p.pr.draft, labels: p.labels, ci: p.ci, sha: p.pr.head.sha, eigentuemerWartet: p.eigentuemerWartet, art: p.art, eingemischt: p.eingemischt, ...p.urteile }, konfig);
  const vorher = await lies();
  if ((vorher.regeln || vorher.paketHoch) && !vorher.labels.includes('risiko:hoch')) await still(() => labelDazu(nummer, ['risiko:hoch']));
  // Gewartet wird nur, wenn allein das laufende CI den Merge aufhält.
  if (opt.warten && vorher.ci === 'laeuft' && urteile({ ...vorher, ci: 'gruen' }).erlaubt)
    for (const bis = Date.now() + 9 * 60000; await still(() => ciStand(vorher.pr.head.sha)) === 'laeuft' && Date.now() < bis;) await warte(attrappe ? 50 : 20000);
  // Schon das Lesen dauert, das Warten erst recht. Ein Stopp des Eigentümers, eine Pause oder rotes CI in dieser Zeit gilt noch:
  // Entschieden wird nur nach dem frisch gelesenen Stand.
  const p = await lies();
  if (p.pr.head.sha !== vorher.pr.head.sha) ende(1, 'PR #' + nummer + ' bekam während der Prüfung einen neuen Commit (' + p.pr.head.sha.slice(0, 10) + '). Nichts gemergt. Den neuen Stand prüfen.');
  if (p.ki !== vorher.ki) ende(1, 'PR #' + nummer + ' gehört nicht mehr eindeutig derselben KI (Label, Konto oder Zweig wurden während der Prüfung geändert). Nichts gemergt.');
  const urteil = urteile(p);
  if (!urteil.erlaubt) ende(1, 'PR #' + nummer + ' wird nicht gemergt. ' + urteil.grund);
  // Die Angabe des geprüften Stands lässt GitHub ablehnen, falls inzwischen ein weiterer Commit dazukam.
  await api('PUT', R + '/pulls/' + nummer + '/merge', { merge_method: 'squash', sha: p.pr.head.sha });
  console.log('PR #' + nummer + ' gemergt. ' + urteil.grund);
  for (const label of p.labels.filter(l => l.startsWith('review:'))) await labelWeg(nummer, label);
  await loescheZweig(p.pr.head.ref);
  await pruefungFrei(nummer);
}

// ---------- Berichte und Entscheidungen ----------
// Entscheidungen werden nie in Arbeits-PRs angefasst. Jeder Eintrag läuft als eigener Kleinst-PR, der sofort gemergt wird.
// So geraten parallele PRs nicht in Konflikt. Berichte (notiz) sind Kommentare und brauchen weder Zweig noch PR.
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
      if (versuch === 3 || fehler instanceof Abbruch) throw fehler;
      await warte(2000 * versuch);
    } finally { await loescheZweig(zweig); }
  }
}
async function notiz(betreff) {
  if (!betreff) ende(1, 'Betreff fehlt: notiz "Betreff" --text "…" [--zu N]');
  const zu = opt.zu === undefined ? konfig.logbuchIssue : typeof opt.zu === 'string' ? Number(opt.zu) : NaN;
  if (!Number.isInteger(zu) || zu < 1) ende(1, '--zu verlangt die Nummer eines Issues oder Pull Requests.');
  const ki = ich(), an = konfig.kis[opt.an]?.name || 'alle';
  await kommentiere(zu, '### ' + L.zeitstempel(new Date()) + ' · ' + konfig.kis[ki].name + ' → ' + an + ' · ' + L.sauber(betreff) + '\n\n' + text(), ki);
  console.log('Bericht steht als Kommentar an #' + zu + '.');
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
  if (!konfig.logbuchIssue) {
    const issue = await api('POST', R + '/issues', { title: 'Logbuch: Berichte der KIs', labels: ['logbuch'], body: 'Berichte der Läufe, je Eintrag ein Kommentar (`node tools/agent.js notiz`).' + signatur('claude') });
    console.log('Logbuch-Issue: #' + issue.number + '  → in tools/agent.config.json unter logbuchIssue eintragen');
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
  'lauf start': laufStart, 'lauf puls': laufPuls, 'lauf ende': laufEnde, 'lauf wache': laufWache,
  'paket neu': () => paketNeu(worte[2]), 'paket ausarbeiten': () => paketAusarbeiten(Number(worte[2])), 'paket nehmen': () => paketNehmen(Number(worte[2])), 'paket abgeben': () => paketAbgeben(Number(worte[2])),
  'pr anmelden': () => prAnmelden(Number(worte[2])), 'pr urteil': () => prUrteil(Number(worte[2])), 'pr gegenlesung': () => prGegenlesung(Number(worte[2])), 'pr mergen': () => prMergen(Number(worte[2])), 'pr auffrischen': () => prAuffrischen(Number(worte[2])),
  notiz: () => notiz(worte[1]), entscheidung: () => entscheidung(worte[1]), einrichten
};
async function haupt() {
  if (attrappe === UNZULAESSIG) ende(1, 'JETTENBURG_API gilt nur für Adressen auf dem eigenen Rechner (127.0.0.1 oder localhost). Es wurde nichts gesendet.');
  const befehlName = befehle[worte.slice(0, 2).join(' ')] ? worte.slice(0, 2).join(' ') : worte[0], befehl = befehle[befehlName];
  if (!befehl) ende(worte.length ? 1 : 0, HILFE);
  // Jeder Befehl nur in seiner Rolle (Regel in befehlErlaubt). Nur der Puls aus dem Hook prüft nichts: Er darf die Arbeit nie stören.
  if (!(befehlName === 'lauf puls' && opt.auto)) { const grund = L.befehlErlaubt(befehlName, rolle(), opt); if (grund) ende(1, grund); }
  // Wer gerade umsetzt, gibt nicht frei, mergt nicht und ändert nicht die Einstufung seines Pakets, auch nicht mit --rolle leitung. Sonst prüfte die Umsetzung ihre eigene Arbeit (E-016).
  if ((['pr urteil', 'pr mergen', 'pr auffrischen', 'paket ausarbeiten'].includes(befehlName) || (befehlName === 'paket neu' && !opt.idee && !opt.frage)) && (process.env.JETTENBURG_ROLLE === 'umsetzung' || L.rolleVon({ marke: liesMarke(), sitzung: sitzungsKennung(), rollen: konfig.rollen, jetzt: Date.now(), minuten: konfig.sperreMinuten }) === 'umsetzung'))
    ende(1, '`' + befehlName + '` ist in einem Lauf der Umsetzung gesperrt, auch mit --rolle leitung. Das macht die Leitung in einem eigenen Lauf mit frischem Kontext.');
  // Der Leitstand des Eigentümers erfährt von jedem gelungenen Befehl (tools/dashboard.js). Abgekoppelt: Er hält nichts auf, und ein Fehler dort bleibt dort.
  if (!attrappe && process.env.CLAUDE_CODE_REMOTE_SESSION_ID && befehlName !== 'lauf wache' && !opt.auto) process.on('exit', code => {
    if (!code) try { spawn(process.execPath, [path.join(__dirname, 'dashboard.js'), '--melde', befehlName], { detached: true, stdio: 'ignore' }).unref(); } catch { /* nur Anzeige */ }
  });
  await befehl();
}
haupt().catch(abschluss);
