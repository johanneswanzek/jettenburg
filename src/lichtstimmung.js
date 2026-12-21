'use strict';
// Lichtstimmungen als reine Daten. Kein DOM, kein three.js: tests/unit/lichtstimmung.test.js lädt dieselbe Datei wie der Browser.
// Farben sind Zahlen (0xrrggbb), Versätze sind [x, y, z] der Sonne relativ zum Spieler.
// Jede Stimmung hat dieselben Felder. Eine neue Stimmung ergänzt einen Eintrag in STIMMUNGEN, mehr nicht.
//   belichtung                 Belichtung der Tonwertabbildung
//   nebelFarbe, nebelDichte    Nebel (FogExp2)
//   sonneFarbe, sonneStaerke   Sonnenlicht, sonneVersatz legt Richtung und damit die Länge der Schatten fest
//   himmelOben, himmelUnten    Himmelslicht (Hemisphärenlicht): Farbe von oben und vom Boden zurück
//   himmelStaerke              Stärke des Himmelslichts
//   aufhellerFarbe, ...Staerke schwaches Gegenlicht aus der Schattenseite
//   himmelToenung              Farbfaktor der Himmelskugel (die Textur bleibt, sie wird nur getönt)
//   spiegelToenung             Farbfaktor der Himmelsspiegelung in Wasser und Fensterglas
//   rauchFarbe                 Farbe des Rauchs über den Dächern
//   schattenWeite              halbe Kantenlänge der Schattenkamera der Sonne
const STIMMUNGEN = {
  // Standard: später Nachmittag. Diese Werte sind die Zahlen, die früher fest in welt.js und spiel.js standen.
  nachmittag: {
    belichtung: 1.02,
    nebelFarbe: 0xe9dfc6, nebelDichte: .0071,
    sonneFarbe: 0xffdfa1, sonneStaerke: 3.85, sonneVersatz: [39, 43, -34],
    himmelOben: 0xd3e0ff, himmelUnten: 0xe3c7b2, himmelStaerke: 1.42,
    aufhellerFarbe: 0xffefd2, aufhellerStaerke: .83,
    himmelToenung: 0xfff7ea, spiegelToenung: 0xffffff,
    rauchFarbe: 0xdbd6c6,
    schattenWeite: 38
  },
  // Früher Abend: tiefe, warme Sonne, lange Schatten, kühlerer und dunklerer Himmel, etwas dichterer rötlicher Nebel.
  abend: {
    belichtung: 1.0,
    nebelFarbe: 0xe6c9a8, nebelDichte: .0082,
    sonneFarbe: 0xffb877, sonneStaerke: 3.1, sonneVersatz: [52, 17, -20],
    himmelOben: 0xb9c6ee, himmelUnten: 0xd9b59c, himmelStaerke: 1.25,
    aufhellerFarbe: 0xffd7b0, aufhellerStaerke: .83,
    himmelToenung: 0xf0d6c2, spiegelToenung: 0xe8c4a8,
    rauchFarbe: 0xd2c0ac,
    schattenWeite: 60
  }
};
const STANDARD_STIMMUNG = 'nachmittag';

// Liest `licht=<name>` aus dem Abfrageteil einer Adresse (etwa `location.search`).
// Unbekanntes, Leeres und alles, was kein Name einer vorhandenen Stimmung ist, ergibt den Standard.
function stimmungAus(suche) {
  const wert = new URLSearchParams(typeof suche === 'string' ? suche : '').get('licht');
  return typeof wert === 'string' && Object.prototype.hasOwnProperty.call(STIMMUNGEN, wert) ? wert : STANDARD_STIMMUNG;
}

if (typeof module === 'object') module.exports = { STIMMUNGEN, STANDARD_STIMMUNG, stimmungAus };
