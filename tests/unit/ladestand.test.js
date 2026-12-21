'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { verfolgeDateien } = require('../e2e/ladestand.js');

function anfrage(page, pfad, status = 200, typ = 'fetch') {
  const request = { url: () => 'http://127.0.0.1/' + pfad, resourceType: () => typ };
  page.emit('response', { request: () => request, status: () => status });
  return request;
}

test('Unspielbare Tonspur und fehlende Textur stehen zusammen im Fehler', async () => {
  const page = new EventEmitter(), { warte, abspielbar } = verfolgeDateien(page);
  page.emit('requestfinished', anfrage(page, 'Wiese.mp3', 206, 'media'));
  await assert.rejects(warte(['Wiese.mp3', 'wand.webp'], 5), /fehlen: Wiese\.mp3, wand\.webp$/);
  const geladen = warte(['Wiese.mp3', 'wand.webp'], 1000);
  abspielbar('Wiese.mp3');
  page.emit('requestfinished', anfrage(page, 'wand.webp'));
  await geladen;
});

test('Ladetest wartet auf den letzten Transfer, auch bei weiterlaufender Musik', async () => {
  const page = new EventEmitter();
  page.waitForLoadState = async () => { throw Error('networkidle bleibt aus'); };
  const { warte } = verfolgeDateien(page);
  page.emit('requestfinished', anfrage(page, 'holz.webp'));
  const stimme = anfrage(page, 'v1.mp3', 206);
  anfrage(page, 'musik.mp3', 206); // weiterer offener Stream
  let fertig = false;
  const geladen = warte(['holz.webp', 'v1.mp3']).then(() => { fertig = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fertig, false, 'Antwortkopf allein genügt nicht');
  page.emit('requestfinished', stimme);
  await geladen;
  assert.equal(fertig, true);
});

test('Ladetest nennt fehlende und fehlerhafte Dateien trotz anderer erfolgreicher Antworten', async () => {
  const page = new EventEmitter(), { warte } = verfolgeDateien(page);
  page.emit('requestfinished', anfrage(page, 'dach.webp', 404));
  page.emit('requestfailed', anfrage(page, 'wand.webp'));
  page.emit('requestfinished', anfrage(page, 'v1.mp3'));
  await assert.rejects(warte(['dach.webp', 'wand.webp', 'v1.mp3', 'v2.mp3'], 5),
    /fehlen: dach\.webp, wand\.webp, v2\.mp3$/);
});

test('Abgebrochene MP3-Abrufe gelten auch mit HTTP 206 nicht als fertiger Transfer', async () => {
  const page = new EventEmitter(), { warte } = verfolgeDateien(page);
  page.emit('requestfailed', anfrage(page, 'gut.mp3', 206));
  page.emit('requestfailed', anfrage(page, 'fehler.mp3', 500));
  await assert.rejects(warte(['gut.mp3', 'fehler.mp3'], 5), /fehlen: gut\.mp3, fehler\.mp3$/);
});
