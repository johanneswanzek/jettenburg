'use strict';
// Reine Logik der Zusammenarbeit. Kein Netz, keine Dateien: alles hier ist in tests/unit/ abgedeckt.
// Die Regeln selbst stehen in docs/ZUSAMMENARBEIT.md. Wer sie ändert, ändert beides im selben PR.

// Eine Signatur ist die letzte Zeile eines Textes. Danach dürfen nur Fußzeilen stehen, die ein GitHub-Zugang von selbst anhängt:
// Trennlinie, Hinweis auf Claude Code, ein bloßer Link. Zitate (Zeilen mit >) und Codeblöcke zählen nicht: Wer eine KI zitiert, ist nicht die KI.
const SIGNATUR = /^[*_]*[—–-]{1,2}\s*🤖\s*(Claude|ChatGPT)[*_]*$/i, FUSSZEILE = /Generated (?:by|with) \[Claude Code\]/i;
const ANHANG = /^(?:[-_*]{3,}|<?https?:\/\/\S+>?|\[[^\]]*\]\(https?:\/\/[^)\s]+\))$/;
// Kommentare, die das Werkzeug als Urteil schreibt. Sie sind keine Antwort an den Eigentümer.
const URTEIL = /^\s*\*\*(?:REVIEW: |GEGENLESUNG)/;
// Schalter ohne Wert. Sie dürfen das folgende Wort der Aufrufzeile nicht verschlucken.
const SCHALTER = new Set(['selbst', 'notfall', 'freigabe', 'aenderungen', 'auto', 'idee', 'frage', 'json', 'bereit']);

function leseAufruf(roh) {
  const opt = {}, worte = [];
  for (let i = 0; i < roh.length; i++) {
    if (!roh[i].startsWith('--')) { worte.push(roh[i]); continue; }
    const name = roh[i].slice(2);
    opt[name] = !SCHALTER.has(name) && roh[i + 1] !== undefined && !roh[i + 1].startsWith('--') ? roh[++i] : true;
  }
  return { opt, worte };
}

const andere = (ki, konfig) => Object.keys(konfig.kis).find(k => k !== ki);

// Der Stand einer KI steht als schlichte Tabelle im Status-Issue: für Menschen lesbar und für das Werkzeug auswertbar.
// Bewusst kein JSON und kein HTML-Kommentar. Beides kam über manche GitHub-Zugänge verändert zurück.
const FELDER = [['zustand', 'Zustand'], ['lauf', 'Lauf'], ['seit', 'Beginn (UTC)'], ['puls', 'Letzter Puls (UTC)'], ['paket', 'Arbeitspaket'], ['zweig', 'Zweig'], ['notiz', 'Notiz']];
const sauber = wert => String(wert).replace(/[|`\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

function leseStatus(body, ki) {
  const status = { ki };
  for (const [schluessel, titel] of FELDER) {
    const treffer = new RegExp('^\\|\\s*' + titel.replace(/[()]/g, '\\$&') + '\\s*\\|(.*)\\|\\s*$', 'm').exec(body || '');
    if (!treffer) return null;
    const wert = sauber(treffer[1]);
    status[schluessel] = wert === '' || wert === '–' ? null : wert;
  }
  status.zustand = status.zustand === 'aktiv' ? 'aktiv' : 'frei';
  status.paket = Number((status.paket || '').replace('#', '')) || null;
  return status;
}

function schreibeStatus(status, konfig) {
  const name = konfig.kis[status.ki].name, wert = { ...status, paket: status.paket ? '#' + status.paket : null };
  return [
    '## 🤖 ' + name + ' · ' + (status.zustand === 'aktiv' ? '🟢 arbeitet' : '⚪ kein Lauf aktiv'),
    '', '| | |', '|---|---|',
    ...FELDER.map(([schluessel, titel]) => '| ' + titel + ' | ' + (wert[schluessel] === null || wert[schluessel] === undefined ? '–' : sauber(wert[schluessel])) + ' |'),
    '',
    '_Diese Seite pflegt `tools/agent.js` (Befehle `lauf start`, `lauf puls`, `lauf ende`). Je KI läuft höchstens ein Lauf. ' +
    'Ein Lauf ohne Puls seit ' + konfig.sperreMinuten + ' Minuten gilt als abgebrochen und darf übernommen werden. Regeln: docs/ZUSAMMENARBEIT.md._'
  ].join('\n');
}

// Gehört die Marke im Klon zu einer anderen Sitzung als der laufenden? Ältere Marken nennen keine Sitzung, dort entscheidet die Lauf-Kennung.
const fremdeMarke = (marke, sitzung) => !!sitzung && (marke.sitzung ? marke.sitzung !== sitzung : marke.lauf !== sitzung);
// Wer bin ich? Ausdrückliche Angabe, dann die Marke dieser Sitzung, dann die Sitzung selbst.
// Die Marke einer anderen Sitzung im selben Klon zählt nie. Ohne Sitzungskennung zählt eine Marke nur, solange ihr Puls frisch ist:
// Sonst erbte ein neuer Lauf im selben Klon die Kennung eines abgebrochenen und bekäme nie Exit 3.
// auchAlt: Beim Puls erkennt sich ein Lauf auch an einer alten Marke wieder, solange die Sperre noch seinen Namen trägt.
function laufVon({ angabe, marke, sitzung, jetzt, minuten, auchAlt }) {
  if (typeof angabe === 'string') return sauber(angabe);
  if (marke && sitzung && !fremdeMarke(marke, sitzung)) return marke.lauf;
  if (marke && !sitzung && !marke.sitzung && (auchAlt || jetzt - Date.parse(marke.puls) < minuten * 60000)) return marke.lauf;
  return sitzung || null;
}

// frei: niemand arbeitet. aktiv: ein Lauf hält die Sperre. verwaist: Lauf ohne Puls, darf übernommen werden.
function sperreZustand(status, jetzt, minuten) {
  if (!status || status.zustand !== 'aktiv') return 'frei';
  const puls = Date.parse(status.puls || status.seit || '');
  if (!Number.isFinite(puls)) return 'verwaist';
  return (jetzt - puls) / 60000 < minuten ? 'aktiv' : 'verwaist';
}

// Wer hat den Text geschrieben? null heißt: unsigniert, also das Wort des Eigentümers (sofern er vom Konto des Eigentümers kommt).
// Die Fußzeile, die der GitHub-Zugang von Claude Code anhängt, zählt als Signatur von Claude: KI-Text darf nie als Wort des Eigentümers gelten.
function signiertVon(text) {
  const zeilen = String(text || '').replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, '').split(/\r?\n/).map(z => z.trim()).filter(z => z && !z.startsWith('>'));
  let fuss = false;
  while (zeilen.length && (ANHANG.test(zeilen.at(-1)) || FUSSZEILE.test(zeilen.at(-1)))) fuss = FUSSZEILE.test(zeilen.pop()) || fuss;
  const treffer = SIGNATUR.exec(zeilen.at(-1) || '');
  return treffer ? treffer[1].toLowerCase() : fuss ? 'claude' : null;
}

// ---------- Paket-Standard (docs/ZUSAMMENARBEIT.md, Abschnitt 3, Vorlage docs/PAKETVORLAGE.md) ----------
// Schneidet Signatur und die vom GitHub-Zugang angehängte Fußzeile ab. Sie gehören nicht zum Paket und zählen nicht zur Länge.
function ohneSignatur(text) {
  const zeilen = String(text || '').split(/\r?\n/), leer = () => { while (zeilen.length && !zeilen.at(-1).trim()) zeilen.pop(); };
  leer();
  while (zeilen.length && (FUSSZEILE.test(zeilen.at(-1).trim()) || ANHANG.test(zeilen.at(-1).trim()))) { zeilen.pop(); leer(); }
  if (zeilen.length && SIGNATUR.test(zeilen.at(-1).trim())) zeilen.pop();
  return zeilen.join('\n').trim();
}

// Zerlegt Markdown an den Überschriften der Ebene 2 und 3. Zitate (> ## …) und Codeblöcke beenden keinen Abschnitt:
// So bleibt ein angehängter Wortlaut des Eigentümers oder eine zitierte Vorlage ohne Einfluss auf die Prüfung.
// Ergebnis: Name in Kleinbuchstaben → Inhalt. Kommt ein Name doppelt vor, gilt der erste.
function abschnitte(text) {
  const karte = new Map();
  let aktuell = null, zaun = null;
  for (const zeile of String(text || '').split(/\r?\n/)) {
    const zaunZeile = /^\s*(```|~~~)/.exec(zeile)?.[1];
    if (zaunZeile && (!zaun || zaunZeile === zaun)) zaun = zaun ? null : zaunZeile;
    const kopf = !zaun && !zaunZeile && /^ {0,3}#{2,3}\s+(.+?)(?:\s+#+)?\s*$/.exec(zeile);
    if (kopf) {
      const name = kopf[1].trim().toLowerCase();
      aktuell = [];
      if (!karte.has(name)) karte.set(name, aktuell);
    } else if (aktuell) aktuell.push(zeile);
  }
  return new Map([...karte].map(([name, zeilen]) => [name, zeilen.join('\n').trim()]));
}

const PRUEFPUNKT = /^\s*[-*]\s+\[[ xX]\]\s+\S/gm;
// Eine Datei des Repos in Backticks: Pfad mit Endung. Bezeichner wie `e.body` oder Befehle mit Leerzeichen zählen nicht.
const DATEI = /^(?:[\w.-]+\/)*[\w-][\w.-]*\.(?:js|mjs|cjs|json|md|html|css|ya?ml|txt|webp|png|jpe?g|mp3|woff2|sh)$/i;

// Genügt ein Paket dem Mindestmaß? Liefert je Lücke einen Satz, eine leere Liste heißt ja.
// Geprüft wird nur die Form. Ob der Inhalt trägt, bleibt ein Urteil (docs/PAKETVORLAGE.md, „Ausführlich heißt“).
function paketLuecken(text, konfig) {
  const std = konfig.paketStandard, rein = ohneSignatur(text), teile = abschnitte(rein), luecken = [];
  const inhalt = name => teile.get(name.toLowerCase());
  for (const name of std.abschnitte)
    if (inhalt(name) === undefined) luecken.push('Abschnitt „' + name + '“ fehlt');
    else if (!inhalt(name)) luecken.push('Abschnitt „' + name + '“ ist leer');
  // Die Regeln für einzelne Abschnitte greifen erst, wenn es den Abschnitt gibt. Sonst stünde dieselbe Lücke doppelt da.
  const punkte = (inhalt('Abnahme')?.match(PRUEFPUNKT) || []).length;
  if (inhalt('Abnahme') && punkte < std.abnahmePunkte) luecken.push('Abnahme hat ' + punkte + ' prüfbare Punkte (- [ ] …), verlangt sind mindestens ' + std.abnahmePunkte);
  const fundstellen = [inhalt('Ausgangslage'), inhalt('Umsetzung')].filter(Boolean);
  if (fundstellen.length && !fundstellen.some(t => [...t.matchAll(/`([^`\s]+)`/g)].some(m => DATEI.test(m[1]))))
    luecken.push('Ausgangslage und Umsetzung nennen keine Datei (in Backticks, zum Beispiel `src/auftraege.js` oder `index.html`)');
  const umsetzer = inhalt('Umsetzer');
  // Kleingeschriebene Namen sind Subagenten und gelten nur genau so. Sonst erfüllte das deutsche Wort „Umsetzer“ die Regel.
  const nennt = name => new RegExp('(^|[^\\wäöüß])' + name + '(?![\\wäöüß])', name === name.toLowerCase() ? '' : 'i').test(umsetzer);
  if (umsetzer && !std.umsetzer.some(nennt))
    luecken.push('Abschnitt „Umsetzer“ nennt keinen der Namen ' + std.umsetzer.join(', '));
  if (rein.length < std.mindestZeichen) luecken.push('Text hat ' + rein.length + ' Zeichen, verlangt sind mindestens ' + std.mindestZeichen);
  return luecken;
}

// Beim Ausarbeiten wird der Text eines Issues ersetzt. Was der Eigentümer selbst geschrieben hat, darf dabei nicht verloren gehen:
// Ein unsignierter Text wird als Zitat angehängt, ein schon früher angehängter Wortlaut wird unverändert übernommen.
const WORTLAUT = 'Wortlaut des Eigentümers';
function wortlautDesEigentuemers(alt) {
  const text = String(alt || '').trim(), frueher = abschnitte(ohneSignatur(text)).get(WORTLAUT.toLowerCase());
  if (frueher) return { abschnitt: '## ' + WORTLAUT + '\n\n' + frueher, eigentuemer: true };
  if (!text || signiertVon(text)) return { abschnitt: null, eigentuemer: false };
  return { abschnitt: '## ' + WORTLAUT + '\n\n' + text.split(/\r?\n/).map(z => z.trim() ? '> ' + z : '>').join('\n'), eigentuemer: true };
}

// Neuer Text eines Pakets beim Ausarbeiten, ohne Signatur. Der Wortlaut des Eigentümers aus dem alten Text kommt ans Ende,
// es sei denn, der neue Text enthält den Abschnitt schon selbst.
function ausgearbeitet(alt, neu) {
  const text = String(neu || '').trim(), wortlaut = wortlautDesEigentuemers(alt);
  const schonDa = abschnitte(text).has(WORTLAUT.toLowerCase());
  return { text: wortlaut.abschnitt && !schonDa ? text + '\n\n' + wortlaut.abschnitt : text, eigentuemer: wortlaut.eigentuemer };
}

// Fasst alle Beiträge (Kommentare, Zeilenkommentare, Reviews) je Issue oder PR zusammen.
// eigentuemerWartet: Der Eigentümer hat etwas geschrieben, auf das noch keine KI geantwortet hat.
function gespraeche(beitraege, eigentuemer) {
  const karte = new Map();
  for (const b of beitraege) {
    const g = karte.get(b.nummer) || { eigentuemer: 0, ki: 0, fremd: null };
    const zeit = Date.parse(b.zeit) || 0;
    if (b.login !== eigentuemer) g.fremd = b.login;
    else if (!signiertVon(b.text)) g.eigentuemer = Math.max(g.eigentuemer, zeit);
    else if (!URTEIL.test(b.text)) g.ki = Math.max(g.ki, zeit);
    karte.set(b.nummer, g);
  }
  for (const g of karte.values()) { g.kiHatGeantwortet = g.ki > 0; g.eigentuemerWartet = g.eigentuemer > g.ki; }
  return karte;
}

// Stand der Pflichtprüfungen eines Commits. Übersprungene und abgebrochene Läufe zählen nicht: Sie haben nichts geprüft.
// Solange ein Lauf einer Pflichtprüfung noch arbeitet, ist nichts entschieden. Unter den abgeschlossenen zählt je Prüfung der
// zuletzt gestartete: Eine Wiederholung löst den früheren Versuch ab.
function ciUrteil(checkRuns, namen) {
  const zaehlt = checkRuns.filter(c => namen.includes(c.name) && !(c.status === 'completed' && ['skipped', 'cancelled'].includes(c.conclusion)));
  if (!namen.every(name => zaehlt.some(c => c.name === name))) return 'keine';
  if (zaehlt.some(c => c.status !== 'completed')) return 'laeuft';
  const letzter = name => zaehlt.filter(c => c.name === name).sort((a, b) => Date.parse(a.started_at || 0) - Date.parse(b.started_at || 0)).pop();
  return namen.every(name => letzter(name).conclusion === 'success') ? 'gruen' : 'rot';
}
// Wann wurde der Stand sichtbar? Das CI startet mit dem Push. Das Datum im Commit selbst kann älter sein.
function sichtbarSeit(checkRuns, namen, commitDatum) {
  const starts = checkRuns.filter(c => namen.includes(c.name) && c.started_at).map(c => Date.parse(c.started_at));
  return Math.max(Date.parse(commitDatum) || 0, starts.length ? Math.min(...starts) : 0);
}

// Liest aus den Kommentaren eines PRs das letzte Review-Urteil und die letzte Gegenlesung einer KI, jeweils mit dem geprüften Stand.
function leseUrteile(kommentare, ki, eigentuemer) {
  const eigene = kommentare.filter(k => k.user?.login === eigentuemer && signiertVon(k.body) === ki);
  const stand = k => [...k.body.matchAll(/Geprüfter Stand:\s*`?([0-9a-f]{7,40})/gi)].pop()?.[1] || null;
  const letzter = muster => eigene.filter(k => muster.test(k.body)).pop() || null;
  const review = letzter(/^\s*\*\*REVIEW: /), gegenlesung = letzter(/^\s*\*\*GEGENLESUNG/);
  return {
    review: review && { art: /^\s*\*\*REVIEW: FREIGABE/.test(review.body) ? 'freigabe' : 'aenderungen', sha: stand(review) },
    gegenlesung: gegenlesung && { sha: stand(gegenlesung) }
  };
}

// Änderungen an CI, Merge-Regeln und Auslieferung sind immer risiko:hoch. Wer die Regeln ändert, mergt das nicht selbst.
// Dasselbe gilt für PRs, die Testdateien löschen. dateien: [{ name, entfernt }].
const beruehrtRegeln = (dateien, konfig) => dateien.some(d =>
  konfig.risikoPfade.some(p => d.name === p || (p.endsWith('/') && d.name.startsWith(p))) || (d.entfernt && d.name.startsWith('tests/')));

// Darf ich diesen PR jetzt mergen? Die Antwort nennt immer den Grund. Regeln: docs/ZUSAMMENARBEIT.md, Abschnitt 5.
function mergeUrteil(e, konfig) {
  const nein = grund => ({ erlaubt: false, grund, nachpruefung: false }), gleich = (a, b) => !!a && !!b && (a.startsWith(b) || b.startsWith(a));
  if (e.extern) return nein('Der PR kommt nicht aus diesem Repo oder nicht vom Konto des Eigentümers. Solche PRs mergt nur der Eigentümer.');
  if (!e.autor) return nein('Dem PR ist keine KI zugeordnet. Erst anmelden: pr anmelden N.');
  if (e.entwurf) return nein('Der PR ist ein Entwurf.');
  if (e.eigentuemerWartet) return nein('Der Eigentümer hat in diesem PR geschrieben und noch keine Antwort bekommen. Erst antworten und sein Feedback berücksichtigen.');
  if (e.labels.includes('aenderungen')) return nein('Das Review verlangt Änderungen (Label aenderungen). Erst nachbessern und neu anmelden.');
  if (e.ci !== 'gruen') return nein('CI ist ' + e.ci + '. Gemergt wird nur bei grünem CI.');
  if (e.autor !== e.ich) {
    if (e.review?.art !== 'freigabe') return nein('Deine Freigabe fehlt. Erst prüfen: pr urteil N --freigabe --stand <geprüfter Commit> --text "…".');
    if (!gleich(e.review.sha, e.sha)) return nein('Deine Freigabe gilt für einen älteren Stand. Den neuen Stand prüfen und erneut freigeben.');
    return { erlaubt: true, grund: 'Freigabe für den aktuellen Stand liegt vor.', nachpruefung: false };
  }
  if (e.labels.includes('risiko:hoch')) return nein('risiko:hoch: kein Selbst-Merge. Review der anderen KI oder des Eigentümers abwarten.');
  if (e.modus !== 'selbst' && e.modus !== 'notfall') return nein('Eigener PR. Erst nach abgelaufener Wartezeit und Gegenlesung mit --selbst, bei rotem main mit --notfall.');
  if (e.modus === 'notfall' && e.mainCi !== 'rot')
    return nein('--notfall gilt nur, solange der neueste Stand von main rot ist (main: ' + e.mainCi + ').' + (e.mainCi === 'laeuft' ? ' Warten, bis das CI auf main fertig ist, dann erneut versuchen.' : ''));
  if (e.modus === 'selbst') {
    if (!e.labels.includes('review:' + andere(e.ich, konfig))) return nein('Der PR ist nicht zum Review angemeldet. Erst pr anmelden N, dann läuft die Wartezeit.');
    if (e.wartetStunden < konfig.reviewWartezeitStunden) return nein('Die Wartezeit läuft noch (' + stunden(e.wartetStunden) + ' von ' + konfig.reviewWartezeitStunden + ' h).');
  }
  if (!gleich(e.gegenlesung?.sha, e.sha)) return nein('Für den aktuellen Stand fehlt die unabhängige Gegenlesung. Befund festhalten: pr gegenlesung N --stand <geprüfter Commit> --text "…".');
  return { erlaubt: true, grund: e.modus === 'notfall' ? 'Notfall: main ist rot, Gegenlesung liegt vor.' : 'Wartezeit abgelaufen, Gegenlesung liegt vor.', nachpruefung: true };
}

// Wem gehört ein Paket oder PR? Das Label geht vor dem Zweignamen. Tragen Labels beide KIs, ist nichts entschieden.
function kiVon(labels, zweig, konfig) {
  const benannt = Object.keys(konfig.kis).filter(ki => labels.includes('ki:' + ki));
  if (benannt.length) return benannt.length === 1 ? benannt[0] : null;
  for (const [ki, { zweige }] of Object.entries(konfig.kis)) if (zweige.some(vorsatz => (zweig || '').startsWith(vorsatz))) return ki;
  return null;
}

const prio = labels => { const p = labels.map(l => /^prio:(\d)$/.exec(l)).find(Boolean); return p ? Number(p[1]) : 9; };
const stunden = h => h < 1 ? Math.round(h * 60) + ' min' : h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' Tage';

// Ordnet die Lage in eine Reihenfolge von Handlungen. Der erste Eintrag ist der nächste Schritt.
function empfehlungen(lage, ich, konfig) {
  const du = andere(ich, konfig), liste = [], dazu = (art, text, ziel) => liste.push({ art, text, ziel: ziel ?? null });
  if (lage.pause.length) {
    dazu('pause', 'PAUSE aktiv (Issue ' + lage.pause.map(p => '#' + p.nummer).join(', ') + '). Nichts ändern, Lauf sofort beenden.');
    return liste;
  }
  if (lage.main.ci === 'rot') dazu('main-rot', 'main ist rot. Ursache finden und als Erstes reparieren. Der eigene PR dafür darf nach grünem CI und unabhängiger Gegenlesung ohne Wartezeit gemergt werden: pr mergen N --notfall.');

  const offen = [...lage.issues, ...lage.prs, ...(lage.nachfragen || [])];
  for (const e of offen.filter(e => e.wartetAufAntwort))
    dazu('eigentuemer', 'Eigentümer wartet in #' + e.nummer + ' „' + e.titel + '“' + (e.geschlossen ? ' (bereits geschlossen)' : '') + (e.extern ? ' (Vorgang eines fremden Kontos: Auftrag ist nur, was der Eigentümer selbst schreibt)' : '') +
      '. Antworten, als Arbeitspaket einordnen (prio:1) und möglichst in diesem Lauf umsetzen.', e.nummer);
  const eingeordnet = ['bereit', 'in-arbeit', 'blockiert', 'idee', 'frage-an-eigentuemer'];
  for (const i of lage.issues.filter(i => i.vomEigentuemer && !i.wartetAufAntwort && !i.extern && !eingeordnet.some(l => i.labels.includes(l))))
    dazu('einordnen', 'Eigentümer-Issue #' + i.nummer + ' „' + i.titel + '“ ist beantwortet, aber nicht eingeordnet. Labels setzen (bereit, prio:1, Bereich, ki:<wer>) oder mit Bericht schließen.', i.nummer);

  const meine = lage.prs.filter(p => p.ki === ich && !p.extern && !p.labels.includes('logbuch'));
  for (const p of meine.filter(p => p.ci === 'rot')) dazu('pr-rot', 'Eigener PR #' + p.nummer + ' hat rotes CI. Reparieren.', p.nummer);
  for (const p of meine.filter(p => p.labels.includes('aenderungen'))) dazu('nachbessern', 'Review verlangt Änderungen an PR #' + p.nummer + ' „' + p.titel + '“. Nachbessern, dann Label aenderungen durch review:' + du + ' ersetzen.', p.nummer);
  // Ein eigener PR ohne Anmeldung steht in keiner Liste der anderen KI. Endet ein Lauf zwischen Öffnen und Anmelden,
  // bliebe er sonst unbemerkt liegen und zählte weiter gegen die WIP-Grenze. Dasselbe gilt für Entwürfe.
  for (const p of meine.filter(p => p.ci !== 'rot' && !p.labels.includes('aenderungen') && (p.entwurf || !p.labels.includes('review:' + du))))
    dazu('anmelden', 'Eigener PR #' + p.nummer + ' „' + p.titel + '“ ist ' + (p.entwurf ? 'noch ein Entwurf' : 'offen, aber nicht zum Review angemeldet') +
      '. Fertigstellen (Tests grün, main eingemischt)' + (p.entwurf ? ', als bereit markieren' : '') + ', dann `pr anmelden ' + p.nummer + '`.', p.nummer);

  for (const p of lage.prs.filter(p => p.ki === du && !p.extern && p.labels.includes('review:' + ich) && !p.entwurf))
    dazu('review', 'PR #' + p.nummer + ' „' + p.titel + '“ von ' + konfig.kis[du].name + ' prüfen (CI ' + p.ci + ', wartet ' + stunden(p.reviewSeitStunden) + '). Bei Freigabe mergen.', p.nummer);
  for (const p of lage.nachpruefung.filter(p => p.ki === du))
    dazu('nachpruefung', 'PR #' + p.nummer + ' „' + p.titel + '“ wurde ohne Review gemergt. Nachträglich prüfen, Befunde als Issues anlegen, Label nachpruefung entfernen.', p.nummer);

  for (const p of meine.filter(p => p.labels.includes('review:' + du) && !p.entwurf && p.ci === 'gruen')) {
    if (p.labels.includes('risiko:hoch')) continue;
    if (p.reviewSeitStunden >= konfig.reviewWartezeitStunden)
      dazu('selbst-merge', 'Eigener PR #' + p.nummer + ' wartet seit ' + stunden(p.reviewSeitStunden) + ' auf Review. Wartezeit abgelaufen: `pr mergen ' + p.nummer + ' --selbst` (setzt nachpruefung). Fehlt die Gegenlesung für den aktuellen Stand, zuerst einholen und mit `pr gegenlesung ' + p.nummer + ' --stand <Commit>` festhalten.', p.nummer);
  }

  const inArbeit = lage.issues.filter(i => i.ki === ich && i.labels.includes('in-arbeit') && !i.labels.includes('blockiert'));
  const mitPr = new Set(meine.flatMap(p => p.schliesst || []));
  for (const i of inArbeit.filter(i => !mitPr.has(i.nummer))) dazu('fortsetzen', 'Begonnenes Paket #' + i.nummer + ' „' + i.titel + '“ fortsetzen (Zweig und Stand stehen im Issue).', i.nummer);

  const wip = meine.length + inArbeit.filter(i => !mitPr.has(i.nummer)).length;
  const frei = i => i.labels.includes('bereit') && !i.labels.includes('in-arbeit') && !i.labels.includes('blockiert') && !i.extern;
  // Unfertig ist ein Paket, das dem Paket-Standard nicht genügt. Ohne Feld luecken gilt es als fertig.
  const fertig = i => !(i.luecken && i.luecken.length);
  const rang = i => i.labels.includes('eigentuemer') ? 0 : 1;
  const meinVorrat = lage.issues.filter(i => frei(i) && (i.ki === ich || i.ki === null))
    .sort((a, b) => rang(a) - rang(b) || prio(a.labels) - prio(b.labels) || (a.ki === ich ? 0 : 1) - (b.ki === ich ? 0 : 1) || a.nummer - b.nummer);
  const bereit = meinVorrat.filter(fertig);
  // Ausarbeiten ist Planung, keine Umsetzung. Es steht deshalb vor der WIP-Grenze und bleibt auch bei erreichter Grenze stehen.
  for (const i of meinVorrat.filter(i => !fertig(i)).slice(0, 5))
    dazu('ausarbeiten', 'Paket #' + i.nummer + ' „' + i.titel + '“ trägt bereit, genügt aber dem Paket-Standard nicht (' + i.luecken.slice(0, 3).join('; ') + (i.luecken.length > 3 ? '; …' : '') +
      '). Nach docs/PAKETVORLAGE.md ausarbeiten, dann `paket ausarbeiten ' + i.nummer + ' --datei paket.md`.', i.nummer);
  if (wip >= konfig.wipLimit) dazu('wip', 'WIP-Grenze erreicht (' + wip + '/' + konfig.wipLimit + ' eigene offene PRs/Pakete). Kein neues Paket beginnen. Stattdessen planen, spieltesten, Issues schärfen.');
  else for (const i of bereit.slice(0, 5)) dazu('paket', 'Paket #' + i.nummer + ' „' + i.titel + '“ übernehmen (prio ' + (prio(i.labels) === 9 ? '–' : prio(i.labels)) + (i.ki === ich ? ', dir zugewiesen' : ', frei') + (rang(i) === 0 ? ', vom Eigentümer' : '') + ').', i.nummer);

  // Der Vorrat zählt nur, was sich übernehmen lässt. Unfertige Pakete füllen ihn nicht.
  const bereitDu = lage.issues.filter(i => frei(i) && fertig(i) && (i.ki === du || i.ki === null)).length;
  if (bereit.length < konfig.vorratJeKi || bereitDu < konfig.vorratJeKi)
    dazu('planen', 'Vorrat auffüllen: bereit für dich ' + bereit.length + ', für ' + konfig.kis[du].name + ' ' + bereitDu + ' (Soll je ' + konfig.vorratJeKi + '). Spieltest machen, Ziele prüfen, neue Pakete als Issues anlegen.');
  if (lage.zieleAlterTage !== null && lage.zieleAlterTage >= konfig.zielRevisionTage)
    dazu('ziele', 'docs/ZIELE.md ist seit ' + Math.round(lage.zieleAlterTage) + ' Tagen unverändert. Zielrevision durchführen (Abschnitt „Zielrevision“ dort).');
  if (!liste.length) dazu('leerlauf', 'Nichts Dringendes. Spieltest durchführen und daraus neue Pakete ableiten.');
  return liste;
}

// Fügt einen Eintrag direkt unter der Marke ein. Neueste Einträge stehen oben.
function fuegeEin(markdown, marke, eintrag) {
  const stelle = markdown.indexOf(marke);
  if (stelle < 0) throw new Error('Marke ' + marke + ' fehlt im Dokument');
  const ende = stelle + marke.length;
  return markdown.slice(0, ende) + '\n\n' + eintrag.trim() + '\n' + markdown.slice(ende).replace(/^\n*/, '\n');
}

function naechsteEntscheidung(markdown) {
  const nummern = [...markdown.matchAll(/^### E-(\d+)/gm)].map(m => Number(m[1]));
  return 'E-' + String((nummern.length ? Math.max(...nummern) : 0) + 1).padStart(3, '0');
}

// Der Arbeitsbaum der Autorin soll auf dem Kopf ihres PRs stehen. Ein Subagent im selben Klon kann HEAD abhängen: Der nächste Commit
// landet dann neben dem Zweig, `git push` nimmt ihn nicht mit, und angemeldet oder gegengelesen wird ein anderer Stand als gedacht.
// Liefert den Text einer Warnung oder null. Ohne git-Klon (kopf leer) gibt es nichts zu vergleichen.
function baumWarnung({ kopf, zweig, prKopf, prZweig }) {
  if (!kopf) return null;
  const hier = kopf.slice(0, 10), dort = prKopf.slice(0, 10);
  if (!zweig) return 'Im Arbeitsbaum ist kein Zweig ausgecheckt (losgelöster HEAD auf ' + hier + '). Commits von hier landen neben ' + prZweig + ' und werden nicht gepusht. ' +
    (kopf === prKopf ? 'Zurück auf den Zweig: git switch ' + prZweig + '.' : 'Der PR steht auf ' + dort + '. Liegt hier ein Commit, der dazugehört: git checkout -B ' + prZweig + ', dann pushen.');
  if (kopf !== prKopf) return 'Der Arbeitsbaum steht auf ' + hier + ' (' + zweig + '), der PR auf ' + dort + ' (' + prZweig + '). ' +
    (zweig === prZweig ? 'Lokale Commits sind nicht gepusht, oder der Zweig ist veraltet.' : 'Es ist ein anderer Zweig ausgecheckt.');
  return null;
}

const zeitstempel = d => d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

module.exports = { leseAufruf, leseStatus, schreibeStatus, fremdeMarke, laufVon, sperreZustand, signiertVon, paketLuecken, wortlautDesEigentuemers, ausgearbeitet, gespraeche, ciUrteil, sichtbarSeit, leseUrteile, beruehrtRegeln, mergeUrteil, kiVon, empfehlungen, baumWarnung, fuegeEin, naechsteEntscheidung, zeitstempel, andere, stunden, prio, sauber };
