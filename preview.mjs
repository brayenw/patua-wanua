import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './database.mjs';
import { createContentStore } from './admin-api.mjs';
import { renderContent } from './konten.mjs';
import { hosted, hostingOrigin, allowedRequest } from './hosting.mjs';

const publicDir = fileURLToPath(new URL('./dist', import.meta.url));
const origin = hosted ? hostingOrigin() : null;
const store = await openStore(!hosted && process.env.REGISTRATION_TEST === '1');
const geoPath = '/data/sulawesi-utara.geojson';
const boundaries = JSON.parse(await store.bytes(geoPath,0,await store.size(geoPath)));
// Existing databases can contain the older boundary file from the first installation.
boundaries.features = boundaries.features.filter(f => f.properties.label !== 'Kabupaten Kepulauan Siau Tagulandang Biaro');
const geo = Buffer.from(JSON.stringify(boundaries));
const regions = new Set(boundaries.features.map(f => f.properties.label));
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.geojson': 'application/geo+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
const content = createContentStore(store, regions, origin);
mime['.svg'] = 'image/svg+xml';

function normalizeWhatsApp(value) {
  if (typeof value !== 'string' || value.length > 32) return null;
  let phone = value.trim().replace(/[ ()-]/g, '');
  if (phone.startsWith('08')) phone = '+62' + phone.slice(1);
  else if (phone.startsWith('628')) phone = '+' + phone;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

// VS Code Live Server serves the static pages from dist on port 5500.
function fromLiveServer(req) {
  return !hosted && ['http://127.0.0.1:5500', 'http://localhost:5500'].includes(req.headers.origin)
    && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '');
}

async function register(req, res) {
  const previewOrigin = fromLiveServer(req);
  if (previewOrigin) {
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
    if (req.method === 'OPTIONS') {
      return res.writeHead(204, {
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type'
      }).end();
    }
  }
  if (req.method !== 'POST') return res.writeHead(405).end();
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return res.writeHead(415).end();
  if (!previewOrigin && !allowedRequest(req,origin)) return res.writeHead(403).end();
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 4096) return res.writeHead(413).end();
    chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString()); }
  catch { return res.writeHead(400).end(); }
  const { requestId, program, wilayah } = data ?? {};
  const nama = typeof data?.nama === 'string' ? data.nama.trim() : '';
  const email = typeof data?.email === 'string' ? data.email.trim() : '';
  if (!/^[a-f0-9-]{36}$/i.test(requestId) || !['PATUA','WANUA'].includes(program) || !regions.has(wilayah) ||
      !nama || nama.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.writeHead(400).end();
  const whatsapp = normalizeWhatsApp(data.whatsapp);
  if (!whatsapp) return res.writeHead(422).end();
  const receipt = await store.register(requestId, program + '-2027-' + randomBytes(8).toString('hex').toUpperCase(), program, nama, email, wilayah, whatsapp);
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(receipt));
}

const server = http.createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','same-origin');
    if (path === '/healthz' && ['GET','HEAD'].includes(req.method)) {
      try { await store.ready(); return res.writeHead(200, {'Cache-Control':'no-store'}).end('OK'); }
      catch { return res.writeHead(503, {'Cache-Control':'no-store'}).end(); }
    }
    if (path === '/api/admin' || path.startsWith('/api/admin/')) return await content.admin(req, res, path);
    if (path === '/api/pendaftaran-2027') return await register(req, res);
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    if (path === '/admin' || path === '/admin/') return res.writeHead(302, { Location: '/admin.html' }).end();
    if (['/admin.html','/login-admin.html','/akun-admin.html','/lupa-sandi.html'].includes(path)) {
      res.setHeader('Cache-Control', 'no-store');
      const authenticated = await content.signedIn(req);
      const restricted = path === '/admin.html' || path === '/akun-admin.html';
      if (restricted && !authenticated) return res.writeHead(302, { Location:'/login-admin.html' }).end();
      if (path === '/login-admin.html' && authenticated) return res.writeHead(302, { Location:'/admin.html' }).end();
      const template = hosted && path === '/lupa-sandi.html' ? '/pemulihan-hosting.html' : path;
      const page = await readFile(new URL('./src' + template, import.meta.url));
      return res.writeHead(200, { 'Content-Type': mime['.html'] }).end(req.method === 'HEAD' ? undefined : page);
    }
    const file = resolve(publicDir, path.slice(1) || 'index.html');
    const type = mime[extname(file)];
    if (!type || !file.startsWith(publicDir + sep)) return res.writeHead(404).end();
    if (file === resolve(publicDir, 'index.html')) {
      const html = renderContent(await readFile(file, 'utf8'), {
        informasi: (await content.read('informasi')).data, profil: (await content.read('profil')).data
      });
      return res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(req.method === 'HEAD' ? undefined : html);
    }
    const dataset = /^\/data\/(patua|wanua)\.json$/.exec(path);
    if (dataset) {
      const data = (await content.read('peta')).data[dataset[1]];
      // The map on Live Server reads the counts saved from the dashboard.
      if (fromLiveServer(req)) res.setHeader('Access-Control-Allow-Origin', req.headers.origin).setHeader('Vary', 'Origin');
      return res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' })
        .end(req.method === 'HEAD' ? undefined : JSON.stringify(data));
    }
    if (path.startsWith('/video/') || path.startsWith('/gambar/') || path.startsWith('/media-informasi/') || path.startsWith('/media-profil/') || path === geoPath) {
      const size = path === geoPath ? geo.length : await store.size(path);
      if (size === undefined) return res.writeHead(404).end();
      const range = req.headers.range;
      let start = 0;
      let end = size - 1;
      const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes' };
      if (range) {
        const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!parts || !(parts[1] || parts[2])) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
        start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
        if (parts[1] && parts[2]) end = Math.min(end, Number(parts[2]));
        if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
        headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
      }
      headers['Content-Length'] = end - start + 1;
      res.writeHead(range ? 206 : 200, headers);
      if (req.method === 'HEAD') return res.end();
      if (path === geoPath) return res.end(geo.subarray(start, end + 1));
      async function* chunks() {
        for (let offset=start; offset<=end; offset+=512*1024) {
          yield await store.bytes(path,offset,Math.min(512*1024,end-offset+1));
        }
      }
      const stream = Readable.from(chunks());
      res.on('close', () => stream.destroy());
      stream.on('error', err => res.destroy(err)).pipe(res);
      return;
    }
    const contents = await readFile(file);
    res.writeHead(200, { 'Content-Type': type }).end(req.method === 'HEAD' ? undefined : contents);
  } catch (err) {
    if (res.headersSent) return res.destroy();
    if (err.code !== 'ENOENT') console.error('Permintaan gagal:',err.code || err.name);
    res.writeHead(err.code === 'ENOENT' ? 404 : 500).end();
  }
});
// Keep local bookmarks usable. A second preview can use another port.
server.once('error', error => {
  if (hosted || error.code !== 'EADDRINUSE' || process.env.PORT !== undefined) throw error;
  server.listen(0, '127.0.0.1');
});
server.on('listening', () => console.log(origin || 'http://127.0.0.1:' + server.address().port + '/'));
server.listen(Number(process.env.PORT ?? (hosted ? 8080 : 52104)), hosted ? '0.0.0.0' : '127.0.0.1');
