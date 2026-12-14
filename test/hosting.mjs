import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import net from 'node:net';
import { promisify } from 'node:util';
import pg from 'pg';
import { credentials } from '../database.mjs';
import { passwordHash } from '../admin-api.mjs';

// Only create objects in a new schema. Exclude public from every app connection.
let url;
if (process.env.HOSTING_TEST_DATABASE_URL) {
  url = new URL(process.env.HOSTING_TEST_DATABASE_URL);
} else {
  const owner = credentials('owner');
  url = new URL('postgres://127.0.0.1:55432/patua_wanua');
  url.username = encodeURIComponent(owner.username);
  url.password = encodeURIComponent(owner.password);
}
const schema = 'uji_hosting_' + randomUUID().replaceAll('-', '');
const db = new pg.Client({connectionString:url.href});
await db.connect();
let created = false;
let server;
const run = promisify(execFile);
const origin = 'https://uji.example.org';
const password = randomUUID();
try {
  await db.query('CREATE SCHEMA ' + schema);
  created = true;
  url.searchParams.set('options', '-c search_path=' + schema);
  const scoped = new pg.Client({connectionString:url.href});
  await scoped.connect();
  try { assert.equal((await scoped.query('SELECT current_schema() AS name')).rows[0].name,schema); }
  finally { await scoped.end(); }
  const env = {...process.env, NODE_ENV:'production', DATABASE_URL:url.href, PUBLIC_ORIGIN:origin, ADMIN_PASSWORD:randomUUID().slice(0,8), ADMIN_USERNAME:'admin.uji'};
  const initialize = options => run(process.execPath, ['siapkan-hosting.mjs'], {env:options});
  await initialize(env);
  // Simulate an existing account created with the former, longer password policy.
  const account = await db.query('SELECT salt FROM ' + schema + '.admin_account WHERE singleton');
  await db.query('UPDATE ' + schema + '.admin_account SET hash=$1 WHERE singleton',[await passwordHash(password,account.rows[0].salt)]);
  const probe = net.createServer();
  probe.listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));

  async function start() {
    server = spawn(process.execPath,['preview.mjs'],{env:{...env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
    await Promise.race([once(server.stdout,'data'), once(server,'exit').then(() => {throw Error('Server uji berhenti.');})]);
  }
  async function stop() {
    const exited = once(server,'exit');
    server.kill();
    await exited;
    server = null;
  }
  function request(path, method='GET', body, extra={}) {
    return new Promise((resolve,reject) => {
      const headers = {Host:new URL(origin).host, Origin:origin, 'Content-Type':'application/json', ...extra};
      const req = http.request({hostname:'127.0.0.1',port,path,method,headers,timeout:12000}, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('error',reject);
        res.on('end', () => resolve({status:res.statusCode, headers:res.headers, body:Buffer.concat(chunks)}));
      });
      req.on('timeout', () => req.destroy(Error('Permintaan uji terlalu lama.')));
      req.on('error',reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  }
  await start();
  assert.equal((await request('/healthz')).status,200);
  assert.equal((await request('/admin.html')).headers.location,'/login-admin.html');
  assert.match((await request('/lupa-sandi.html')).body.toString(),/pemulihan-hosting.js/);
  assert.equal((await request('/js/pemulihan-hosting.js')).status,200);
  const credentials = {username:'admin.uji',password};
  const login = () => request('/api/admin/session','POST',credentials);
  assert.equal((await request('/api/admin/session','POST',credentials,{Origin:'https://lain.example.org'})).status,403);
  const session = await login();
  assert.equal(session.status,200);
  const cookie = session.headers['set-cookie'][0];
  for (const attribute of ['__Host-patua_admin=', 'Secure','HttpOnly','SameSite=Strict']) assert(cookie.includes(attribute));
  const auth = {Cookie:cookie.split(';')[0]};
  assert.equal((await request('/admin.html','GET',null,auth)).status,200);
  for (const endpoint of ['/','/login-admin.html','/lupa-sandi.html','/admin.html','/akun-admin.html']) {
    const page = await request(endpoint,'GET',null,endpoint === '/login-admin.html' ? {} : auth);
    assert.equal(page.status,200,endpoint);
    const assets = page.body.toString().matchAll(/(?:src|href|poster)="([^"]+)"/g);
    for (const [,value] of assets) {
      const link = new URL(value,origin);
      if (link.origin !== origin || !/\.(js|css|svg|png|jpg|mp4)$/.test(link.pathname)) continue;
      assert.equal((await request(link.pathname,'HEAD')).status,200,link.pathname);
    }
  }
  const state = JSON.parse((await request('/api/admin','GET',null,auth)).body);
  const record = {requestId:randomUUID(), program:'PATUA', nama:'Uji', email:'uji@example.org', whatsapp:'+6281234567890', wilayah:state.regions[0],
    jenis_kelamin:'Laki-laki', kelompok_tani:'Tani Uji', jabatan:'Anggota', komoditas_utama:'Jagung', alamat:'Desa Uji', lahir:'1980-01-01',
    luas_lahan:'2', produktivitas:'5.000 kg/ha', omzet:'Rp50.000.000', kepemilikan_lahan:'Sewa', binaan:'Tidak', komitmen:'YA', setuju:'ya'};
  const firstPhoto = Buffer.from('ffd8ffc00011080040005003012200021101031101ffd9','hex');
  async function register(fields = record, photo = firstPhoto) {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    form.set('foto', new Blob([photo], {type:'image/jpeg'}), 'produk.jpg');
    for (const name of ['ktp', 'pas_foto', 'legalitas_lahan', 'foto_lahan', 'sertifikat_kelompok_tani']) {
      form.set(name, new Blob([firstPhoto], {type:'image/jpeg'}), name + '.jpg');
    }
    const encoded = new Response(form);
    const body = Buffer.from(await encoded.arrayBuffer());
    return new Promise((resolve,reject) => {
      const headers = {Host:new URL(origin).host, Origin:origin, 'Content-Type':encoded.headers.get('content-type'), 'Content-Length':body.length};
      const req = http.request({hostname:'127.0.0.1',port,path:'/api/pendaftaran-2027',method:'POST',headers,timeout:12000}, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve({status:res.statusCode, body:Buffer.concat(chunks)}));
      });
      req.on('error',reject);
      req.end(body);
    });
  }
  const receipt = JSON.parse((await register()).body).nomor;
  assert.match(receipt,/^PATUA-2027-/);
  state.informasi.data[0].title = 'Berita uji hosting';
  assert.equal((await request('/api/admin/informasi','PUT',state.informasi,auth)).status,200);
  assert.equal((await request('/gambar/logo-patua.jpg','HEAD')).status,200);
  const video = await request('/video/rekap-2026.mp4','GET',null,{Range:'bytes=0-31'});
  assert.equal(video.status,206);
  assert.equal(video.body.length,32);
  await stop();
  // Repeat production startup with Dokploy's individual internal credentials.
  // Scope the new connections to the same disposable schema as the first run.
  if (!process.env.HOSTING_TEST_DATABASE_URL) {
    delete env.DATABASE_URL;
    Object.assign(env, {
      PGHOST:url.hostname, PGPORT:url.port, PGDATABASE:url.pathname.slice(1),
      PGUSER:decodeURIComponent(url.username), PGPASSWORD:decodeURIComponent(url.password),
      PGOPTIONS:'-c search_path=' + schema
    });
  }
  await initialize({...env,ADMIN_PASSWORD:''});
  await start();
  assert.match((await request('/')).body.toString(),/Berita uji hosting/);
  assert.equal(JSON.parse((await register()).body).nomor,receipt);
  assert.equal((await login()).status,200);
  const {stdout} = await run(process.execPath,['siapkan-hosting.mjs','pulihkan'],{env});
  const link = new URL(stdout.trim().split(/\r?\n/).at(-1));
  assert.equal(link.origin,origin);
  const reset = {code:link.hash.slice(1),newPassword:randomUUID().slice(0,8)};
  assert.equal((await request('/api/admin/recovery','POST',reset)).status,200);
  assert.equal((await request('/api/admin/recovery','POST',reset)).status,401);
  credentials.password = reset.newPassword;
  const relogin = await login();
  assert.equal(relogin.status,200);
  // Deleting a registration also removes its own photo from the media table.
  const photoCount = async () => Number((await db.query(`SELECT count(*) FROM ${schema}.media WHERE path LIKE '/foto-pendaftar/%'`)).rows[0].count);
  assert.equal(await photoCount(),1);
  const otherPhoto = Buffer.concat([firstPhoto.subarray(0,-2), Buffer.from('00ffd9','hex')]);
  const other = JSON.parse((await register({...record, requestId:randomUUID()}, otherPhoto)).body).nomor;
  assert.equal(await photoCount(),2);
  const adminAuth = {Cookie:relogin.headers['set-cookie'][0].split(';')[0]};
  assert.equal((await request('/api/admin/pendaftaran/' + other,'DELETE',null,adminAuth)).status,204);
  assert.equal(await photoCount(),1);
  assert.equal((await db.query(`SELECT count(*) FROM ${schema}.registrations`)).rows[0].count,'1');
  console.log('OK: startup produksi, health check, dashboard, media, pendaftaran, persistensi setelah restart, dan pemulihan akun.');
} finally {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server,'exit');
    server.kill();
    await exited;
  }
  try { if (created) await db.query('DROP SCHEMA ' + schema + ' CASCADE'); }
  finally { await db.end(); }
}
