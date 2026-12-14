import { cardPhoto, photoPath, maxMediaBytes, maxImageBytes, maxVideoBytes, mediaTypes, newsCategories, newsCategory } from './foto-berita.js';
import { loadRegistrations } from './pendaftar.js';
import { shrinkImage, formatBytes } from './perkecil-gambar.js';
import { framePhoto } from './atur-foto.js';

const workspace = document.querySelector('#workspace');
const editors = document.querySelector('#editors');
const statusLine = document.querySelector('#status');
const tabs = [...document.querySelectorAll('[data-section]')];
let state;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, onClick) {
  const node = element('button', text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function field(parent, title, name, value, options = {}) {
  const label = element('label', title);
  const input = element(options.multiline ? 'textarea' : 'input');
  input.name = name;
  input.value = value;
  input.required = !options.optional;
  input.maxLength = options.limit || 120;
  label.append(input);
  parent.append(label);
  return input;
}

// The upload that will be sent for each file input, after photos are shrunk.
const preparedUploads = new WeakMap();
const chosenUpload = input => preparedUploads.get(input) ?? input.files[0];
// The original photo and the chosen view, so the view can be adjusted again from the original.
const framedSources = new WeakMap();

// Shrinks a chosen photo, checks the size limits and reports the result next to the input.
async function prepareUpload(input, note, { maxSide, keepPng = false, video = false, noun = 'Foto' }) {
  preparedUploads.delete(input);
  const original = input.files[0];
  note.textContent = '';
  note.dataset.state = '';
  if (!original) return input.setCustomValidity('');
  const types = video ? Object.values(mediaTypes) : ['image/jpeg', 'image/png'];
  let problem = types.includes(original.type) ? '' : (video ? 'Pilih berkas JPG, PNG, atau MP4.' : 'Pilih gambar JPG atau PNG.');
  if (!problem && original.type === 'video/mp4') {
    if (original.size > maxVideoBytes) {
      problem = `Video ${formatBytes(original.size)} terlalu besar. Maksimal ${formatBytes(maxVideoBytes)}; perkecil resolusi atau durasinya dulu.`;
    } else {
      note.textContent = 'Video ' + formatBytes(original.size) + '.';
    }
  } else if (!problem) {
    input.setCustomValidity(noun + ' sedang diperkecil. Tunggu sebentar.');
    note.textContent = 'Memperkecil ' + noun.toLowerCase() + '…';
    const upload = await shrinkImage(original, maxSide, { keepPng });
    // Another file may have been chosen while this one was processed.
    if (input.files[0] !== original) return;
    preparedUploads.set(input, upload);
    if (upload.size > maxImageBytes) {
      problem = `${noun} masih ${formatBytes(upload.size)} setelah diperkecil. Maksimal ${formatBytes(maxImageBytes)}.`;
    } else {
      note.textContent = upload === original
        ? noun + ' ' + formatBytes(upload.size) + '.'
        : `${noun} diperkecil otomatis: ${formatBytes(original.size)} → ${formatBytes(upload.size)}.`;
    }
  }
  input.setCustomValidity(problem);
  if (problem) {
    note.textContent = problem;
    note.dataset.state = 'error';
  }
}

// A saved photo over the upload limit, from before the limit existed, slows down the site.
// This offers to shrink it like a new upload: the admin then saves the card as usual.
function offerShrink(input, key, savedPath, row, place) {
  const size = state.oversized?.[savedPath];
  if (!size) return;
  const warning = element('span', `Foto ${formatBytes(size)}, perlu diperkecil`, 'row-warning');
  row.querySelector('.row-text').append(warning);
  const box = element('p', `Foto tersimpan ini ${formatBytes(size)} sehingga situs dan dashboard lambat dimuat. Perkecil lalu simpan perubahan.`, 'shrink-saved');
  const action = button('Perkecil foto ini', async () => {
    action.disabled = true;
    action.textContent = 'Mengunduh foto…';
    try {
      const response = await fetch(savedPath);
      if (!response.ok) throw Error();
      const blob = await response.blob();
      const name = savedPath.split('/').pop();
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], name, { type: blob.type || (name.endsWith('.png') ? 'image/png' : 'image/jpeg') }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change'));
      box.remove();
      warning.textContent = 'Foto diperkecil, belum disimpan';
    } catch {
      action.disabled = false;
      action.textContent = 'Perkecil foto ini';
      box.firstChild.textContent = 'Foto belum bisa diunduh. Periksa koneksi lalu coba lagi. ';
    }
  });
  box.append(' ', action);
  place.after(box);
  // Saving another part of the card keeps the warning; saving a new photo removes it.
  row.addEventListener('media-saved', event => {
    if (event.detail[key] !== savedPath) { warning.remove(); box.remove(); }
  });
}

function editorRow(list, title) {
  const row = element('details', undefined, 'card-editor');
  const summary = element('summary');
  const thumb = element('img', undefined, 'row-photo');
  thumb.alt = '';
  // Previews load only once they are on screen, so the hidden tabs do not slow down the one in use.
  thumb.loading = 'lazy';
  const text = element('span', undefined, 'row-text');
  const heading = element('strong', title);
  const detail = element('span', '', 'row-detail');
  text.append(heading, detail);
  summary.append(thumb, text);
  const fields = element('div', undefined, 'card-fields');
  row.append(summary, fields);
  fields.addEventListener('invalid', () => { row.open = true; }, true);
  list.append(row);
  return {row, thumb, heading, detail, fields};
}

function information(form, data) {
  const list = element('div', undefined, 'group');
  form.append(list);
  const add = button('+ Tambah kartu', () => {
    const input = addCard({ title: '', description: '', link: '', url: '', photo: 'lapangan' });
    input.closest('details').open = true;
    input.focus();
    form.dispatchEvent(new Event('input'));
  });
  function updateButtons() {
    for (const card of list.children) {
      card.querySelector('.remove-card').disabled = list.children.length <= 1;
    }
    add.disabled = list.children.length >= 30;
  }
  function addCard(item) {
    const {row: card, thumb, heading, detail, fields} = editorRow(list, item.title || 'Kartu baru');
    const title = field(fields, 'Judul', 'title', item.title);
    title.addEventListener('input', () => { heading.textContent = title.value.trim() || 'Kartu baru'; });
    field(fields, 'Sub judul (opsional)', 'subtitle', item.subtitle || '', { optional: true, limit: 200 });
    const photoLabel = element('label', 'Media kartu');
    const select = element('select');
    select.name = 'category';
    for (const category of newsCategories) select.add(new Option(category.title, category.id));
    select.value = newsCategory(item.category).id;
    select.dataset.category = select.value;
    select.addEventListener('change', () => { select.dataset.category = select.value; });
    const photo = cardPhoto(item.photo, list.children.length - 1);
    card.dataset.photo = photo.id;
    card.dataset.media = item.media || '';
    const uploadLabel = element('label', 'Unggah foto atau video');
    const file = element('input');
    file.type = 'file';
    file.accept = Object.values(mediaTypes).join(',');
    const uploadNote = element('small', '', 'upload-note');
    uploadNote.setAttribute('aria-live', 'polite');
    uploadLabel.append(file, element('small', `Foto JPG/PNG diperkecil otomatis (maksimal ${formatBytes(maxImageBytes)}). Video MP4 maksimal ${formatBytes(maxVideoBytes)}.`), uploadNote);
    const preview = element('div');
    const resetMedia = button('Gunakan foto bawaan', () => {
      file.value = '';
      preparedUploads.delete(file);
      file.setCustomValidity('');
      uploadNote.textContent = '';
      card.dataset.media = '';
      updatePreview();
      form.dispatchEvent(new Event('input'));
    });
    let objectUrl;
    function updatePreview() {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
      const chosen = chosenUpload(file);
      resetMedia.hidden = !chosen && !card.dataset.media;
      if (chosen && file.validity.valid) objectUrl = URL.createObjectURL(chosen);
      const custom = objectUrl || card.dataset.media;
      const src = custom || photoPath(photo);
      const video = custom && (objectUrl ? chosen.type === 'video/mp4' : src.endsWith('.mp4'));
      preview.replaceChildren();
      thumb.hidden = !src || video;
      if (!src) return;
      const media = element(video ? 'video' : 'img', undefined, 'card-photo-preview');
      if (video) {
        media.controls = true;
        // A closed card does not fetch its video; opening the card starts it.
        media.preload = card.open ? 'metadata' : 'none';
        media.playsInline = true;
        media.setAttribute('aria-label', 'Pratinjau video');
      } else {
        media.alt = custom ? 'Pratinjau foto kartu' : photo.alt;
        media.loading = 'lazy';
        thumb.src = src;
      }
      media.src = src;
      preview.append(media);
    }
    updatePreview();
    card.addEventListener('toggle', () => {
      const video = preview.querySelector('video');
      if (card.open && video?.preload === 'none') {
        video.preload = 'metadata';
        video.load();
      }
    });
    file.addEventListener('change', async () => {
      await prepareUpload(file, uploadNote, { maxSide: 1920, video: true });
      updatePreview();
    });
    card.addEventListener('media-saved', event => {
      card.dataset.media = event.detail.media || '';
      file.value = '';
      preparedUploads.delete(file);
      uploadNote.textContent = '';
      updatePreview();
    });
    photoLabel.append(select);
    fields.append(photoLabel, uploadLabel, preview, resetMedia);
    offerShrink(file, 'media', item.media, card, uploadLabel);
    const description = field(fields, 'Isi informasi', 'description', item.description, { multiline: true, limit: 3000 });
    description.parentElement.append(element('small', 'Maksimal 3.000 karakter. Kartu menampilkan separuh kata pertama (paling banyak 40 kata) diikuti "selengkapnya". Isi lengkap tampil saat kartu diklik dan bisa digulir. Tekan Enter untuk paragraf baru.'));
    detail.textContent = description.value;
    description.addEventListener('input', () => { detail.textContent = description.value; });
    field(fields, 'Teks tautan (opsional)', 'link', item.link, { optional: true });
    field(fields, 'Alamat tautan (https://… atau #bagian)', 'url', item.url, { optional: true, limit: 2048 });
    const removeCard = button('Hapus kartu', () => {
      const nextFocus = (card.nextElementSibling || card.previousElementSibling)?.querySelector('summary');
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      card.remove();
      updateButtons();
      form.dispatchEvent(new Event('input'));
      (nextFocus || add).focus();
    });
    removeCard.className = 'remove-card';
    fields.append(removeCard);
    updateButtons();
    return title;
  }
  data.forEach(addCard);
  form.querySelector('.editor-heading').append(add);
  return () => [...list.children].map(card => {
    const item = Object.fromEntries([...card.querySelectorAll('[name]')].map(input => [input.name, input.value.trim()]));
    item.photo = card.dataset.photo;
    if (card.dataset.media) item.media = card.dataset.media;
    if (Boolean(item.link) !== Boolean(item.url) || (item.url && !/^(https?:\/\/|#[\w-]+$)/i.test(item.url))) {
      card.open = true;
      card.querySelector(item.url && !item.link ? '[name=link]' : '[name=url]').focus();
      throw Error('Lengkapi teks dan alamat tautan yang valid, atau kosongkan keduanya.');
    }
    return item;
  });
}

function profiles(form, data) {
  const list = element('div', undefined, 'group');
  form.append(list);
  function choice(parent, label, name, options, value) {
    const wrapper = element('label', label);
    const select = element('select');
    select.name = name;
    for (const option of options) select.add(new Option(option, option));
    select.value = value || options[0];
    wrapper.append(select);
    parent.append(wrapper);
    return select;
  }
  function addProfile(item = {}) {
    const {row, thumb, heading, detail, fields} = editorRow(list, item.name || 'Profil baru');
    const program = choice(fields, 'Program', 'program', ['PATUA', 'WANUA'], item.program);
    const name = field(fields, 'Nama usaha atau poktan', 'name', item.name || '');
    name.addEventListener('input', () => { heading.textContent = name.value.trim() || 'Profil baru'; });
    const region = choice(fields, 'Wilayah', 'region', state.regions, item.region);
    if (item.region === '') {
      region.add(new Option('Pilih wilayah baru', ''), 0);
      region.value = '';
    }
    region.required = true;
    function updateDetail() { detail.textContent = [program.value, region.value].filter(Boolean).join(' · '); }
    region.addEventListener('change', updateDetail);
    field(fields, 'Produk atau komoditas utama', 'product', item.product || '');
    const description = field(fields, 'Deskripsi produk WANUA', 'description', item.description || '', { multiline: true, limit: 600 });
    function syncProgram() {
      description.required = program.value === 'WANUA';
      description.parentElement.hidden = !description.required;
      updateDetail();
    }
    syncProgram();
    program.addEventListener('change', syncProgram);
    for (const [key, title] of [['logo', 'Logo usaha atau poktan'], ['photo', 'Foto produk atau komoditas']]) {
      const label = element('label', title);
      const file = element('input');
      file.type = 'file';
      file.name = key;
      file.accept = 'image/jpeg,image/png';
      file.dataset.saved = item[key] || '';
      const preview = element('img', undefined, 'profile-image-preview');
      preview.alt = 'Pratinjau ' + title.toLowerCase();
      preview.loading = 'lazy';
      const note = element('small', '', 'upload-note');
      note.setAttribute('aria-live', 'polite');
      let objectUrl;
      function updateImage() {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        const chosen = chosenUpload(file);
        file.required = !file.dataset.saved;
        objectUrl = chosen && file.validity.valid ? URL.createObjectURL(chosen) : '';
        const src = objectUrl || file.dataset.saved;
        if (adjustButton) adjustButton.disabled = !src;
        for (const image of key === 'photo' ? [preview, thumb] : [preview]) {
          image.hidden = !src;
          if (src) image.src = src;
          else image.removeAttribute('src');
        }
      }
      // The photo on the card is cut to a wide frame. The admin chooses which part shows.
      async function adjust(source) {
        let framed;
        try { framed = await framePhoto(source, framedSources.get(file)?.view); }
        catch {
          note.textContent = 'Foto ini tidak bisa dibuka untuk diatur. Pilih file JPG atau PNG lain.';
          note.dataset.state = 'error';
          return;
        }
        if (!framed) return;
        framedSources.set(file, { source, view: framed.view });
        preparedUploads.set(file, framed.file);
        file.setCustomValidity('');
        note.dataset.state = '';
        note.textContent = 'Tampilan foto sudah diatur (' + formatBytes(framed.file.size) + '). Simpan perubahan agar tampil di situs.';
        updateImage();
        file.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const adjustButton = key === 'photo' && button('Atur tampilan foto', async () => {
        let source = framedSources.get(file)?.source ?? (file.validity.valid ? file.files[0] : undefined);
        if (!source && file.dataset.saved) {
          adjustButton.disabled = true;
          try {
            const response = await fetch(file.dataset.saved);
            if (!response.ok) throw Error();
            source = await response.blob();
          } catch {
            note.textContent = 'Foto tersimpan belum bisa dimuat. Periksa koneksi, lalu coba lagi.';
            note.dataset.state = 'error';
          } finally { adjustButton.disabled = false; }
        }
        if (source) await adjust(source);
      });
      if (adjustButton) adjustButton.className = 'frame-open';
      file.addEventListener('change', async () => {
        framedSources.delete(file);
        await prepareUpload(file, note, key === 'logo' ? { maxSide: 600, keepPng: true, noun: 'Logo' } : { maxSide: 1600 });
        updateImage();
        // A newly chosen photo opens in the framing tool right away. Cancel keeps the automatic cut.
        const original = file.files[0];
        if (key === 'photo' && original && ['image/jpeg', 'image/png'].includes(original.type)) await adjust(original);
      });
      row.addEventListener('media-saved', event => {
        file.dataset.saved = event.detail[key];
        file.value = '';
        preparedUploads.delete(file);
        note.textContent = '';
        updateImage();
      });
      row.addEventListener('profile-removed', () => { if (objectUrl) URL.revokeObjectURL(objectUrl); });
      label.append(file, note, preview);
      if (adjustButton) label.append(adjustButton);
      fields.append(label);
      offerShrink(file, key, item[key], row, label);
      updateImage();
    }
    fields.append(element('small', `Pilih JPG atau PNG. Foto dan logo diperkecil otomatis, maksimal ${formatBytes(maxImageBytes)} per gambar. Pakai \u201cAtur tampilan foto\u201d agar produk tidak terpotong di kartu.`, 'profile-upload-help'));
    field(fields, 'Nama narahubung', 'contact', item.contact || '');
    field(fields, 'Nomor kontak', 'phone', item.phone || '', { limit: 60 });
    fields.append(button('Hapus profil', () => {
      const next = (row.nextElementSibling || row.previousElementSibling)?.querySelector('summary');
      row.dispatchEvent(new Event('profile-removed'));
      row.remove();
      add.disabled = list.children.length >= 100;
      form.dispatchEvent(new Event('input'));
      (next || add).focus();
    }));
    return name;
  }
  const add = button('+ Tambah profil', () => {
    const name = addProfile();
    name.closest('details').open = true;
    name.focus();
    add.disabled = list.children.length >= 100;
    form.dispatchEvent(new Event('input'));
  });
  data.forEach(addProfile);
  add.disabled = data.length >= 100;
  form.querySelector('.editor-heading').append(add);
  return () => [...list.children].map(row => Object.fromEntries(
    [...row.querySelectorAll('[name]')].map(input => [input.name, input.type === 'file' ? input.dataset.saved : input.value.trim()])
  ));
}

function mapTotals(form, data) {
  const table = element('table');
  const header = table.createTHead().insertRow();
  for (const title of ['Wilayah', 'PATUA', 'WANUA']) header.append(element('th', title));
  const body = table.createTBody();
  const readers = [];
  for (const region of state.regions) {
    const row = body.insertRow();
    const label = element('th', region);
    label.scope = 'row';
    row.append(label);
    for (const program of ['patua', 'wanua']) {
      const input = element('input');
      input.type = 'number';
      input.min = 0;
      input.max = 1_000_000_000;
      input.step = 1;
      input.placeholder = '—';
      input.value = data[program][region] ?? '';
      input.setAttribute('aria-label', program.toUpperCase() + ' · ' + region);
      row.insertCell().append(input);
      readers.push(result => { if (input.value !== '') result[program][region] = input.valueAsNumber; });
    }
  }
  form.append(table);
  const read = () => {
    const result = { patua: {}, wanua: {} };
    readers.forEach(read => read(result));
    return result;
  };

  // Running totals, compared with the last saved numbers.
  const format = new Intl.NumberFormat('id-ID');
  const sum = counts => Object.values(counts).reduce((total, n) => total + (Number.isFinite(n) ? n : 0), 0);
  const footer = table.createTFoot().insertRow();
  const totalLabel = element('th', 'Total Sulawesi Utara');
  totalLabel.scope = 'row';
  footer.append(totalLabel);
  const totals = ['patua', 'wanua'].map(program => {
    const cell = footer.insertCell();
    const value = element('strong', undefined, 'map-total');
    const change = element('small', '', 'map-total-change');
    cell.append(value, change);
    return { program, value, change };
  });
  footer.setAttribute('aria-live', 'polite');
  let saved = { patua: sum(data.patua), wanua: sum(data.wanua) };
  function updateTotals() {
    const current = read();
    for (const { program, value, change } of totals) {
      const total = sum(current[program]);
      const difference = total - saved[program];
      value.textContent = format.format(total);
      change.textContent = difference ? (difference > 0 ? '+' : '−') + format.format(Math.abs(difference)) + ' dari tersimpan' : '';
      change.dataset.direction = difference > 0 ? 'up' : 'down';
    }
  }
  form.addEventListener('input', updateTotals);
  form.addEventListener('saved', () => {
    const current = read();
    saved = { patua: sum(current.patua), wanua: sum(current.wanua) };
    updateTotals();
  });
  updateTotals();
  return read;
}

async function request(section = '', payload, files = []) {
  let body = payload && JSON.stringify(payload);
  if (files.length) {
    if (files.reduce((sum, [, file]) => sum + file.size, 0) > maxMediaBytes) {
      throw Error('Total berkas baru melebihi 40 MB. Simpan dalam beberapa tahap.');
    }
    const parts = new FormData();
    parts.append('payload', body);
    for (const [key, file] of files) parts.append(key, file);
    body = parts;
  }
  let response;
  try {
    response = await fetch('/api/admin' + (section ? '/' + section : ''), {
      method: payload ? 'PUT' : 'GET',
      headers: typeof body === 'string' ? { 'Content-Type': 'application/json' } : {},
      body,
      // Without a limit the status would stay on "Menyimpan…" forever when the server hangs.
      signal: AbortSignal.timeout(90_000)
    });
  } catch (error) {
    if (error.name !== 'TimeoutError') throw Error('Koneksi ke server terputus. Periksa internet, lalu coba simpan lagi.');
    throw Error(payload
      ? 'Server tidak menjawab dalam 90 detik. Muat ulang halaman untuk memeriksa apakah perubahan sudah tersimpan; jika belum, isi ulang lalu simpan lagi.'
      : 'Server tidak menjawab dalam 90 detik. Muat ulang halaman beberapa menit lagi.');
  }
  if (response.status === 401) {
    if (!section) location.replace('login-admin.html');
    throw Error('Sesi berakhir. Salin perubahan yang belum disimpan, lalu muat ulang untuk masuk kembali.');
  }
  if (response.status === 409) throw Error('Bagian ini telah diubah dari jendela lain. Salin perubahanmu, lalu muat ulang untuk melihat versi terbaru.');
  if (response.status === 422) throw Error('Periksa angka, isian wajib, dan tautan sebelum menyimpan.');
  if (response.status === 413) throw Error(`Ukuran berkas melebihi batas. Foto maksimal ${formatBytes(maxImageBytes)}, video maksimal ${formatBytes(maxVideoBytes)}, dan total ${formatBytes(maxMediaBytes)} per penyimpanan.`);
  if (response.status === 415) throw Error(section === 'profil' ? 'Pilih gambar JPG atau PNG untuk profil.' : 'Format berkas belum didukung. Pilih foto JPG, PNG, atau video MP4.');
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw Error('Dashboard belum bisa dihubungi. Muat ulang halaman atau hubungi pengelola situs.');
  }
  return response.json();
}

function showSection(section, animate = false) {
  const viewingRegistrations = section === 'pendaftaran';
  document.querySelector('#pendaftaran').hidden = !viewingRegistrations;
  editors.hidden = viewingRegistrations;
  if (viewingRegistrations) loadRegistrations();
  for (const form of editors.children) {
    form.hidden = form.id !== section;
    form.classList.toggle('editor-masuk', animate && !form.hidden);
  }
  tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.section === section)));
  statusLine.textContent = '';
}

function setup() {
  editors.replaceChildren();
  const sections = [
    ['informasi', 'Kartu informasi', 'Pilih judul untuk mengedit kartu. Urutan di bawah mengikuti tampilan di situs.', information],
    ['profil', 'Direktori profil', 'Kelola identitas, foto, dan kontak setiap kelompok tani atau UMKM.', profiles],
    ['peta', 'Jumlah peserta per wilayah', 'Isi jumlah kumulatif. Gunakan 0 untuk nol peserta atau kosongkan jika datanya belum tercantum.', mapTotals]
  ];
  for (const [id, title, help, create] of sections) {
    const form = element('form', undefined, 'panel');
    form.id = id;
    const introduction = element('div', undefined, 'editor-heading');
    const heading = element('div');
    heading.append(element('h2', title), element('p', help));
    introduction.append(heading);
    form.append(introduction);
    const read = create(form, state[id].data);
    const save = element('button', 'Simpan perubahan');
    save.type = 'submit';
    const actions = element('div', undefined, 'save-bar');
    const feedback = element('span', 'Semua perubahan tersimpan');
    feedback.setAttribute('role', 'status');
    save.disabled = true;
    actions.append(feedback, save);
    form.append(actions);
    form.addEventListener('input', () => {
      save.disabled = false;
      feedback.textContent = 'Ada perubahan yang belum disimpan';
      actions.dataset.state = 'dirty';
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      try {
        const data = read();
        form.setAttribute('aria-busy', 'true');
        form.inert = true;
        workspace.querySelector('nav').inert = true;
        document.querySelector('#logout').disabled = true;
        feedback.textContent = 'Menyimpan…';
        const cards = [...form.querySelectorAll('.card-editor')];
        const files = [];
        cards.forEach((card, i) => {
          for (const input of card.querySelectorAll('input[type=file]')) {
            if (input.files.length || preparedUploads.has(input)) files.push([(input.name || 'file') + '-' + i, chosenUpload(input)]);
          }
        });
        state[id] = await request(id, { revision: state[id].revision, data }, files);
        cards.forEach((card, i) => card.dispatchEvent(new CustomEvent('media-saved', {detail:state[id].data[i]})));
        form.dispatchEvent(new Event('saved'));
        feedback.textContent = 'Perubahan tersimpan di situs';
        save.disabled = true;
        actions.dataset.state = 'saved';
      } catch (error) { feedback.textContent = error.message; actions.dataset.state = 'error'; }
      finally {
        form.inert = false;
        form.removeAttribute('aria-busy');
        workspace.querySelector('nav').inert = false;
        document.querySelector('#logout').disabled = false;
      }
    });
    editors.append(form);
  }
  showSection('informasi');
}

async function loadDashboard() {
  const skeleton = document.querySelector('#dashboard-skeleton');
  skeleton.hidden = false;
  workspace.setAttribute('aria-busy', 'true');
  try {
    state = await request();
    setup();
    workspace.hidden = false;
  } catch (error) { statusLine.textContent = error.message; }
  finally {
    skeleton.hidden = true;
    workspace.removeAttribute('aria-busy');
  }
}
loadDashboard();
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
tabs.forEach(tab => tab.addEventListener('click', () => {
  if (tab.getAttribute('aria-pressed') !== 'true') showSection(tab.dataset.section, true);
}));
document.querySelector('#logout').addEventListener('click', async () => {
  try {
    const response = await fetch('/api/admin/session', { method: 'DELETE' });
    if (!response.ok) throw Error();
    workspace.hidden = true;
    location.replace('login-admin.html');
  } catch { statusLine.textContent = 'Gagal keluar. Coba lagi.'; }
});
