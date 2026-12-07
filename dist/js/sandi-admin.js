import { validNewPassword } from './aturan-sandi.js';

const form = document.querySelector('.account-form');
const endpoint = '/api/admin/account';
const statusLine = form.querySelector('[role=status]');
const submit = form.querySelector('[type=submit]');
const fields = form.elements;

async function loadAccount() {
  try {
    const response = await fetch(endpoint);
    if (response.status === 401) { location.replace('login-admin.html'); return; }
    if (!response.ok) throw Error();
    fields.username.value = (await response.json()).username;
    submit.disabled = false;
  } catch { statusLine.textContent = 'Akun belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.'; }
}
loadAccount();
fields.username.addEventListener('invalid', () => { fields.username.closest('details').open = true; });
document.querySelector('#lihat-sandi').addEventListener('change', event => {
  for (const input of [fields.password, fields.newPassword, fields.confirmPassword]) {
    input.type = event.target.checked ? 'text' : 'password';
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const newPassword = fields.newPassword.value;
  if (newPassword !== fields.confirmPassword.value) {
    statusLine.textContent = 'Kedua isian kata sandi baru harus sama.';
    fields.confirmPassword.focus();
    return;
  }
  const data = {username:fields.username.value.trim(), password:fields.password.value, newPassword};
  if (!validNewPassword(newPassword)) {
    statusLine.textContent = 'Gunakan tepat 8 karakter untuk kata sandi baru.';
    fields.newPassword.focus();
    return;
  }
  submit.disabled = true;
  statusLine.textContent = 'Menyimpan kata sandi…';
  try {
    const response = await fetch(endpoint, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)});
    if ([400,401].includes(response.status)) throw Error('Periksa kata sandi saat ini. Jika Anda sudah keluar, masuk kembali.');
    if (response.status === 429) throw Error('Terlalu banyak percobaan. Coba lagi dalam satu menit.');
    if (response.status === 422) throw Error('Periksa panjang kata sandi baru dan format isian.');
    if (!response.ok) throw Error('Perubahan belum tersimpan. Muat ulang halaman lalu coba lagi.');
    const {username} = await response.json();
    try {
      localStorage.setItem('patua-username',username);
      sessionStorage.setItem('patua-account-updated','1');
    } catch {}
    form.reset();
    location.replace('login-admin.html');
  } catch (error) { statusLine.textContent = error instanceof TypeError ? 'Belum bisa menyimpan. Periksa apakah dashboard masih terbuka, lalu coba lagi.' : error.message; }
  finally { submit.disabled = false; }
});
