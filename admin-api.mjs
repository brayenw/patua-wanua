import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { validContent } from './konten.mjs';
import { allowedRequest } from './hosting.mjs';
import { validNewPassword } from './dist/js/aturan-sandi.js';
import { maxMediaBytes, maxImageBytes, maxVideoBytes, mediaTypes, uploadedProfileImage } from './dist/js/foto-berita.js';
import { excelPendaftar } from './ekspor-pendaftar.mjs';
import { programForms } from './dist/js/formulir-program.js';

export function mediaExtension(bytes) {
  if (bytes.length > 12 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (bytes.length > 3 && bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (bytes.length >= 16 && bytes.toString('ascii',4,8) === 'ftyp' &&
      /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dash)$/.test(bytes.toString('ascii',8,12))) return 'mp4';
  return null;
}

const derive = promisify(scrypt);
export const passwordHash = (password, salt) => derive(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 });

export function createContentStore(store, regions, origin) {
  async function read(section) {
    const saved = await store.read(section);
    if (section === 'peta') {
      for (const counts of Object.values(saved.data)) {
        for (const region of Object.keys(counts)) if (!regions.has(region)) delete counts[region];
      }
    } else if (section === 'profil') {
      for (const profile of saved.data) if (!regions.has(profile.region)) profile.region = '';
    }
    return saved;
  }
  let attempts = 0;
  let resetAt = 0;
  let checking = false;
  const sessions = new Map();
  const lifetime = 8 * 60 * 60;
  const sweep = setInterval(() => {
    for (const [id, session] of sessions) if (session.expires <= Date.now()) sessions.delete(id);
  }, 600_000);
  sweep.unref();
  function sessionCookie(req) {
    const name = origin ? '__Host-patua_admin' : 'patua_admin_' + req.socket.localPort;
    const value = (req.headers.cookie || '').split(';').map(part => part.trim())
      .find(part => part.startsWith(name + '='))?.slice(name.length + 1);
    return { name, value };
  }
  async function signedIn(req) {
    const session = sessions.get(sessionCookie(req).value);
    if (!session || session.expires <= Date.now()) return false;
    const account = await store.adminAccount();
    return Boolean(account?.salt.equals(session.salt));
  }
  async function admin(req, res, path) {
    const send = (status, body) => res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
    if (!allowedRequest(req, origin)) return send(403, {});
    if (['/api/admin/session','/api/admin/account','/api/admin/recovery'].includes(path)) {
      const { name, value } = sessionCookie(req);
      const attributes = '; Path=/; HttpOnly; SameSite=Strict' + (origin ? '; Secure' : '');
      const change = path === '/api/admin/account';
      const recover = path === '/api/admin/recovery';
      if (change) {
        if (!await signedIn(req)) return send(401, {});
        if (req.method === 'GET') return send(200, {username:(await store.adminAccount()).username});
      }
      if (req.method === 'POST') {
        if (Date.now() >= resetAt) { attempts = 0; resetAt = Date.now() + 60_000; }
        if (checking || attempts >= 8) return send(429, {});
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, {});
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 2048) return send(413, {});
          chunks.push(chunk);
        }
        let credentials;
        try { credentials = JSON.parse(Buffer.concat(chunks).toString()); } catch { return send(400, {}); }
        if (change || recover) {
          if (!validNewPassword(credentials?.newPassword)) return send(422, {});
        }
        if (recover) {
          if (typeof credentials.code !== 'string' || !/^[A-Za-z0-9_-]{32}$/.test(credentials.code)) return send(400, {});
        } else if (typeof credentials?.username !== 'string' || typeof credentials.password !== 'string' ||
            credentials.password.length > 256 || credentials.username.length > 80) return send(401, {});
        if (change && !/^[a-zA-Z0-9._-]{3,80}$/.test(credentials.username)) return send(422, {});
        if (checking || attempts >= 8) return send(429, {});
        checking = true;
        attempts++;
        try {
          const digest = recover ? createHash('sha256').update(credentials.code).digest() : null;
          const account = recover ? await store.recoveryAccount(digest) : await store.adminAccount();
          if (!account) return send(401, {});
          if (!recover) {
            const hash = await passwordHash(credentials.password, account.salt);
            if (!timingSafeEqual(hash, account.hash) || (!change && credentials.username !== account.username)) return send(401, {});
          }
          if (change || recover) {
            const salt = randomBytes(32);
            const hash = await passwordHash(credentials.newPassword, salt);
            const saved = await store.replaceAccount(account.salt, change ? credentials.username : account.username, salt, hash, digest);
            if (!saved) return send(409, {});
            attempts = 0;
            sessions.clear();
            res.setHeader('Set-Cookie', name + '=; Max-Age=0' + attributes);
            return send(200, saved);
          }
          attempts = 0;
          const id = randomBytes(32).toString('base64url');
          sessions.delete(value);
          sessions.set(id, {expires:Date.now() + lifetime * 1000, salt:account.salt});
          res.setHeader('Set-Cookie', name + '=' + id + '; Max-Age=' + lifetime + attributes);
        } finally { checking = false; }
      } else if (req.method === 'DELETE' && !change && !recover) {
        sessions.delete(value);
        res.setHeader('Set-Cookie', name + '=; Max-Age=0' + attributes);
      } else return send(405, {});
      return send(200, {});
    }
    // A photo or document link opened from Excel goes through the login page when the session has ended.
    const photo = /^\/api\/admin\/pendaftaran\/foto\/((?:PATUA|WANUA)-2027-[0-9A-F]{16})$/.exec(path);
    const document = /^\/api\/admin\/pendaftaran\/berkas\/((?:PATUA|WANUA)-2027-[0-9A-F]{16})\/([a-z_]+)$/.exec(path);
    if (!await signedIn(req)) {
      if ((photo || document) && req.method === 'GET') return res.writeHead(302, { Location:'/login-admin.html', 'Cache-Control':'no-store' }).end();
      return send(401, {});
    }
    if (document) {
      if (req.method !== 'GET') return send(405, {});
      const spec = programForms[document[1].slice(0, 5)].files.find(file => file.name === document[2]);
      const saved = spec && await store.registrationFile(document[1], spec.name);
      if (!saved) return send(404, {});
      const ext = saved.path.slice(saved.path.lastIndexOf('.') + 1);
      return res.writeHead(200, {
        'Content-Type':ext === 'pdf' ? 'application/pdf' : mediaTypes[ext],
        'Content-Disposition':'inline; filename="' + spec.name + '-' + document[1] + '.' + ext + '"',
        'Cache-Control':'private, max-age=3600'
      }).end(saved.data);
    }
    if (photo) {
      if (req.method !== 'GET') return send(405, {});
      const small = new URL(req.url,'http://localhost').searchParams.get('ukuran') === 'kecil';
      const saved = await store.registrationPhoto(photo[1], small);
      if (!saved) return send(404, {});
      const ext = saved.path.endsWith('.png') ? 'png' : 'jpg';
      return res.writeHead(200, {
        'Content-Type':mediaTypes[ext],
        'Content-Disposition':'inline; filename="Foto-' + photo[1] + '.' + ext + '"',
        'Cache-Control':'private, max-age=3600'
      }).end(saved.data);
    }
    const single = /^\/api\/admin\/pendaftaran\/((?:PATUA|WANUA)-2027-[0-9A-F]{16})$/.exec(path);
    if (single) {
      if (req.method !== 'DELETE') return send(405, {});
      return await store.deleteRegistration(single[1]) ? res.writeHead(204, {'Cache-Control':'no-store'}).end() : send(404, {});
    }
    if (path === '/api/admin/pendaftaran/excel') {
      if (req.method !== 'GET') return send(405, {});
      // Document links in the file open the dashboard address the admin used to download it.
      const linkBase = origin || 'http://' + req.headers.host;
      const file = await excelPendaftar(await store.excelRegistrations(), (photo, length) => store.bytes(photo, 0, length), linkBase);
      res.writeHead(200, {
        'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':'attachment; filename="Pendaftar-PATUA-WANUA-2027.xlsx"',
        'Cache-Control':'private, no-store',
        'Content-Length':file.size
      });
      await file.write(res);
      return res.end();
    }
    if (path === '/api/admin/pendaftaran') {
      if (req.method !== 'GET') return send(405, {});
      const after = new URL(req.url,'http://localhost').searchParams.get('setelah');
      const page = await store.registrations(after);
      for (const record of page.pendaftar) if (!regions.has(record.wilayah)) record.wilayah = '';
      return send(200, page);
    }
    if (path === '/api/admin' && req.method === 'GET') {
      const informasi = await read('informasi');
      const profil = await read('profil');
      const peta = await read('peta');
      const oversized = Object.fromEntries((await store.oversizedMedia(maxImageBytes)).map(file => [file.path, file.size]));
      return send(200, { regions: [...regions].sort((a,b) => a.localeCompare(b, 'id')), informasi, profil, peta, oversized });
    }
    const section = path.slice('/api/admin/'.length);
    if (!['informasi', 'profil', 'peta'].includes(section)) return send(404, {});
    if (req.method !== 'PUT') return send(405, {});
    const type = req.headers['content-type'] || '';
    const multipart = section !== 'peta' && type.split(';')[0] === 'multipart/form-data';
    if (!multipart && type.split(';')[0] !== 'application/json') return send(415, {});
    const limit = 512_000 + (multipart ? maxMediaBytes : 0);
    if (Number(req.headers['content-length']) > limit) return send(413, {});
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > limit) return send(413, {});
      chunks.push(chunk);
    }
    let payload;
    let parts;
    try {
      const body = Buffer.concat(chunks);
      if (multipart) parts = await new Response(body,{headers:{'Content-Type':type}}).formData();
      const json = multipart ? parts.get('payload') : body.toString();
      if (typeof json !== 'string' || Buffer.byteLength(json) > 512_000) return send(400, {});
      payload = JSON.parse(json);
    } catch { return send(400, {}); }
    if (!Number.isSafeInteger(payload?.revision)) return send(422, {});
    const profile = section === 'profil';
    if (multipart && (!Array.isArray(payload.data) || payload.data.length > (profile ? 100 : 30))) return send(422, {});
    const uploads = new Map();
    let total = 0;
    for (const [key, file] of parts || []) {
      if (key === 'payload') continue;
      const match = (profile ? /^(logo|photo)-(0|[1-9]\d?)$/ : /^(file)-(0|[1-9]\d?)$/).exec(key);
      const item = match && payload.data[match[2]];
      if (!item || typeof item !== 'object' || Array.isArray(item) || !(file instanceof File) || parts.getAll(key).length !== 1) return send(422, {});
      total += file.size;
      if (total > maxMediaBytes) return send(413, {});
      const bytes = Buffer.from(await file.arrayBuffer());
      const ext = mediaExtension(bytes);
      if (!ext || mediaTypes[ext] !== file.type || (profile && ext === 'mp4')) return send(415, {});
      if (bytes.length > (ext === 'mp4' ? maxVideoBytes : maxImageBytes)) return send(413, {});
      const path = '/media-' + section + '/' + createHash('sha256').update(bytes).digest('hex') + '.' + ext;
      uploads.set(path, bytes);
      item[profile ? match[1] : 'media'] = path;
    }
    if (!validContent(section, payload.data, regions)) return send(422, {});
    if (section !== 'peta') {
      const paths = profile
        ? payload.data.flatMap(p => [p.photo, p.logo]).filter(path => uploadedProfileImage.test(path))
        : payload.data.map(card => card.media).filter(Boolean);
      for (const path of new Set(paths)) {
        if (!uploads.has(path) && await store.size(path) === undefined) return send(422, {});
      }
    }
    const saved = uploads.size
      ? await store.saveWithMedia(section, payload.revision, payload.data, uploads)
      : await store.update(section, payload.revision, payload.data);
    return saved ? send(200, saved) : send(409, {});
  }
  return { read, admin, signedIn };
}
