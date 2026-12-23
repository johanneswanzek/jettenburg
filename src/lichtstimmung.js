'use strict';
// Lichtstimmungen als reine Daten, ohne DOM und three.js (auch im Unit-Test geladen). Wichtige Namen: STIMMUNGEN, LUFTWERTE, stimmungAus, stimmungGenannt.
// Lichtstimmungen als reine Daten. Kein DOM, kein three.js: tests/unit/lichtstimmung.test.js lädt dieselbe Datei wie der Browser.
// Farben sind Zahlen (0xrrggbb), Versätze sind [x, y, z] der Sonne relativ zum Spieler.
// Jede Stimmung hat dieselben Felder. Eine neue Stimmung ergänzt einen Eintrag in STIMMUNGEN, mehr nicht.
//   belichtung                 Belichtung der Tonwertabbildung
//   nebelFarbe, nebelDichte    Nebel (FogExp2). Im Bild wirkt nur die Dichte, die Farbe kommt aus luft.js
//   sonneFarbe, sonneStaerke   Sonnenlicht, sonneVersatz legt Richtung und damit die Länge der Schatten fest
//   himmelOben, himmelUnten    Himmelslicht (Hemisphärenlicht): Farbe von oben und vom Boden zurück
//   himmelStaerke              Stärke des Himmelslichts
//   aufhellerFarbe, ...Staerke schwaches Gegenlicht aus der Schattenseite
//   himmelToenung              Farbfaktor der Himmelskugel (die Textur bleibt, sie wird nur getönt)
//   spiegelToenung             Farbfaktor der Himmelsspiegelung in Wasser und Fensterglas
//   rauchFarbe                 Farbe des Rauchs über den Dächern
//   schattenWeite              halbe Kantenlänge der Schattenkamera der Sonne
const STIMMUNGEN = {
  // Standard: später Nachmittag. Sonne und Himmel sind auf die Tonwertkurve aus luft.js und das Himmelslicht (scene.environment) abgestimmt.
  nachmittag: {
    belichtung: 1.62,
    nebelFarbe: 0xe9dfc6, nebelDichte: .0071,
    sonneFarbe: 0xffe6bd, sonneStaerke: 5.8, sonneVersatz: [39, 43, -34],
    himmelOben: 0xd3e0ff, himmelUnten: 0xe8c39a, himmelStaerke: .62,
    aufhellerFarbe: 0xffefd2, aufhellerStaerke: .16,
    himmelToenung: 0xfff7ea, spiegelToenung: 0xffffff,
    rauchFarbe: 0xdbd6c6,
    schattenWeite: 38
  },
  // Früher Abend: tiefe, warme Sonne, lange Schatten, kühlerer und dunklerer Himmel, etwas dichterer rötlicher Nebel.
  abend: {
    belichtung: 1.46,
    nebelFarbe: 0xe6c9a8, nebelDichte: .0082,
    sonneFarbe: 0xffaa62, sonneStaerke: 6.6, sonneVersatz: [52, 17, -20],
    himmelOben: 0xb9c6ee, himmelUnten: 0xd9b59c, himmelStaerke: .55,
    aufhellerFarbe: 0xffd7b0, aufhellerStaerke: .2,
    himmelToenung: 0xf0d6c2, spiegelToenung: 0xe8c4a8,
    rauchFarbe: 0xa8958a,
    schattenWeite: 60
  }
};
const STANDARD_STIMMUNG = 'nachmittag';

// Luft und Himmel je Stimmung. luft.js, strahlen.js und die Himmelskugel in welt.js stellen sich mit setzeStimmung() darauf ein.
//   kuehl, warm        Farbe des Dunstes von der Sonne weg und zur Sonne hin (linear, r g b)
//   glut, glutStaerke  Schein rund um die Sonne
//   dunst              Dichte des Dunstes gegenüber nebelDichte
//   strahlen           Deckkraft der Lichtstrahlen unter den Baumkronen
//   himmelBild         Textur der Himmelskugel. himmelDrehung und himmelNeigung (Anteil der Bildhöhe) bringen die Sonne
//                      des Bildes an die Stelle von sonneVersatz, himmelHoehe streckt die Kugel,
//                      himmelKontrast (Exponent) und himmelHelle (Faktor) stufen das Bild ab
const LUFTWERTE = {
  nachmittag: {
    kuehl: [.40, .52, .68], warm: [1.0, .84, .62], glut: [1.0, .82, .55], glutStaerke: .22,
    dunst: .72, strahlen: .5,
    himmelBild: 'himmel', himmelDrehung: 4.497, himmelNeigung: 0, himmelHoehe: 1.02, himmelKontrast: 1.12, himmelHelle: 1.22
  },
  abend: {
    kuehl: [.40, .43, .60], warm: [1.22, .70, .36], glut: [1.5, .78, .30], glutStaerke: .55,
    dunst: 1.05, strahlen: .62,
    himmelBild: 'himmel_abend', himmelDrehung: 4.200, himmelNeigung: -.05, himmelHoehe: 1.2, himmelKontrast: 1.05, himmelHelle: 1.5
  }
};

// Liest `licht=<name>` aus dem Abfrageteil einer Adresse (etwa `location.search`).
// Unbekanntes, Leeres und alles, was kein Name einer vorhandenen Stimmung ist, ergibt den Standard.
function stimmungAus(suche) { return stimmungGenannt(suche) || STANDARD_STIMMUNG; }
// Wie stimmungAus, ergibt aber null, wenn die Adresse keine vorhandene Stimmung nennt.
function stimmungGenannt(suche) {
  const wert = new URLSearchParams(typeof suche === 'string' ? suche : '').get('licht');
  return typeof wert === 'string' && Object.prototype.hasOwnProperty.call(STIMMUNGEN, wert) ? wert : null;
}

if (typeof module === 'object') module.exports = { STIMMUNGEN, LUFTWERTE, STANDARD_STIMMUNG, stimmungAus, stimmungGenannt };
