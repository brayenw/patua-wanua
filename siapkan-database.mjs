import pg from 'pg';
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { connection, credentials, localPostgres, makeTables, seed } from './database.mjs';

localPostgres('-Setup');
const owner = credentials('owner');
const app = credentials('app');
const maintenance = new pg.Client(connection(owner,'postgres'));
await maintenance.connect();
try {
  await maintenance.query('SELECT pg_advisory_lock(52104)');
  if (!(await maintenance.query("SELECT 1 FROM pg_roles WHERE rolname='patua_app'")).rowCount) {
    const {rows} = await maintenance.query("SELECT format('CREATE ROLE patua_app LOGIN PASSWORD %L', $1::text) AS command",[app.password]);
    await maintenance.query(rows[0].command);
  }
  if (!(await maintenance.query("SELECT 1 FROM pg_database WHERE datname='patua_wanua'")).rowCount) {
    await maintenance.query('CREATE DATABASE patua_wanua');
  }
} finally { await maintenance.end(); }

const db = new pg.Client(connection(owner));
await db.connect();
try {
  await db.query('BEGIN');
  await db.query('SELECT pg_advisory_xact_lock(52104)');
  await makeTables(db);
  const source = fileURLToPath(new URL('./.local/pendaftaran-2027.sqlite',import.meta.url));
  if (existsSync(source)) {
    const legacy = new DatabaseSync(source,{readOnly:true});
    try {
      legacy.exec('BEGIN');
      const tables = new Set(legacy.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name));
      if (tables.has('site_content')) for (const r of legacy.prepare('SELECT * FROM site_content').iterate()) {
        await db.query('INSERT INTO site_content VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',[r.section,r.revision,r.content]);
      }
      if (tables.has('registrations')) for (const r of legacy.prepare('SELECT * FROM registrations').iterate()) {
        await db.query(`INSERT INTO registrations(request_id,receipt,program,nama,email,wilayah,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7::timestamp AT TIME ZONE 'UTC') ON CONFLICT(request_id) DO NOTHING`,
          [r.request_id,r.receipt,r.program,r.nama,r.email,r.wilayah,r.created_at]);
      }
    } finally { legacy.close(); }
  }
  await seed(db,credentials('admin'));
  await db.query(`
    REVOKE ALL ON DATABASE patua_wanua FROM PUBLIC;
    GRANT CONNECT,TEMPORARY ON DATABASE patua_wanua TO patua_app;
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public TO patua_app;
    GRANT SELECT ON media,site_content,admin_account TO patua_app;
    GRANT INSERT,DELETE ON media TO patua_app;
    GRANT UPDATE(username,salt,hash,recovery_digest,recovery_until) ON admin_account TO patua_app;
    GRANT UPDATE(revision,content) ON site_content TO patua_app;
    GRANT INSERT,SELECT,DELETE ON registrations TO patua_app;
  `);
  const {rows} = await db.query(`SELECT (SELECT count(*) FROM registrations) AS pendaftaran,
    (SELECT count(*) FROM site_content) AS bagian, (SELECT count(*) FROM media) AS aset,
    (SELECT sum(octet_length(data)) FROM media) AS byte, (SELECT username FROM admin_account) AS admin`);
  await db.query('COMMIT');
  console.log('Database patua_wanua siap.',rows[0]);
} catch (error) {
  await db.query('ROLLBACK');
  throw error;
} finally { await db.end(); }

localPostgres('-PasangPemulihan');
