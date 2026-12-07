import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { defaults, renderContent } from './konten.mjs';

const source = new URL('./src/', import.meta.url);
const include = /^[ \t]*<!-- include: ([a-z-]+(?:\/[a-z-]+)*) -->$/gm;

async function render(page) {
  const html = await readFile(page, 'utf8');
  const includes = [...html.matchAll(include)];
  const fragments = await Promise.all(includes.map(([, name]) =>
    render(new URL('komponen/' + name + '.html', source))
  ));
  let index = 0;
  return html.replace(include, () => fragments[index++].trimEnd());
}

const html = renderContent(await render(new URL('index.html', source)), defaults);
await copyFile(new URL('komponen/unggulan/unggulan.css', source),
  new URL('./dist/css/komponen/unggulan.css', import.meta.url));
const notice = '<!-- Dihasilkan dari src/index.html. Jalankan node build.mjs setelah mengubah HTML di src/. -->';
await writeFile(new URL('./dist/index.html', import.meta.url), html.replace('<html', notice + '\n<html'));
