export const hosted = process.env.NODE_ENV === 'production' || Boolean(process.env.DATABASE_URL);

export function hostingOrigin() {
  const value = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
  let url;
  try { url = new URL(value); } catch { throw Error('Tetapkan PUBLIC_ORIGIN ke alamat HTTPS situs.'); }
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.username || url.password || url.search || url.hash) {
    throw Error('PUBLIC_ORIGIN harus berupa alamat HTTPS tanpa jalur atau kredensial.');
  }
  return url.origin;
}

export function databaseOptions() {
  const {DATABASE_URL, PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD} = process.env;
  if (DATABASE_URL) return {connectionString:DATABASE_URL, connectionTimeoutMillis:10000};
  if (!PGHOST || !PGDATABASE || !PGUSER || !PGPASSWORD) {
    throw Error('Isi DATABASE_URL dari Internal Connection URL PostgreSQL, atau lengkapi PGHOST, PGDATABASE, PGUSER dan PGPASSWORD di environment aplikasi.');
  }
  const port = Number(PGPORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PGPORT harus berupa nomor port PostgreSQL yang valid.');
  return {host:PGHOST, port, database:PGDATABASE, user:PGUSER, password:PGPASSWORD, connectionTimeoutMillis:10000};
}

export function allowedRequest(req, origin) {
  const host = req.headers.host;
  const sameHost = origin ? host === new URL(origin).host : /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host || '');
  return sameHost && (!req.headers.origin || req.headers.origin === (origin || 'http://' + host));
}
