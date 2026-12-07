import pg from 'pg';
import { timingSafeEqual } from 'node:crypto';
import { text } from 'node:stream/consumers';
import { localPostgres, credentials, connection, resetFromWindows } from './database.mjs';
import { passwordHash } from './admin-api.mjs';

localPostgres();
const db = new pg.Client(connection(credentials('app')));
await db.connect();
try {
  if (process.argv[2] === 'simpan-dari-windows') {
    const {password} = JSON.parse(await text(process.stdin));
    console.log(await resetFromWindows(db,password));
  } else {
    const initial = credentials('admin');
    const {rows:[account]} = await db.query('SELECT salt,hash FROM admin_account WHERE singleton');
    if (account && timingSafeEqual(await passwordHash(initial.password,account.salt),account.hash)) {
      localPostgres('-CopyAdminPassword');
      console.log('Kata sandi awal telah disalin ke clipboard.');
    } else {
      console.log('Gunakan kata sandi yang Anda pilih. Jika lupa, pilih Lupa kata sandi? pada halaman masuk.');
    }
  }
} finally { await db.end(); }
