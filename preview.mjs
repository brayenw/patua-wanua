import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './database.mjs';
import { createContentStore, mediaExtension } from './admin-api.mjs';
import { maxImageBytes, maxThumbBytes } from './dist/js/foto-berita.js';
import { programForms, maxPdfBytes, maxProgramUploadBytes } from './dist/js/formulir-program.js';
import { renderContent } from './konten.mjs';
import { hosted, hostingOrigin, allowedRequest } from './hosting.mjs';
import { addVersions, etagOf, matchesEtag, readStatic, sendBody } from './berkas-statis.mjs';

const publicDir = fileURLToPath(new URL('./dist', import.meta.url));
const origin = hosted ? hostingOrigin() : null;
const store = await openStore(!hosted && process.env.REGISTRATION_TEST === '1');
const geoPath = '/data/sulawesi-utara.geojson';
// Region boundaries ship with the code. A database copy from an older install
// is not updated by a deploy, so it would show an outdated set of regions.
const geo = await readFile(new URL('./dist' + geoPath, import.meta.url));
const regions = new Set(JSON.parse(geo).features.map(f => f.properties.label));
const geoEtag = etagOf(geo);
const geoCompressed = new Map();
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

// Each public registration can store a photo, so limit how often one address sends.
const registrationWindow = 10 * 60_000;
const registrationLimit = 20;
const recentRegistrations = new Map();
setInterval(() => {
  for (const [address, entry] of recentRegistrations) if (entry.resetAt <= Date.now()) recentRegistrations.delete(address);
}, registrationWindow).unref();
function tooManyRegistrations(req) {
  if (!hosted) return false;
  // The hosting proxy adds the visitor address as the last forwarded entry.
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(part => part.trim()).filter(Boolean);
  const address = forwarded.at(-1) || req.socket.remoteAddress;
  let entry = recentRegistrations.get(address);
  if (!entry || entry.resetAt <= Date.now()) recentRegistrations.set(address, entry = { count: 0, resetAt: Date.now() + registrationWindow });
  return ++entry.count > registrationLimit;
}

async function readPhoto(file, maxBytes) {
  if (!(file instanceof File) || !file.size) return { error: 400 };
  if (file.size > maxBytes) return { error: 413 };
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = mediaExtension(bytes);
  if (ext !== 'jpg' && ext !== 'png') return { error: 415 };
  return { path: '/foto-pendaftar/' + createHash('sha256').update(bytes).digest('hex') + '.' + ext, bytes };
}

// A program document: a JPG or PNG photo, or a PDF where the question allows it.
async function readDocument(file, allowPdf) {
  if (!(file instanceof File) || !file.size) return { error: 400 };
  if (file.size > (allowPdf ? maxPdfBytes : maxImageBytes)) return { error: 413 };
  const bytes = Buffer.from(await file.arrayBuffer());
  const pdf = allowPdf && bytes.subarray(0, 5).toString('latin1') === '%PDF-';
  const ext = pdf ? 'pdf' : mediaExtension(bytes);
  if (ext !== 'jpg' && ext !== 'png' && ext !== 'pdf') return { error: 415 };
  if (!pdf && bytes.length > maxImageBytes) return { error: 413 };
  return { path: '/berkas-pendaftar/' + createHash('sha256').update(bytes).digest('hex') + '.' + ext, bytes };
}

const validDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !isNaN(date) && date.toISOString().startsWith(value) && value >= '1900-01-01' && date <= new Date();
};
const validUrl = value => { try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; } };

// Reads the program answers and documents. Returns {detail, files}, or {error, field} for the first wrong answer.
async function readProgram(form, spec) {
  // Browsers send line breaks as CR LF; they are stored as one character, as counted in the form.
  const text = name => { const value = form.get(name); return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : ''; };
  const asked = question => !question.onlyIf || text(question.onlyIf[0]) === question.onlyIf[1];
  const detail = {};
  for (const field of spec.fields) {
    if (!asked(field)) continue;
    if (field.multi) {
      // Several answers may be ticked; an extra answer can be typed when the question allows it.
      const picked = [...new Set(form.getAll(field.name))];
      if (!picked.every(value => field.multi.includes(value))) return { error: 400, field: field.name };
      const other = field.other ? text(field.name + '_lain') : '';
      if (other.length > 120) return { error: 400, field: field.name };
      if (other) picked.push(other);
      if (!picked.length) return { error: 400, field: field.name };
      detail[field.name] = picked;
      continue;
    }
    const value = text(field.name);
    if (!value) {
      if (field.optional) continue;
      return { error: 400, field: field.name };
    }
    const valid = field.options ? field.options.includes(value)
      : field.choices ? field.choices.includes(value)
      : field.type === 'date' ? validDate(value)
      : value.length <= field.max && (field.type !== 'url' || validUrl(value));
    if (!valid) return { error: 400, field: field.name };
    detail[field.name] = value;
  }
  if (text('setuju') !== 'ya') return { error: 400, field: 'setuju' };
  const files = [];
  detail.berkas = {};
  for (const document of spec.files) {
    if (!asked(document)) continue;
    const file = form.get(document.name);
    if (document.optional && !(file instanceof File && file.size)) continue;
    const saved = await readDocument(file, document.pdf);
    if (saved.error) return { error: saved.error, field: document.name };
    files.push(saved);
    detail.berkas[document.name] = saved.path;
  }
  return { detail, files };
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
  const type = req.headers['content-type'] || '';
  if (type.split(';')[0] !== 'multipart/form-data') return res.writeHead(415).end();
  if (!previewOrigin && !allowedRequest(req,origin)) return res.writeHead(403).end();
  const limit = maxImageBytes + maxThumbBytes + maxProgramUploadBytes + 65_536;
  if (Number(req.headers['content-length']) > limit) return res.writeHead(413).end();
  const started = Date.now();
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit) return res.writeHead(413).end();
    chunks.push(chunk);
  }
  let form;
  try { form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': type } }).formData(); }
  catch { return res.writeHead(400).end(); }
  const text = name => { const value = form.get(name); return typeof value === 'string' ? value : ''; };
  const requestId = text('requestId'), program = text('program'), wilayah = text('wilayah');
  const nama = text('nama').trim();
  const email = text('email').trim();
  if (!/^[a-f0-9-]{36}$/i.test(requestId) || !['PATUA','WANUA'].includes(program) || !regions.has(wilayah) ||
      !nama || nama.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.writeHead(400).end();
  const whatsapp = normalizeWhatsApp(text('whatsapp'));
  if (!whatsapp) return res.writeHead(422).end();
  const photo = await readPhoto(form.get('foto'), maxImageBytes);
  if (photo.error) return res.writeHead(photo.error).end();
  // The small copy is optional: an older browser may not be able to make one.
  const thumbnail = form.has('foto_kecil') ? await readPhoto(form.get('foto_kecil'), maxThumbBytes) : null;
  if (thumbnail?.error) return res.writeHead(thumbnail.error).end();
  // Each program asks more about the applicant. The answer names the field that needs fixing.
  const answers = await readProgram(form, programForms[program]);
  if (answers.error) {
    return res.writeHead(answers.error, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ isian: answers.field }));
  }
  if (tooManyRegistrations(req)) return res.writeHead(429, { 'Retry-After': '600' }).end();
  const received = Date.now();
  const receipt = await store.register(requestId, program + '-2027-' + randomBytes(8).toString('hex').toUpperCase(), program, nama, email, wilayah, whatsapp, photo, thumbnail, answers.detail, answers.files);
  // Shown in the hosting log, to tell a slow upload from a slow database.
  const saved = Date.now();
  if (saved - started > 5000) {
    console.warn(`Pendaftaran lambat: unggahan ${received - started} ms, simpan database ${saved - received} ms, ukuran ${Math.round(bytes / 1024)} KB`);
  }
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
      const html = await addVersions(renderContent((await readStatic(file)).body.toString('utf8'), {
        informasi: (await content.read('informasi')).data, profil: (await content.read('profil')).data
      }), publicDir);
      // The page changes with the dashboard, so the browser checks it on every visit.
      return await sendBody(req, res, { type, body: html, etag: etagOf(html), cacheControl: 'no-cache' });
    }
    const dataset = /^\/data\/(patua|wanua)\.json$/.exec(path);
    if (dataset) {
      const data = JSON.stringify((await content.read('peta')).data[dataset[1]]);
      // The map on Live Server reads the counts saved from the dashboard.
      const headers = fromLiveServer(req) ? { 'Access-Control-Allow-Origin': req.headers.origin, Vary: 'Origin' } : {};
      return await sendBody(req, res, { type, body: data, etag: etagOf(data), cacheControl: 'no-cache', headers });
    }
    if (path === geoPath && !req.headers.range) {
      return await sendBody(req, res, { type, body: geo, etag: geoEtag, cacheControl: 'public, max-age=86400', compressed: geoCompressed });
    }
    if (path.startsWith('/video/') || path.startsWith('/gambar/') || path.startsWith('/media-informasi/') || path.startsWith('/media-profil/') || path === geoPath) {
      const size = path === geoPath ? geo.length : await store.size(path);
      if (size === undefined) return res.writeHead(404).end();
      // Uploaded media are named after their content and never change. The default images
      // and video are copied into the database once, so a day in the browser is safe.
      const uploaded = path.startsWith('/media-');
      const cacheControl = uploaded ? 'public, max-age=31536000, immutable' : 'public, max-age=86400';
      const etag = '"' + createHash('sha256').update(path + ':' + size).digest('base64url').slice(0, 22) + '"';
      if (matchesEtag(req, etag)) return res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl }).end();
      const range = req.headers.range;
      let start = 0;
      let end = size - 1;
      const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': cacheControl, ETag: etag };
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
    const entry = await readStatic(file);
    // A link with the current ?v= can be kept for a year: a changed file gets a new link.
    // Libraries in vendor do not change between deploys. Other files are checked each visit.
    const version = new URL(req.url, 'http://localhost').searchParams.get('v');
    const cacheControl = version && version === entry.etag.slice(1, 11) ? 'public, max-age=31536000, immutable'
      : path.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache';
    await sendBody(req, res, { type, body: entry.body, etag: entry.etag, cacheControl, compressed: entry.compressed });
  } catch (err) {
    if (res.headersSent) return res.destroy();
    // 57014 means a database query took too long, 55P03 that it waited too long for a lock.
    if (err.code !== 'ENOENT') console.error('Permintaan gagal:', req.method, new URL(req.url, 'http://localhost').pathname, err.code || err.name, err.message);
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
