const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.resolve(__dirname, '../../docs/auftraege');
const personen = ['Agnes Beck', 'Jakob Binder', 'Konrad Sauter', 'Elsbeth Krämer',
  'Veit Zimmermann', 'Lene Weber'];
const titel = ['Kurzfassung', 'Personen', 'Orte', 'Stufen', 'Zeilen', 'Plaudern',
  'Lohn', 'Glaubwürdigkeit', 'Offen für den Einbau'];

function tabelle(abschnitt) {
  const reihen = abschnitt.trim().split(/\r?\n/).filter(s => s.includes('|'))
    .map(s => s.trim().replace(/^\||\|$/g, '').split('|').map(f => f.trim()));
  const [kopf, trenner, ...daten] = reihen;
  assert.ok(daten.length && trenner.every(f => /^:?-{3,}:?$/.test(f)), abschnitt);
  for (const felder of daten) assert.equal(felder.length, kopf.length, felder.join('|'));
  return daten.map(felder => Object.fromEntries(kopf.map((k, i) => [k, felder[i]])));
}

for (const datei of fs.readdirSync(dir).filter(name => name !== 'README.md')) {
  test(datei, () => {
    const teile = fs.readFileSync(path.join(dir, datei), 'utf8').split(/^## /m).slice(1);
    const abschnitte = teile.map(s => s.split(/\r?\n/, 1)[0]);
    assert.deepEqual(abschnitte, titel);
    const lesen = name => tabelle(teile[abschnitte.indexOf(name)]);
    const stufen = lesen('Stufen');
    assert.ok(stufen.length >= 2 && stufen.length <= 3);
    for (const s of stufen) assert.ok(s['Eintrag im Auftragsbuch'].length <= 48);
    for (const [name, min, max] of [['Zeilen', 8, 12], ['Plaudern', 2, 4]]) {
      const daten = lesen(name);
      assert.ok(daten.length >= min && daten.length <= max, name);
      for (const { Person, Text, Nummer } of daten) {
        assert.ok(personen.includes(Person), Nummer + ' ' + Person);
        assert.ok(Text && Text.length <= 88, Nummer + ' ' + Text);
      }
    }
  });
}
