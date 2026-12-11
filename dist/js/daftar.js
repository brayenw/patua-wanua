const registration = document.querySelector('#form-daftar');
const submitRegistration = registration.querySelector('button');
const result = document.querySelector('#hasil-daftar');
const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const liveServer = ['http://127.0.0.1:5500', 'http://localhost:5500'].includes(location.origin);
const localServer = 'http://127.0.0.1:52104';
const photoInput = registration.elements.foto;
const photoPreview = registration.querySelector('.registration-preview');
const photoStatus = document.querySelector('#status-foto');
const imageTools = import(new URL('perkecil-gambar.js', document.currentScript.src)).catch(() => null);
const maxPhotoBytes = 2 * 1024 * 1024;
const maxThumbBytes = 200 * 1024;
let requestId;
let preparedPhoto = null;

// Shrink the photo before sending. Re-encoding also removes the location saved by a phone camera.
async function preparePhoto(file) {
  const tools = await imageTools;
  // Without the helper the original photo is sent, still within the 2 MB limit.
  if (!tools) return { photo: file, thumbnail: null, formatBytes: bytes => Math.ceil(bytes / 1024) + ' KB' };
  const { shrinkImage, formatBytes } = tools;
  const photo = await shrinkImage(file, 1280, { reencode: true });
  const small = await shrinkImage(file, 320, { reencode: true });
  return { photo, thumbnail: small !== file && small.size <= maxThumbBytes ? small : null, formatBytes };
}

photoInput.addEventListener('change', () => {
  photoInput.setCustomValidity('');
  URL.revokeObjectURL(photoPreview.src);
  photoPreview.hidden = true;
  photoStatus.textContent = '';
  const file = photoInput.files[0];
  if (!file) return (preparedPhoto = null);
  if (!['image/jpeg', 'image/png'].includes(file.type)) {
    preparedPhoto = null;
    photoInput.setCustomValidity('Pilih foto berformat JPG atau PNG.');
    photoStatus.textContent = 'Format foto harus JPG atau PNG.';
    return;
  }
  photoStatus.textContent = 'Menyiapkan foto…';
  const current = preparedPhoto = preparePhoto(file);
  current.then(({ photo, formatBytes }) => {
    if (preparedPhoto !== current) return;
    if (photo.size > maxPhotoBytes) {
      photoInput.setCustomValidity('Foto terlalu besar. Pilih foto lain.');
      photoStatus.textContent = 'Foto ' + formatBytes(photo.size) + ' masih melebihi batas 2 MB. Pilih foto lain.';
      return;
    }
    photoPreview.src = URL.createObjectURL(photo);
    photoPreview.alt = 'Pratinjau foto ' + file.name;
    photoPreview.hidden = false;
    photoStatus.textContent = photo === file ? 'Foto siap dikirim (' + formatBytes(photo.size) + ').'
      : 'Foto siap dikirim, dikecilkan dari ' + formatBytes(file.size) + ' menjadi ' + formatBytes(photo.size) + '.';
  }, () => {
    if (preparedPhoto === current) photoStatus.textContent = 'Foto belum bisa dibaca. Coba pilih foto lain.';
  });
});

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

const uploadTimeout = 120_000;
// The photo either never finished uploading (slow connection) or reached the server,
// which then did not answer (server busy). Each case gets its own advice.
const slowUploadMessage = 'Foto belum selesai terkirim karena koneksi internet lambat. Isian Anda tetap tersedia. Coba pindah ke jaringan yang lebih stabil, lalu klik Kirim pendaftaran lagi; pendaftaran tidak akan tercatat dua kali.';
const slowServerMessage = 'Foto sudah terkirim, tetapi server belum memberi jawaban. Isian Anda tetap tersedia. Tunggu beberapa menit, lalu klik Kirim pendaftaran lagi; pendaftaran tidak akan tercatat dua kali.';

// XMLHttpRequest reports upload progress, so a slow connection shows how far the photo is.
function sendRegistration(url, body) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.timeout = uploadTimeout;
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
  result.textContent = 'Menyiapkan foto…';
  try {
    if (!preparedPhoto) throw new Error('Pilih foto produk atau komoditas terlebih dahulu.');
    const { photo, thumbnail } = await preparedPhoto;
    if (photo.size > maxPhotoBytes) {
      photoInput.focus();
      throw new Error('Foto melebihi batas 2 MB. Pilih foto lain.');
    }
    requestId ??= crypto.randomUUID();
    const body = new FormData(registration);
    body.set('foto', photo, photo.name);
    if (thumbnail) body.set('foto_kecil', thumbnail, 'kecil.jpg');
    body.set('requestId', requestId);
    result.textContent = 'Mengunggah foto dan data… 0%';
    const response = await sendRegistration(registration.action, body);
    if ([404, 405].includes(response.status)) {
      if (localPreview && !liveServer) return showLocalRegistration();
      throw new Error('Layanan pendaftaran belum tersedia di alamat ini. Hubungi pengelola program.');
    }
    if (response.status === 422) {
      registration.elements.whatsapp.focus();
      throw new Error('Periksa nomor WhatsApp Anda. Contoh nomor Indonesia 0812 3456 7890. Untuk nomor luar negeri, awali dengan + dan kode negara.');
    }
    if ([413, 415].includes(response.status)) {
      photoInput.focus();
      throw new Error(response.status === 413 ? 'Foto melebihi batas 2 MB. Pilih foto lain.' : 'Format foto harus JPG atau PNG. Pilih foto lain.');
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
