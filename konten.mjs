import { readFileSync } from 'node:fs';
import { cardPhoto, photoPath, photos, uploadedMediaPath, uploadedProfileImage, newsCategory } from './dist/js/foto-berita.js';

export const defaults = JSON.parse(readFileSync(new URL('./src/konten-awal.json', import.meta.url), 'utf8'));
const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);

// The card shows the first half of the text, at most 40 words; the board shows all of it.
export function summarize(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const half = Math.min(Math.ceil(words.length / 2), 40);
  if (half >= words.length) return words.join(' ');
  return words.slice(0, half).join(' ').replace(/[,;:.!?–-]+$/, '') + '…';
}

export function renderContent(html, { informasi, profil }) {
  const blocks = {
    informasi: informasi.map((card, index) => {
      const photo = cardPhoto(card.photo, index);
      const upload = uploadedMediaPath.test(card.media) ? card.media : '';
      const media = upload.endsWith('.mp4')
        ? `<video class="info-photo" src="${upload}" aria-label="${escape(card.title)}" controls loop playsinline disablepictureinpicture disableremoteplayback controlslist="nodownload noplaybackrate noremoteplayback" preload="metadata"></video>`
        : `<img class="info-photo" src="${upload || photoPath(photo)}" alt="${escape(upload ? card.title : photo.alt)}" width="720" height="406" loading="lazy" decoding="async">`;
      const subtitle = card.subtitle?.trim() ? `<p class="info-subtitle">${escape(card.subtitle.trim())}</p>` : '';
      // The card shows the first half of the words. The reader shows the full text.
      const summary = `<p class="info-summary">${escape(summarize(card.description))} <span class="info-more">selengkapnya</span></p><p class="info-full" hidden>${escape(card.description)}</p>`;
      return `<li data-category="${newsCategory(card.category).id}">${media}<h3>${escape(card.title)}</h3>${subtitle}${summary}${card.url ? `<a href="${escape(card.url)}">${escape(card.link)}</a>` : ''}</li>`;
    }).join('\n'),
    profil: profil.map(p => {
      const farmer = p.program === 'PATUA';
      return `<article class="profile-card" data-program="${escape(p.program)}">
        <img class="profile-photo" src="${escape(p.photo)}" alt="${escape(p.product)}" loading="lazy" decoding="async">
        <div class="profile-body"><div class="profile-identity">
          <img class="profile-logo" src="${escape(p.logo)}" alt="Logo ${escape(p.name)}" loading="lazy">
          <div><span class="profile-program">${escape(p.program)} · ${farmer ? 'Poktan' : 'UMKM'}</span>
            <h3>${escape(p.name)}</h3><p class="profile-region">${escape(p.region)}</p></div></div>
          <p><strong>${farmer ? 'Komoditas utama' : 'Produk utama'}</strong><br>${escape(p.product)}</p>
${farmer ? '' : `          <p class="profile-description">${escape(p.description)}</p>`}
          <p class="profile-contact"><strong>Narahubung ${farmer ? 'poktan' : 'UMKM'}</strong>${escape(p.contact)} · ${escape(p.phone)}</p>
        </div></article>`;
    }).join('\n')
  };
  return html.replace(/<!-- content:(\w+) -->(?:[\s\S]*?<!-- end:\1 -->)?/g,
    (_, key) => `<!-- content:${key} -->${blocks[key]}<!-- end:${key} -->`);
}

const string = (value, max, empty = false) => typeof value === 'string' &&
  value.length <= max && (empty || value.trim().length > 0);
const count = n => Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000_000;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function validLink(url) {
  if (url === '' || /^#[\w-]+$/.test(url)) return true;
  try { return ['https:', 'http:'].includes(new URL(url).protocol); } catch { return false; }
}

export function validContent(section, data, regions) {
  if (section === 'informasi') return Array.isArray(data) && data.length >= 1 && data.length <= 30 &&
    data.every(c => object(c) && string(c.title, 120) && string(c.description, 3000) &&
      (c.subtitle === undefined || string(c.subtitle, 200, true)) &&
      (c.category === undefined || newsCategory(c.category).id === c.category) &&
      (c.photo === undefined || photos.some(photo => photo.id === c.photo)) &&
      (c.media === undefined || typeof c.media === 'string' && uploadedMediaPath.test(c.media)) &&
      string(c.url, 2048, true) && validLink(c.url) && string(c.link, 120, !c.url) && Boolean(c.url) === Boolean(c.link.trim()));
  if (section === 'profil') return Array.isArray(data) && data.length <= 100 &&
    data.every(p => object(p) && ['PATUA', 'WANUA'].includes(p.program) &&
      string(p.name, 120) && regions.has(p.region) && string(p.product, 120) &&
      string(p.description, 600, p.program === 'PATUA') && string(p.contact, 120) &&
      string(p.phone, 60) && [p.photo, p.logo].every(path => string(path, 2048) &&
        (uploadedProfileImage.test(path) || /^gambar\/(?:[\w-]+\/)*[\w-]+\.(?:jpg|jpeg|png|svg)$/i.test(path))));
  if (!object(data)) return false;
  return section === 'peta' && ['patua', 'wanua'].every(program => object(data[program]) &&
    Object.entries(data[program]).every(([region, n]) => regions.has(region) && count(n)));
}
