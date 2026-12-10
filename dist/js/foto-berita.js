export const newsCategories = [
  { id: 'patua', title: 'Berita Patua' },
  { id: 'wanua', title: 'Berita Wanua' },
  { id: 'kegiatan-patua-wanua', title: 'Berita Patua Wanua' }
];

export function newsCategory(id) {
  return newsCategories.find(category => category.id === id) ?? newsCategories[0];
}

export const photos = [
  { id: 'lokakarya', title: 'Lokakarya usaha', alt: 'Peserta berdiskusi mengelilingi meja saat lokakarya usaha.' },
  { id: 'lapangan', title: 'Praktik lapangan PATUA', alt: 'Peserta PATUA berlatih membuat pupuk di lapangan.' },
  { id: 'peserta', title: 'Pelatihan WANUA', alt: 'Foto bersama peserta pelatihan WANUA.' }
];

export function cardPhoto(id, index) {
  return photos.find(photo => photo.id === id) ?? photos[index % photos.length];
}

export function photoPath(photo) {
  return 'gambar/berita-' + photo.id + '.jpg';
}

export const maxMediaBytes = 40 * 1024 * 1024;
// Per-file limits keep pages quick to load. Photos are shrunk in the dashboard first.
export const maxImageBytes = 2 * 1024 * 1024;
export const maxVideoBytes = 20 * 1024 * 1024;
// Foto produk/komoditas dari formulir pendaftaran. Gambar kecil disisipkan ke Excel.
export const maxThumbBytes = 200 * 1024;
export const mediaTypes ={ jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4' };
export const uploadedMediaPath = /^\/media-informasi\/[a-f0-9]{64}\.(jpg|png|mp4)$/;
export const uploadedProfileImage = /^\/media-profil\/[a-f0-9]{64}\.(jpg|png)$/;
