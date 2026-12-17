'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const HOST = '127.0.0.1';
const PORT = 8765;
const FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/key-downloads.css', ['key-downloads.css', 'text/css; charset=utf-8']],
]);

http.createServer((request, response) => {
  const target = FILES.get(new URL(request.url, `http://${HOST}:${PORT}`).pathname);
  if (!target) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }
  try {
    const content = fs.readFileSync(path.join(ROOT, target[0]));
    response.writeHead(200, {
      'Content-Type': target[1],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    response.end(content);
  } catch {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Unable to read app asset');
  }
}).listen(PORT, HOST, () => {
  console.log(`Ruang Aman berjalan di http://${HOST}:${PORT}`);
  console.log('Server hanya menerima koneksi lokal dari komputer ini. Tekan Ctrl+C untuk berhenti.');
});
