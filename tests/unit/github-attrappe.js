'use strict';
// Nachgestelltes GitHub für tests/unit/agent.test.js (kein Test, deshalb ohne .test.js im Namen).
// Ein HTTP-Server im Testprozess mit Zustand im Speicher. Er bildet nur die Endpunkte nach, die tools/agent.js aufruft.
// Wie GitHub: Der letzte Schreibzugriff gewinnt, PUT contents mit veraltetem sha gibt 409, ein PR-Merge mit veraltetem sha ebenfalls.
// Unbekannte Endpunkte geben 404 und landen in `unbekannt`, damit Lücken auffallen, statt still zu bestehen.
// Das Werkzeug handelt als Konto des Eigentümers, denn beide KIs nutzen dessen Zugang.
const http = require('node:http');
const crypto = require('node:crypto');
const L = require('../../tools/agent-logik.js');
const konfig = require('../../tools/agent.config.json');

const STUNDE = 3600000, WURZEL = '/repos/' + konfig.repo, HAUPT = konfig.hauptzweig, EIGENTUEMER = konfig.eigentuemer;
const zeit = ms => new Date(ms).toISOString();
const sekunden = ms => zeit(ms).slice(0, 19) + 'Z';
const kennung = text => crypto.createHash('sha1').update(text).digest('hex');
const blobKennung = text => kennung('blob ' + Buffer.byteLength(text) + '\0' + text);
const seite = (liste, q) => { const n = Number(q.get('per_page')) || 30, s = Number(q.get('page')) || 1; return liste.slice((s - 1) * n, s * n); };
const signiert = (text, ki) => text + '\n\n— 🤖 ' + konfig.kis[ki].name;

const LOGBUCH = ['# Logbuch', '', '## Logbuch (neueste Einträge zuerst)', '', '### 2026-01-01 00:00 UTC · Claude → ChatGPT · Alter Eintrag', '', 'Ältester Text.', ''].join('\n');
const ENTSCHEIDUNGEN = ['# Entscheidungen', '', konfig.entscheidungsMarke, '', '### E-004 · 2026-01-01 · Alt', '', 'Text.', ''].join('\n');

// Die Endpunkte: [Methode, Muster auf dem Pfad hinter repos/<eigentümer>/<repo>, Antwort]. Antwort: [Statuscode, JSON oder null].
const ROUTEN = [
  ['GET', /^\/issues$/, (a, m, q) => {
    const zustand = q.get('state') || 'open', labels = (q.get('labels') || '').split(',').filter(Boolean), seit = q.has('since') ? Date.parse(q.get('since')) : -Infinity;
    return [200, seite([...a.issues.values()].filter(i => (zustand === 'all' || i.state === zustand) && labels.every(l => i.labels.includes(l)) && Date.parse(i.updated_at) >= seit)
      .sort((x, y) => y.nummer - x.nummer).map(i => a.issueJson(i)), q)];
  }],
  ['POST', /^\/issues$/, (a, m, q, body) => [201, a.issueJson(a.issues.get(a.neuesIssue({ titel: body.title, body: body.body, labels: body.labels })))]],
  ['GET', /^\/issues\/comments$/, (a, m, q) => {
    const richtung = q.get('direction') === 'asc' ? 1 : -1;
    return [200, seite([...a.kommentare].sort((x, y) => richtung * (Date.parse(x.created_at) - Date.parse(y.created_at) || x.id - y.id)).map(k => a.kommentarJson(k)), q)];
  }],
  ['PATCH', /^\/issues\/comments\/(\d+)$/, (a, m, q, body) => {
    const k = a.kommentare.find(k => k.id === Number(m[1]));
    if (!k) return [404, { message: 'Not Found' }];
    k.body = body.body;
    return [200, a.kommentarJson(k)];
  }],
  ['DELETE', /^\/issues\/comments\/(\d+)$/, (a, m) => {
    const stelle = a.kommentare.findIndex(k => k.id === Number(m[1]));
    if (stelle < 0) return [404, { message: 'Not Found' }];
    a.kommentare.splice(stelle, 1);
    return [204, null];
  }],
  ['GET', /^\/issues\/(\d+)$/, (a, m) => a.mitIssue(m[1], i => [200, a.issueJson(i)])],
  ['PATCH', /^\/issues\/(\d+)$/, (a, m, q, body) => a.mitIssue(m[1], i => {
    for (const feld of ['title', 'body']) if (body[feld] !== undefined) i[feld] = body[feld];
    if (body.state) a.setzeZustand(i, body.state);
    return [200, a.issueJson(i)];
  })],
  ['GET', /^\/issues\/(\d+)\/comments$/, (a, m, q) => a.mitIssue(m[1], i => [200, seite(a.kommentare.filter(k => k.nummer === i.nummer && !(Date.parse(k.created_at) < Date.parse(q.get('since')))).map(k => a.kommentarJson(k)), q)])],
  ['POST', /^\/issues\/(\d+)\/comments$/, (a, m, q, body) => a.mitIssue(m[1], i => [201, a.kommentarJson(a.kommentar(i.nummer, EIGENTUEMER, body.body))])],
  ['GET', /^\/issues\/(\d+)\/events$/, (a, m, q) => a.mitIssue(m[1], i => [200, seite([...a.ereignisse.get(i.nummer)].sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at)), q)])],
  ['POST', /^\/issues\/(\d+)\/labels$/, (a, m, q, body) => a.mitIssue(m[1], i => { for (const name of body.labels) a.labelDazu(i.nummer, name); return [200, i.labels.map(name => ({ name }))]; })],
  ['DELETE', /^\/issues\/(\d+)\/labels\/(.+)$/, (a, m) => a.mitIssue(m[1], i => {
    const name = decodeURIComponent(m[2]);
    if (!i.labels.includes(name)) return [404, { message: 'Label does not exist' }];
    i.labels = i.labels.filter(l => l !== name);
    a.ereignisse.get(i.nummer).push({ event: 'unlabeled', label: { name }, created_at: zeit(Date.now()) });
    return [200, i.labels.map(l => ({ name: l }))];
  })],

  ['POST', /^\/pulls$/, (a, m, q, body) => {
    const sha = a.refs.get(body.head);
    if (!sha) return [422, { message: 'Validation Failed: head ' + body.head + ' fehlt' }];
    const nummer = a.neuesIssue({ titel: body.title, body: body.body, pull: { ref: body.head, sha, basis: a.refs.get(HAUPT), entwurf: false, fremdRepo: false, gemergt: false } });
    a.dateien.set(nummer, a.geaenderteDateien(sha, a.refs.get(HAUPT)).map(filename => ({ filename, status: 'modified' })));
    return [201, a.prJson(a.issues.get(nummer))];
  }],
  ['GET', /^\/pulls\/comments$/, (a, m, q) => {
    const richtung = q.get('direction') === 'asc' ? 1 : -1;
    return [200, seite([...a.zeilenkommentare].sort((x, y) => richtung * (Date.parse(x.created_at) - Date.parse(y.created_at) || x.id - y.id)).map(k => a.zeilenkommentarJson(k)), q)];
  }],
  ['GET', /^\/pulls\/(\d+)$/, (a, m) => a.mitPr(m[1], i => [200, a.prJson(i)])],
  ['PATCH', /^\/pulls\/(\d+)$/, (a, m, q, body) => a.mitPr(m[1], i => { if (body.state) a.setzeZustand(i, body.state); return [200, a.prJson(i)]; })],
  ['PUT', /^\/pulls\/(\d+)\/merge$/, (a, m, q, body) => a.mitPr(m[1], i => {
    const fehler = a.mergeFehler.shift();
    if (fehler) return [fehler, { message: 'Pull Request is not mergeable' }];
    if (i.state !== 'open') return [405, { message: 'Pull Request is not mergeable' }];
    if (body.sha && body.sha !== i.pull.sha) return [409, { message: 'Head branch was modified. Review and try the merge again.' }];
    a.uebernehme(i);
    a.setzeZustand(i, 'closed'); i.pull.gemergt = true;
    a.merges.push({ nummer: i.nummer, sha: i.pull.sha, methode: body.merge_method, titel: body.commit_title });
    return [200, { merged: true, sha: a.refs.get(HAUPT) }];
  })],
  // Mischt main in den Zweig: Der PR bekommt einen neuen Commit.
  ['PUT', /^\/pulls\/(\d+)\/update-branch$/, (a, m, q, body) => a.mitPr(m[1], i => {
    if (body.expected_head_sha !== i.pull.sha) return [422, { message: 'expected head sha didn\'t match current head ref.' }];
    a.neuerCommit(i.nummer);
    return [202, { message: 'Updating pull request branch.' }];
  })],
  ['GET', /^\/pulls\/(\d+)\/files$/, (a, m, q) => a.mitPr(m[1], i => [200, seite(a.dateien.get(i.nummer) || [], q)])],
  ['GET', /^\/pulls\/(\d+)\/comments$/, (a, m, q) => a.mitPr(m[1], i => [200, seite(a.zeilenkommentare.filter(k => k.nummer === i.nummer).map(k => a.zeilenkommentarJson(k)), q)])],
  // Wie bei GitHub in zeitlicher Reihenfolge, ältestes zuerst.
  ['GET', /^\/pulls\/(\d+)\/reviews$/, (a, m, q) => a.mitPr(m[1], i => [200, seite(a.reviews.filter(r => r.nummer === i.nummer)
    .sort((x, y) => Date.parse(x.submitted_at) - Date.parse(y.submitted_at) || x.id - y.id).map(r => ({ id: r.id, user: { login: r.login }, body: r.body, state: r.state, submitted_at: r.submitted_at })), q)])],

  ['GET', /^\/commits$/, (a, m, q) => {
    const spitze = a.refs.get(q.get('sha') || HAUPT);
    const verlauf = spitze === a.refs.get(HAUPT) ? a.mainVerlauf : [spitze];
    return [200, seite(verlauf.map(sha => ({ sha, commit: { committer: { date: a.commits.get(sha).date } } })), q)];
  }],
  ['GET', /^\/commits\/([^/]+)\/check-runs$/, (a, m, q) => a.mitCommit(m[1], sha => [200, { total_count: (a.pruefungen.get(sha) || []).length, check_runs: seite(a.pruefungen.get(sha) || [], q) }])],
  ['GET', /^\/commits\/([^/]+)$/, (a, m) => a.mitCommit(m[1], sha => [200, { sha, commit: { committer: { date: a.commits.get(sha).date } } }])],

  ['GET', /^\/git\/ref\/heads\/(.+)$/, (a, m) => {
    const sha = a.refs.get(decodeURIComponent(m[1]));
    return sha ? [200, { ref: 'refs/heads/' + decodeURIComponent(m[1]), object: { sha } }] : [404, { message: 'Not Found' }];
  }],
  ['POST', /^\/git\/refs$/, (a, m, q, body) => {
    const name = String(body.ref).replace(/^refs\/heads\//, '');
    if (a.refs.has(name)) return [422, { message: 'Reference already exists' }];
    if (!a.commits.has(body.sha)) return [422, { message: 'Object does not exist' }];
    a.refs.set(name, body.sha);
    return [201, { ref: body.ref, object: { sha: body.sha } }];
  }],
  ['DELETE', /^\/git\/refs\/heads\/(.+)$/, (a, m) => {
    const name = decodeURIComponent(m[1]);
    if (!a.refs.has(name)) return [422, { message: 'Reference does not exist' }];
    a.refs.delete(name);
    return [204, null];
  }],

  ['GET', /^\/contents\/(.+)$/, (a, m, q) => {
    const pfad = decodeURIComponent(m[1]), baum = a.baeume.get(a.refs.get(q.get('ref') || HAUPT));
    const text = baum?.get(pfad);
    return text === undefined ? [404, { message: 'Not Found' }] : [200, { path: pfad, sha: blobKennung(text), content: Buffer.from(text, 'utf8').toString('base64') }];
  }],
  ['PUT', /^\/contents\/(.+)$/, (a, m, q, body) => {
    const pfad = decodeURIComponent(m[1]), zweig = body.branch || HAUPT, spitze = a.refs.get(zweig);
    if (!spitze) return [404, { message: 'Branch not found' }];
    const baum = new Map(a.baeume.get(spitze)), alt = baum.get(pfad);
    if (alt !== undefined && body.sha !== blobKennung(alt)) return [409, { message: pfad + ' does not match ' + body.sha }];
    if (alt === undefined && body.sha) return [422, { message: 'sha wasn\'t supplied correctly' }];
    const text = Buffer.from(body.content, 'base64').toString('utf8');
    baum.set(pfad, text);
    const neu = a.commit(zweig, { baum });
    for (const i of a.issues.values()) if (i.pull?.ref === zweig && i.state === 'open') i.pull.sha = neu;
    return [200, { content: { path: pfad, sha: blobKennung(text) }, commit: { sha: neu } }];
  }]
];

class Attrappe {
  constructor() {
    this.issues = new Map(); this.kommentare = []; this.ereignisse = new Map(); this.zeilenkommentare = []; this.reviews = [];
    this.commits = new Map(); this.pruefungen = new Map(); this.refs = new Map(); this.baeume = new Map();
    this.dateien = new Map(); this.mainVerlauf = [];
    this.anfragen = []; this.unbekannt = []; this.defekt = []; this.merges = [];
    this.mergeFehler = []; this.erzwungen = []; this.mainCiNeu = 'gruen'; this.pulsDauer = 0; this.beiAnfrage = null;
    this.zaehler = 0; this.naechste = 1;
    const baum = new Map([['KOMMUNIKATION.md', LOGBUCH], ['docs/ENTSCHEIDUNGEN.md', ENTSCHEIDUNGEN], ['docs/ZIELE.md', '# Ziele\n']]);
    this.pruefung(this.commit(HAUPT, { baum, vorStunden: 72 }), 'gruen', 72);
    // Je KI und Rolle ein Status-Issue mit der Nummer aus tools/agent.config.json (rollen.*.statusIssues).
    // Neue Issues der Tests zählen ab 3 und stoßen nicht an die Nummern 42 und 43.
    for (const [rolle, { statusIssues }] of Object.entries(konfig.rollen))
      for (const ki of Object.keys(konfig.kis)) {
        this.naechste = statusIssues[ki];
        this.neuesIssue({ titel: 'Lauf-Status ' + konfig.kis[ki].name + ' · ' + konfig.rollen[rolle].name, labels: ['ki-status'], body: L.schreibeStatus({ ki, rolle, zustand: 'frei', notiz: 'Noch kein Lauf' }, konfig) });
      }
    // Das Logbuch-Issue: Hier landen Berichte ohne --zu.
    this.naechste = konfig.logbuchIssue;
    this.neuesIssue({ titel: 'Logbuch', labels: ['logbuch'], body: signiert('Berichte der KIs.', 'claude') });
    this.naechste = 3;
  }

  // ---------- Server ----------
  async starte() {
    this.server = http.createServer((req, res) => {
      const teile = [];
      req.on('data', t => teile.push(t));
      // pulsDauer: So lange ist ein Puls („arbeitet“) unterwegs, bevor er wirkt. Andere Schreibzugriffe können ihn überholen, wie im echten Netz.
      req.on('end', () => {
        const roh = Buffer.concat(teile).toString('utf8');
        setTimeout(() => this.beantworte(req, res, roh), req.method === 'PATCH' && roh.includes('🟢 arbeitet') ? this.pulsDauer : 0);
      });
    });
    await new Promise(fertig => this.server.listen(0, '127.0.0.1', fertig));
    this.port = this.server.address().port;
    this.url = 'http://127.0.0.1:' + this.port + '/';
    return this;
  }
  async schliesse() {
    this.server.closeAllConnections();
    await new Promise(fertig => this.server.close(fertig));
  }
  beantworte(req, res, roh) {
    const url = new URL(req.url, 'http://attrappe.invalid');
    let antwort;
    try {
      const body = roh ? JSON.parse(roh) : undefined;
      this.anfragen.push({ methode: req.method, pfad: url.pathname + url.search, body });
      // beiAnfrage: Damit ändert ein Test den Stand mitten in einem laufenden Befehl.
      this.beiAnfrage?.(this.anfragen.at(-1));
      antwort = this.route(req.method, url.pathname, url.searchParams, body);
    } catch (fehler) {
      this.defekt.push(req.method + ' ' + url.pathname + ': ' + (fehler.stack || fehler));
      antwort = [500, { message: String(fehler.message) }];
    }
    res.writeHead(antwort[0], { 'content-type': 'application/json' });
    res.end(antwort[1] === null ? undefined : JSON.stringify(antwort[1]));
  }
  route(methode, pfad, q, body) {
    // Die Suche nach gemergten PRs der letzten Woche (Betrieb im Lagebild): keine Treffer.
    if (methode === 'GET' && pfad === '/search/issues') return [200, { items: [] }];
    if (pfad.startsWith(WURZEL + '/')) {
      const rest = pfad.slice(WURZEL.length);
      const erzwungen = this.erzwungen.find(e => e.methode === methode && e.muster.test(rest));
      if (erzwungen) return [erzwungen.status, { message: 'Forbidden' }];
      for (const [m, muster, antwort] of ROUTEN) {
        const treffer = m === methode && muster.exec(rest);
        if (treffer) return antwort(this, treffer, q, body);
      }
    }
    this.unbekannt.push(methode + ' ' + pfad + (q.size ? '?' + q : ''));
    return [404, { message: 'Not Found' }];
  }
  mitIssue(nummer, f) { const i = this.issues.get(Number(nummer)); return i ? f(i) : [404, { message: 'Not Found' }]; }
  mitPr(nummer, f) { const i = this.issues.get(Number(nummer)); return i?.pull ? f(i) : [404, { message: 'Not Found' }]; }
  mitCommit(name, f) { const sha = this.refs.get(name) || name; return this.commits.has(sha) ? f(sha) : [404, { message: 'Not Found' }]; }

  // ---------- Darstellung wie bei GitHub ----------
  issueJson(i) {
    return {
      number: i.nummer, title: i.title, body: i.body, state: i.state, user: i.user, created_at: i.created_at, updated_at: i.updated_at, closed_at: i.closed_at,
      labels: i.labels.map(name => ({ name })), comments: this.kommentare.filter(k => k.nummer === i.nummer).length,
      ...(i.pull ? { pull_request: { url: 'https://api.github.com' + WURZEL + '/pulls/' + i.nummer } } : {})
    };
  }
  prJson(i) {
    return {
      ...this.issueJson(i), merged: i.pull.gemergt, draft: i.pull.entwurf, mergeable_state: i.pull.mergebar || 'clean',
      head: { ref: i.pull.ref, sha: i.pull.sha, repo: { full_name: i.pull.fremdRepo ? 'fremder/jettenburg' : konfig.repo } }, base: { ref: HAUPT }
    };
  }
  kommentarJson(k) { return { id: k.id, issue_url: 'https://api.github.com' + WURZEL + '/issues/' + k.nummer, user: { login: k.login }, body: k.body, created_at: k.created_at }; }
  zeilenkommentarJson(k) { return { id: k.id, pull_request_url: 'https://api.github.com' + WURZEL + '/pulls/' + k.nummer, user: { login: k.login }, body: k.body, created_at: k.created_at }; }

  // ---------- Git-Zustand ----------
  commit(zweig, { baum, vorStunden = 0 }) {
    const sha = kennung('commit ' + (++this.zaehler));
    this.commits.set(sha, { date: zeit(Date.now() - vorStunden * STUNDE) });
    this.baeume.set(sha, baum);
    this.refs.set(zweig, sha);
    if (zweig === HAUPT) this.mainVerlauf.unshift(sha);
    return sha;
  }
  geaenderteDateien(sha, basis) {
    const kopf = this.baeume.get(sha), alt = this.baeume.get(basis);
    return [...new Set([...kopf.keys(), ...alt.keys()])].filter(pfad => kopf.get(pfad) !== alt.get(pfad));
  }
  // Squash-Merge: Was der Zweig gegenüber seinem Ausgangspunkt geändert hat, kommt auf main.
  uebernehme(i) {
    const baum = new Map(this.baeume.get(this.refs.get(HAUPT))), kopf = this.baeume.get(i.pull.sha);
    for (const pfad of this.geaenderteDateien(i.pull.sha, i.pull.basis)) kopf.has(pfad) ? baum.set(pfad, kopf.get(pfad)) : baum.delete(pfad);
    this.pruefung(this.commit(HAUPT, { baum }), this.mainCiNeu);
  }
  // ergebnis: gruen, rot, laeuft, uebersprungen, abgebrochen oder null (gar keine Prüfung). Gilt für jede Prüfung aus namen.
  pruefung(sha, ergebnis, vorStunden = 0, namen = konfig.ciPruefungen) {
    const liste = this.pruefungen.get(sha) || [];
    this.pruefungen.set(sha, liste);
    if (!ergebnis) return;
    const start = sekunden(Date.now() - vorStunden * STUNDE);
    const abgeschlossen = { gruen: 'success', rot: 'failure', uebersprungen: 'skipped', abgebrochen: 'cancelled' }[ergebnis];
    for (const name of namen) liste.push({ id: ++this.zaehler, name, head_sha: sha, started_at: start,
      status: abgeschlossen ? 'completed' : 'in_progress', conclusion: abgeschlossen || null, completed_at: abgeschlossen ? start : null });
  }
  // Ersetzt das Ergebnis einer einzelnen Prüfung. Mit null fehlt sie ganz, die anderen bleiben.
  setzePruefung(sha, name, ergebnis) {
    this.pruefungen.set(sha, this.pruefungen.get(sha).filter(p => p.name !== name));
    this.pruefung(sha, ergebnis, 0, [name]);
  }

  // ---------- Hilfen für den Ausgangszustand ----------
  neuesIssue({ titel = 'Probe', body = '', labels = [], login = EIGENTUEMER, vorStunden = 0, labelVorStunden = vorStunden, pull = null } = {}) {
    const nummer = this.naechste++;
    const t = zeit(Date.now() - vorStunden * STUNDE);
    this.issues.set(nummer, { nummer, title: titel, body, state: 'open', labels: [], user: { login }, created_at: t, updated_at: t, closed_at: null, pull });
    this.ereignisse.set(nummer, []);
    for (const name of labels) this.labelDazu(nummer, name, Date.now() - labelVorStunden * STUNDE);
    return nummer;
  }
  labelDazu(nummer, name, wann = Date.now()) {
    const i = this.issues.get(nummer);
    if (i.labels.includes(name)) return;
    i.labels.push(name);
    this.ereignisse.get(nummer).push({ event: 'labeled', label: { name }, created_at: zeit(wann) });
  }
  labels(nummer) { return [...this.issues.get(nummer).labels]; }
  // Wie bei GitHub rückt jede Änderung updated_at vor. Danach filtert der Parameter since.
  beruehrt(nummer, t = zeit(Date.now())) { const i = this.issues.get(nummer); if (i && Date.parse(t) > Date.parse(i.updated_at)) i.updated_at = t; }
  setzeZustand(i, zustand, vorStunden = 0) {
    const t = zeit(Date.now() - vorStunden * STUNDE);
    if (zustand === 'closed' && i.state !== 'closed') i.closed_at = t;
    if (zustand === 'open') i.closed_at = null;
    i.state = zustand;
    this.beruehrt(i.nummer, t);
  }
  kommentar(nummer, login, body, vorStunden = 0) {
    const k = { id: ++this.zaehler, nummer, login, body, created_at: zeit(Date.now() - vorStunden * STUNDE) };
    this.kommentare.push(k);
    this.beruehrt(nummer, k.created_at);
    return k;
  }
  zeilenkommentar(nummer, login, body, vorStunden = 0) {
    const k = { id: ++this.zaehler, nummer, login, body, created_at: zeit(Date.now() - vorStunden * STUNDE) };
    this.zeilenkommentare.push(k);
    this.beruehrt(nummer, k.created_at);
    return k;
  }
  review(nummer, login, body, { vorStunden = 0, state = 'COMMENTED' } = {}) {
    const r = { id: ++this.zaehler, nummer, login, body, state, submitted_at: zeit(Date.now() - vorStunden * STUNDE) };
    this.reviews.push(r);
    this.beruehrt(nummer, r.submitted_at);
    return r;
  }
  // Ein offenes Issue mit Label pause: Not-Aus.
  setzePause() { return this.neuesIssue({ titel: 'Pause', labels: ['pause'], body: 'Halt.' }); }
  // Zustand der Lauf-Sperre einer KI, so wie ihn lauf start oder lauf puls vorfinden. vorMinuten: Alter des letzten Pulses.
  setzeSperre(ki, { rolle = 'leitung', lauf = 'lauf-x', vorMinuten = 0, zustand = 'aktiv', paket = null, notiz = 'Arbeit' } = {}) {
    const t = sekunden(Date.now() - vorMinuten * 60000);
    this.issues.get(konfig.rollen[rolle].statusIssues[ki]).body = L.schreibeStatus({ ki, rolle, zustand, lauf, seit: t, puls: t, paket, zweig: null, notiz }, konfig);
  }
  sperre(ki, rolle = 'leitung') { return L.leseStatus(this.issues.get(konfig.rollen[rolle].statusIssues[ki]).body, ki, rolle); }
  setzeMainCi(ergebnis) { const sha = this.refs.get(HAUPT); this.pruefungen.set(sha, []); this.pruefung(sha, ergebnis); }
  datei(pfad, zweig = HAUPT) { return this.baeume.get(this.refs.get(zweig))?.get(pfad); }
  // Jede Anfrage dieser Methode an einen passenden Pfad (ohne Repo-Wurzel) wird mit diesem Statuscode abgelehnt.
  erzwinge(methode, muster, status) { this.erzwungen.push({ methode, muster, status }); }
  // Der nächste PUT auf einen Merge (oder die nächsten n) wird mit diesem Statuscode abgelehnt.
  naechsterMergeSchlaegtFehl(status = 405, anzahl = 1) { for (let n = 0; n < anzahl; n++) this.mergeFehler.push(status); }

  // Ein offener PR samt Zweig, Commit, Prüfung, Dateien und Labels. Alle Zeitpunkte liegen alterStunden in der Vergangenheit,
  // die Anmeldung zum Review (Label-Ereignisse) angemeldetVorStunden.
  neuerPr({ ki = 'chatgpt', zweig, titel = 'Probe', labels, dateien = ['src/spiel.js'], ci = 'gruen', entwurf = false, login = EIGENTUEMER, fremdRepo = false, alterStunden = 8, angemeldetVorStunden = alterStunden, body = '' } = {}) {
    labels ??= ['ki:' + ki, 'review:' + konfig.pruefer];
    const nummer = this.naechste, basis = this.refs.get(HAUPT);
    zweig ??= konfig.kis[ki].zweige[0] + 'paket-' + nummer;
    const sha = this.commit(zweig, { baum: new Map(this.baeume.get(basis)), vorStunden: alterStunden });
    this.pruefung(sha, ci, alterStunden);
    this.neuesIssue({ titel, body, labels, login, vorStunden: alterStunden, labelVorStunden: angemeldetVorStunden, pull: { ref: zweig, sha, basis, entwurf, fremdRepo, gemergt: false } });
    this.dateien.set(nummer, dateien.map(d => typeof d === 'string' ? { filename: d, status: 'modified' } : d));
    return { nummer, sha, zweig };
  }
  // Ein weiterer Commit im PR. Er ist neu, seine Prüfung läuft ab jetzt.
  neuerCommit(nummer, { ci = 'gruen' } = {}) {
    const i = this.issues.get(nummer), sha = this.commit(i.pull.ref, { baum: new Map(this.baeume.get(i.pull.sha)) });
    this.pruefung(sha, ci);
    i.pull.sha = sha;
    return sha;
  }
  autorin(nummer) { const i = this.issues.get(nummer); return L.kiVon(i.labels, i.pull.ref, konfig) || 'claude'; }
  // Urteil und Gegenlesung, wie das Werkzeug sie schreibt (Kommentar des Eigentümerkontos mit Signatur der KI).
  // Ohne Angabe urteilt die Leitung, die prüft, die Gegenlesung hält die Autorin fest.
  urteil(nummer, { ki = konfig.pruefer, art = 'freigabe', stand } = {}) {
    const kopf = art === 'freigabe' ? '**REVIEW: FREIGABE**' : '**REVIEW: ÄNDERUNGEN NÖTIG**';
    return this.kommentar(nummer, EIGENTUEMER, signiert(kopf + '\n\nGeprüft.\n\nGeprüfter Stand: `' + (stand || this.issues.get(nummer).pull.sha) + '`', ki));
  }
  gegenlesung(nummer, { ki = this.autorin(nummer), stand } = {}) {
    return this.kommentar(nummer, EIGENTUEMER, signiert('**GEGENLESUNG** durch einen unabhängigen Prüfer\n\nOhne Befund.\n\nGeprüfter Stand: `' + (stand || this.issues.get(nummer).pull.sha) + '`', ki));
  }
}

async function starteAttrappe() { return new Attrappe().starte(); }

module.exports = { starteAttrappe, signiert, LOGBUCH, ENTSCHEIDUNGEN };
