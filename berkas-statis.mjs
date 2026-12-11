// Kompresi, cache browser, dan penanda versi untuk berkas yang dikirim server.
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);
const textTypes = /^(text\/|application\/(json|geo\+json|javascript)|image\/svg\+xml)/;

// A file read from disk, kept in memory until it changes. Compressed copies are kept with it.
const files = new Map();
export async function readStatic(file) {
  const info = await stat(file);
  let entry = files.get(file);
  if (!entry || entry.mtimeMs !== info.mtimeMs || entry.size !== info.size) {
    const body = await readFile(file);
    entry = { mtimeMs: info.mtimeMs, size: info.size, body, etag: etagOf(body), compressed: new Map() };
    files.set(file, entry);
  }
  return entry;
}

export const etagOf = body => '"' + createHash('sha256').update(body).digest('base64url').slice(0, 22) + '"';

function preferredEncoding(req) {
  const accepted = String(req.headers['accept-encoding'] || '');
  if (/\bbr\b/.test(accepted)) return 'br';
  if (/\bgzip\b/.test(accepted)) return 'gzip';
  return null;
}

async function compress(body, encoding, cache) {
  if (cache?.has(encoding)) return cache.get(encoding);
  // Files kept in memory get the strongest setting once. A page built per request uses a faster one.
  const result = encoding === 'br'
    ? await brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: cache ? 11 : 5, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } })
    : await gzipAsync(body, { level: cache ? 9 : 6 });
  cache?.set(encoding, result);
  return result;
}

export const matchesEtag = (req, etag) => String(req.headers['if-none-match'] || '').split(',').some(tag => tag.trim().replace(/^W\//, '') === etag);

// Sends a whole response body: answers 304 when the browser has it, compresses text.
export async function sendBody(req, res, { type, body, etag, cacheControl, compressed, headers = {} }) {
  const base = { 'Content-Type': type, 'Cache-Control': cacheControl, ...headers };
  if (etag) base.ETag = etag;
  const text = textTypes.test(type) && body.length > 1024;
  if (text) base.Vary = 'Accept-Encoding';
  if (etag && matchesEtag(req, etag)) return res.writeHead(304, base).end();
  const encoding = text && preferredEncoding(req);
  const payload = encoding ? await compress(Buffer.isBuffer(body) ? body : Buffer.from(body), encoding, compressed) : body;
  if (encoding) base['Content-Encoding'] = encoding;
  base['Content-Length'] = Buffer.byteLength(payload);
  res.writeHead(200, base).end(req.method === 'HEAD' ? undefined : payload);
}

// Adds ?v=<content hash> to local CSS and JS links, so the browser can keep them
// for a long time and still loads the new file right after a deploy.
export async function addVersions(html, publicDir) {
  const links = /\b(href|src)="((?:css|js)\/[^"?#]+\.(?:css|js))"/g;
  const paths = [...new Set([...html.matchAll(links)].map(match => match[2]))];
  const versions = new Map();
  await Promise.all(paths.map(async path => {
    try { versions.set(path, (await readStatic(resolve(publicDir, path))).etag.slice(1, 11)); } catch { /* missing file: keep the link */ }
  }));
  return html.replace(links, (all, attribute, path) => versions.has(path) ? `${attribute}="${path}?v=${versions.get(path)}"` : all);
}
