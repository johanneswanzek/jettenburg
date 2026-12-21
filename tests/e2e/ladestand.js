'use strict';
const { EventEmitter } = require('node:events');

// Vor der Navigation anmelden. Weitere Audio-Bereichsanfragen können die Seite
// dauerhaft beschäftigt halten, obwohl jede benötigte Datei schon geladen ist.
function verfolgeDateien(page) {
  const erfolgreich = new WeakSet(), fertig = new Set(), ereignisse = new EventEmitter();
  page.on('response', antwort => {
    if ([200, 206].includes(antwort.status())) erfolgreich.add(antwort.request());
  });
  function melde(pfad) {
    fertig.add(pfad);
    ereignisse.emit('fertig', pfad);
  }
  page.on('requestfinished', anfrage => {
    if (!erfolgreich.has(anfrage) || anfrage.resourceType() === 'media') return;
    melde(decodeURIComponent(new URL(anfrage.url()).pathname.slice(1)));
  });
  const warte = (dateien, frist = 30000) => new Promise((resolve, reject) => {
    const offen = new Set(dateien.filter(pfad => !fertig.has(pfad)));
    if (!offen.size) return resolve();
    const timer = setTimeout(() => {
      ereignisse.off('fertig', pruefe);
      reject(new Error('Dateien fehlen: ' + [...offen].join(', ')));
    }, frist);
    function pruefe(pfad) {
      offen.delete(pfad);
      if (offen.size) return;
      clearTimeout(timer);
      ereignisse.off('fertig', pruefe);
      resolve();
    }
    ereignisse.on('fertig', pruefe);
  });
  return { warte, abspielbar: melde };
}
module.exports = { verfolgeDateien };
