# Database PATUA/WANUA

## Menerbitkan situs di Render

1. Simpan versi terbaru proyek di repositori Git pribadi yang bisa diakses Render. Sertakan `src`, `dist` (termasuk video), berkas Node.js di direktori utama, `package.json`, `package-lock.json`, dan `render.yaml`. Kredensial dan cadangan database disimpan terpisah.
2. Di Render, pilih **New → Blueprint** dan hubungkan repositori tersebut. Render membaca `render.yaml` dan menawarkan satu layanan web serta satu database PostgreSQL di Singapura. Konfigurasi ini memakai **dua layanan berbayar** untuk pemakaian berkelanjutan. Periksa biaya di layar sebelum menyetujui pemasangan. [Dokumentasi Blueprint Render](https://render.com/docs/blueprint-spec)
3. Saat diminta mengisi `ADMIN_PASSWORD`, tentukan kata sandi awal tepat 8 karakter dan simpan di pengelola kata sandi. Lanjutkan pemasangan. Saat layanan berstatus **Live**, buka alamat HTTPS yang tertera. Pilih **Admin** di bagian bawah beranda atau tambahkan `/admin` ke alamat situs. Nama pengguna awal adalah **admin.patua**.
4. Untuk memeriksa pemasangan, buka beranda, putar video dan masuk ke dashboard. Coba formulir pendaftaran dengan data contoh dan periksa nomor buktinya. Alamat `/healthz` menampilkan `OK` jika aplikasi berhasil menghubungi PostgreSQL.

Database baru otomatis berisi konten awal, peta, foto, dan video dari proyek. Untuk membawa perubahan dashboard atau pendaftaran yang sudah tersimpan di komputer, ikuti bagian pemindahan data sebelum mulai memakai situs publik.

### Akun admin di situs online

Untuk mengganti kata sandi, masuk ke dashboard dan pilih **Ubah kata sandi**. Kalau lupa, hubungi pengelola hosting dan minta tautan melalui saluran pribadi. Setelah membuka tautan, pilih kata sandi baru, lalu masuk kembali.

Untuk pengelola hosting, buka **Shell** pada layanan web dan jalankan `npm run hosting:pulihkan`. Berikan tautan secara pribadi kepada pemilik akun setelah memastikan identitasnya. Tautan berlaku 10 menit dan hanya bisa digunakan sekali. Pembuatan tautan baru membatalkan tautan sebelumnya. Kata sandi awal dari konfigurasi dipakai hanya saat membuat akun pertama.

### Menggunakan domain sendiri atau hosting Node.js lain

Pada Render, daftarkan domain di **Custom Domains**, arahkan DNS sesuai instruksi Render, dan tunggu HTTPS aktif. Kemudian isi `PUBLIC_ORIGIN` dengan alamat HTTPS utama, misalnya `https://patua.example.org`, dan terapkan perubahan. Gunakan alamat utama tersebut untuk masuk dan mendaftar. Tanpa domain sendiri, aplikasi memakai alamat HTTPS bawaan Render. [Pengaturan domain Render](https://render.com/docs/custom-domains) · [Variabel lingkungan Render](https://render.com/docs/environment-variables)

Untuk penyedia lain gunakan Node.js 24 dan PostgreSQL dengan penyimpanan persisten. Sediakan HTTPS dan teruskan header `Host` asli melalui proksi. Jalankan satu proses web karena sesi admin disimpan di memori. Setelah layanan dimulai ulang, admin perlu masuk kembali.

| Pengaturan hosting | Nilai |
| --- | --- |
| Perintah build | `npm ci --omit=dev && npm run build` |
| Perintah mulai | `npm run start:hosting` |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Alamat koneksi privat PostgreSQL yang diberikan penyedia. Untuk koneksi eksternal, ikuti pengaturan TLS dan sertifikat penyedia. Akun database perlu izin membuat dan mengubah tabel di skema aplikasi. |
| `PUBLIC_ORIGIN` | Alamat HTTPS utama situs, tanpa jalur. Opsional pada domain bawaan Render. |
| `ADMIN_PASSWORD` | Rahasia untuk membuat akun dashboard pertama |
| `PORT` | Port dari penyedia hosting. Nilai bawaan aplikasi adalah 8080. |

### Memindahkan data lokal

Jika situs harus membawa data yang sudah ada, buat database hosting kosong terlebih dahulu. Di pgAdmin, pilih database lokal `patua_wanua`, gunakan **Backup** dengan format **Custom**, lalu **Restore** ke database tujuan yang masih kosong. Sertakan isi dan struktur tabel. Lewati pemulihan pemilik objek dan hak akses lama (**No owner** dan **No privileges/ACL**). Jika memakai koneksi eksternal untuk migrasi, batasi akses database pada alamat IP teknisi selama pemindahan. Cadangan berisi data pendaftar dan informasi akun sehingga harus disimpan secara pribadi.

Setelah restore, hubungkan layanan web ke database hasil pemindahan melalui `DATABASE_URL`. Bandingkan jumlah pendaftaran, periksa media, dan masuk dengan akun dashboard lama. Untuk situs yang sudah menerima pendaftaran, jadwalkan pemindahan saat pengisian formulir dihentikan agar semua data ikut terbawa.

## Pendaftaran peserta

Di **Dashboard → Pendaftar**, pilih **Unduh Excel** untuk mengunduh seluruh pendaftaran PATUA dan WANUA, termasuk halaman sebelumnya. File berisi nomor bukti, program, nama, email, WhatsApp, wilayah, dan waktu pendaftaran dalam WITA. Nomor WhatsApp disimpan sebagai teks di Excel.

Di beranda, pilih **Daftar**, isi formulir, lalu simpan nomor bukti. Setiap pengiriman menyimpan program, nama, email, nomor WhatsApp, kabupaten atau kota, nomor bukti, dan waktu pendaftaran di tabel PostgreSQL `registrations`. Kolom `whatsapp` menyimpan nomor dengan kode negara. Admin dapat melihatnya di **Dashboard → Pendaftar**. Untuk pendaftaran lama yang belum memiliki nomor, dashboard menampilkan **Belum tercatat**.

## Penggunaan lokal di Windows

Dashboard dan situs yang dijalankan dengan F5 atau `npm.cmd start` menggunakan PostgreSQL di komputer Windows pengelola. Database `patua_wanua` mendengarkan di `127.0.0.1` pada port `55432`. Direktori data berada di `%LOCALAPPDATA%\PatuaWanua\postgres`.

## Masuk ke dashboard

1. Buka [halaman admin lokal](http://127.0.0.1:52104/admin).
2. Gunakan nama pengguna awal `admin.patua`. Browser mengingat nama pengguna setelah login berhasil.
3. Masukkan kata sandi Anda. Jika ini pertama kali masuk dan Anda belum tahu kata sandinya, ikuti langkah pemulihan di bawah untuk memilih kata sandi sendiri.

### Jika masih ingat kata sandi

Di dashboard, pilih **Ubah kata sandi**. Isi kata sandi saat ini, masukkan kata sandi baru tepat 8 karakter sebanyak dua kali, lalu pilih **Simpan kata sandi baru**. Pilih **Tampilkan kata sandi** jika ingin memeriksa ejaannya. Setelah itu, masuk kembali. Nama pengguna juga bisa disesuaikan melalui **Ubah nama pengguna** di halaman yang sama.

### Jika lupa kata sandi

1. Pada komputer pengelola, masuk ke akun Windows yang digunakan saat pemasangan dashboard.
2. Di halaman masuk, pilih **Lupa kata sandi?** lalu **Pulihkan dengan Windows**. Jika browser meminta izin membuka aplikasi, pilih **Buka**. Jendela yang sama tersedia dari menu **Mulai** dengan nama **Pulihkan Akun PATUA WANUA**.
3. Ketik kata sandi baru dua kali dan pilih **Simpan kata sandi**. Setelah muncul pemberitahuan berhasil, kembali ke halaman masuk. Nama pengguna tercantum pada pemberitahuan.

Perubahan berlaku untuk akun dashboard. Semua sesi dashboard sebelumnya akan meminta login kembali.

## Catatan untuk teknisi

Jika browser menampilkan `ERR_CONNECTION_REFUSED`, jalankan `npm.cmd start` di terminal proyek dan biarkan terminal itu terbuka selama dashboard digunakan. Buka alamat yang tercetak di terminal, lalu pilih **Admin** di bagian bawah beranda. Langkah ini juga menjalankan PostgreSQL jika diperlukan.

Untuk mengelola database dengan pgAdmin, jalankan `npm.cmd run db:start` dari terminal proyek untuk memastikan PostgreSQL aktif. Gunakan host dan port di atas, database `patua_wanua`, serta nama pengguna `patua_owner`. Perintah `npm.cmd run sandi-db` menyalin kata sandi pengelola database. Kedua perintah penyalinan sandi membuka kredensial yang dienkripsi untuk akun Windows yang melakukan pemasangan. Aplikasi memakai akun database tersendiri, `patua_app`.

## Isi dan pemasangan

| Tabel | Isi |
| --- | --- |
| `site_content` | Konten dan revisi setiap bagian, termasuk data PATUA/WANUA per wilayah |
| `registrations` | Pendaftaran beserta nomor bukti dan waktu pendaftaran |
| `media` | Isi asli foto, logo, video, dan peta beserta jalur berkas |
| `admin_account` | Nama pengguna dashboard, salt, dan hash scrypt |

Untuk memasang di komputer Windows x64 lain, jalankan `npm.cmd ci`, `npm.cmd run db:setup`, lalu `npm.cmd start`. Pemasangan mengimpor data dari SQLite lama jika tersedia dan mengisi media dari folder `dist`. Menjalankan pemasangan kembali mempertahankan baris yang sudah ada di PostgreSQL. Setiap pemasangan baru menghasilkan kredensial acak sendiri.

Folder `dist` memuat salinan untuk pratinjau HTML statis. Jika memakai Live Server di VS Code pada `http://127.0.0.1:5500` atau `http://localhost:5500`, jalankan juga `npm.cmd start` di folder proyek. Formulir dapat diisi di halaman Live Server dan mengirim pendaftaran ke server lokal di port 52104. Nomor bukti muncul di halaman yang sama. Untuk mengelola data, buka dashboard melalui server proyek.
