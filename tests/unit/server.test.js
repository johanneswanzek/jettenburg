'use strict';
// Testserver: stop() endet auch, wenn ein Browser noch eine Verbindung offen hält.
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { starte } = require('../../tools/server.js');

test('stop() wartet nicht auf offene Verbindungen', { timeout: 5000 }, async t => {
  const web = await starte();
  const leitung = net.connect(Number(new URL(web.url).port), '127.0.0.1');
  // Ohne diese Zeile hielte die Leitung bei einem Fehlschlag den Testlauf offen.
  t.after(() => leitung.destroy());
  const zu = new Promise(fertig => leitung.on('close', fertig).on('error', () => {}));
  // Eine angefangene, nie beendete Anfrage zählt für server.close() als aktiv.
  await new Promise(fertig => leitung.write('GET / HTTP/1.1\r\nHost: test\r\n', fertig));
  await new Promise(fertig => setTimeout(fertig, 50));
  await web.stop();
  await zu;
  assert.equal(web.server.listening, false);
});
