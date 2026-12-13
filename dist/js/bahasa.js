// Switches the public page between Indonesian and English.
// The page is written in Indonesian. In English mode every built-in text that has an entry below
// is replaced, also text that other scripts write later (form messages, map results).
// Content typed by the admin (information cards, profiles) has no entry and stays Indonesian.
(() => {
  const exact = {
    // Header and page
    'PATUA dan WANUA | Sulawesi Utara': 'PATUA and WANUA | North Sulawesi',
    'Ke isi halaman': 'Skip to content',
    'PATUA dan WANUA — beranda': 'PATUA and WANUA — home',
    'Navigasi utama': 'Main navigation',
    'Pendampingan': 'Mentoring',
    'Informasi': 'Information',
    'Direktori profil': 'Profile directory',
    'Peta': 'Map',
    'Daftar': 'Join',
    // Hero
    'Sulawesi Utara': 'North Sulawesi',
    'Program pembinaan terpadu Bank Indonesia Sulawesi Utara bagi petani dan wirausaha lokal, berjalan satu siklus sekitar 10 bulan.':
      'An integrated development program by Bank Indonesia North Sulawesi for local farmers and entrepreneurs, running in a cycle of about 10 months.',
    'Daftar Program': 'Join the program',
    // Programs
    'Kenali dua jalur program': 'Get to know the two program tracks',
    'PATUA untuk petani, WANUA untuk pelaku UMKM.': 'PATUA for farmers, WANUA for micro, small and medium enterprises (MSMEs).',
    'Pertanian': 'Agriculture',
    'Petani Unggulan Sulawesi Utara': 'Leading Farmers of North Sulawesi',
    'Pembinaan petani komoditas prioritas seperti bawang merah, cabai (rica), tomat, padi, dan jagung, untuk meningkatkan produktivitas lahan dan mengolah hasil panen menjadi produk bernilai tambah.':
      'Mentoring for farmers of priority commodities such as shallots, chili (rica), tomatoes, rice, and corn, to raise land productivity and turn harvests into value-added products.',
    'Kewirausahaan': 'Entrepreneurship',
    'Wirausaha Unggulan Sulawesi Utara': 'Leading Entrepreneurs of North Sulawesi',
    'Pembinaan UMKM makanan dan minuman, kriya dan kerajinan, serta wastra dan fesyen, agar naik kelas lewat peningkatan omzet, legalitas usaha, dan akses pasar.':
      'Mentoring for MSMEs in food and beverages, crafts, and traditional textiles and fashion, helping them grow through higher turnover, business legality, and market access.',
    // Mentoring stages
    'Seperti apa': 'What does the',
    'pendampingannya?': 'mentoring look like?',
    'Seperti apa pendampingannya?': 'What does the mentoring look like?',
    'Tahapan berikut mengikuti Petunjuk Teknis Pelaksanaan Program PATUA WANUA 2026.':
      'The stages below follow the PATUA WANUA 2026 Program Technical Guidelines.',
    'Seleksi dan kurasi': 'Selection and curation',
    'Pendaftar yang lolos seleksi administrasi mengikuti kurasi lewat wawancara dan kunjungan lapangan. Hasilnya menentukan kelas Reguler atau Akselerasi.':
      'Applicants who pass the administrative selection go through curation by interview and field visit. The result places them in the Regular or Acceleration class.',
    'General training dan bootcamp': 'General training and bootcamp',
    'Pembekalan awal meliputi pengelolaan keuangan usaha, sosialisasi SLIK, dan business matching pembiayaan, disusul bootcamp minimal 2 hari tentang pola pikir kewirausahaan.':
      'The opening sessions cover business financial management, an introduction to SLIK (the credit information system), and financing business matching, followed by a bootcamp of at least 2 days on the entrepreneurial mindset.',
    'Pelatihan bertahap': 'Staged training',
    'Tiga tahap, masing-masing 3 bulan. PATUA: Agro Productivity, Agro Value Creation, dan Agro Market Integration. WANUA: Go Digital, Go Professional, dan Go Market.':
      'Three stages of 3 months each. PATUA: Agro Productivity, Agro Value Creation, and Agro Market Integration. WANUA: Go Digital, Go Professional, and Go Market.',
    'Monitoring, penutupan, dan apresiasi': 'Monitoring, closing, and recognition',
    'Perkembangan omzet atau produktivitas dicatat dalam rapor monitoring. Di akhir siklus, Bank Indonesia memberi apresiasi kepada peserta berprestasi.':
      'Growth in turnover or productivity is recorded in a monitoring report. At the end of the cycle, Bank Indonesia recognizes outstanding participants.',
    // Information cards
    'Informasi program': 'Program information',
    'Gulir informasi ke kiri': 'Scroll information left',
    'Gulir informasi ke kanan': 'Scroll information right',
    'selengkapnya': 'read more',
    'Tutup berita': 'Close article',
    'Berita Patua': 'PATUA news',
    'Berita Wanua': 'WANUA news',
    'Berita Patua Wanua': 'PATUA WANUA news',
    'Peserta berdiskusi mengelilingi meja saat lokakarya usaha.': 'Participants in discussion around a table during a business workshop.',
    'Peserta PATUA berlatih membuat pupuk di lapangan.': 'PATUA participants practising fertilizer making in the field.',
    'Foto bersama peserta pelatihan WANUA.': 'Group photo of WANUA training participants.',
    // Profile directory
    'Direktori profil PATUA & WANUA': 'PATUA & WANUA profile directory',
    'Temukan kelompok tani dan UMKM Sulawesi Utara. Profil, foto ilustrasi, dan kontak di bawah menggunakan data contoh.':
      'Find farmer groups and MSMEs in North Sulawesi. The profiles, illustration photos, and contacts below are sample data.',
    'Cari profil': 'Search profiles',
    'Program': 'Program',
    'Semua program': 'All programs',
    'Nama, wilayah, produk, atau komoditas': 'Name, region, product, or commodity',
    'Tidak ada profil yang cocok.': 'No matching profiles.',
    'Belum ada profil.': 'No profiles yet.',
    'Tampilkan semua profil': 'Show all profiles',
    'PATUA · Poktan': 'PATUA · Farmer group',
    'WANUA · UMKM': 'WANUA · MSME',
    'Komoditas utama': 'Main commodity',
    'Produk utama': 'Main product',
    'Narahubung poktan': 'Farmer group contact',
    'Narahubung UMKM': 'MSME contact',
    'Geser profil ke kiri': 'Slide profiles left',
    'Geser profil ke kanan': 'Slide profiles right',
    'Daftar profil, geser ke kiri atau kanan': 'Profile list, slide left or right',
    'Tutup profil': 'Close profile',
    // Map
    'Jelajahi Sulawesi Utara': 'Explore North Sulawesi',
    'Temukan kabupaten atau kota lewat pencarian, atau pilih langsung pada peta.': 'Find a regency or city by searching, or pick it directly on the map.',
    'Cari wilayah': 'Search regions',
    'Misalnya Manado': 'For example Manado',
    'Filter daftar berdasarkan jenis wilayah': 'Filter the list by region type',
    'Semua': 'All',
    'Kabupaten': 'Regency',
    'Kota': 'City',
    'Memuat daftar wilayah…': 'Loading regions…',
    'Daftar kabupaten dan kota': 'List of regencies and cities',
    'Coba kata kunci atau jenis wilayah lain.': 'Try another keyword or region type.',
    'Hapus filter': 'Clear filters',
    'Memuat peta…': 'Loading map…',
    'Seluruh provinsi': 'Whole province',
    'Peta interaktif Sulawesi Utara': 'Interactive map of North Sulawesi',
    'U': 'N',
    'Legenda peta': 'Map legend',
    'Dipilih': 'Selected',
    'Jumlah peserta kumulatif': 'Cumulative number of participants',
    'Peserta PATUA': 'PATUA participants',
    'Peserta WANUA': 'WANUA participants',
    'Memuat…': 'Loading…',
    'Belum tercantum': 'Not listed yet',
    'Data tidak tersedia': 'Data not available',
    'Wilayah dipilih': 'Selected region',
    'Wilayah tidak ditemukan': 'No regions found',
    'Batas wilayah tidak dapat dimuat': 'Region boundaries could not be loaded',
    'Peta tidak dapat dimuat': 'The map could not be loaded',
    'Muat ulang untuk mencoba lagi': 'Reload to try again',
    'Daftar wilayah tidak tersedia.': 'The region list is not available.',
    'Peta batas administrasi 2020, disederhanakan untuk tampilan. Sumber': '2020 administrative boundary map, simplified for display. Source:',
    // Registration
    'Pendaftaran program 2027': 'Program registration 2027',
    'Pilih program, lalu isi nama lengkap, email, nomor WhatsApp, wilayah, dan foto produk atau komoditas Anda. Simpan nomor bukti yang muncul setelah pendaftaran terkirim.':
      'Choose a program, then fill in your full name, email, WhatsApp number, region, and a photo of your product or commodity. Keep the receipt number shown after your registration is sent.',
    'Program pilihan': 'Chosen program',
    'Pilih program': 'Choose a program',
    'PATUA · Petani': 'PATUA · Farmers',
    'WANUA · Wirausaha': 'WANUA · Entrepreneurs',
    'Nama lengkap': 'Full name',
    'Nomor WhatsApp': 'WhatsApp number',
    'Contoh 0812 3456 7890': 'Example 0812 3456 7890',
    'Kabupaten atau kota': 'Regency or city',
    'Pilih wilayah': 'Choose a region',
    'Foto produk atau komoditas': 'Photo of your product or commodity',
    'Satu foto JPG atau PNG yang jelas, misalnya hasil panen atau produk yang dijual. Ukuran foto maksimal 2 MB.':
      'One clear JPG or PNG photo, for example your harvest or a product you sell. The photo may be at most 2 MB.',
    'Kirim pendaftaran': 'Send registration',
    'Tolong unggah foto dengan ukuran maksimal 2 MB.': 'Please upload a photo of at most 2 MB.',
    'Pilih foto berformat JPG atau PNG.': 'Choose a photo in JPG or PNG format.',
    'Format foto harus JPG atau PNG.': 'The photo must be a JPG or PNG.',
    'Foto terkirim. Menyimpan pendaftaran…': 'Photo sent. Saving your registration…',
    'Pilih foto produk atau komoditas terlebih dahulu.': 'Choose a photo of your product or commodity first.',
    'Foto belum selesai terkirim karena koneksi internet lambat. Isian Anda tetap tersedia. Coba pindah ke jaringan yang lebih stabil, lalu klik Kirim pendaftaran lagi; pendaftaran tidak akan tercatat dua kali.':
      'The photo did not finish sending because the internet connection is slow. Your answers are still here. Try a more stable network, then click Send registration again; you will not be registered twice.',
    'Foto sudah terkirim, tetapi server belum memberi jawaban. Isian Anda tetap tersedia. Tunggu beberapa menit, lalu klik Kirim pendaftaran lagi; pendaftaran tidak akan tercatat dua kali.':
      'The photo was sent, but the server has not answered yet. Your answers are still here. Wait a few minutes, then click Send registration again; you will not be registered twice.',
    'Layanan pendaftaran belum tersedia di alamat ini. Hubungi pengelola program.': 'Registration is not available at this address. Please contact the program organizers.',
    'Periksa nomor WhatsApp Anda. Contoh nomor Indonesia 0812 3456 7890. Untuk nomor luar negeri, awali dengan + dan kode negara.':
      'Check your WhatsApp number. Example of an Indonesian number: 0812 3456 7890. For a number outside Indonesia, start with + and the country code.',
    'Format foto harus JPG atau PNG. Pilih foto lain.': 'The photo must be a JPG or PNG. Choose another photo.',
    'Terlalu banyak pendaftaran dari jaringan ini. Silakan coba lagi sekitar 10 menit lagi.': 'Too many registrations from this network. Please try again in about 10 minutes.',
    'Periksa kembali isian formulir, termasuk foto produk atau komoditas.': 'Please check the form again, including the product or commodity photo.',
    'Server belum dapat menyimpan pendaftaran. Silakan coba lagi.': 'The server could not save your registration. Please try again.',
    'Koneksi ke server terputus. Isian Anda tetap tersedia; klik Kirim pendaftaran lagi.': 'The connection to the server was lost. Your answers are still here; click Send registration again.',
    // Footer
    'Media sosial program': 'Program social media',
    'Bank Indonesia — Bank Sentral Republik Indonesia': 'Bank Indonesia — Central Bank of the Republic of Indonesia',
    'Program PATUA dan WANUA': 'PATUA and WANUA Programs',
    'Beranda': 'Home',
    'Peta peserta': 'Participant map',
    'Pendaftaran': 'Registration',
    'Kantor Perwakilan Bank Indonesia Sulawesi Utara': 'Bank Indonesia Representative Office of North Sulawesi',
    'Telepon': 'Phone',
    '© 2026 Kantor Perwakilan Bank Indonesia Sulawesi Utara': '© 2026 Bank Indonesia Representative Office of North Sulawesi',
    // Language switch
    'Bahasa': 'Language'
  };
  const plural = (n, one, many) => n + ' ' + (n === '1' ? one : many);
  // Texts built from numbers or names. [pattern, English]
  const patterns = [
    [/^(\d+) profil ditampilkan$/, (_, n) => plural(n, 'profile shown', 'profiles shown')],
    [/^(\d+(?:–\d+)?) dari (\d+)$/, (_, shown, total) => shown + ' of ' + total],
    [/^(\d+) wilayah$/, (_, n) => plural(n, 'region', 'regions')],
    [/^(\d+) kabupaten dan (\d+) kota$/, (_, r, c) => plural(r, 'regency', 'regencies') + ' and ' + plural(c, 'city', 'cities')],
    [/^Ukuran foto (.+) melebihi batas\. Tolong unggah foto dengan ukuran maksimal 2 MB\.$/, (_, size) => 'The photo is ' + size + ', which is over the limit. Please upload a photo of at most 2 MB.'],
    [/^Foto siap dikirim \((.+)\)\.$/, (_, size) => 'Photo ready to send (' + size + ').'],
    [/^Pratinjau foto (.+)$/, (_, name) => 'Preview of ' + name],
    [/^Mengunggah foto dan data… (\d+)%$/, (_, n) => 'Uploading photo and details… ' + n + '%'],
    [/^Pendaftaran (PATUA|WANUA) 2027 Anda sudah diterima\. Simpan nomor bukti (.+)\.$/, (_, program, receipt) => 'Your ' + program + ' 2027 registration has been received. Keep your receipt number ' + receipt + '.'],
    [/^Logo (.+)$/, (_, name) => name + ' logo']
  ];
  const reverse = new Map(Object.entries(exact).map(([id, en]) => [en, id]));
  const attributes = ['placeholder', 'aria-label', 'title', 'alt'];
  const tidy = text => text.replace(/\s+/g, ' ').trim();

  function toEnglish(text) {
    const key = tidy(text);
    if (!key) return null;
    if (Object.hasOwn(exact, key)) return exact[key];
    for (const [pattern, english] of patterns) if (pattern.test(key)) return key.replace(pattern, english);
    // Map labels such as "Kota Bitung, PATUA: 5 peserta, WANUA: belum tercantum".
    if (/: (?:[\d.]+ peserta|belum tercantum)(?:,|$)/.test(key)) {
      return key.replace(/: ([\d.]+) peserta/g, (_, n) => ': ' + plural(n, 'participant', 'participants'))
        .replace(/: belum tercantum/g, ': not listed yet');
    }
    return null;
  }

  let language = 'id';
  try { if (localStorage.getItem('bahasa') === 'en') language = 'en'; } catch {}

  // What each changed text was before, so it can be put back exactly.
  const textBefore = new WeakMap();
  const attributesBefore = new WeakMap();

  function keepSpacing(original, text) {
    return original.match(/^\s*/)[0] + text + original.match(/\s*$/)[0];
  }
  function applyText(node) {
    const value = node.nodeValue;
    const before = textBefore.get(node);
    if (language === 'en') {
      if (before && value === before.en) return;
      const english = toEnglish(value);
      if (english === null) return;
      const result = keepSpacing(value, english);
      textBefore.set(node, { id: value, en: result });
      if (value !== result) node.nodeValue = result;
    } else if (before && value === before.en) {
      node.nodeValue = before.id;
      textBefore.delete(node);
    } else if (!before && reverse.has(tidy(value))) {
      // Text restored by another script (for example a heading animation) after it was translated.
      node.nodeValue = keepSpacing(value, reverse.get(tidy(value)));
    }
  }
  function applyAttribute(element, name) {
    const value = element.getAttribute(name);
    if (value === null) return;
    let saved = attributesBefore.get(element);
    const before = saved?.[name];
    if (language === 'en') {
      if (before && value === before.en) return;
      const english = toEnglish(value);
      if (english === null) return;
      if (!saved) attributesBefore.set(element, saved = {});
      saved[name] = { id: value, en: english };
      if (value !== english) element.setAttribute(name, english);
    } else if (before && value === before.en) {
      element.setAttribute(name, before.id);
      delete saved[name];
    } else if (!before && reverse.has(value)) {
      element.setAttribute(name, reverse.get(value));
    }
  }
  // .kata-judul: single words of a heading split by the heading animation. Headings are translated
  // whole before they are split, and a lone word of an admin title must not change on its own.
  const skipped = node => node.parentElement?.closest('script, style, noscript, [data-tetap-bahasa], .kata-judul');
  function applyTree(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (!skipped(root)) applyText(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (!skipped(walker.currentNode)) applyText(walker.currentNode);
    const elements = [root, ...root.querySelectorAll('[placeholder], [aria-label], [title], [alt]')];
    for (const element of elements) for (const name of attributes) if (element.hasAttribute(name)) applyAttribute(element, name);
  }

  const description = document.querySelector('meta[name=description]');
  const page = {
    title: { id: document.title, en: toEnglish(document.title) },
    description: {
      id: description?.content,
      en: 'PATUA WANUA (Leading Farmers and Entrepreneurs of North Sulawesi), an integrated development program for farmers and MSMEs by Bank Indonesia North Sulawesi.'
    }
  };

  const toggle = document.querySelector('.language-toggle');
  function applyAll() {
    document.documentElement.lang = language;
    document.title = page.title[language] || page.title.id;
    if (description) description.content = page.description[language];
    applyTree(document.body);
    if (toggle) {
      toggle.dataset.language = language;
      toggle.setAttribute('aria-label', language === 'en' ? 'Language: English. Switch to Bahasa Indonesia' : 'Bahasa: Indonesia. Ganti ke English');
    }
  }

  // Scripts that run after this one may write new text. Translate it as it appears.
  const observer = new MutationObserver(records => {
    if (language !== 'en') return;
    for (const record of records) {
      if (record.type === 'characterData') applyText(record.target);
      else if (record.type === 'attributes') applyAttribute(record.target, record.attributeName);
      else record.addedNodes.forEach(node => { if (node.nodeType === Node.TEXT_NODE ? !skipped(node) : true) applyTree(node); });
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes });

  // Form messages that the browser shows in its own bubble.
  const setValidity = HTMLInputElement.prototype.setCustomValidity;
  HTMLInputElement.prototype.setCustomValidity = function (message) {
    return setValidity.call(this, language === 'en' && message ? toEnglish(message) ?? message : message);
  };

  function setLanguage(next) {
    if (next === language) return;
    // Split headings are put back together first, so the whole heading is translated.
    document.dispatchEvent(new Event('bahasa:sebelum'));
    language = next;
    try { localStorage.setItem('bahasa', language); } catch {}
    applyAll();
    observer.takeRecords();
    document.dispatchEvent(new Event('bahasa:sesudah'));
  }

  if (toggle) {
    toggle.hidden = false;
    toggle.addEventListener('click', () => setLanguage(language === 'en' ? 'id' : 'en'));
  }
  applyAll();
  observer.takeRecords();
  window.bahasaSitus = { get: () => language, set: setLanguage };
})();
