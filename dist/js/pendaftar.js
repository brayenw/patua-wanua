import { programForms, answerText } from './formulir-program.js';

const list = document.querySelector('#daftar-pendaftar');
const message = document.querySelector('#status-pendaftar');
const refresh = document.querySelector('#perbarui-pendaftar');
const more = document.querySelector('#lanjut-pendaftar');
const formatDate = new Intl.DateTimeFormat('id-ID', {
  timeZone:'Asia/Makassar', dateStyle:'medium', timeStyle:'short'
});
let nextReceipt = null;
const confirmDialog = document.querySelector('#konfirmasi-hapus');

function shownCount() {
  message.textContent = list.childElementCount
    ? 'Menampilkan ' + list.childElementCount + ' pendaftar, mulai dari yang terbaru.'
    : 'Belum ada pendaftaran yang masuk.';
}

function confirmDelete(item, record, button) {
  confirmDialog.querySelector('#nama-hapus').textContent = record.nama;
  confirmDialog.querySelector('#nomor-hapus').textContent = 'Nomor bukti ' + record.nomor;
  confirmDialog.returnValue = '';
  confirmDialog.addEventListener('close', async () => {
    if (confirmDialog.returnValue !== 'hapus') return button.focus();
    button.disabled = true;
    button.textContent = 'Menghapus…';
    try {
      const response = await fetch('/api/admin/pendaftaran/' + encodeURIComponent(record.nomor), { method: 'DELETE' });
      if (response.status === 401) return location.replace('/login-admin.html');
      // 404: already removed, for example from another tab.
      if (!response.ok && response.status !== 404) throw Error();
      // Keep focus in the list: move it to the next registration, or to the status message.
      const next = item.nextElementSibling || item.previousElementSibling;
      item.remove();
      shownCount();
      message.textContent = record.nama + ' (' + record.nomor + ') sudah dihapus. ' + message.textContent;
      (next?.querySelector('.hapus-pendaftar') || refresh).focus();
    } catch {
      button.disabled = false;
      button.textContent = 'Hapus';
      message.textContent = 'Pendaftar belum berhasil dihapus. Periksa koneksi lalu coba lagi.';
      button.focus();
    }
  }, { once: true });
  confirmDialog.showModal();
}

const photoDialog = document.querySelector('#lihat-foto');
const photoImage = photoDialog.querySelector('#gambar-foto');
const photoStatus = photoDialog.querySelector('#status-foto');

// Show the full photo inside the dashboard. A new tab stays blank while the server is slow,
// here the admin sees that it is loading and gets a message if it fails.
function showPhoto(record, url, opener) {
  photoDialog.querySelector('#judul-foto').textContent = record.nama;
  photoDialog.querySelector('#nomor-foto').textContent = 'Nomor bukti ' + record.nomor;
  photoDialog.querySelector('#tab-foto').href = url;
  photoImage.hidden = true;
  photoImage.alt = 'Foto produk atau komoditas ' + record.nama;
  photoStatus.textContent = 'Memuat foto…';
  const loaded = () => { photoImage.hidden = false; photoStatus.textContent = ''; };
  const failed = () => {
    photoImage.hidden = true;
    photoStatus.textContent = 'Foto belum bisa dimuat. Periksa koneksi, lalu tutup dan klik fotonya lagi.';
  };
  photoImage.onload = loaded;
  photoImage.onerror = failed;
  photoImage.src = url;
  if (photoImage.complete && photoImage.naturalWidth) loaded();
  photoDialog.addEventListener('close', () => {
    photoImage.onload = photoImage.onerror = null;
    photoImage.removeAttribute('src');
    opener.focus();
  }, { once: true });
  photoDialog.showModal();
}

const birthDate = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' });

// The program answers and documents, folded so the list stays short.
function programDetail(record, form) {
  const box = document.createElement('details');
  box.className = 'detail-pendaftar';
  const summary = document.createElement('summary');
  summary.textContent = form.title;
  const answers = document.createElement('dl');
  for (const field of form.fields) {
    const value = answerText(record.detail[field.name]);
    if (!value) continue;
    const term = document.createElement('dt');
    term.textContent = field.label;
    const description = document.createElement('dd');
    if (field.type === 'date') description.textContent = birthDate.format(new Date(value + 'T00:00:00Z'));
    else if (field.type === 'url' && /^https?:\/\//.test(value)) {
      const link = document.createElement('a');
      link.href = value;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = value;
      description.append(link);
    } else description.textContent = value;
    answers.append(term, description);
  }
  const files = document.createElement('ul');
  files.className = 'berkas-pendaftar';
  for (const file of form.files) {
    const path = record.detail.berkas?.[file.name];
    if (!path) continue;
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = '/api/admin/pendaftaran/berkas/' + encodeURIComponent(record.nomor) + '/' + file.name;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = file.label + (path.endsWith('.pdf') ? ' (PDF)' : '');
    item.append(link);
    files.append(item);
  }
  box.append(summary, answers, files);
  return box;
}

function registrationRow(record) {
  const item = document.createElement('li');
  const name = document.createElement('strong');
  name.textContent = record.nama;
  const email = document.createElement('span');
  email.textContent = record.email;
  const whatsapp = document.createElement('span');
  whatsapp.textContent = 'WhatsApp · ' + (record.whatsapp || 'Belum tercatat');
  const program = document.createElement('span');
  program.textContent = [record.program, record.wilayah].filter(Boolean).join(' · ');
  const receipt = document.createElement('small');
  receipt.textContent = 'Nomor bukti ' + record.nomor + ' · ' + formatDate.format(new Date(record.waktu)) + ' WITA';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'hapus-pendaftar';
  remove.textContent = 'Hapus';
  remove.setAttribute('aria-label', 'Hapus pendaftar ' + record.nama + ', nomor bukti ' + record.nomor);
  remove.addEventListener('click', () => confirmDelete(item, record, remove));
  item.dataset.nomor = record.nomor;
  item.append(name,email,whatsapp,program,receipt);
  const form = programForms[record.program];
  if (record.detail && form) item.append(programDetail(record, form));
  item.append(remove);
  if (record.ada_foto) {
    const photoUrl = '/api/admin/pendaftaran/foto/' + encodeURIComponent(record.nomor);
    const link = document.createElement('a');
    link.className = 'foto-pendaftar';
    link.href = photoUrl;
    link.target = '_blank';
    link.rel = 'noopener';
    const image = document.createElement('img');
    image.src = photoUrl + '?ukuran=kecil';
    image.alt = 'Foto produk atau komoditas ' + record.nama + ', buka ukuran penuh';
    image.loading = 'lazy';
    link.append(image);
    // A plain click opens the photo here. Ctrl-click or the middle button still opens a new tab.
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showPhoto(record, photoUrl, link);
    });
    item.classList.add('ada-foto');
    item.prepend(link);
  }
  return item;
}

export async function loadRegistrations(after = null) {
  if (refresh.disabled) return;
  refresh.disabled = more.disabled = true;
  message.textContent = 'Memuat pendaftar…';
  try {
    const url = new URL('/api/admin/pendaftaran',location.origin);
    if (after) url.searchParams.set('setelah',after);
    const response = await fetch(url);
    if (response.status === 401) return location.replace('/login-admin.html');
    if (!response.ok) throw Error();
    const {pendaftar, berikutnya} = await response.json();
    const items = pendaftar.map(registrationRow);
    if (after) list.append(...items);
    else list.replaceChildren(...items);
    nextReceipt = berikutnya;
    more.hidden = !nextReceipt;
    shownCount();
  } catch { message.textContent = 'Daftar belum bisa dimuat. Periksa koneksi lalu coba lagi.'; }
  finally { refresh.disabled = more.disabled = false; }
}

refresh.addEventListener('click', () => loadRegistrations());
// Continue after the last registration still shown. The saved marker may have been deleted.
more.addEventListener('click', () => loadRegistrations(list.lastElementChild?.dataset.nomor ?? null));

const download = document.querySelector('#unduh-pendaftar');
download.addEventListener('click', async () => {
  download.disabled = true;
  download.textContent = 'Menyiapkan Excel…';
  try {
    const response = await fetch('/api/admin/pendaftaran/excel');
    if (response.status === 401) return location.replace('/login-admin.html');
    if (!response.ok) throw Error();
    // The file holds every photo, so it can be large. Show how much has arrived.
    const total = Number(response.headers.get('Content-Length')) || 0;
    const megabytes = bytes => (bytes / 1048576).toFixed(1).replace('.', ',');
    const parts = [];
    let received = 0;
    let shown = '';
    const reader = response.body.getReader();
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      parts.push(chunk.value);
      received += chunk.value.length;
      const label = total ? `Mengunduh Excel… ${Math.floor(received / total * 100)}%` : `Mengunduh Excel… ${megabytes(received)} MB`;
      if (label !== shown) download.textContent = shown = label;
    }
    const url = URL.createObjectURL(new Blob(parts, { type: response.headers.get('Content-Type') || '' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Pendaftar-PATUA-WANUA-2027.xlsx';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    message.textContent = 'File Excel seluruh pendaftar siap diunduh.';
  } catch {
    message.textContent = 'File Excel belum berhasil diunduh. Silakan coba lagi.';
  } finally {
    download.disabled = false;
    download.textContent = 'Unduh Excel';
  }
});
