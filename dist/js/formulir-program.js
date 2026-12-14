// Pertanyaan tambahan formulir pendaftaran PATUA dan WANUA. Formulir di beranda, server,
// dashboard, dan file Excel semuanya membaca daftar ini, jadi pertanyaan cukup diubah di sini.
//
// Jenis pertanyaan:
//   (biasa)  isian teks; max = jumlah karakter, multiline = kotak teks besar
//   type     'date' (tanggal) atau 'url' (alamat link)
//   options  pilih satu dari daftar
//   choices  pilih satu tombol, misalnya YA atau TIDAK
//   multi    boleh pilih lebih dari satu; other = label isian tambahan untuk jawaban lain
//   optional boleh dikosongkan
//   onlyIf   [nama pertanyaan, jawaban]: hanya ditanyakan jika pertanyaan itu dijawab demikian
// Berkas: pdf = boleh PDF selain foto JPG/PNG.
import { maxImageBytes } from './foto-berita.js';

const identityFiles = [
  { name: 'ktp', label: 'Foto KTP' },
  { name: 'pas_foto', label: 'Pas foto (bukan selfie)' }
];

export const programForms = {
  PATUA: {
    title: 'Data usaha tani PATUA',
    requirements: [
      'Peserta diutamakan berusia maksimal 50 tahun.',
      'Tergabung dalam kelompok tani/gabungan kelompok tani.',
      'Konsisten membudidayakan salah satu komoditas pertanian: cabai, tomat, bawang merah, padi, atau jagung.',
      'Diutamakan memiliki luasan lahan aktif minimal 1 hektare dalam 1 hamparan.',
      'Kooperatif, komunikatif, dan bersedia untuk terus belajar.',
      'Bersedia mengikuti seluruh rangkaian kegiatan pelatihan PATUA.'
    ],
    fields: [
      { name: 'jenis_kelamin', label: 'Jenis kelamin', choices: ['Laki-laki', 'Perempuan'] },
      { name: 'kelompok_tani', label: 'Nama kelompok tani', max: 150 },
      { name: 'jabatan', label: 'Jabatan di kelompok tani', hint: 'Misalnya ketua, sekretaris, atau anggota.', max: 100 },
      { name: 'komoditas_utama', label: 'Komoditas utama', hint: 'Boleh memilih lebih dari satu.',
        multi: ['Cabai rawit', 'CMK', 'Bawang merah', 'Tomat', 'Padi', 'Jagung', 'Tanaman hortikultura lainnya'], other: 'Komoditas lain (jika ada)' },
      { name: 'alamat', label: 'Alamat lengkap', max: 300, multiline: true },
      { name: 'lahir', label: 'Tanggal lahir', type: 'date' },
      { name: 'luas_lahan', label: 'Luas lahan (hektare)', hint: 'Misalnya 1,5.', max: 60 },
      { name: 'produktivitas', label: 'Tingkat produktivitas per siklus tanam (kg/ha)', hint: 'Misalnya 6.000 kg/ha.', max: 120 },
      { name: 'omzet', label: 'Omzet atau pendapatan per tahun', hint: 'Misalnya Rp120.000.000.', max: 120 },
      { name: 'kepemilikan_lahan', label: 'Kepemilikan lahan', hint: 'Boleh memilih lebih dari satu.', multi: ['Milik sendiri', 'Sewa', 'Pinjam'] },
      { name: 'binaan', label: 'Apakah Anda binaan dinas atau instansi lain?', hint: 'Jika ya, sebutkan dinas atau instansinya. Jika tidak, tulis "Tidak".', max: 200 },
      { name: 'sosmed', label: 'Akun media sosial (jika ada)', hint: 'Facebook, Instagram, dan sebagainya. Kosongkan jika belum ada.', max: 500, optional: true },
      { name: 'komitmen', label: 'Apakah Anda bersedia berkomitmen mengikuti rangkaian program pelatihan dan pendampingan PATUA secara aktif?', choices: ['YA', 'TIDAK'] }
    ],
    files: [
      ...identityFiles,
      { name: 'legalitas_lahan', label: 'Legalitas lahan', hint: 'Sertifikat tanah, surat keterangan kepemilikan lahan, surat sewa lahan, dan sebagainya.', pdf: true },
      { name: 'foto_lahan', label: 'Foto lahan' },
      { name: 'sertifikat_kelompok_tani', label: 'Sertifikat pengukuhan/pembentukan kelompok tani', pdf: true }
    ]
  },
  WANUA: {
    title: 'Data usaha WANUA',
    requirements: [
      'Peserta diutamakan berusia maksimal 50 tahun.',
      'Peserta diutamakan pemilik (owner) usaha dan tidak diwakilkan.',
      'Memiliki usaha yang telah dijalankan secara aktif minimal selama 1 (satu) tahun.',
      'Jenis usaha: makanan minuman olahan; biji kopi dan olahannya; rempah dan olahannya; kerajinan/kriya; kain wastra/fashion design/ready to wear; body care & beauty.',
      'Memiliki legalitas usaha minimal NIB/P-IRT.',
      'Memiliki akun media sosial aktif.',
      'Peserta yang memiliki kelompok usaha menjadi nilai tambah.',
      'Kooperatif, komunikatif, dan bersedia untuk terus belajar.',
      'Bersedia mengikuti seluruh rangkaian kegiatan pelatihan WANUA.'
    ],
    fields: [
      { name: 'usaha', label: 'Nama usaha', hint: 'Tulis lengkap jika ada PT, CV, UD, dan sebagainya.', max: 150 },
      { name: 'merek', label: 'Nama brand/merek dagang', max: 120 },
      { name: 'komoditas', label: 'Komoditas usaha', options: ['Makanan minuman olahan', 'Biji kopi dan olahannya', 'Rempah dan olahannya',
        'Kerajinan/Kriya/Home Decor', 'Kain wastra/fashion/Ready to Wear', 'Body care & Beauty'] },
      { name: 'deskripsi', label: 'Deskripsi usaha/produk', hint: 'Misalnya varian sambal, keripik, dan sebagainya.', max: 1000, multiline: true },
      { name: 'alamat', label: 'Alamat lengkap', max: 300, multiline: true },
      { name: 'lahir', label: 'Tanggal lahir', type: 'date' },
      { name: 'lama_usaha', label: 'Lama berdirinya usaha', hint: 'Misalnya 3 tahun.', max: 60 },
      { name: 'produksi', label: 'Jumlah produksi per bulan', hint: 'Misalnya 500 bungkus.', max: 120 },
      { name: 'omzet', label: 'Omzet atau pendapatan per bulan', hint: 'Misalnya Rp15.000.000.', max: 120 },
      { name: 'link_foto_produk', label: 'Link Google Drive foto-foto produk utama', hint: 'Pastikan link dapat dibuka oleh siapa saja yang memiliki link.', max: 500, type: 'url' },
      { name: 'binaan', label: 'Apakah Anda binaan dinas atau instansi lain?', hint: 'Jika ya, sebutkan dinas atau instansinya. Jika tidak, tulis "Tidak".', max: 200 },
      { name: 'sosmed', label: 'Link akun media sosial usaha', hint: 'Facebook, Instagram, TikTok, dan sebagainya.', max: 500 },
      { name: 'ecommerce', label: 'Akun e-commerce usaha (jika ada)', hint: 'Shopee, Tokopedia, dan sebagainya. Kosongkan jika belum ada.', max: 500, optional: true },
      { name: 'kelompok', label: 'Apakah Anda memiliki kelompok usaha?', choices: ['YA', 'TIDAK'] },
      { name: 'nama_kelompok', label: 'Nama kelompok usaha', max: 150, optional: true, onlyIf: ['kelompok', 'YA'] },
      { name: 'komitmen', label: 'Apakah Anda bersedia berkomitmen mengikuti rangkaian program pelatihan dan pendampingan WANUA secara aktif?', choices: ['YA', 'TIDAK'] }
    ],
    files: [
      ...identityFiles,
      { name: 'legalitas', label: 'Sertifikat/legalitas usaha', hint: 'NIB, sertifikat halal, P-IRT, BPOM, dan sebagainya.', pdf: true },
      { name: 'katalog', label: 'Katalog produk (jika ada)', pdf: true, optional: true },
      { name: 'area_produksi', label: 'Foto area produksi/rumah produksi' },
      { name: 'sertifikat_kelompok', label: 'Sertifikat kelompok usaha (jika ada)', pdf: true, optional: true, onlyIf: ['kelompok', 'YA'] }
    ]
  }
};

// Foto dikecilkan di browser sebelum dikirim, sehingga muat dalam maxImageBytes.
export const maxDocumentSide = 1600;
export const maxOriginalImageBytes = 25 * 1024 * 1024;
export const maxPdfBytes = 5 * 1024 * 1024;
export const maxProgramUploadBytes = Math.max(...Object.values(programForms).map(form =>
  form.files.reduce((total, file) => total + (file.pdf ? maxPdfBytes : maxImageBytes), 0)));

// Jawaban pilihan ganda disimpan sebagai daftar; di Excel dan dashboard ditulis dipisah koma.
export const answerText = value => Array.isArray(value) ? value.join(', ') : value ?? '';
