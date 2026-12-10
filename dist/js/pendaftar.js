const list = document.querySelector('#daftar-pendaftar');
const message = document.querySelector('#status-pendaftar');
const refresh = document.querySelector('#perbarui-pendaftar');
const more = document.querySelector('#lanjut-pendaftar');
const formatDate = new Intl.DateTimeFormat('id-ID', {
  timeZone:'Asia/Makassar', dateStyle:'medium', timeStyle:'short'
});
let nextReceipt = null;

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
  item.append(name,email,whatsapp,program,receipt);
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
    message.textContent = list.childElementCount
      ? 'Menampilkan ' + list.childElementCount + ' pendaftar, mulai dari yang terbaru.'
      : 'Belum ada pendaftaran yang masuk.';
  } catch { message.textContent = 'Daftar belum bisa dimuat. Periksa koneksi lalu coba lagi.'; }
  finally { refresh.disabled = more.disabled = false; }
}

refresh.addEventListener('click', () => loadRegistrations());
more.addEventListener('click', () => loadRegistrations(nextReceipt));

const download = document.querySelector('#unduh-pendaftar');
download.addEventListener('click', async () => {
  download.disabled = true;
  download.textContent = 'Menyiapkan Excel…';
  try {
    const response = await fetch('/api/admin/pendaftaran/excel');
    if (response.status === 401) return location.replace('/login-admin.html');
    if (!response.ok) throw Error();
    const url = URL.createObjectURL(await response.blob());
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
