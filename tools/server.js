'use strict';
// Kleiner statischer Server ohne Abhängigkeiten. Dient `npm start`, den Browser-Tests und dem Schnappschuss-Werkzeug.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const WURZEL = path.resolve(__dirname, '..');
const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml'
};

function starte(port = 0, wurzel = WURZEL) {
  const server = http.createServer((req, res) => {
    let pfad;
    try { pfad = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400).end(); return; }
    if (pfad.endsWith('/')) pfad += 'index.html';
    const datei = path.join(wurzel, pfad);
    if (!datei.startsWith(wurzel + path.sep) || !fs.existsSync(datei) || !fs.statSync(datei).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('404');
      return;
    }
    res.writeHead(200, { 'content-type': TYPEN[path.extname(datei)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(datei).pipe(res);
  });
  return new Promise(fertig => server.listen(port, '127.0.0.1', () => fertig({
    server,
    url: 'http://127.0.0.1:' + server.address().port + '/',
    // Bricht offene Verbindungen ab: Ein Browser, der noch lädt, hält das Beenden sonst auf.
    stop: () => new Promise(zu => { server.close(zu); server.closeAllConnections(); })
  })));
}

module.exports = { starte, WURZEL };

if (require.main === module) {
  starte(Number(process.env.PORT) || 8080).then(({ url }) => console.log('Jettenburg läuft auf ' + url + '  (Strg+C beendet)'));
}
