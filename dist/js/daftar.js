import { shrinkImage } from './perkecil-gambar.js';
import { maxImageBytes } from './foto-berita.js';
import { programForms, maxDocumentSide, maxOriginalImageBytes, maxPdfBytes } from './formulir-program.js';

const registration = document.querySelector('#form-daftar');
const submitRegistration = registration.querySelector('button');
const result = document.querySelector('#hasil-daftar');
const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const liveServer = ['http://127.0.0.1:5500', 'http://localhost:5500'].includes(location.origin);
const localServer = 'http://127.0.0.1:52104';
const photoInput = registration.elements.foto;
const photoPreview = registration.querySelector('.registration-preview');
const photoStatus = document.querySelector('#status-foto');
const maxPhotoBytes = 2 * 1024 * 1024;
const tooLargeMessage = 'Tolong unggah foto dengan ukuran maksimal 2 MB.';
let requestId;

const formatBytes = bytes => bytes < 1024 * 1024 ? Math.ceil(bytes / 1024) + ' KB'
  : (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';

// The photo is sent as chosen. A photo over the limit is refused here, before anything is uploaded.
photoInput.addEventListener('change', () => {
  photoInput.setCustomValidity('');
  URL.revokeObjectURL(photoPreview.src);
  photoPreview.hidden = true;
  photoStatus.textContent = '';
  const file = photoInput.files[0];
  if (!file) return;
  if (!['image/jpeg', 'image/png'].includes(file.type)) {
    photoInput.setCustomValidity('Pilih foto berformat JPG atau PNG.');
    photoStatus.textContent = 'Format foto harus JPG atau PNG.';
    return;
  }
  if (file.size > maxPhotoBytes) {
    photoInput.setCustomValidity(tooLargeMessage);
    photoStatus.textContent = 'Ukuran foto ' + formatBytes(file.size) + ' melebihi batas. ' + tooLargeMessage;
    return;
  }
  photoPreview.src = URL.createObjectURL(file);
  photoPreview.alt = 'Pratinjau foto ' + file.name;
  photoPreview.hidden = false;
  photoStatus.textContent = 'Foto siap dikirim (' + formatBytes(file.size) + ').';
});

// Each program asks more questions. They are built from formulir-program.js and shown for the chosen program.
// A disabled fieldset is neither checked nor sent, so only the chosen program's questions count.
const sections = new Map();
const preparedDocuments = new Map();
const preparing = new Map();
let hintCount = 0;

function hinted(control, text) {
  if (!text) return [];
  const hint = document.createElement('small');
  hint.className = 'registration-hint';
  hint.id = 'petunjuk-program-' + ++hintCount;
  hint.textContent = text;
  control.setAttribute('aria-describedby', hint.id);
  return [hint];
}

function choiceGroup(field, type, values) {
  const group = document.createElement('fieldset');
  group.className = 'registration-choice';
  group.dataset.name = field.name;
  const legend = document.createElement('legend');
  legend.textContent = field.label;
  group.append(legend);
  for (const value of values) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = type;
    input.name = field.name;
    input.value = value;
    // Radio buttons need one answer. For tick boxes, at least one is checked when the form is sent.
    input.required = type === 'radio';
    label.append(input, ' ', value);
    group.append(label);
  }
  if (field.hint) {
    const hint = hinted(group, field.hint)[0];
    legend.after(hint);
  }
  if (field.other) {
    const label = document.createElement('label');
    label.className = 'registration-other';
    const input = document.createElement('input');
    input.name = field.name + '_lain';
    input.maxLength = 120;
    label.append(field.other, input);
    group.append(label);
  }
  if (field.multi) group.classList.add('registration-wide');
  return group;
}

function programQuestion(field) {
  if (field.choices) return choiceGroup(field, 'radio', field.choices);
  if (field.multi) return choiceGroup(field, 'checkbox', field.multi);
  const label = document.createElement('label');
  let control;
  if (field.options) {
    control = document.createElement('select');
    control.append(new Option('Pilih ' + field.label.toLowerCase(), ''), ...field.options.map(option => new Option(option)));
  } else {
    control = document.createElement(field.multiline ? 'textarea' : 'input');
    if (!field.multiline) control.type = field.type || 'text';
    if (field.max) control.maxLength = field.max;
    if (field.multiline) control.rows = 3;
    if (field.type === 'date') control.max = new Date().toISOString().slice(0, 10);
    if (field.type === 'url') control.placeholder = 'https://…';
  }
  control.name = field.name;
  control.required = !field.optional;
  label.append(field.label, control, ...hinted(control, field.hint));
  if (field.multiline) label.classList.add('registration-wide');
  return label;
}

function setInvalid(input, status, message) {
  input.setCustomValidity(message);
  status.textContent = message;
}

// Photos are shrunk and re-encoded here, which also drops camera data such as the location.
async function prepareDocument(input, spec, status) {
  input.setCustomValidity('');
  preparedDocuments.delete(input);
  status.textContent = '';
  const file = input.files[0];
  if (!file) return;
  const pdf = file.type === 'application/pdf';
  if (pdf ? !spec.pdf : !['image/jpeg', 'image/png'].includes(file.type)) {
    return setInvalid(input, status, spec.pdf ? 'Format harus JPG, PNG, atau PDF.' : 'Format foto harus JPG atau PNG.');
  }
  if (pdf) {
    if (file.size > maxPdfBytes) return setInvalid(input, status, 'Ukuran PDF ' + formatBytes(file.size) + ' melebihi batas 5 MB.');
    preparedDocuments.set(input, file);
    status.textContent = 'PDF siap dikirim (' + formatBytes(file.size) + ').';
    return;
  }
  if (file.size > maxOriginalImageBytes) return setInvalid(input, status, 'Ukuran foto melebihi 25 MB. Pilih foto lain.');
  status.textContent = 'Menyiapkan foto…';
  const small = await shrinkImage(file, maxDocumentSide, { reencode: true });
  if (input.files[0] !== file) return;
  if (small.size > maxImageBytes) return setInvalid(input, status, 'Foto masih lebih dari 2 MB setelah dikecilkan. Pilih foto lain.');
  preparedDocuments.set(input, small);
  status.textContent = 'Foto siap dikirim (' + formatBytes(small.size) + ').';
}

function programUpload(program, spec) {
  const box = document.createElement('div');
  box.className = 'registration-photo';
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'file';
  input.id = 'berkas-' + program.toLowerCase() + '-' + spec.name.replace(/_/g, '-');
  input.name = spec.name;
  input.required = !spec.optional;
  input.accept = spec.pdf ? 'image/jpeg,image/png,application/pdf' : 'image/jpeg,image/png';
  label.htmlFor = input.id;
  label.textContent = spec.label;
  const status = document.createElement('p');
  status.className = 'registration-hint';
  status.id = input.id + '-status';
  status.setAttribute('aria-live', 'polite');
  const rule = (spec.hint ? spec.hint + ' ' : '') + (spec.pdf ? 'Foto JPG/PNG atau PDF, maksimal 5 MB.' : 'Foto JPG atau PNG.');
  const hints = hinted(input, rule);
  input.setAttribute('aria-describedby', hints[0].id + ' ' + status.id);
  input.addEventListener('change', () => {
    const job = prepareDocument(input, spec, status);
    preparing.set(input, job);
    job.finally(() => { if (preparing.get(input) === job) preparing.delete(input); });
  });
  box.append(label, ...hints, input, status);
  return box;
}

function buildSection(program, form) {
  const section = document.createElement('fieldset');
  section.className = 'registration-program';
  section.disabled = section.hidden = true;
  const legend = document.createElement('legend');
  legend.textContent = form.title;
  const rules = document.createElement('details');
  rules.className = 'registration-rules';
  const summary = document.createElement('summary');
  summary.textContent = 'Persyaratan umum ' + program;
  const list = document.createElement('ol');
  list.append(...form.requirements.map(text => Object.assign(document.createElement('li'), { textContent: text })));
  rules.append(summary, list);
  section.append(legend, rules);
  // Questions that depend on another answer, such as the business group of WANUA.
  const conditional = [];
  const add = (spec, part) => {
    if (spec.onlyIf) conditional.push([spec.onlyIf, part]);
    section.append(part);
  };
  for (const field of form.fields) add(field, programQuestion(field));
  for (const spec of form.files) add(spec, programUpload(program, spec));
  const consent = document.createElement('label');
  consent.className = 'registration-consent';
  const agree = document.createElement('input');
  agree.type = 'checkbox';
  agree.name = 'setuju';
  agree.value = 'ya';
  agree.required = true;
  consent.append(agree, ' Saya menyatakan data yang saya isi benar, dan menyetujui data serta dokumen ini digunakan penyelenggara program untuk seleksi ' + program + '.');
  section.append(consent);
  const update = () => {
    for (const [[name, value], part] of conditional) {
      const checked = section.querySelector(`[name="${name}"]:checked`);
      const shown = checked?.value === value;
      part.hidden = !shown;
      for (const control of part.querySelectorAll('input, textarea, select')) control.disabled = !shown;
    }
  };
  section.addEventListener('change', update);
  update();
  return section;
}

for (const [program, form] of Object.entries(programForms)) {
  const section = buildSection(program, form);
  sections.set(program, section);
  submitRegistration.before(section);
}
const programSelect = registration.elements.program;
const activeSection = () => sections.get(programSelect.value);
programSelect.addEventListener('change', () => {
  for (const [program, section] of sections) section.disabled = section.hidden = program !== programSelect.value;
});

// Tick-box questions need at least one answer, or an answer typed in the extra field.
function missingChoice(section) {
  for (const group of section.querySelectorAll('.registration-choice')) {
    const boxes = group.querySelectorAll('input[type=checkbox]');
    if (!boxes.length || group.closest('[hidden]')) continue;
    const other = group.querySelector('.registration-other input');
    if (![...boxes].some(box => box.checked) && !other?.value.trim()) return group;
  }
  return null;
}

function showLocalRegistration() {
  const link = document.createElement('a');
  link.href = localServer + '/#daftar';
  link.textContent = 'Buka formulir pendaftaran 2027';
  registration.hidden = true;
  result.replaceChildren('Halaman ini adalah pratinjau lokal. ', link, ' untuk mendaftar.');
}

async function enableRegistration() {
  if (location.protocol === 'file:') return showLocalRegistration();
  if (liveServer) {
    registration.action = localServer + '/api/pendaftaran-2027';
  } else if (localPreview) {
    try {
      const health = await fetch('/healthz', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
      if ([404, 405].includes(health.status) || (health.ok && (await health.text()).trim() !== 'OK')) {
        return showLocalRegistration();
      }
    } catch {
      // A temporary connection failure can be retried when the form is submitted.
    }
  }
  submitRegistration.disabled = false;
}

// A slow connection gets more time when there are more files: at least 40 KB per second.
const uploadTimeoutFor = bytes => Math.max(120_000, bytes / 40);
// The photo either never finished uploading (slow connection) or reached the server,
// which then did not answer (server busy). Each case gets its own advice.
const slowUploadMessage = 'Foto belum selesai terkirim karena koneksi internet lambat. Isian Anda tetap tersedia. Coba pindah ke jaringan yang lebih stabil, lalu klik Kirim pendaftaran lagi; pendaftaran tidak akan tercatat dua kali.';
const slowServerMessage = 'Foto sudah terkirim, tetapi server belum memberi jawaban. Isian Anda tetap tersedia. Tunggu beberapa menit, lalu klik Kirim pendaftaran lagi; pendaftaran tidak akan tercatat dua kali.';

// XMLHttpRequest reports upload progress, so a slow connection shows how far the photo is.
function sendRegistration(url, body, bytes) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.timeout = uploadTimeoutFor(bytes);
    let shown = -1;
    let uploaded = false;
    request.upload.addEventListener('progress', event => {
      if (!event.lengthComputable) return;
      // Update in steps of 25 % so screen readers are not flooded.
      const step = Math.min(3, Math.floor(event.loaded / event.total * 4));
      if (step === shown) return;
      shown = step;
      result.textContent = 'Mengunggah foto dan data… ' + step * 25 + '%';
    });
    request.upload.addEventListener('load', () => {
      uploaded = true;
      result.textContent = 'Foto terkirim. Menyimpan pendaftaran…';
    });
    request.addEventListener('load', () => resolve({
      status: request.status,
      ok: request.status >= 200 && request.status < 300,
      json: async () => JSON.parse(request.responseText)
    }));
    request.addEventListener('error', () => reject(new TypeError('Koneksi terputus')));
    request.addEventListener('timeout', () => reject(new Error(uploaded ? slowServerMessage : slowUploadMessage)));
    request.send(body);
  });
}

registration.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitRegistration.disabled) return;
  submitRegistration.disabled = true;
  try {
    const photo = photoInput.files[0];
    if (!photo) throw new Error('Pilih foto produk atau komoditas terlebih dahulu.');
    if (photo.size > maxPhotoBytes) {
      photoInput.focus();
      throw new Error(tooLargeMessage);
    }
    const section = activeSection();
    const empty = section && missingChoice(section);
    if (empty) {
      empty.querySelector('input').focus();
      throw new Error('Pilih minimal satu jawaban untuk "' + empty.querySelector('legend').textContent + '".');
    }
    await Promise.all(preparing.values());
    // A document that could not be prepared keeps its message and stops the form here.
    const invalid = [...(section?.querySelectorAll('input[type=file]') ?? [])].find(input => !input.disabled && !input.checkValidity());
    if (invalid) {
      invalid.focus();
      throw new Error(invalid.validationMessage);
    }
    requestId ??= crypto.randomUUID();
    const body = new FormData(registration);
    body.set('requestId', requestId);
    for (const [input, file] of preparedDocuments) {
      if (!input.disabled && input.files[0]) body.set(input.name, file, file.name);
    }
    let bytes = 0;
    for (const value of body.values()) if (value instanceof File) bytes += value.size;
    result.textContent = 'Mengunggah foto dan data… 0%';
    const response = await sendRegistration(registration.action, body, bytes);
    if ([404, 405].includes(response.status)) {
      if (localPreview && !liveServer) return showLocalRegistration();
      throw new Error('Layanan pendaftaran belum tersedia di alamat ini. Hubungi pengelola program.');
    }
    // The server names the program question that needs fixing.
    const wrong = [400, 413, 415].includes(response.status) ? await response.json().then(data => data.isian).catch(() => null) : null;
    if (wrong) {
      section?.querySelector(`[name="${wrong}"]`)?.focus();
      const form = programForms[programSelect.value];
      const field = form?.fields.find(item => item.name === wrong);
      const file = form?.files.find(item => item.name === wrong);
      if (file) {
        throw new Error(response.status === 413 ? file.label + ' terlalu besar. Pilih file yang lebih kecil.'
          : response.status === 415 ? file.label + ' harus berupa foto JPG/PNG' + (file.pdf ? ' atau PDF.' : '.')
          : 'Lengkapi ' + file.label.toLowerCase() + '.');
      }
      throw new Error(wrong === 'setuju' ? 'Centang persetujuan penggunaan data terlebih dahulu.' : 'Periksa kembali isian "' + (field?.label ?? wrong) + '".');
    }
    if (response.status === 422) {
      registration.elements.whatsapp.focus();
      throw new Error('Periksa nomor WhatsApp Anda. Contoh nomor Indonesia 0812 3456 7890. Untuk nomor luar negeri, awali dengan + dan kode negara.');
    }
    if ([413, 415].includes(response.status)) {
      photoInput.focus();
      throw new Error(response.status === 413 ? tooLargeMessage : 'Format foto harus JPG atau PNG. Pilih foto lain.');
    }
    if (response.status === 429) throw new Error('Terlalu banyak pendaftaran dari jaringan ini. Silakan coba lagi sekitar 10 menit lagi.');
    if (!response.ok) throw new Error(response.status === 400 ? 'Periksa kembali isian formulir, termasuk foto produk atau komoditas.' : 'Server belum dapat menyimpan pendaftaran. Silakan coba lagi.');
    const receipt = await response.json();
    registration.hidden = true;
    result.textContent = 'Pendaftaran ' + receipt.program + ' 2027 Anda sudah diterima. Simpan nomor bukti ' + receipt.nomor + '.';
    result.focus();
  } catch (error) {
    if (error instanceof TypeError && liveServer) {
      result.textContent = 'Server pendaftaran lokal belum dapat dihubungi. Jalankan npm.cmd start di folder patua-wanua, lalu klik Kirim pendaftaran lagi. Isian Anda tetap tersedia.';
    } else {
      result.textContent = error instanceof TypeError ? 'Koneksi ke server terputus. Isian Anda tetap tersedia; klik Kirim pendaftaran lagi.' : error.message;
    }
    submitRegistration.disabled = false;
  }
});

enableRegistration();
