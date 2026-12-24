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
    belichtung: 2.02,
    nebelFarbe: 0xe9dfc6, nebelDichte: .0071,
    sonneFarbe: 0xffe6bd, sonneStaerke: 8.4, sonneVersatz: [39, 43, -34],
    himmelOben: 0xb8ceff, himmelUnten: 0xe8c39a, himmelStaerke: .46,
    aufhellerFarbe: 0xffefd2, aufhellerStaerke: .16,
    himmelToenung: 0xe4efff, spiegelToenung: 0xffffff,
    rauchFarbe: 0xdbd6c6,
    schattenWeite: 38
  },
  // Früher Abend: tiefe, warme Sonne, lange Schatten, kühlerer und dunklerer Himmel, etwas dichterer rötlicher Nebel.
  abend: {
    belichtung: 1.55,
    nebelFarbe: 0xe6c9a8, nebelDichte: .0082,
    sonneFarbe: 0xffaa62, sonneStaerke: 6.6, sonneVersatz: [52, 17, -20],
    himmelOben: 0xb9c6ee, himmelUnten: 0xd9b59c, himmelStaerke: .55,
    aufhellerFarbe: 0xffd7b0, aufhellerStaerke: .2,
    himmelToenung: 0xf0d6c2, spiegelToenung: 0xe8c4a8,
    rauchFarbe: 0xa8958a,
    schattenWeite: 60
  },
  // Dunstiger Morgen: Die Sonne steht flach auf der anderen Seite des Dorfs, das Licht ist blass und weich.
  morgen: {
    belichtung: 1.9,
    nebelFarbe: 0xe4d8cc, nebelDichte: .0105,
    sonneFarbe: 0xffd9b0, sonneStaerke: 4.6, sonneVersatz: [-50, 20, -26],
    himmelOben: 0xc4d4f2, himmelUnten: 0xcdb9a0, himmelStaerke: .6,
    aufhellerFarbe: 0xffe8d0, aufhellerStaerke: .16,
    himmelToenung: 0xfff0e2, spiegelToenung: 0xf4e6da,
    rauchFarbe: 0xcfc8c0,
    schattenWeite: 56
  },
  // Mondnacht: Das Gestirn ist der Mond. Hell genug, dass Wege und Leute auch am Handy ohne Lampe zu erkennen sind.
  nacht: {
    belichtung: 2.4,
    nebelFarbe: 0x2a3348, nebelDichte: .0075,
    sonneFarbe: 0x9db8e8, sonneStaerke: 1.1, sonneVersatz: [-30, 26, 38],
    himmelOben: 0x5a70a8, himmelUnten: 0x2c3040, himmelStaerke: .62,
    aufhellerFarbe: 0x8fa6d8, aufhellerStaerke: .08,
    himmelToenung: 0xb8c8f0, spiegelToenung: 0x3a4560,
    rauchFarbe: 0x39404e,
    schattenWeite: 50
  }
};
const STANDARD_STIMMUNG = 'nachmittag';

// Luft und Himmel je Stimmung. luft.js, strahlen.js und die Himmelskugel in welt.js stellen sich mit setzeStimmung() darauf ein.
//   kuehl, warm        Farbe des Dunstes von der Sonne weg und zur Sonne hin (linear, r g b)
//   glut, glutStaerke  Schein rund um die Sonne
//   dunst              Dichte des Dunstes gegenüber nebelDichte
//   strahlen           Deckkraft der Lichtstrahlen unter den Baumkronen
//   umgebungHelle      Stärke der Umgebungskarte (scene.environmentIntensity)
//   nachtsicht         0 bis 1: So weit verlieren dunkle Flächen ihre Farbe, wie es das Auge im Mondlicht sieht
//   himmelBild         Textur der Himmelskugel. himmelDrehung und himmelNeigung (Anteil der Bildhöhe) bringen die Sonne
//                      des Bildes an die Stelle von sonneVersatz, himmelHoehe streckt die Kugel,
//                      himmelKontrast (Exponent) und himmelHelle (Faktor) stufen das Bild ab
const LUFTWERTE = {
  nachmittag: {
    kuehl: [.28, .46, .78], warm: [.76, .77, .75], glut: [1.0, .82, .55], glutStaerke: .22,
    dunst: .30, strahlen: .5, umgebungHelle: 1, nachtsicht: 0,
    himmelBild: 'himmel', himmelDrehung: 4.497, himmelNeigung: 0, himmelHoehe: 1.02, himmelKontrast: 1.46, himmelHelle: 1.46
  },
  abend: {
    kuehl: [.40, .43, .60], warm: [1.22, .70, .36], glut: [1.5, .78, .30], glutStaerke: .55,
    dunst: 1.05, strahlen: .62, umgebungHelle: 1, nachtsicht: 0,
    himmelBild: 'himmel_abend', himmelDrehung: 4.200, himmelNeigung: -.05, himmelHoehe: 1.2, himmelKontrast: 1.05, himmelHelle: 1.5
  },
  morgen: {
    kuehl: [.46, .54, .68], warm: [1.05, .80, .62], glut: [1.2, .82, .55], glutStaerke: .4,
    dunst: 1.15, strahlen: .22, umgebungHelle: 1, nachtsicht: 0,
    himmelBild: 'himmel_morgen', himmelDrehung: .149, himmelNeigung: -.06, himmelHoehe: 1.1, himmelKontrast: 1.05, himmelHelle: 1.25
  },
  nacht: {
    kuehl: [.035, .05, .095], warm: [.07, .09, .14], glut: [.25, .32, .5], glutStaerke: .2,
    dunst: .9, strahlen: .12, umgebungHelle: .22, nachtsicht: 1,
    himmelBild: 'himmel_nacht', himmelDrehung: 1.525, himmelNeigung: -.06, himmelHoehe: 1, himmelKontrast: 1.2, himmelHelle: .22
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

export {LUFTWERTE,STANDARD_STIMMUNG,STIMMUNGEN,stimmungAus,stimmungGenannt};
