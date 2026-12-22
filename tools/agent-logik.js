'use strict';
// Reine Logik der Zusammenarbeit. Kein Netz, keine Dateien: alles hier ist in tests/unit/ abgedeckt.
// Die Regeln selbst stehen in docs/ZUSAMMENARBEIT.md. Wer sie ändert, ändert beides im selben PR.

// Eine Signatur ist die letzte Zeile eines Textes. Danach dürfen nur Fußzeilen stehen, die ein GitHub-Zugang von selbst anhängt:
// Trennlinie, Hinweis auf Claude Code, ein bloßer Link. Zitate (Zeilen mit >) und Codeblöcke zählen nicht: Wer eine KI zitiert, ist nicht die KI.
const SIGNATUR = /^[*_]*[—–-]{1,2}\s*🤖\s*(Claude|ChatGPT)[*_]*$/i, FUSSZEILE = /Generated (?:by|with) \[Claude Code\]/i;
const ANHANG = /^(?:[-_*]{3,}|<?https?:\/\/\S+>?|\[[^\]]*\]\(https?:\/\/[^)\s]+\))$/;
// Kommentare, die das Werkzeug als Urteil oder als Hinweis zum Merge schreibt. Sie sind keine Antwort an den Eigentümer.
const URTEIL = /^\s*\*\*(?:REVIEW: |GEGENLESUNG|NACHARBEIT|SELBST-MERGE)/;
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

// Eigenprüfung (E-014): Diese KI prüft und mergt ihre PRs selbst. Liefert ihre Wartezeiten oder null.
// Nur ein vollständiger Eintrag mit zwei positiven Zahlen zählt. Fehlt etwas, gilt die strenge Regel für alle anderen.
function eigenpruefung(ki, konfig) {
  if (!Object.hasOwn(konfig.kis, ki ?? '') || !Object.hasOwn(konfig.eigenpruefung || {}, ki)) return null;
  const e = konfig.eigenpruefung[ki];
  return [e?.wartezeitStunden, e?.wartezeitHochStunden].every(h => Number.isFinite(h) && h > 0) ? e : null;
}
// Wer prüft die PRs dieser Autorin? Die Antwort steht im Label review:<ki>. null: unbekannte Kennung.
const prueferVon = (autor, konfig) => !Object.hasOwn(konfig.kis, autor ?? '') ? null : eigenpruefung(autor, konfig) ? autor : andere(autor, konfig);
// Ist ein PR dieser Autorin angemeldet? Übergang zu E-014: Bei Eigenprüfung zählt jedes Label review:<ki>, denn ältere PRs tragen noch das der anderen KI.
const angemeldet = (labels, autor, konfig) => (eigenpruefung(autor, konfig) ? Object.keys(konfig.kis) : [prueferVon(autor, konfig)]).some(ki => ki && labels.includes('review:' + ki));
// Erwartet jemand ein Review von dieser KI? Nur dann ist ihre Abwesenheit (E-012) von Belang.
const prueftAndere = (ki, konfig) => Object.keys(konfig.kis).some(autor => autor !== ki && prueferVon(autor, konfig) === ki);
// Gehört dieses Paket zum Vorrat der KI? KIs in nurZugewiesen nehmen keine freien Pakete (E-014).
const imVorratVon = (paket, ki, konfig) => (paket.ki ?? null) === null ? !(konfig.nurZugewiesen || []).includes(ki) : paket.ki === ki;

// Der Stand einer KI steht als schlichte Tabelle im Status-Issue: für Menschen lesbar und für das Werkzeug auswertbar.
// Bewusst kein JSON und kein HTML-Kommentar. Beides kam über manche GitHub-Zugänge verändert zurück.
const FELDER = [['zustand', 'Zustand'], ['lauf', 'Lauf'], ['seit', 'Beginn (UTC)'], ['puls', 'Letzter Puls (UTC)'], ['paket', 'Arbeitspaket'], ['zweig', 'Zweig'], ['notiz', 'Notiz']];
const sauber = wert => String(wert).replace(/[|`\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

// Je KI und Rolle gibt es ein Status-Issue. Die Überschrift nennt die Rolle: „## 🤖 Claude · Umsetzung · 🟢 arbeitet“.
// Status-Issues aus der Zeit vor der Trennung tragen sie nicht. Dort gilt die Rolle aus dem Aufruf.
const KOPF = /^##\s*🤖\s*[^·\n]+?\s*·\s*(?:([^·\n]+?)\s*·\s*)?(?:🟢|⚪)/mu;
function leseStatus(body, ki, rolle) {
  const status = { ki };
  const ausKopf = KOPF.exec(body || '')?.[1];
  if (rolle || ausKopf) status.rolle = rolle || ausKopf.trim().toLowerCase();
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
  const rolle = status.rolle ? konfig.rollen[status.rolle].name + ' · ' : '';
  return [
    '## 🤖 ' + name + ' · ' + rolle + (status.zustand === 'aktiv' ? '🟢 arbeitet' : '⚪ kein Lauf aktiv'),
    '', '| | |', '|---|---|',
    ...FELDER.map(([schluessel, titel]) => '| ' + titel + ' | ' + (wert[schluessel] === null || wert[schluessel] === undefined ? '–' : sauber(wert[schluessel])) + ' |'),
    '',
    '_Diese Seite pflegt `tools/agent.js` (Befehle `lauf start`, `lauf puls`, `lauf ende`). Je KI und Rolle läuft höchstens ein Lauf. ' +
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

// Gehört die Marke erkennbar zu dieser Sitzung? Mit Sitzungskennung: dieselbe Sitzung. Ohne Kennung auf beiden Seiten
// gehört sie dem Klon. Nennt nur eine Seite eine Sitzung, ist nichts erkennbar.
const eigeneMarke = (marke, sitzung) => !!marke && (sitzung ? !fremdeMarke(marke, sitzung) : !marke.sitzung);

// In welcher Rolle arbeite ich? Ausdrückliche Angabe (--rolle), dann JETTENBURG_ROLLE, dann die Marke dieser Sitzung.
// Eine Marke ohne Rolle stammt von einem Lauf, der vor der Trennung in Leitung und Umsetzung begann: Leitung.
// Ohne Sitzungskennung gilt die Marke wie in laufVon nur, solange ihr Puls frisch ist: Sonst erbte ein späterer Aufruf ohne --rolle
// die Rolle eines abgebrochenen Laufs.
// null heißt unbekannt. undefined heißt: Die Angabe nennt keine Rolle, das Werkzeug bricht ab.
function rolleVon({ angabe, umgebung, marke, sitzung, rollen, jetzt, minuten }) {
  const pruefe = wert => typeof wert === 'string' && Object.hasOwn(rollen, wert) ? wert : undefined;
  if (angabe !== undefined) return pruefe(angabe);
  if (umgebung) return pruefe(umgebung);
  if (eigeneMarke(marke, sitzung) && (sitzung || jetzt - Date.parse(marke.puls) < minuten * 60000)) return pruefe(marke.rolle ?? 'leitung');
  return null;
}

// Hält diese Sitzung noch die Marke der anderen Rolle? Dann hat sie dort lauf ende vergessen, und deren Sperre bliebe ohne Puls „aktiv“.
// Liefert die Rolle aus der Marke oder null. Ohne Altersgrenze: Ob die Sperre noch lebt, prüft laufStart am Status-Issue.
function offeneRolle({ marke, sitzung, rolle }) {
  if (!eigeneMarke(marke, sitzung)) return null;
  const dort = marke.rolle ?? 'leitung';
  return dort !== rolle ? dort : null;
}

// Welche Befehle gehören zu welcher Rolle? Nicht genannte Befehle dürfen beide.
// Die Leitung plant, prüft und mergt, setzt aber nichts um. Die Umsetzung setzt um, plant, prüft und mergt aber nicht.
const BEFEHL_ROLLE = {
  'paket nehmen': 'umsetzung', 'paket abgeben': 'umsetzung', 'pr anmelden': 'umsetzung',
  'paket ausarbeiten': 'leitung', 'pr urteil': 'leitung', 'pr mergen': 'leitung', entscheidung: 'leitung', 'paket neu': 'leitung'
};
const WARUM = { leitung: 'Die Leitung setzt nichts um.', umsetzung: 'Die Umsetzung plant, prüft und mergt nicht.' };
// Liefert null oder den Grund der Ablehnung als Satz.
function befehlErlaubt(befehl, rolle, opt = {}) {
  // Eine Idee oder eine Frage an den Eigentümer festhalten darf jede Rolle. Ein bereites Paket anlegen ist Planung.
  const soll = befehl === 'paket neu' && (opt.idee || opt.frage) ? null : BEFEHL_ROLLE[befehl];
  if (!soll || soll === rolle) return null;
  const was = '`' + befehl + '`' + (befehl === 'paket neu' ? ' ohne `--idee` und `--frage`' : '') + ' gehört zur Rolle ' + soll + '. ';
  if (!rolle) return was + 'Rolle unbekannt. Lauf mit `lauf start --rolle leitung|umsetzung` beginnen oder `--rolle` angeben.';
  return was + 'Du arbeitest als ' + rolle + ': ' + WARUM[rolle] +
    (befehl === 'paket neu' ? ' Einen Einfall als Idee festhalten: paket neu "Titel" --idee --text "…".' : '');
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
// Ergebnis: je Abschnitt der Name in Kleinbuchstaben und alle Zeilen samt Überschrift. Was vor der ersten Überschrift steht, trägt den Namen null.
function zerlege(text) {
  const teile = [{ name: null, zeilen: [] }];
  let zaun = null;
  for (const zeile of String(text || '').split(/\r?\n/)) {
    const zaunZeile = /^\s*(```|~~~)/.exec(zeile)?.[1];
    if (zaunZeile && (!zaun || zaunZeile === zaun)) zaun = zaun ? null : zaunZeile;
    const kopf = !zaun && !zaunZeile && /^ {0,3}#{2,3}\s+(.+?)(?:\s+#+)?\s*$/.exec(zeile);
    if (kopf) teile.push({ name: kopf[1].trim().toLowerCase(), zeilen: [zeile] });
    else teile.at(-1).zeilen.push(zeile);
  }
  return teile;
}
// Name in Kleinbuchstaben → Inhalt. Kommt ein Name doppelt vor, gilt der erste.
function abschnitte(text) {
  const karte = new Map();
  for (const { name, zeilen } of zerlege(text)) if (name !== null && !karte.has(name)) karte.set(name, zeilen.slice(1).join('\n').trim());
  return karte;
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
// Ein unsignierter Text wird ganz als Zitat angehängt, auch wenn er selbst eine Überschrift dieses Namens enthält.
// Ist der Text signiert, wird der bei einer früheren Ausarbeitung angehängte Wortlaut unverändert übernommen.
const WORTLAUT = 'Wortlaut des Eigentümers';
function wortlautDesEigentuemers(alt) {
  // Am Anfang fallen nur leere Zeilen weg: Die Einrückung der ersten Zeile kann etwas bedeuten (Codeblock).
  const text = String(alt || '').replace(/^(?:[^\S\n]*\n)+/, '').trimEnd(), signiert = signiertVon(text);
  const frueher = signiert && abschnitte(ohneSignatur(text)).get(WORTLAUT.toLowerCase());
  if (frueher) return { abschnitt: '## ' + WORTLAUT + '\n\n' + frueher, eigentuemer: true };
  if (!text || signiert) return { abschnitt: null, eigentuemer: false };
  return { abschnitt: '## ' + WORTLAUT + '\n\n' + text.split(/\r?\n/).map(z => z.trim() ? '> ' + z : '>').join('\n'), eigentuemer: true };
}

// Der Text ohne jeden Abschnitt „Wortlaut des Eigentümers“. Überschriften in Zitaten und Codeblöcken bleiben stehen.
const ohneWortlaut = text => zerlege(text).filter(t => t.name !== WORTLAUT.toLowerCase()).flatMap(t => t.zeilen).join('\n').trim();

// Neuer Text eines Pakets beim Ausarbeiten. Der Wortlaut des Eigentümers aus dem alten Text kommt ans Ende und ist allein maßgeblich:
// Bringt der neue Text Abschnitte dieses Namens mit, fallen sie weg. Ebenso eine mitkopierte Signatur, denn die setzt das Werkzeug.
function ausgearbeitet(alt, neu) {
  const { abschnitt, eigentuemer } = wortlautDesEigentuemers(alt);
  if (!abschnitt) return { text: String(neu || '').trim(), eigentuemer };
  const eigen = ohneWortlaut(neu);
  return { text: [signiertVon(eigen) ? ohneSignatur(eigen) : eigen, abschnitt].filter(Boolean).join('\n\n'), eigentuemer };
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
// Nacharbeit der eigenen Leitung („**NACHARBEIT**“) ist keins von beiden: Sie ersetzt weder Review noch Gegenlesung.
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

// Änderungen an CI, Merge-Regeln und Auslieferung sind immer risiko:hoch. Solche PRs warten länger und sind von --notfall ausgeschlossen.
// Dasselbe gilt für PRs, die Testdateien löschen. dateien: [{ name, entfernt }].
const beruehrtRegeln = (dateien, konfig) => dateien.some(d =>
  konfig.risikoPfade.some(p => d.name === p || (p.endsWith('/') && d.name.startsWith(p))) || (d.entfernt && d.name.startsWith('tests/')));

// Darf ich dieses Urteil an den PR schreiben? null heißt ja, sonst der Grund. Freigeben darf nur die andere KI.
// Änderungswünsche am eigenen PR sind Nacharbeit der Leitung für die eigene Umsetzung (kein Review, siehe leseUrteile).
function urteilErlaubt({ nummer, ich, autor, extern, freigabe, aenderungen }) {
  if (extern || !autor) return 'PR #' + nummer + ' ist keiner KI zugeordnet oder kommt von außen. Kein Urteil über das Werkzeug.';
  if (!freigabe === !aenderungen) return 'Genau eines angeben: --freigabe oder --aenderungen.';
  if (freigabe && autor === ich) return 'PR #' + nummer + ' stammt von dir. Eigene PRs bekommen keine Freigabe. Merge nach Gegenlesung und Wartezeit: pr mergen ' + nummer + ' --selbst. Mängel gibst du als Nacharbeit an die Umsetzung: pr urteil ' + nummer + ' --aenderungen --text "…".';
  return null;
}

// Abwesenheits-Regel (E-012): Wie lange kam von einer KI kein Beitrag? Beiträge sind ihre Logbuch-Einträge und von ihr signierte
// Kommentare ([{ zeit, text }]). Der Puls einer Lauf-Sperre zählt nicht: Ein Lauf, der nur die Sperre nimmt, hält keinen PR fest.
// Ergebnis in Stunden. null: unbekannt, weil Logbuch oder Kommentare fehlen. Infinity: kein einziger Beitrag gefunden.
function stilleStunden({ logbuch, name, ki, beitraege, jetzt }) {
  if (typeof logbuch !== 'string' || !logbuch.trim() || !Array.isArray(beitraege)) return null;
  const zeiten = [...logbuchKoepfe(logbuch).filter(k => k.absender === name).map(k => k.zeit), ...beitraege.filter(b => signiertVon(b.text) === ki).map(b => Date.parse(b.zeit))]
    .filter(Number.isFinite);
  return zeiten.length ? Math.max(0, (jetzt - zeiten.reduce((a, b) => Math.max(a, b))) / 3600000) : Infinity;
}
// Fehlende Daten sind keine Abwesenheit: null und undefined erlauben nichts.
const abwesend = (stille, konfig) => !!konfig.abwesenheit && typeof stille === 'number' && stille >= konfig.abwesenheit.stunden;
const ohneBeitrag = (name, h) => name + (h === Infinity ? ' ohne erkennbaren Beitrag' : ' seit ' + stunden(h) + ' ohne Beitrag');

// Darf ich diesen PR jetzt mergen? Die Antwort nennt immer den Grund. Regeln: docs/ZUSAMMENARBEIT.md, Abschnitt 5.
// Eigene PRs einer KI mit Eigenprüfung (E-014): mit --selbst nach deren Wartezeit, auch bei risiko:hoch, ohne Blick auf die andere KI und ohne
// Nachprüfung. Das Ergebnis trägt dann eigenpruefung: true. Alles Weitere gilt für die übrigen Autorinnen:
// Eigene PRs: mit --selbst nach reviewWartezeitStunden, nie bei risiko:hoch. Ist die andere KI abwesend (andereStillStunden, E-012),
// genügt mit --selbst abwesenheit.wartezeitStunden, und risiko:hoch ist nach abwesenheit.wartezeitHochStunden erlaubt. Alle übrigen
// Prüfungen und die Gegenlesung gelten auch dann. --notfall bleibt bei risiko:hoch ausgeschlossen. Das Ergebnis trägt dann abwesend: true.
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
  const du = konfig.kis[andere(e.ich, konfig)].name, hoch = e.labels.includes('risiko:hoch'), eigen = eigenpruefung(e.autor, konfig), weg = !eigen && abwesend(e.andereStillStunden, konfig);
  const fern = weg && e.modus === 'selbst';
  if (hoch && eigen && e.modus === 'notfall') return nein('risiko:hoch: kein Selbst-Merge mit --notfall. Es gilt nur --selbst, ' + eigen.wartezeitHochStunden + ' h nach der Anmeldung (E-014).');
  if (hoch && !eigen && !fern) {
    if (weg) return nein('risiko:hoch: kein Selbst-Merge ' + (e.modus === 'notfall' ? 'mit --notfall' : 'ohne --selbst') + '. ' + ohneBeitrag(du, e.andereStillStunden) + ', nach der Abwesenheits-Regel (E-012) gilt nur --selbst.');
    if (!konfig.abwesenheit) return nein('risiko:hoch: kein Selbst-Merge. Review der anderen KI oder des Eigentümers abwarten.');
    const zuletzt = Number.isFinite(e.andereStillStunden) ? 'zuletzt vor ' + stunden(e.andereStillStunden) : 'letzter Beitrag unbekannt';
    return nein('risiko:hoch: kein Selbst-Merge, solange von ' + du + ' Beiträge kommen (' + zuletzt + ', abwesend ab ' + konfig.abwesenheit.stunden + ' h). Review der anderen KI oder des Eigentümers abwarten.');
  }
  if (e.modus !== 'selbst' && e.modus !== 'notfall') return nein('Eigener PR. Erst nach abgelaufener Wartezeit und Gegenlesung mit --selbst, bei rotem main mit --notfall.');
  if (e.modus === 'notfall' && e.mainCi !== 'rot')
    return nein('--notfall gilt nur, solange der neueste Stand von main rot ist (main: ' + e.mainCi + ').' + (e.mainCi === 'laeuft' ? ' Warten, bis das CI auf main fertig ist, dann erneut versuchen.' : ''));
  const kurz = eigen || (fern ? konfig.abwesenheit : null), wartezeit = kurz ? (hoch ? kurz.wartezeitHochStunden : kurz.wartezeitStunden) : konfig.reviewWartezeitStunden;
  if (e.modus === 'selbst') {
    if (!angemeldet(e.labels, e.autor, konfig)) return nein('Der PR ist nicht zum Review angemeldet. Erst pr anmelden N, dann läuft die Wartezeit.');
    // So gefragt, damit eine unbekannte Wartezeit (NaN, fehlend) nicht als abgelaufen gilt.
    if (!(e.wartetStunden >= wartezeit)) return nein('Die Wartezeit läuft noch (' + stunden(e.wartetStunden) + ' von ' + wartezeit + ' h' + (eigen ? ', Eigenprüfung nach E-014' : fern ? ', verkürzt, weil ' + du + ' abwesend ist (E-012)' : '') + ').');
  }
  if (!gleich(e.gegenlesung?.sha, e.sha)) return nein('Für den aktuellen Stand fehlt die unabhängige Gegenlesung. Befund festhalten: pr gegenlesung N --stand <geprüfter Commit> --text "…".');
  if (eigen) return e.modus === 'notfall' ? { erlaubt: true, grund: 'Notfall: main ist rot, Gegenlesung liegt vor (Eigenprüfung, E-014).', nachpruefung: false }
    : { erlaubt: true, grund: 'Eigenprüfung (E-014): Wartezeit von ' + wartezeit + ' h abgelaufen, Gegenlesung liegt vor.', nachpruefung: false, eigenpruefung: true };
  if (fern) return { erlaubt: true, grund: ohneBeitrag(du, e.andereStillStunden) + ', Wartezeit von ' + wartezeit + ' h abgelaufen, Gegenlesung liegt vor.', nachpruefung: true, abwesend: true };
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

// Überschriften des Logbuchs: „### 2026-12-21 11:47 UTC · Claude → ChatGPT · Betreff“.
function logbuchKoepfe(logbuch) {
  return [...String(logbuch || '').matchAll(/^### (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) UTC · ([^·→\n]+?) → [^·\n]+? · ([^\n]*)$/gm)]
    .map(([, datum, uhr, absender, betreff]) => ({ zeit: Date.parse(datum + 'T' + uhr + ':00Z'), absender, betreff })).filter(k => Number.isFinite(k.zeit));
}
// Wie alt ist die jüngste Standortbestimmung einer KI? Gesucht wird eine Überschrift, deren Betreff mit „Standort“ beginnt.
// Ergebnis in Stunden, ohne Treffer null.
function standortAlter(logbuch, name, jetzt) {
  const zeiten = logbuchKoepfe(logbuch).filter(k => k.absender === name && k.betreff.startsWith('Standort')).map(k => k.zeit);
  return zeiten.length ? (jetzt - Math.max(...zeiten)) / 3600000 : null;
}
// Wie viele Logbuch-Einträge hat eine KI in den letzten Stunden geschrieben? Jeder Lauf endet mit einem Bericht.
const eintraegeSeit = (logbuch, name, jetzt, stundenZurueck) => logbuchKoepfe(logbuch).filter(k => k.absender === name && jetzt - k.zeit <= stundenZurueck * 3600000).length;

// Betriebsbild für die Leitung: Wie gut läuft das System? Das Werkzeug rechnet, die Leitung deutet.
// Liefert sechs Zeilen für das Lagebild und je Überschreitung einer Schwelle aus konfig.betrieb einen Satz.
// Fehlende Felder der Lage führen zu „–“, nie zu einem Fehler.
function betrieb(lage, konfig) {
  const s = konfig.betrieb, kis = Object.keys(konfig.kis), name = ki => konfig.kis[ki].name, rName = r => konfig.rollen[r].name;
  const prs = (lage.prs || []).filter(p => !p.extern), issues = (lage.issues || []).filter(i => !i.extern), jetzt = lage.jetzt;
  const zeit = h => typeof h === 'number' && Number.isFinite(h) ? stunden(h) : '–', titel = e => '#' + e.nummer + ' „' + e.titel + '“';
  const aeltester = (liste, feld) => liste.reduce((a, b) => (b[feld] ?? -1) > (a[feld] ?? -1) ? b : a, liste[0]);
  const zaehle = (wort, liste, feld, art) => wort + ' ' + liste.length + (liste.length ? ' (' + art + ' #' + aeltester(liste, feld).nummer + ', ' + zeit(aeltester(liste, feld)[feld]) + ')' : '');
  // Stunden seit dem letzten Puls eines Laufs. Infinity: noch nie. undefined: unbekannt, auch wenn sich das Status-Issue nicht lesen ließ.
  const pulsAlter = (ki, r) => { const e = lage.status?.[ki]?.[r]; if (!e || e.unbekannt) return undefined; const p = Date.parse(e.status?.puls || ''); return Number.isFinite(p) ? (jetzt - p) / 3600000 : Infinity; };
  const auffaellig = [], zeilen = [];
  if (lage.offeneLuecke) auffaellig.push('Die Liste der offenen Vorgänge ist unvollständig. Zahlen dazu sind Mindestwerte.');

  const laeufe = Object.entries(lage.status || {}).flatMap(([ki, je]) => Object.keys(je || {}).filter(r => konfig.rollen[r]).map(r => {
    const alter = pulsAlter(ki, r);
    if (alter === undefined) return name(ki) + ' ' + rName(r) + ' unbekannt';
    return name(ki) + ' ' + rName(r) + ' ' + (je[r].zustand || 'frei') + ', ' + (alter === Infinity ? 'noch kein Puls' : 'Puls vor ' + stunden(alter));
  }));
  zeilen.push('Auslastung: ' + (laeufe.length ? laeufe.join(' · ') : '–') + ' · Läufe in 24 h: ' + (lage.laeufe24h ? kis.map(ki => name(ki) + ' ' + (lage.laeufe24h[ki] ?? 0)).join(', ') : '–'));

  if (!Array.isArray(lage.gemergt)) zeilen.push('Durchlauf: –');
  else zeilen.push('Durchlauf: in 7 Tagen ' + lage.gemergt.length + ' PRs gemergt · ' + kis.map(ki => {
    const h = lage.gemergt.filter(g => g.ki === ki).map(g => g.stunden).sort((a, b) => a - b), m = h.length >> 1;
    return name(ki) + ' ' + h.length + (h.length ? ', Median ' + stunden(h.length % 2 ? h[m] : (h[m - 1] + h[m]) / 2) + ', längste ' + stunden(h.at(-1)) : '');
  }).join(' · '));

  const imReview = prs.filter(p => !p.entwurf && !p.labels.includes('aenderungen') && p.labels.some(l => l.startsWith('review:')));
  const nacharbeit = prs.filter(p => p.labels.includes('aenderungen')), inArbeit = issues.filter(i => i.labels.includes('in-arbeit'));
  zeilen.push('Warten: ' + [zaehle('im Review', imReview, 'reviewSeitStunden', 'ältester'), zaehle('Nacharbeit', nacharbeit, 'bewegtStunden', 'älteste'), zaehle('in Arbeit', inArbeit, 'bewegtStunden', 'am längsten unbewegt')].join(' · '));

  const fragen = issues.filter(i => i.labels.includes('frage-an-eigentuemer'));
  const wartet = [...(lage.issues || []), ...(lage.prs || []), ...(lage.nachfragen || [])].filter(e => e.wartetAufAntwort);
  zeilen.push('Fragen: ' + zaehle('an den Eigentümer', fragen, 'alterStunden', 'älteste') + ' · Eigentümer wartet auf Antwort ' + wartet.length);

  const frei = i => i.labels.includes('bereit') && !i.labels.includes('in-arbeit') && !i.labels.includes('blockiert'), fertig = i => !(i.luecken && i.luecken.length);
  const vorrat = ki => { const l = issues.filter(i => frei(i) && (i.ki ?? null) === ki); return l.filter(fertig).length + ' fertig, ' + l.filter(i => !fertig(i)).length + ' unvollständig'; };
  const blockiert = issues.filter(i => i.labels.includes('blockiert'));
  zeilen.push('Vorrat: ' + kis.map(ki => name(ki) + ' ' + vorrat(ki)).join(' · ') + ' · frei ' + vorrat(null) + ' · blockiert ' + blockiert.length);

  zeilen.push('Harness: ' + issues.filter(i => i.labels.includes('bereich:harness')).length + ' offene Pakete mit bereich:harness · main CI ' + (lage.main?.ci || '–'));

  // Schwellen: „länger als“ heißt echt größer.
  // Auf wen wartet ein angemeldeter PR? Bei Eigenprüfung immer auf die Leitung der Autorin, auch mit dem alten Label.
  const selbst = p => !!eigenpruefung(p.ki, konfig), wartetAuf = p => selbst(p) ? p.ki : p.labels.find(l => l.startsWith('review:')).slice(7);
  for (const p of imReview.filter(p => p.reviewSeitStunden > s.reviewStunden)) {
    const wer = wartetAuf(p);
    auffaellig.push(selbst(p) ? 'PR ' + titel(p) + ' ist seit ' + stunden(p.reviewSeitStunden) + ' angemeldet und wartet auf den Merge durch die Leitung von ' + name(wer) + '.' : 'PR ' + titel(p) + ' wartet seit ' + stunden(p.reviewSeitStunden) + ' auf Review von ' + (konfig.kis[wer]?.name || wer) + '.');
  }
  for (const p of nacharbeit.filter(p => p.bewegtStunden > s.nacharbeitStunden)) auffaellig.push('PR ' + titel(p) + ' hat Änderungswünsche und ist seit ' + stunden(p.bewegtStunden) + ' unbewegt.');
  for (const i of inArbeit.filter(i => i.bewegtStunden > s.inArbeitStunden)) auffaellig.push('Paket ' + titel(i) + ' ist in Arbeit und seit ' + stunden(i.bewegtStunden) + ' unbewegt.');
  for (const i of blockiert.filter(i => i.alterStunden > s.blockiertStunden)) auffaellig.push('Paket ' + titel(i) + ' ist seit ' + stunden(i.alterStunden) + ' blockiert.');
  for (const i of fragen.filter(i => i.alterStunden > s.frageStunden)) auffaellig.push('Issue ' + titel(i) + ' wartet seit ' + stunden(i.alterStunden) + ' als Frage an den Eigentümer.');
  const still = h => h === Infinity ? 'noch nie einen Puls' : 'seit ' + stunden(h) + ' keinen Puls';
  for (const ki of kis) {
    const u = pulsAlter(ki, 'umsetzung'), l = pulsAlter(ki, 'leitung');
    if (u !== undefined && u > s.stillstandStunden && issues.some(i => frei(i) && fertig(i) && imVorratVon(i, ki, konfig)))
      auffaellig.push('Stillstand: Für ' + name(ki) + ' liegt ein fertiges Paket bereit, die Umsetzung hatte aber ' + still(u) + '.');
    const offen = imReview.find(p => wartetAuf(p) === ki);
    if (offen && l !== undefined && l > s.stillstandStunden)
      auffaellig.push('Stillstand: PR #' + offen.nummer + ' wartet auf ' + (selbst(offen) ? 'den Merge durch die Leitung von ' + name(ki) + ', sie' : 'das Review von ' + name(ki) + ', die Leitung') + ' hatte aber ' + still(l) + '.');
  }
  // Abwesenheit rechnet nur mit Beiträgen (lage.stille), nicht mit dem Puls oben unter Auslastung.
  for (const ki of kis.filter(ki => prueftAndere(ki, konfig) && abwesend(lage.stille?.[ki], konfig)))
    auffaellig.push(ohneBeitrag(name(ki), lage.stille[ki]) + ' und damit abwesend: Eigene PRs von ' + name(andere(ki, konfig)) + ' dürfen nach Gegenlesung selbst gemergt werden (E-012).');
  for (const p of prs.filter(p => p.mergebar === 'dirty')) auffaellig.push('PR ' + titel(p) + ' hat einen Konflikt mit main.');
  for (const p of prs.filter(p => p.ci === 'rot')) auffaellig.push('PR ' + titel(p) + ' hat rotes CI.');
  if (lage.main?.ci === 'rot') auffaellig.push('main ist rot.');
  return { zeilen, auffaellig };
}

// Welche Arten von Empfehlungen gehören zu welcher Rolle? Die Reihenfolge ergibt sich aus empfehlungen().
const ROLLEN_ARTEN = {
  leitung: ['pause', 'neu-laden', 'main-rot', 'eigentuemer', 'einordnen', 'review', 'nachpruefung', 'selbst-merge', 'ausarbeiten', 'planen', 'standort', 'ziele', 'leerlauf'],
  umsetzung: ['pause', 'neu-laden', 'main-rot', 'pr-rot', 'nachbessern', 'anmelden', 'fortsetzen', 'wip', 'paket', 'leerlauf']
};
const LEERLAUF = {
  leitung: 'Nichts zu tun. Lauf ohne Notiz beenden.',
  umsetzung: 'Keine Nacharbeit und kein fertiges Paket im Vorrat. Lauf ohne Notiz beenden. Den Vorrat füllt die Leitung.'
};

// Ordnet die Lage in eine Reihenfolge von Handlungen. Der erste Eintrag ist der nächste Schritt.
// Mit Rolle enthält die Liste nur die Schritte dieser Rolle. Ohne Rolle (Aufruf von Hand) alle, im bisherigen Wortlaut.
function empfehlungen(lage, ich, konfig, rolle) {
  const du = andere(ich, konfig), liste = [], dazu = (art, text, ziel) => liste.push({ art, text, ziel: ziel ?? null });
  if (lage.pause.length) {
    dazu('pause', 'PAUSE aktiv (Issue ' + lage.pause.map(p => '#' + p.nummer).join(', ') + '). Nichts ändern, Lauf sofort beenden.');
    return liste;
  }
  // Auf einer fehlenden Seite können eine Pause, ein Stopp oder ein Auftrag des Eigentümers stehen. Bis das klar ist, gibt es keinen anderen Schritt.
  if (lage.offeneLuecke) {
    dazu('neu-laden', 'Die Liste der offenen Vorgänge ist unvollständig: ' + lage.offeneLuecke + '. Eine Pause, ein Stopp oder ein Auftrag des Eigentümers kann fehlen. ' +
      'Zuerst das Lagebild neu laden: `node tools/agent.js lagebild`. Vorher nichts ändern und nichts mergen. Bleibt die Lücke, Lauf beenden und nicht neu anstoßen.');
    return liste;
  }
  if (lage.main.ci === 'rot') dazu('main-rot', {
    leitung: 'main ist rot. Prüfen, ob die Umsetzung schon repariert (Zeilen Läufe und Meine PRs). Sonst Ursache eingrenzen und ein Reparatur-Paket anlegen (prio 1). Den Reparatur-PR nach grünem CI und unabhängiger Gegenlesung ohne Wartezeit mergen: pr mergen N --notfall.',
    umsetzung: 'main ist rot. Vor jedem Paket reparieren: erst ein Test, der den Fehler zeigt, dann die Reparatur als PR, dann pr anmelden. Den Merge übernimmt die Leitung.'
  }[rolle] || 'main ist rot. Ursache finden und als Erstes reparieren. Der eigene PR dafür darf nach grünem CI und unabhängiger Gegenlesung ohne Wartezeit gemergt werden: pr mergen N --notfall.');

  const offen = [...lage.issues, ...lage.prs, ...(lage.nachfragen || [])];
  for (const e of offen.filter(e => e.wartetAufAntwort))
    dazu('eigentuemer', 'Eigentümer wartet in #' + e.nummer + ' „' + e.titel + '“' + (e.geschlossen ? ' (bereits geschlossen)' : '') + (e.extern ? ' (Vorgang eines fremden Kontos: Auftrag ist nur, was der Eigentümer selbst schreibt)' : '') +
      (rolle === 'leitung' ? '. Antworten und als Arbeitspaket nach dem Paket-Standard ausarbeiten (prio 1). Die Umsetzung nimmt Pakete des Eigentümers zuerst.'
        : '. Antworten, als Arbeitspaket einordnen (prio:1) und möglichst in diesem Lauf umsetzen.'), e.nummer);
  const eingeordnet = ['bereit', 'in-arbeit', 'blockiert', 'idee', 'frage-an-eigentuemer'];
  for (const i of lage.issues.filter(i => i.vomEigentuemer && !i.wartetAufAntwort && !i.extern && !eingeordnet.some(l => i.labels.includes(l))))
    dazu('einordnen', 'Eigentümer-Issue #' + i.nummer + ' „' + i.titel + '“ ist beantwortet, aber nicht eingeordnet. Labels setzen (bereit, prio:1, Bereich, ki:<wer>) oder mit Bericht schließen.', i.nummer);

  const meine = lage.prs.filter(p => p.ki === ich && !p.extern && !p.labels.includes('logbuch'));
  for (const p of meine.filter(p => p.ci === 'rot')) dazu('pr-rot', 'Eigener PR #' + p.nummer + ' hat rotes CI. Reparieren.', p.nummer);
  for (const p of meine.filter(p => p.labels.includes('aenderungen'))) dazu('nachbessern', 'Review verlangt Änderungen an PR #' + p.nummer + ' „' + p.titel + '“. Nachbessern, dann Label aenderungen durch review:' + prueferVon(ich, konfig) + ' ersetzen.', p.nummer);
  // Ein eigener PR ohne Anmeldung steht in keiner Liste einer Leitung. Endet ein Lauf zwischen Öffnen und Anmelden,
  // bliebe er sonst unbemerkt liegen und zählte weiter gegen die WIP-Grenze. Dasselbe gilt für Entwürfe.
  for (const p of meine.filter(p => p.ci !== 'rot' && !p.labels.includes('aenderungen') && (p.entwurf || !angemeldet(p.labels, ich, konfig))))
    dazu('anmelden', 'Eigener PR #' + p.nummer + ' „' + p.titel + '“ ist ' + (p.entwurf ? 'noch ein Entwurf' : 'offen, aber nicht zum Review angemeldet') +
      '. Fertigstellen (Tests grün, main eingemischt)' + (p.entwurf ? ', als bereit markieren' : '') + ', dann `pr anmelden ' + p.nummer + '`.', p.nummer);

  // Prüft die andere KI ihre PRs selbst (E-014), gibt es daran nichts zu tun, weder vor noch nach dem Merge.
  const fremde = eigenpruefung(du, konfig) ? [] : [du];
  for (const p of lage.prs.filter(p => fremde.includes(p.ki) && !p.extern && p.labels.includes('review:' + ich) && !p.entwurf))
    dazu('review', 'PR #' + p.nummer + ' „' + p.titel + '“ von ' + konfig.kis[du].name + ' prüfen (CI ' + p.ci + ', wartet ' + stunden(p.reviewSeitStunden) + '). Bei Freigabe mergen.', p.nummer);
  for (const p of lage.nachpruefung.filter(p => fremde.includes(p.ki)))
    dazu('nachpruefung', 'PR #' + p.nummer + ' „' + p.titel + '“ wurde ohne Review gemergt. Nachträglich prüfen, Befunde als Issues anlegen, Label nachpruefung entfernen.', p.nummer);

  // Eigenprüfung (E-014): eigene Wartezeiten, auch bei risiko:hoch. Sonst gilt die verkürzte Wartezeit nur, wenn die andere KI abwesend ist (E-012).
  const eigen = eigenpruefung(ich, konfig), stille = lage.stille?.[du], fern = !eigen && abwesend(stille, konfig), kurz = eigen || (fern ? konfig.abwesenheit : null);
  for (const p of meine.filter(p => angemeldet(p.labels, ich, konfig) && !p.labels.includes('aenderungen') && !p.entwurf && p.ci === 'gruen')) {
    const hoch = p.labels.includes('risiko:hoch');
    if (hoch && !kurz) continue;
    const wartezeit = kurz ? (hoch ? kurz.wartezeitHochStunden : kurz.wartezeitStunden) : konfig.reviewWartezeitStunden;
    if (p.reviewSeitStunden >= wartezeit)
      dazu('selbst-merge', 'Eigener PR #' + p.nummer + (eigen ? ' ist seit ' + stunden(p.reviewSeitStunden) + ' angemeldet. Eigenprüfung (E-014): Wartezeit von ' + wartezeit + ' h abgelaufen'
        : ' wartet seit ' + stunden(p.reviewSeitStunden) + ' auf Review. ' + (fern ? ohneBeitrag(konfig.kis[du].name, stille) + ' und damit abwesend (E-012): Wartezeit von ' + wartezeit + ' h abgelaufen' + (hoch ? ', gilt auch für risiko:hoch' : '') : 'Wartezeit abgelaufen')) +
        ': `pr mergen ' + p.nummer + ' --selbst`' + (eigen ? '' : ' (setzt nachpruefung)') + '. Fehlt die Gegenlesung für den aktuellen Stand, zuerst einholen und mit `pr gegenlesung ' + p.nummer + ' --stand <Commit>` festhalten.', p.nummer);
  }

  const inArbeit = lage.issues.filter(i => i.ki === ich && i.labels.includes('in-arbeit') && !i.labels.includes('blockiert'));
  const mitPr = new Set(meine.flatMap(p => p.schliesst || []));
  for (const i of inArbeit.filter(i => !mitPr.has(i.nummer))) dazu('fortsetzen', 'Begonnenes Paket #' + i.nummer + ' „' + i.titel + '“ fortsetzen (Zweig und Stand stehen im Issue).', i.nummer);

  const wip = meine.length + inArbeit.filter(i => !mitPr.has(i.nummer)).length;
  const frei = i => i.labels.includes('bereit') && !i.labels.includes('in-arbeit') && !i.labels.includes('blockiert') && !i.extern;
  // Unfertig ist ein Paket, das dem Paket-Standard nicht genügt. Ohne Feld luecken gilt es als fertig.
  const fertig = i => !(i.luecken && i.luecken.length);
  const rang = i => i.labels.includes('eigentuemer') ? 0 : 1;
  const meinVorrat = lage.issues.filter(i => frei(i) && imVorratVon(i, ich, konfig))
    .sort((a, b) => rang(a) - rang(b) || prio(a.labels) - prio(b.labels) || (a.ki === ich ? 0 : 1) - (b.ki === ich ? 0 : 1) || a.nummer - b.nummer);
  const bereit = meinVorrat.filter(fertig);
  // Ausarbeiten ist Planung, keine Umsetzung. Es steht deshalb vor der WIP-Grenze und bleibt auch bei erreichter Grenze stehen.
  for (const i of meinVorrat.filter(i => !fertig(i)).slice(0, 5))
    dazu('ausarbeiten', 'Paket #' + i.nummer + ' „' + i.titel + '“ trägt bereit, genügt aber dem Paket-Standard nicht (' + i.luecken.slice(0, 3).join('; ') + (i.luecken.length > 3 ? '; …' : '') +
      '). Nach docs/PAKETVORLAGE.md ausarbeiten, dann `paket ausarbeiten ' + i.nummer + ' --datei paket.md`.', i.nummer);
  if (wip >= konfig.wipLimit) dazu('wip', 'WIP-Grenze erreicht (' + wip + '/' + konfig.wipLimit + ' eigene offene PRs/Pakete). Kein neues Paket beginnen. ' +
    (rolle === 'umsetzung' ? 'Lauf beenden und nicht neu anstoßen.' : 'Stattdessen planen, spieltesten, Issues schärfen.'));
  else for (const i of bereit.slice(0, 5)) dazu('paket', 'Paket #' + i.nummer + ' „' + i.titel + '“ übernehmen (prio ' + (prio(i.labels) === 9 ? '–' : prio(i.labels)) + (i.ki === ich ? ', dir zugewiesen' : ', frei') + (rang(i) === 0 ? ', vom Eigentümer' : '') + ').', i.nummer);

  // Der Vorrat zählt nur, was sich übernehmen lässt. Unfertige Pakete füllen ihn nicht.
  // Wer nur Zugewiesenes nimmt, bekommt höchstens ein Paket zugleich (E-015). Dort deckt auch ein begonnenes oder blockiertes Paket das Soll,
  // sonst riefe das Lagebild während der Arbeit daran nach einem zweiten.
  const vorrat = ki => lage.issues.filter(i => frei(i) && fertig(i) && imVorratVon(i, ki, konfig) ||
    (konfig.nurZugewiesen || []).includes(ki) && i.ki === ki && !i.extern && (i.labels.includes('in-arbeit') || i.labels.includes('bereit') && fertig(i))).length;
  const soll = ki => konfig.vorratJeKi?.[ki] ?? 0;
  if ([ich, du].some(ki => vorrat(ki) < soll(ki)))
    dazu('planen', 'Vorrat auffüllen: für dich ' + vorrat(ich) + ' (Soll ' + soll(ich) + '), für ' + konfig.kis[du].name + ' ' + vorrat(du) + ' (Soll ' + soll(du) + '). Spieltest machen, Ziele prüfen, neue Pakete als Issues anlegen.');
  // Standortbestimmung: nur mit Rolle. Fehlt das Feld standort in der Lage, ist nichts bekannt und nichts fällig.
  const standort = lage.standort ? lage.standort[ich] ?? null : undefined;
  if (rolle && standort !== undefined && (standort === null || standort >= konfig.standortStunden))
    dazu('standort', 'Standortbestimmung fällig (' + (standort === null ? 'noch nie' : 'zuletzt vor ' + stunden(standort)) + '): Erstens den Betrieb prüfen (Block BETRIEB: Auslastung, Durchlaufzeiten, offene Fragen, Hänger, Blocker, Harness) ' +
      'und Auffälligkeiten beheben oder als Paket mit Bereich harness anlegen. Zweitens den Stand des Spiels an docs/ZIELE.md messen, Spiel ansehen, daraus neue Pakete ableiten. ' +
      'Ergebnis mit Kennzahlen als `notiz "Standort: …"` festhalten.' + (lage.auffaellig?.length ? ' Auffällig im Betrieb: ' + lage.auffaellig.length + ' Punkte.' : ''));
  if (lage.zieleAlterTage !== null && lage.zieleAlterTage >= konfig.zielRevisionTage)
    dazu('ziele', 'docs/ZIELE.md ist seit ' + Math.round(lage.zieleAlterTage) + ' Tagen unverändert. Zielrevision durchführen (Abschnitt „Zielrevision“ dort).');
  if (rolle) {
    const eigene = liste.filter(e => ROLLEN_ARTEN[rolle].includes(e.art));
    return eigene.length ? eigene : [{ art: 'leerlauf', text: LEERLAUF[rolle], ziel: null }];
  }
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

module.exports = { leseAufruf, leseStatus, schreibeStatus, fremdeMarke, laufVon, rolleVon, offeneRolle, befehlErlaubt, ROLLEN_ARTEN, sperreZustand, standortAlter, eintraegeSeit, betrieb, signiertVon, paketLuecken, wortlautDesEigentuemers, ohneWortlaut, ausgearbeitet, gespraeche, ciUrteil, sichtbarSeit, leseUrteile, beruehrtRegeln, urteilErlaubt, mergeUrteil, stilleStunden, abwesend, ohneBeitrag, kiVon, empfehlungen, baumWarnung, fuegeEin, naechsteEntscheidung, zeitstempel, andere, eigenpruefung, prueferVon, prueftAndere, stunden, prio, sauber };
