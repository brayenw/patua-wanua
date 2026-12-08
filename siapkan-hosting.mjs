import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { makeTables, seed, issueRecoveryCode } from './database.mjs';
import { databaseOptions, hosted, hostingOrigin } from './hosting.mjs';

if (process.argv[2] === '--if-hosted' && !hosted) process.exit(0);
const origin = hostingOrigin();
const recovery = process.argv[2] === 'pulihkan';
const db = new pg.Client(databaseOptions());
await db.connect();
try {
  if (recovery) {
    const token = randomBytes(24).toString('base64url');
    await issueRecoveryCode(db,token);
    console.log('Tautan pribadi untuk pengelola, berlaku 10 menit:');
    console.log(origin + '/lupa-sandi.html#' + token);
  } else {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(52104)');
    await makeTables(db);
    await seed(db,{username:process.env.ADMIN_USERNAME || 'admin.patua', password:process.env.ADMIN_PASSWORD});
    await db.query('COMMIT');
    console.log('Database hosting siap.');
  }
} finally { await db.end(); }
