import pg from 'pg';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { passwordHash } from './admin-api.mjs';
import { validNewPassword } from './dist/js/aturan-sandi.js';
import { defaults } from './konten.mjs';
import { hosted, databaseOptions } from './hosting.mjs';

export const publicDir = fileURLToPath(new URL('./dist/', import.meta.url));
const script = fileURLToPath(new URL('./postgres-lokal.ps1', import.meta.url));
export function localPostgres(...args) {
  // The database daemon can outlive its launcher. Only capture output for commands that return data.
  const stdio = args.includes('-Credential') ? 'pipe' : ['ignore', 'inherit', 'inherit'];
  return execFileSync('powershell.exe', ['-NoProfile','-ExecutionPolicy','Bypass','-File',script,...args], {windowsHide:true, encoding:'utf8', stdio});
}
export function credentials(name) {
  return JSON.parse(localPostgres('-Credential',name));
}
export function connection(account, database = 'patua_wanua') {
  return { host:'127.0.0.1', port:55432, database, user:account.username, password:account.password };
}

export async function issueRecoveryCode(db, code) {
  const digest = createHash('sha256').update(code).digest();
  const {rowCount} = await db.query(`UPDATE admin_account SET recovery_digest=$1,
    recovery_until=now()+interval '10 minutes' WHERE singleton`,[digest]);
  if (!rowCount) throw Error('Akun dashboard belum disiapkan.');
}

export async function replaceAdminAccount(db, oldSalt, username, salt, hash, digest = null) {
  const {rows} = await db.query(`UPDATE admin_account
    SET username=$2, salt=$3, hash=$4, recovery_digest=NULL, recovery_until=NULL
    WHERE singleton AND salt=$1 AND ($5::bytea IS NULL OR (recovery_digest=$5 AND recovery_until > now()))
    RETURNING username`, [oldSalt,username,salt,hash,digest]);
  return rows[0];
}

// Called from the local Windows utility after opening the Windows-protected database credential.
export async function resetFromWindows(db, password) {
  if (!validNewPassword(password)) {
    throw Error('Gunakan tepat 8 karakter untuk kata sandi baru.');
  }
  const {rows:[account]} = await db.query('SELECT username,salt FROM admin_account WHERE singleton');
  if (!account) throw Error('Akun pengelola belum tersedia.');
  const salt = randomBytes(32);
  const saved = await replaceAdminAccount(db,account.salt,account.username,salt,await passwordHash(password,salt));
  if (!saved) throw Error('Akun sudah berubah. Silakan coba lagi.');
  return saved.username;
}

export async function makeTables(db, temporary = false) {
  const table = temporary ? 'CREATE TEMP TABLE' : 'CREATE TABLE IF NOT EXISTS';
  await db.query(`
    ${table} site_content (section text PRIMARY KEY, revision integer NOT NULL, content jsonb NOT NULL);
    ${table} registrations (request_id text PRIMARY KEY, receipt text UNIQUE NOT NULL, program text NOT NULL,
      nama text NOT NULL, email text NOT NULL, wilayah text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
    ALTER TABLE registrations ADD COLUMN IF NOT EXISTS whatsapp text;
    ALTER TABLE registrations ADD COLUMN IF NOT EXISTS foto text;
    ALTER TABLE registrations ADD COLUMN IF NOT EXISTS foto_kecil text;
    ALTER TABLE registrations ADD COLUMN IF NOT EXISTS detail jsonb;
    ${table} media (path text PRIMARY KEY, data bytea NOT NULL);
    ALTER TABLE media ALTER COLUMN data SET STORAGE EXTERNAL;
    ${table} admin_account (singleton boolean PRIMARY KEY CHECK (singleton), username text UNIQUE NOT NULL, salt bytea NOT NULL, hash bytea NOT NULL);
    ALTER TABLE admin_account ADD COLUMN IF NOT EXISTS recovery_digest bytea;
    ALTER TABLE admin_account ADD COLUMN IF NOT EXISTS recovery_until timestamptz;
  `);
}

async function importFiles(db, dir, prefix) {
  for (const item of await readdir(dir, {withFileTypes:true})) {
    const path = join(dir, item.name);
    const key = prefix + '/' + item.name;
    if (item.isDirectory()) await importFiles(db, path, key);
    else if (item.isFile()) {
      if ((await db.query('SELECT 1 FROM media WHERE path=$1',[key])).rowCount) continue;
      const data = await readFile(path);
      await db.query('INSERT INTO media VALUES ($1,$2) ON CONFLICT (path) DO NOTHING', [key,data]);
    }
  }
}

export async function seed(db, account) {
  const peta = {};
  for (const program of ['patua','wanua']) peta[program] = JSON.parse(await readFile(join(publicDir,'data',program+'.json'),'utf8'));
  for (const [key,data] of Object.entries({...defaults,peta})) {
    await db.query('INSERT INTO site_content VALUES ($1,0,$2) ON CONFLICT DO NOTHING', [key, JSON.stringify(data)]);
  }
  if (!(await db.query('SELECT 1 FROM admin_account WHERE singleton')).rowCount) {
    if (!/^[a-zA-Z0-9._-]{3,80}$/.test(account.username) || !validNewPassword(account.password)) {
      throw Error('Tetapkan nama pengguna yang valid dan kata sandi awal admin tepat 8 karakter.');
    }
    const salt = randomBytes(32);
    await db.query('INSERT INTO admin_account(singleton,username,salt,hash) VALUES (true,$1,$2,$3) ON CONFLICT DO NOTHING',
      [account.username, salt, await passwordHash(account.password,salt)]);
  }
  for (const folder of ['gambar','video']) await importFiles(db,join(publicDir,folder),'/'+folder);
  const geo = await readFile(join(publicDir,'data/sulawesi-utara.geojson'));
  await db.query('INSERT INTO media VALUES ($1,$2) ON CONFLICT DO NOTHING',['/data/sulawesi-utara.geojson',geo]);
}

export async function openStore(test = false) {
  const options = hosted ? databaseOptions() : connection(credentials('app'));
  let db;
  if (test) {
    if (!process.env.PATUA_TEST_PASSWORD) throw Error('Kata sandi uji diperlukan.');
    db = new pg.Client(options);
    await db.connect();
    await db.query('SET search_path TO pg_temp');
    await makeTables(db,true);
    await seed(db,{username:'admin.uji',password:process.env.PATUA_TEST_PASSWORD});
    if (process.env.PATUA_TEST_RECOVERY) await issueRecoveryCode(db,process.env.PATUA_TEST_RECOVERY);
  } else {
    // A stuck database answers with an error after a while, so visitors are not left waiting
    // and the hosting log shows what happened.
    // connectionTimeoutMillis: a request that waits for a free connection also gives up.
    db = new pg.Pool({...options, connectionTimeoutMillis:15000, statement_timeout:30000, query_timeout:35000, lock_timeout:10000, idle_in_transaction_session_timeout:30000});
    db.on('error', err => console.error('Koneksi PostgreSQL terputus:',err.code || err.name));
    try { await db.query('SELECT 1'); } catch (err) {
      if (hosted || err.code !== 'ECONNREFUSED') throw err;
      localPostgres();
      await db.query('SELECT 1');
    }
  }
  const one = async (sql,args) => (await db.query(sql,args)).rows[0];
  const registrationColumns = `SELECT receipt AS nomor, program, nama, email, whatsapp, wilayah, created_at AS waktu,
    foto IS NOT NULL AS ada_foto, foto_kecil IS NOT NULL AS ada_foto_kecil, detail FROM registrations`;
  // Update the old demo invitation only if its original wording is still in use.
  const info = await one("SELECT revision,content FROM site_content WHERE section='informasi'");
  const invitation = defaults.informasi.find(card => card.url === '#daftar');
  let changed = false;
  for (const card of info?.content || []) {
    if (card.url === '#daftar' && card.description === 'Pilih jalur petani atau wirausaha dan coba formulir pendaftaran lokal dengan data contoh.' && card.link === 'Buka formulir percobaan') {
      card.description = invitation.description;
      card.link = invitation.link;
      changed = true;
    }
  }
  if (changed) await db.query("UPDATE site_content SET revision=revision+1,content=$1 WHERE section='informasi' AND revision=$2",[JSON.stringify(info.content),info.revision]);
  return {
    ready: () => db.query('SELECT 1'),
    read: section => one('SELECT revision, content AS data FROM site_content WHERE section=$1',[section]),
    update: (section,revision,data) => one('UPDATE site_content SET revision=revision+1, content=$3 WHERE section=$1 AND revision=$2 RETURNING revision,content AS data',[section,revision,JSON.stringify(data)]),
    saveWithMedia(section, revision, data, uploads) {
      const params = [section, revision, JSON.stringify(data)];
      const values = [];
      for (const [path, bytes] of uploads) {
        params.push(path, bytes);
        values.push(`($${params.length-1}::text, $${params.length}::bytea)`);
      }
      // Insert the files only if this revision wins. Both changes commit together.
      return one(`WITH saved AS (
        UPDATE site_content SET revision=revision+1, content=$3 WHERE section=$1 AND revision=$2
        RETURNING revision, content AS data
      ), files AS (
        INSERT INTO media(path,data)
        SELECT file.path,file.bytes FROM (VALUES ${values.join(',')}) AS file(path,bytes) CROSS JOIN saved
        ON CONFLICT (path) DO NOTHING
      ) SELECT * FROM saved`,params);
    },
    adminAccount: () => one('SELECT username,salt,hash FROM admin_account WHERE singleton'),
    recoveryAccount: digest => one('SELECT username,salt FROM admin_account WHERE singleton AND recovery_digest=$1 AND recovery_until > now()', [digest]),
    replaceAccount: (...args) => replaceAdminAccount(db,...args),
    // photo and thumbnail are {path, bytes}; thumbnail may be null.
    // detail holds the program answers (null for registrations made before the long form); documents are its files, as {path, bytes}.
    // The files are stored only with a new registration. A resent form keeps the first receipt.
    async register(id,receipt,program,nama,email,wilayah,whatsapp,photo,thumbnail,detail = null,documents = []) {
      const params = [id,receipt,program,nama,email,wilayah,whatsapp,photo?.path ?? null,photo?.bytes ?? null,
        thumbnail?.path ?? null,thumbnail?.bytes ?? null,detail && JSON.stringify(detail)];
      const values = ['($8::text,$9::bytea)','($10::text,$11::bytea)'];
      for (const file of documents) {
        params.push(file.path, file.bytes);
        values.push(`($${params.length-1}::text,$${params.length}::bytea)`);
      }
      await db.query(`WITH saved AS (
          INSERT INTO registrations(request_id,receipt,program,nama,email,wilayah,whatsapp,foto,foto_kecil,detail)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$10,$12::jsonb) ON CONFLICT(request_id) DO NOTHING RETURNING 1
        ), files AS (
          INSERT INTO media(path,data)
          SELECT file.path,file.bytes FROM (VALUES ${values.join(',')}) AS file(path,bytes) CROSS JOIN saved
          WHERE file.path IS NOT NULL ON CONFLICT (path) DO NOTHING
        ) SELECT 1`, params);
      return one('SELECT receipt AS nomor,program FROM registrations WHERE request_id=$1',[id]);
    },
    // Removes a registration, its photos and its program documents. A file shared with another registration is kept.
    async deleteRegistration(receipt) {
      const {rows:[result]} = await db.query(`WITH gone AS (
          DELETE FROM registrations WHERE receipt=$1 RETURNING foto, foto_kecil, detail
        ), paths AS (
          SELECT path FROM gone CROSS JOIN LATERAL unnest(ARRAY[gone.foto, gone.foto_kecil]) AS path
          WHERE path LIKE '/foto-pendaftar/%'
          UNION
          SELECT document.value FROM gone CROSS JOIN LATERAL jsonb_each_text(coalesce(gone.detail->'berkas','{}'::jsonb)) AS document
          WHERE document.value LIKE '/berkas-pendaftar/%'
        ), files AS (
          DELETE FROM media WHERE path IN (SELECT path FROM paths) AND NOT EXISTS (
            SELECT 1 FROM registrations other WHERE other.receipt <> $1 AND (media.path IN (other.foto, other.foto_kecil)
              OR EXISTS (SELECT 1 FROM jsonb_each_text(coalesce(other.detail->'berkas','{}'::jsonb)) AS used WHERE used.value = media.path))
          )
        ) SELECT count(*)::integer AS deleted FROM gone`,[receipt]);
      return result.deleted > 0;
    },
    registrationPhoto: (receipt, small) => one(`SELECT media.path, media.data FROM registrations
      JOIN media ON media.path = CASE WHEN $2 THEN coalesce(registrations.foto_kecil, registrations.foto) ELSE registrations.foto END
      WHERE registrations.receipt=$1`,[receipt,small]),
    registrationFile: (receipt, name) => one(`SELECT media.path, media.data FROM registrations
      JOIN media ON media.path = registrations.detail->'berkas'->>$2
      WHERE registrations.receipt=$1`,[receipt,name]),
    async registrations(after) {
      const {rows} = await db.query(`${registrationColumns} WHERE $1::text IS NULL OR (created_at, receipt) < (
          SELECT created_at, receipt FROM registrations WHERE receipt=$1
        ) ORDER BY created_at DESC, receipt DESC LIMIT 26`, [after]);
      const pendaftar = rows.slice(0,25);
      return {pendaftar, berikutnya:rows.length > 25 ? pendaftar.at(-1).nomor : null};
    },
    // The Excel file embeds the full photo of each registration. Only the sizes are read here;
    // the export reads the photos one at a time, so they are never all in memory together.
    excelRegistrations: async () => (await db.query(`SELECT r.receipt AS nomor, r.program, r.nama, r.email, r.whatsapp, r.wilayah,
      r.created_at AS waktu, r.foto IS NOT NULL AS ada_foto, r.foto, octet_length(m.data) AS ukuran_foto, r.detail,
      (SELECT jsonb_object_agg(document.key, octet_length(file.data))
        FROM jsonb_each_text(coalesce(r.detail->'berkas','{}'::jsonb)) AS document JOIN media file ON file.path = document.value) AS ukuran_berkas
      FROM registrations r LEFT JOIN media m ON m.path = r.foto
      ORDER BY r.created_at DESC, r.receipt DESC`)).rows,
    // Saved dashboard photos over the upload limit, from before the limit existed.
    oversizedMedia: async limit => (await db.query(`SELECT path, octet_length(data) AS size FROM media
      WHERE path LIKE '/media-%' AND path NOT LIKE '%.mp4' AND octet_length(data) > $1`,[limit])).rows,
    size: async path => (await one('SELECT octet_length(data) AS size FROM media WHERE path=$1',[path]))?.size,
    bytes: async (path,start,length) => (await one('SELECT substring(data FROM $2::integer FOR $3::integer) AS bytes FROM media WHERE path=$1',[path,start+1,length]))?.bytes
  };
}
