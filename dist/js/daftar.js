const registration = document.querySelector('#form-daftar');
const submitRegistration = registration.querySelector('button');
const result = document.querySelector('#hasil-daftar');
const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const liveServer = ['http://127.0.0.1:5500', 'http://localhost:5500'].includes(location.origin);
const localServer = 'http://127.0.0.1:52104';
let requestId;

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

registration.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitRegistration.disabled) return;
  submitRegistration.disabled = true;
  result.textContent = 'Menyimpan pendaftaran…';
  try {
    requestId ??= crypto.randomUUID();
    const response = await fetch(registration.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(registration)), requestId })
    });
    if ([404, 405].includes(response.status)) {
      if (localPreview && !liveServer) return showLocalRegistration();
      throw new Error('Layanan pendaftaran belum tersedia di alamat ini. Hubungi pengelola program.');
    }
    if (response.status === 422) {
      registration.elements.whatsapp.focus();
      throw new Error('Periksa nomor WhatsApp Anda. Contoh nomor Indonesia 0812 3456 7890. Untuk nomor luar negeri, awali dengan + dan kode negara.');
    }
    if (!response.ok) throw new Error(response.status === 400 ? 'Periksa kembali isian formulir.' : 'Server belum dapat menyimpan pendaftaran. Silakan coba lagi.');
    const receipt = await response.json();
    registration.hidden = true;
    result.textContent = 'Pendaftaran ' + receipt.program + ' 2027 Anda sudah diterima. Simpan nomor bukti ' + receipt.nomor + '.';
    result.focus();
  } catch (error) {
    if (error instanceof TypeError && liveServer) {
      result.textContent = 'Server pendaftaran lokal belum dapat dihubungi. Jalankan npm.cmd start di folder patua-wanua, lalu klik Kirim pendaftaran lagi. Isian Anda tetap tersedia.';
    } else {
      result.textContent = error instanceof TypeError ? 'Server belum dapat dihubungi. Silakan coba lagi.' : error.message;
    }
    submitRegistration.disabled = false;
  }
});

enableRegistration();
