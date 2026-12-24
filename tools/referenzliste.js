'use strict';
// Prüft die Namen der Referenzansichten: tools/schnappschuss.js vor dem Browserstart, tests/static/referenz.test.js bei jedem Lauf.
// Jeder Name wird zum Dateinamen des Bildes. Zurück kommt eine Liste von Mängeln, leer heißt in Ordnung.
function namensMaengel(ansichten) {
  if (!Array.isArray(ansichten)) return ['Die Datei enthält keine Liste.'];
  const maengel = [], gesehen = new Set();
  ansichten.forEach((a, i) => {
    const name = a?.name;
    if (typeof name !== 'string' || !/^[a-z0-9-]+$/.test(name)) maengel.push('Eintrag ' + i + ': name ' + JSON.stringify(name) + ' ist kein Text aus a-z, 0-9 und Bindestrich');
    else if (gesehen.has(name)) maengel.push('Eintrag ' + i + ': name „' + name + '“ ist doppelt');
    else gesehen.add(name);
  });
  return maengel;
}
module.exports = { namensMaengel };
