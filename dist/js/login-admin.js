const form = document.querySelector('#login');
const username = document.querySelector('#admin-user');
const password = document.querySelector('#admin-password');
const submit = form.querySelector('button');
const message = document.querySelector('#login-status');
try {
  username.value = localStorage.getItem('patua-username') || username.defaultValue;
  if (sessionStorage.getItem('patua-account-updated')) {
    message.textContent = 'Kata sandi sudah diperbarui. Silakan masuk kembali.';
    sessionStorage.removeItem('patua-account-updated');
  }
} catch { /* Login tetap tersedia saat penyimpanan browser dibatasi. */ }

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  message.textContent = 'Memeriksa akun…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('/api/admin/session', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.value.trim(), password: password.value })
    });
    if (response.status === 401) {
      message.textContent = 'Nama pengguna atau kata sandi salah.';
      password.focus();
      password.select();
      return;
    }
    if (response.status === 429) {
      message.textContent = 'Terlalu banyak percobaan masuk. Coba lagi dalam satu menit.';
      return;
    }
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) throw Error();
    try { localStorage.setItem('patua-username', username.value.trim()); } catch {}
    form.reset();
    message.textContent = 'Akun terverifikasi. Membuka dashboard…';
    location.replace('admin.html');
  } catch {
    message.textContent = controller.signal.aborted
      ? 'Server belum merespons setelah 15 detik. Periksa koneksi Anda, lalu coba lagi.'
      : 'Dashboard belum bisa dihubungi. Coba lagi sebentar atau hubungi pengelola situs.';
  } finally {
    clearTimeout(timeout);
    submit.disabled = false;
  }
});
