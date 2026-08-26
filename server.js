const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
};

// solo comprimimos texto: JPEG y MP4 ya vienen comprimidos
const COMPRESSIBLE = /^(text\/|application\/(javascript|json|xml|manifest))|image\/svg/;

const server = http.createServer(function (req, res) {
  const url = decodeURIComponent(req.url.split('?')[0]);

  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('ok');
  }

  const rel = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
  const file = path.join(PUBLIC, rel);

  // no escapar del directorio public
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(file, function (err, stat) {
    if (err || !stat.isFile()) return notFound(req, res);

    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const cache = url.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : (type.startsWith('text/html') ? 'public, max-age=300' : 'public, max-age=3600');

    // Range: necesario para que el <video controls> permita seek en Safari/iOS
    if (req.headers.range) return sendRange(req, res, file, stat, type, cache);

    fs.readFile(file, function (e, data) {
      if (e) return notFound(req, res);
      send(req, res, data, type, cache);
    });
  });
});

function notFound(req, res) {
  fs.readFile(path.join(PUBLIC, 'index.html'), function (err, home) {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(home);
  });
}

function sendRange(req, res, file, stat, type, cache) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (!m) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
    return res.end();
  }
  let start = m[1] === '' ? stat.size - Number(m[2]) : Number(m[1]);
  let end = m[1] === '' || m[2] === '' ? stat.size - 1 : Number(m[2]);
  start = Math.max(0, start);
  end = Math.min(end, stat.size - 1);
  if (start > end) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
    return res.end();
  }
  res.writeHead(206, {
    'Content-Type': type,
    'Content-Length': end - start + 1,
    'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cache,
  });
  fs.createReadStream(file, { start: start, end: end }).pipe(res);
}

function send(req, res, data, type, cache) {
  const headers = {
    'Content-Type': type,
    'Cache-Control': cache,
    'Accept-Ranges': 'bytes',
  };
  const accepts = req.headers['accept-encoding'] || '';
  if (COMPRESSIBLE.test(type) && /\bgzip\b/.test(accepts)) {
    zlib.gzip(data, function (err, gz) {
      if (err) {
        res.writeHead(200, headers);
        return res.end(data);
      }
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      res.end(gz);
    });
  } else {
    headers['Content-Length'] = data.length;
    res.writeHead(200, headers);
    res.end(data);
  }
}

server.listen(PORT, '0.0.0.0', function () {
  console.log('Trébol Studio escuchando en puerto ' + PORT);
});
