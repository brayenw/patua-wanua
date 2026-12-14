# Database PATUA/WANUA

## Deploy dari GitHub ke Dokploy di VPS IDCloudHost

Satu proyek Dokploy berisi dua layanan di server yang sama, yaitu aplikasi Node.js 24 dan database PostgreSQL. Beranda, formulir, dan dashboard `/admin` memakai satu domain HTTPS. GitHub menyimpan kode dan aset bawaan. PostgreSQL menyimpan pendaftaran, akun admin, perubahan konten, dan unggahan media.

### 1. Siapkan repositori dan panel Dokploy

1. Di VS Code, buka folder `patua-wanua`. Simpan perubahan dan commit ke branch `main`. Gunakan **Publish to GitHub** untuk publikasi pertama atau **Push** jika repositori sudah terhubung. Di GitHub, cek bahwa `package.json`, `package-lock.json`, `preview.mjs`, `siapkan-hosting.mjs`, `src/`, dan `dist/` ada di branch itu. Simpan perubahan header dan footer di `src/komponen/` karena build menyusun ulang `dist/index.html`.
2. Jika panel Dokploy sudah berjalan, lanjutkan ke langkah 2. Untuk VPS baru, Dokploy menyebut minimum **2 GB RAM dan 30 GB disk**. Dari pilihan IDCloudHost sebelumnya, disk **40 GB** memenuhi batas tersebut. Ubuntu 24.04 LTS tercantum dalam daftar distribusi yang telah diuji Dokploy. [Persyaratan dan instalasi resmi](https://docs.dokploy.com/docs/core/installation)
3. Dari PowerShell, masuk ke VPS dengan `ssh -i "$env:USERPROFILE\.ssh\id_ed25519_patua_wanua" brayen@IP_PUBLIK_VPS`. Ganti `IP_PUBLIK_VPS` dengan IPv4 dari IDCloudHost dan sesuaikan nama pengguna jika perlu. Di terminal **Ubuntu VPS**, jalankan perintah berikut untuk instalasi pertama pada server baru. [Instalasi Dokploy](https://docs.dokploy.com/docs/core/installation)

   ```sh
   curl -fsSL https://dokploy.com/install.sh -o /tmp/install-dokploy.sh
   sudo sh /tmp/install-dokploy.sh
   ```

4. Buka `http://IP_PUBLIK_VPS:3000` dan buat akun pengelola Dokploy. Untuk penyiapan awal, izinkan port 3000 dari IP pengelola. Port 80 dan 443 digunakan untuk situs dan sertifikat. Aktifkan HTTPS pada panel sebelum memasukkan kredensial produksi. [Pengaturan awal panel](https://docs.dokploy.com/docs/core/installation)

### 2. Hubungkan GitHub dan buat PostgreSQL

1. Di panel Dokploy buka **Git → GitHub → Create GitHub App**. Gunakan nama app yang unik, klik **Install**, lalu berikan akses ke repositori PATUA WANUA melalui **Only select repositories → Install & Authorize**. Jika GitHub sudah terhubung, cukup pastikan repositori muncul di pemilih Dokploy. [Integrasi GitHub](https://docs.dokploy.com/docs/core/github)
2. Buka **Projects**, buat proyek `patua-wanua`, lalu pilih environment produksi. Tambah layanan **PostgreSQL**, isi nama database `patua_wanua`, buat kredensial database, dan klik **Deploy**. Tunggu sampai siap. Gunakan penyimpanan persisten untuk layanan ini.
3. Pada layanan PostgreSQL, salin **Internal Connection URL**. Alamat ini menjadi `DATABASE_URL` aplikasi. Biarkan **External Port** kosong. Koneksi antarlayanan menggunakan nama host internal yang dibuat Dokploy. [Koneksi internal database](https://docs.dokploy.com/docs/core/databases/connection)
4. **Jika pendaftar atau unggahan lokal harus ikut online**, pulihkan cadangan PostgreSQL lokal ke database tujuan yang masih kosong **sebelum deploy aplikasi pertama**. Ikuti [langkah pemindahan data lokal](#memindahkan-data-lokal). Untuk peluncuran dengan data awal repositori, langsung lanjut ke langkah 3.

### 3. Buat aplikasi dan isi konfigurasi

Di proyek dan environment yang sama, tambah **Application** bernama `patua-wanua-web`. Pada **Source**, pilih **GitHub**, repositori PATUA WANUA, branch `main`, dan **Build Path** `/` jika `package.json` terlihat di halaman utama repositori. Jika GitHub menampilkan folder pembungkus, pilih folder yang berisi `package.json`. Pilih **Build Type → Railpack** dan simpan. Proyek ini memakai satu replika aplikasi karena sesi login admin tersimpan di memori proses. [Build Type Dokploy](https://docs.dokploy.com/docs/core/applications/build-type)

Pada tab **Environment** aplikasi, isi pengaturan berikut. Ganti ketiga nilai bertanda kurung sudut sebelum menyimpan. Gunakan pengelola kata sandi untuk membuat dan menyimpan sandi admin awal acak **tepat 8 karakter**, sesuai validasi aplikasi saat ini.

```dotenv
NODE_ENV=production
PORT=8080
PUBLIC_ORIGIN=https://<domain-website-anda>
DATABASE_URL=<salin-Internal-Connection-URL-PostgreSQL>
ADMIN_USERNAME=admin.patua
ADMIN_PASSWORD=<sandi-awal-tepat-8-karakter>
```

Dokploy membaca `railpack.json` di direktori utama repositori. Konfigurasi itu memasang dependensi produksi, menjalankan build, lalu memulai aplikasi dengan `npm run start:hosting`. Node.js 24 ditentukan dalam `package.json`. Contoh `PUBLIC_ORIGIN` adalah `https://program.example.org`. Isi dengan domain utama situs, tanpa `/admin`. Saat startup, aplikasi menyiapkan tabel dan konten awal. Pada database hasil migrasi, gunakan akun dashboard yang sudah ada. [Konfigurasi Railpack](https://railpack.com/config/file/) · [Versi Node.js](https://railpack.com/languages/node/)

Jika memakai kolom kredensial terpisah dari Dokploy, hapus `DATABASE_URL` dari Environment aplikasi dan gunakan blok pengganti berikut. Pertahankan `NODE_ENV=production` dan pengaturan domain serta admin di atas. Salin nama host internal persis dari layanan PostgreSQL dan masukkan kata sandi database asli. Simpan lalu **Redeploy** aplikasi. Jika kedua cara terisi, aplikasi memakai `DATABASE_URL`. [Kredensial internal Dokploy](https://docs.dokploy.com/docs/core/databases/connection)

```dotenv
PGHOST=<Internal Host>
PGPORT=5432
PGDATABASE=patua_wanua
PGUSER=<User>
PGPASSWORD=<Password database>
```

### 4. Pasang domain, deploy, lalu uji

1. Di pengelola DNS domain Anda, buat record **A** untuk nama situs menuju **IPv4 publik VPS**. Misalnya, untuk `program.example.org`, isi nama record `program` pada zona `example.org`.
2. Di aplikasi Dokploy, buka **Domains → Add Domain**. Isi **Host** dengan nama domain saja, **Path** dengan `/`, dan **Container Port** dengan **8080**. Aktifkan **HTTPS**, pilih **Let's Encrypt**, lalu simpan. [Konfigurasi domain Dokploy](https://docs.dokploy.com/docs/core/domains)
3. Klik **Deploy**. Di **Deployments / Logs**, tunggu build selesai dan cari pesan `Database hosting siap.`. Buka `https://DOMAIN-ANDA/healthz`. Respons **OK** berarti aplikasi berhasil menghubungi PostgreSQL.
4. Buka beranda dan kirim satu pendaftaran uji. Simpan nomor buktinya. Masuk ke `https://DOMAIN-ANDA/admin`, cek nomor yang sama di **Pendaftar**, lalu coba **Unduh Excel**. Periksa pemutaran video dan tampilan foto di beranda.
5. Di layanan PostgreSQL, jadwalkan **Backups** ke penyimpanan S3 yang Anda kelola dan uji pemulihan di database terpisah. Untuk pembaruan situs, push perubahan ke branch `main` dan lihat riwayat **Deployments**. [Backup database](https://docs.dokploy.com/docs/core/databases/backups) · [Deploy dari GitHub](https://docs.dokploy.com/docs/core/github)

| Gejala | Yang diperiksa |
| --- | --- |
| Domain menampilkan 502 | Pastikan aplikasi berjalan, `PORT=8080` cocok dengan **Container Port**, lalu baca log startup dan koneksi PostgreSQL. |
| Beranda terbuka tetapi login atau pendaftaran mendapat 403 | Cocokkan `PUBLIC_ORIGIN` dengan alamat HTTPS yang benar-benar dipakai pengguna, termasuk subdomain atau `www`. Simpan perubahan dan deploy ulang. |
| Muncul pesan sandi awal saat startup | Pada database baru, tetapkan `ADMIN_PASSWORD` tepat 8 karakter di Environment aplikasi, simpan, lalu deploy ulang. |
| Situs aktif tetapi daftar pendaftar lama kosong | Periksa database tujuan pada `DATABASE_URL` dan apakah cadangan lokal sudah dipulihkan. Simpan backup terlebih dahulu jika situs sudah menerima pendaftar baru. |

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
| `DRIVE_SCRIPT_URL` | Opsional. Alamat aplikasi web Apps Script yang menyalin foto pendaftar ke Google Drive. |
| `DRIVE_SCRIPT_TOKEN` | Opsional. Rahasia yang sama dengan properti `TOKEN` di Apps Script. |

### Memindahkan data lokal

Jika situs harus membawa data yang sudah ada, buat database hosting kosong terlebih dahulu. Di pgAdmin, pilih database lokal `patua_wanua`, gunakan **Backup** dengan format **Custom**, lalu **Restore** ke database tujuan yang masih kosong. Sertakan isi dan struktur tabel. Lewati pemulihan pemilik objek dan hak akses lama (**No owner** dan **No privileges/ACL**). Jika memakai koneksi eksternal untuk migrasi, batasi akses database pada alamat IP teknisi selama pemindahan. Cadangan berisi data pendaftar dan informasi akun sehingga harus disimpan secara pribadi.

Setelah restore, hubungkan layanan web ke database hasil pemindahan melalui `DATABASE_URL`. Bandingkan jumlah pendaftaran, periksa media, dan masuk dengan akun dashboard lama. Untuk situs yang sudah menerima pendaftaran, jadwalkan pemindahan saat pengisian formulir dihentikan agar semua data ikut terbawa.

## Pendaftaran peserta

Di **Dashboard → Pendaftar**, pilih **Unduh Excel** untuk mengunduh seluruh pendaftaran PATUA dan WANUA, termasuk halaman sebelumnya. File berisi nomor bukti, program, nama, email, WhatsApp, wilayah, waktu pendaftaran dalam WITA, dan foto produk atau komoditas yang ditempel langsung di selnya. Foto disisipkan dalam resolusi aslinya sehingga bisa diperbesar di Excel tanpa masuk dashboard. Karena itu ukuran file bertambah sekitar 100–300 KB per pendaftar yang memiliki foto. Nomor WhatsApp disimpan sebagai teks di Excel.

Di beranda, pilih **Daftar**, isi formulir, lalu simpan nomor bukti. Setiap pengiriman menyimpan program, nama, email, nomor WhatsApp, kabupaten atau kota, foto produk atau komoditas, nomor bukti, dan waktu pendaftaran di tabel PostgreSQL `registrations`. Kolom `whatsapp` menyimpan nomor dengan kode negara. Foto wajib berformat JPG atau PNG. Browser mengecilkannya ke sisi terpanjang 1280 piksel (maksimal 2 MB) dan membuang data lokasi kamera. Isi foto disimpan di tabel `media` dengan jalur `/foto-pendaftar/`, sedangkan kolom `foto` dan `foto_kecil` menyimpan jalurnya. Foto ini tidak dapat dibuka publik; hanya admin yang sudah masuk yang dapat melihatnya. Di hosting, satu alamat jaringan dapat mengirim paling banyak 20 pendaftaran per 10 menit. Admin dapat melihatnya di **Dashboard → Pendaftar**. Tombol **Hapus** di setiap pendaftar menghapus data dan fotonya secara permanen setelah dikonfirmasi; foto yang sama milik pendaftar lain tetap disimpan. Unduh Excel terlebih dahulu jika arsipnya masih dibutuhkan. Untuk pendaftaran lama yang belum memiliki nomor, dashboard menampilkan **Belum tercatat**.

### Salinan foto pendaftar di Google Drive

Server dapat menyalin setiap foto pendaftar ke satu folder Google Drive. Foto tetap tersimpan di database, sehingga dashboard dan Excel tidak berubah. Penyalinan dikerjakan oleh skrip `apps-script/simpan-foto-drive.gs` yang berjalan di akun Google pemilik folder; server tidak memerlukan kata sandi Google.

1. Di Google Drive, buat folder tujuan lalu buka. Salin ID folder dari alamat browser, yaitu bagian setelah `/folders/`.
2. Buka [script.google.com](https://script.google.com) dengan akun yang sama, pilih **Proyek baru**, ganti seluruh isi `Code.gs` dengan isi `apps-script/simpan-foto-drive.gs`, lalu simpan.
3. Buka **Setelan proyek → Properti skrip** dan tambahkan dua properti: `FOLDER_ID` berisi ID folder, dan `TOKEN` berisi rahasia acak panjang. Rahasia dapat dibuat dengan `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
4. Pilih **Terapkan → Deployment baru**, jenis **Aplikasi web**. Isi **Jalankan sebagai: Saya** dan **Yang memiliki akses: Siapa saja**, lalu izinkan akses Drive saat diminta. Salin URL aplikasi web yang berakhiran `/exec`. Membuka URL itu di browser menampilkan `Skrip foto PATUA WANUA aktif.`
5. Di Dokploy, buka **Environment** aplikasi, isi `DRIVE_SCRIPT_URL` dengan URL tersebut dan `DRIVE_SCRIPT_TOKEN` dengan rahasia dari langkah 3, simpan, lalu deploy ulang.

Foto masuk ke subfolder `PATUA` atau `WANUA` dengan nama `nomor bukti - nama - wilayah`. Foto baru dikirim segera setelah pendaftaran tersimpan; foto pendaftar lama ikut disalin bertahap setelah server dimulai. Pengiriman yang gagal dicoba lagi setiap 10 menit dan dicatat di log dengan awalan `Unggah Drive gagal`. Kolom `drive_file` di tabel `registrations` menyimpan ID file Drive. Menghapus pendaftar di dashboard tidak menghapus salinannya di Drive. Jika isi skrip diubah, pilih **Terapkan → Kelola deployment → Edit → Versi baru** agar URL tetap sama.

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
| `registrations` | Pendaftaran beserta nomor bukti, waktu pendaftaran, dan jalur foto produk atau komoditas |
| `media` | Isi asli foto, logo, video, dan peta beserta jalur berkas |
| `admin_account` | Nama pengguna dashboard, salt, dan hash scrypt |

Untuk memasang di komputer Windows x64 lain, jalankan `npm.cmd ci`, `npm.cmd run db:setup`, lalu `npm.cmd start`. Pemasangan mengimpor data dari SQLite lama jika tersedia dan mengisi media dari folder `dist`. Menjalankan pemasangan kembali mempertahankan baris yang sudah ada di PostgreSQL. Setiap pemasangan baru menghasilkan kredensial acak sendiri.

Folder `dist` memuat salinan untuk pratinjau HTML statis. Jika memakai Live Server di VS Code pada `http://127.0.0.1:5500` atau `http://localhost:5500`, jalankan juga `npm.cmd start` di folder proyek. Formulir dapat diisi di halaman Live Server dan mengirim pendaftaran ke server lokal di port 52104. Nomor bukti muncul di halaman yang sama. Untuk mengelola data, buka dashboard melalui server proyek.
