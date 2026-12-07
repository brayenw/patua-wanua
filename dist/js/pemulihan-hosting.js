import { validNewPassword } from './aturan-sandi.js';

const code = location.hash.slice(1);
if (location.hash) history.replaceState(null, '', location.pathname);
const form = document.querySelector('#pulihkan');
if (/^[A-Za-z0-9_-]{32}$/.test(code)) {
  document.querySelector('#bantuan').hidden = true;
  form.hidden = false;
}
const {newPassword, confirmation} = form.elements;
document.querySelector('#lihat').addEventListener('change', event => {
  newPassword.type = confirmation.type = event.target.checked ? 'text' : 'password';
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const status = form.querySelector('[role=status]');
  if (!validNewPassword(newPassword.value)) {
    status.textContent = 'Gunakan tepat 8 karakter untuk kata sandi baru.';
    return newPassword.focus();
  }
  if (newPassword.value !== confirmation.value) {
    status.textContent = 'Kedua isian kata sandi harus sama.';
    return confirmation.focus();
  }
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = 'Menyimpan kata sandi…';
  try {
    const response = await fetch('/api/admin/recovery', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({code, newPassword:newPassword.value})
    });
    if ([401,409].includes(response.status)) {
      status.textContent = 'Tautan sudah kedaluwarsa atau sudah dipakai. Minta tautan baru kepada pengelola hosting.';
      return;
    }
    if (response.status === 429) {
      status.textContent = 'Tunggu satu menit, lalu coba simpan kembali.';
      return;
    }
    if (!response.ok) throw Error();
    const {username} = await response.json();
    try {
      localStorage.setItem('patua-username', username);
      sessionStorage.setItem('patua-account-updated', '1');
    } catch {}
    form.reset();
    location.replace('/login-admin.html');
  } catch { status.textContent = 'Periksa koneksi internet, lalu coba simpan kembali.'; }
  finally { button.disabled = false; }
});
