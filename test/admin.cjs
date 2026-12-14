const {spawn} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const assert = require('node:assert/strict');
const key=randomUUID().slice(0,8);
const recoveryCode=require('node:crypto').randomBytes(24).toString('base64url');
const child=spawn(process.execPath,['preview.mjs'],{env:{...process.env,NODE_ENV:'test',DATABASE_URL:'',PORT:'0',REGISTRATION_TEST:'1',PATUA_TEST_PASSWORD:key,PATUA_TEST_RECOVERY:recoveryCode},stdio:['ignore','pipe','inherit']});
const timer=setTimeout(()=>child.kill(),60000);
(async()=>{
const {once}=require('node:events');
const [line]=await Promise.race([
  once(child.stdout,'data'),
  once(child,'exit').then(([code])=>{throw Error('Server uji berhenti sebelum siap ('+code+').')})
]);
const url=line.toString().trim();
const api=url+'api/admin';
const headers={'Content-Type':'application/json'};
assert.equal((await fetch(api)).status,401);
const loginPage = await fetch(url+'admin');
assert.equal(new URL(loginPage.url).pathname, '/login-admin.html');
assert((await loginPage.text()).includes('Masuk ke dashboard'));
const sessionUrl = api + '/session';
const attempt = password => fetch(sessionUrl,{method:'POST',headers,body:JSON.stringify({username:'admin.uji',password})});
assert.equal((await attempt('wrong')).status,401);
assert.equal((await fetch(api,{headers:{Authorization:'Bearer '+key}})).status,401);
const login = await attempt(key);
assert.equal(login.status,200);
const cookie = login.headers.get('set-cookie').split(';')[0];
const sessionHeaders = {Cookie:cookie, 'Content-Type':'application/json'};
assert.equal((await fetch(api,{headers:sessionHeaders})).status,200);
assert.equal(new URL((await fetch(url+'admin',{headers:sessionHeaders})).url).pathname,'/admin.html');
const state=await (await fetch(api,{headers:sessionHeaders})).json();
const sitaro = 'Kabupaten Kepulauan Siau Tagulandang Biaro';
assert.equal(state.regions.length,15);
assert(state.regions.includes(sitaro));
const boundaries = await (await fetch(url+'data/sulawesi-utara.geojson')).json();
assert.deepEqual(boundaries.features.map(f => f.properties.label).sort(), [...state.regions].sort());
assert.equal(state.peta.data.patua[sitaro],1);
assert.equal((await (await fetch(url+'data/patua.json')).json())[sitaro],1);
// PATUA asks about the farm; two questions allow several answers.
const patuaAnswers = {jenis_kelamin:'Perempuan', kelompok_tani:'Tani Maju', jabatan:'Ketua', komoditas_utama:['Cabai rawit','Padi'],
  komoditas_utama_lain:'Kacang tanah', alamat:'Desa Uji, Minahasa', lahir:'1985-02-03', luas_lahan:'1,5', produktivitas:'6.000 kg/ha',
  omzet:'Rp120.000.000', kepemilikan_lahan:['Milik sendiri','Sewa'], binaan:'Dinas Pertanian', komitmen:'YA', setuju:'ya'};
const registration = {requestId:randomUUID(),program:'PATUA',nama:'Uji',email:'uji@example.org',whatsapp:'0812 3456-7890',wilayah:state.regions[0],...patuaAnswers};
const listUrl = api + '/pendaftaran';
const excelUrl = listUrl + '/excel';
async function exportSheet() {
  const response = await fetch(excelUrl,{headers:sessionHeaders});
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-disposition'),/attachment;.*\.xlsx/);
  assert.match(response.headers.get('cache-control'),/no-store/);
  const book = new (require('exceljs').Workbook)();
  await book.xlsx.load(Buffer.from(await response.arrayBuffer()));
  return book.getWorksheet('Pendaftar 2027');
}
assert.equal((await fetch(excelUrl)).status,401);
assert.equal((await exportSheet()).rowCount,1);
const readRegistrations = async (suffix = '') => (await fetch(listUrl + suffix,{headers:sessionHeaders})).json();
assert.equal((await fetch(listUrl)).status,401);
assert.deepEqual(await readRegistrations(),{pendaftar:[],berikutnya:null});
// The smallest JPG header the server and the Excel export read: 80 x 64 pixels.
const jpeg = Buffer.from('ffd8ffc00011080040005003012200021101031101ffd9','hex');
const thumb = Buffer.from('ffd8ffc00011080020002803012200021101031101ffd9','hex');
const pdf = Buffer.from('%PDF-1.4\n% dokumen uji\n');
const patuaDocuments = {ktp:jpeg, pas_foto:jpeg, legalitas_lahan:pdf, foto_lahan:jpeg, sertifikat_kelompok_tani:pdf};
function registrationForm(fields, {photo = jpeg, small = thumb, type = 'image/jpeg', documents} = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (Array.isArray(value)) for (const item of value) form.append(name, item);
    else if (value !== undefined) form.set(name, value);
  }
  if (photo) form.set('foto', new Blob([photo], {type}), 'produk.jpg');
  if (small) form.set('foto_kecil', new Blob([small], {type:'image/jpeg'}), 'kecil.jpg');
  documents ??= fields.program === 'WANUA' ? wanuaDocuments : patuaDocuments;
  for (const [name, bytes] of Object.entries(documents)) {
    if (!bytes) continue;
    const isPdf = bytes.subarray(0, 4).toString() === '%PDF';
    form.set(name, new Blob([bytes], {type:isPdf ? 'application/pdf' : 'image/jpeg'}), isPdf ? 'dokumen.pdf' : 'foto.jpg');
  }
  return form;
}
// WANUA asks more about the business, and four documents are required.
const wanuaAnswers = {usaha:'CV Uji Rasa', merek:'Rasa Uji', komoditas:'Body care & Beauty', deskripsi:'Sabun\nLulur',
  alamat:'Jl. Uji 1, Manado', lahir:'1990-05-17', lama_usaha:'3 tahun', produksi:'500 bungkus', omzet:'Rp10.000.000',
  link_foto_produk:'https://drive.google.com/drive/folders/uji', binaan:'Tidak', sosmed:'https://instagram.com/rasauji',
  kelompok:'TIDAK', komitmen:'YA', setuju:'ya'};
var wanuaDocuments = {ktp:jpeg, pas_foto:jpeg, legalitas:pdf, area_produksi:jpeg};
const sendRegistration = (fields, files = {}, extra = {}) =>
  fetch(url+'api/pendaftaran-2027',{method:'POST',headers:extra,body:registrationForm(fields, files)});
const register=async()=> (await (await sendRegistration(registration)).json()).nomor;
assert.equal((await sendRegistration({...registration,wilayah:'Kabupaten Tidak Ada'})).status,400);
for (const whatsapp of [undefined, 'nomor salah', '0812']) {
  assert.equal((await sendRegistration({...registration,whatsapp})).status,422);
}
// The product photo is required, must be a JPG or PNG and stays within 2 MB.
assert.equal((await sendRegistration(registration,{photo:null})).status,400);
assert.equal((await sendRegistration(registration,{photo:Buffer.from('bukan gambar'),type:'text/plain'})).status,415);
const oversized = Buffer.concat([jpeg, Buffer.alloc(2*1024*1024)]);
assert.equal((await sendRegistration(registration,{photo:oversized})).status,413);
assert.equal((await sendRegistration(registration,{small:Buffer.alloc(300*1024,0xff)})).status,413);
assert.equal((await fetch(url+'api/pendaftaran-2027',{method:'POST',headers,body:JSON.stringify(registration)})).status,415);
for (const origin of ['http://127.0.0.1:5500','http://localhost:5500']) {
  const endpoint = url+'api/pendaftaran-2027';
  const preflight = await fetch(endpoint,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}});
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('access-control-allow-origin'),origin);
  const sent = await sendRegistration(registration,undefined,{Origin:origin});
  assert.equal(sent.status,200);
  assert.equal(sent.headers.get('access-control-allow-origin'),origin);
  assert.match((await sent.json()).nomor,/^PATUA-2027-/);
  const counts = await fetch(url+'data/patua.json',{headers:{Origin:origin}});
  assert.equal(counts.headers.get('access-control-allow-origin'),origin);
  assert.deepEqual(await counts.json(),state.peta.data.patua);
}
assert.equal((await fetch(url+'data/patua.json',{headers:{Origin:'http://contoh.example'}})).headers.get('access-control-allow-origin'),null);
// WANUA answers are checked, and the reply names the question to fix.
const wanuaBase = {...registration, program:'WANUA', ...wanuaAnswers};
const wanuaReply = async (fields, documents = wanuaDocuments) => {
  const response = await sendRegistration({...wanuaBase, requestId:randomUUID(), ...fields}, {documents});
  return [response.status, response.status === 200 ? null : (await response.json()).isian];
};
assert.deepEqual(await wanuaReply({usaha:undefined}),[400,'usaha']);
assert.deepEqual(await wanuaReply({komoditas:'Lainnya'}),[400,'komoditas']);
assert.deepEqual(await wanuaReply({lahir:'2099-01-01'}),[400,'lahir']);
assert.deepEqual(await wanuaReply({link_foto_produk:'bukan link'}),[400,'link_foto_produk']);
assert.deepEqual(await wanuaReply({setuju:undefined}),[400,'setuju']);
assert.deepEqual(await wanuaReply({}, {...wanuaDocuments, ktp:undefined}),[400,'ktp']);
assert.deepEqual(await wanuaReply({}, {...wanuaDocuments, ktp:pdf}),[415,'ktp']);
assert.deepEqual(await wanuaReply({}, {...wanuaDocuments, legalitas:Buffer.from('bukan dokumen')}),[415,'legalitas']);
assert.deepEqual(await wanuaReply({}, {...wanuaDocuments, katalog:Buffer.concat([pdf, Buffer.alloc(5*1024*1024)])}),[413,'katalog']);
// The group name and certificate count only for applicants with a business group.
const grouped = await sendRegistration({...wanuaBase, requestId:randomUUID(), kelompok:'YA', nama_kelompok:'Kelompok Uji'},
  {documents:{...wanuaDocuments, sertifikat_kelompok:pdf}});
assert.equal(grouped.status,200);
const groupReceipt = (await grouped.json()).nomor;
const groupDetail = (await readRegistrations()).pendaftar.find(record => record.nomor === groupReceipt).detail;
assert.equal(groupDetail.nama_kelompok,'Kelompok Uji');
assert.equal(groupDetail.komoditas,'Body care & Beauty');
assert.equal(groupDetail.deskripsi,'Sabun\nLulur');
assert.deepEqual(Object.keys(groupDetail.berkas).sort(),['area_produksi','ktp','legalitas','pas_foto','sertifikat_kelompok']);
assert.match(groupDetail.berkas.legalitas,/^\/berkas-pendaftar\/[a-f0-9]{64}\.pdf$/);
// Documents are for the admin only.
const documentUrl = listUrl + '/berkas/' + groupReceipt + '/';
assert.equal((await fetch(documentUrl + 'ktp',{redirect:'manual'})).status,302);
const ktp = await fetch(documentUrl + 'ktp',{headers:sessionHeaders});
assert.equal(ktp.headers.get('content-type'),'image/jpeg');
assert.deepEqual(Buffer.from(await ktp.arrayBuffer()),jpeg);
const certificate = await fetch(documentUrl + 'sertifikat_kelompok',{headers:sessionHeaders});
assert.equal(certificate.headers.get('content-type'),'application/pdf');
assert.deepEqual(Buffer.from(await certificate.arrayBuffer()),pdf);
assert.equal((await fetch(documentUrl + 'katalog',{headers:sessionHeaders})).status,404);
assert.equal((await fetch(documentUrl + 'lainnya',{headers:sessionHeaders})).status,404);
assert.equal((await fetch(url + groupDetail.berkas.ktp.slice(1))).status,404);
assert.equal((await fetch(listUrl + '/' + groupReceipt,{method:'DELETE',headers:sessionHeaders})).status,204);
assert.equal((await fetch(documentUrl + 'ktp',{headers:sessionHeaders})).status,404);
// PATUA: tick boxes accept only the listed answers, at least one, plus a typed answer when allowed.
const patuaReply = async (fields, documents = patuaDocuments) => {
  const response = await sendRegistration({...registration, requestId:randomUUID(), ...fields}, {documents});
  return [response.status, response.status === 200 ? null : (await response.json()).isian];
};
assert.deepEqual(await patuaReply({kepemilikan_lahan:undefined}),[400,'kepemilikan_lahan']);
assert.deepEqual(await patuaReply({kepemilikan_lahan:['Gadai']}),[400,'kepemilikan_lahan']);
assert.deepEqual(await patuaReply({jenis_kelamin:'Lainnya'}),[400,'jenis_kelamin']);
assert.deepEqual(await patuaReply({}, {...patuaDocuments, sertifikat_kelompok_tani:undefined}),[400,'sertifikat_kelompok_tani']);
assert.deepEqual(await patuaReply({}, {...patuaDocuments, foto_lahan:pdf}),[415,'foto_lahan']);
const typedOnly = await sendRegistration({...registration, requestId:randomUUID(), komoditas_utama:undefined, komoditas_utama_lain:'Kopi'});
assert.equal(typedOnly.status,200);
const typedReceipt = (await typedOnly.json()).nomor;
assert.deepEqual((await readRegistrations()).pendaftar.find(record => record.nomor === typedReceipt).detail.komoditas_utama,['Kopi']);
assert.equal((await fetch(listUrl + '/berkas/' + typedReceipt + '/legalitas_lahan',{headers:sessionHeaders})).headers.get('content-type'),'application/pdf');
assert.equal((await fetch(listUrl + '/berkas/' + typedReceipt + '/legalitas',{headers:sessionHeaders})).status,404);
assert.equal((await fetch(listUrl + '/' + typedReceipt,{method:'DELETE',headers:sessionHeaders})).status,204);
console.log('OK: formulir PATUA dan WANUA, isian wajib, pilihan ganda, kelompok usaha, berkas foto/PDF hanya untuk admin.');
const receipt=await register();
assert.match(receipt,/^PATUA-2027-/);
assert.equal(await register(),receipt);
const saved = (await readRegistrations()).pendaftar;
assert.equal(saved.length,1);
assert.deepEqual(saved[0],{nomor:receipt,program:registration.program,nama:registration.nama,email:registration.email,
  whatsapp:'+6281234567890',wilayah:registration.wilayah,waktu:new Date(saved[0].waktu).toISOString(),ada_foto:true,ada_foto_kecil:true,detail:saved[0].detail});
const {berkas: patuaFiles, ...patuaSaved} = saved[0].detail;
assert.deepEqual(patuaSaved,{jenis_kelamin:'Perempuan', kelompok_tani:'Tani Maju', jabatan:'Ketua', komoditas_utama:['Cabai rawit','Padi','Kacang tanah'],
  alamat:'Desa Uji, Minahasa', lahir:'1985-02-03', luas_lahan:'1,5', produktivitas:'6.000 kg/ha', omzet:'Rp120.000.000',
  kepemilikan_lahan:['Milik sendiri','Sewa'], binaan:'Dinas Pertanian', komitmen:'YA'});
assert.deepEqual(Object.keys(patuaFiles).sort(),['foto_lahan','ktp','legalitas_lahan','pas_foto','sertifikat_kelompok_tani']);
// Photos are only for the admin. They are not public files.
const photoUrl = listUrl + '/foto/' + receipt;
const noSession = await fetch(photoUrl,{redirect:'manual'});
assert.equal(noSession.status,302);
assert.equal(noSession.headers.get('location'),'/login-admin.html');
const fullPhoto = await fetch(photoUrl,{headers:sessionHeaders});
assert.equal(fullPhoto.status,200);
assert.equal(fullPhoto.headers.get('content-type'),'image/jpeg');
assert.match(fullPhoto.headers.get('cache-control'),/private/);
assert.deepEqual(Buffer.from(await fullPhoto.arrayBuffer()),jpeg);
assert.deepEqual(Buffer.from(await (await fetch(photoUrl+'?ukuran=kecil',{headers:sessionHeaders})).arrayBuffer()),thumb);
assert.equal((await fetch(listUrl+'/foto/PATUA-2027-0000000000000000',{headers:sessionHeaders})).status,404);
const { createHash } = require('node:crypto');
assert.equal((await fetch(url+'foto-pendaftar/'+createHash('sha256').update(jpeg).digest('hex')+'.jpg')).status,404);
for (let i=0; i<25; i++) {
  const sent = await sendRegistration({...wanuaBase, requestId:randomUUID()}, {documents:wanuaDocuments});
  assert.equal(sent.status,200);
}
const firstPage = await readRegistrations();
assert.equal(firstPage.pendaftar.length,25);
assert.equal(firstPage.berikutnya,firstPage.pendaftar.at(-1).nomor);
assert.equal(firstPage.pendaftar[0].program,'WANUA');
const lastPage = await readRegistrations('?setelah=' + encodeURIComponent(firstPage.berikutnya));
assert.deepEqual(lastPage,{pendaftar:saved,berikutnya:null});
const sheet = await exportSheet();
assert.equal(sheet.rowCount,27);
assert.deepEqual(sheet.getRow(1).values.slice(1),['Nomor bukti','Program','Nama lengkap','Email','Nomor WhatsApp','Kabupaten atau kota','Waktu pendaftaran (WITA)','Foto produk/komoditas']);
assert.deepEqual(sheet.getRow(27).values.slice(1,7),[receipt,'PATUA',saved[0].nama,saved[0].email,saved[0].whatsapp,saved[0].wilayah]);
assert.equal(sheet.getCell('G27').value.getTime(),Date.parse(saved[0].waktu)+8*3600_000);
// The full photo is embedded in column H of its own row, so Excel shows it without a login.
const pictures = sheet.getImages();
assert.equal(pictures.length,26);
const lastPicture = pictures.find(picture => picture.range.tl.nativeRow === 26);
assert.equal(lastPicture.range.tl.nativeCol,7);
assert.deepEqual(lastPicture.range.ext,{width:188,height:150});
assert.deepEqual(sheet.workbook.getImage(Number(lastPicture.imageId)).buffer,jpeg);
assert.equal(sheet.getCell('I27').value,null);
// The WANUA answers and documents are on their own sheet. Photos sit in their cells, a PDF is a link.
const patuaSheet = sheet.workbook.getWorksheet('Detail PATUA');
assert.equal(patuaSheet.rowCount,2);
assert.equal(patuaSheet.getRow(2).getCell(6).value,'Cabai rawit, Padi, Kacang tanah');
assert.equal(patuaSheet.getImages().length,3);
const details = sheet.workbook.getWorksheet('Detail WANUA');
assert.equal(details.rowCount,26);
const heading = details.getRow(1).values.slice(1);
assert.deepEqual(heading.slice(0,4),['Nomor bukti','Nama lengkap','Nama usaha','Nama brand/merek dagang']);
assert.equal(heading.length,2 + 16 + 6);
const firstWanua = details.getRow(2);
assert.equal(firstWanua.getCell(1).value,firstPage.pendaftar[0].nomor);
assert.equal(firstWanua.getCell(5).value,'Body care & Beauty');
assert.equal(firstWanua.getCell(8).value.toISOString(),'1990-05-17T00:00:00.000Z');
const ktpColumn = heading.indexOf('Foto KTP');
const legalColumn = heading.indexOf('Sertifikat/legalitas usaha');
assert.deepEqual(firstWanua.getCell(legalColumn + 1).value,{text:'Buka PDF',hyperlink:url.slice(0,-1)+'/api/admin/pendaftaran/berkas/'+firstPage.pendaftar[0].nomor+'/legalitas'});
assert.equal(firstWanua.getCell(heading.indexOf('Katalog produk (jika ada)') + 1).value,'Tidak ada');
const documentPictures = details.getImages();
assert.equal(documentPictures.length,25 * 3);
const ktpPicture = documentPictures.find(picture => picture.range.tl.nativeRow === 1 && picture.range.tl.nativeCol === ktpColumn);
assert.deepEqual(sheet.workbook.getImage(Number(ktpPicture.imageId)).buffer,jpeg);
// Deleting one registration. Every test registration shares one photo file, so it stays for the others.
const removed = firstPage.pendaftar[0].nomor;
const removeUrl = listUrl + '/' + removed;
assert.equal((await fetch(removeUrl,{method:'DELETE'})).status,401);
assert.equal((await fetch(removeUrl,{headers:sessionHeaders})).status,405);
assert.equal((await fetch(removeUrl,{method:'DELETE',headers:{...sessionHeaders,Origin:'http://contoh.example'}})).status,403);
assert.equal((await fetch(removeUrl,{method:'DELETE',headers:sessionHeaders})).status,204);
assert.equal((await fetch(removeUrl,{method:'DELETE',headers:sessionHeaders})).status,404);
assert.equal((await fetch(listUrl+'/foto/'+removed,{headers:sessionHeaders})).status,404);
assert.equal((await fetch(photoUrl,{headers:sessionHeaders})).status,200);
const afterDelete = await readRegistrations();
assert.equal(afterDelete.pendaftar.length,25);
assert(!afterDelete.pendaftar.some(record => record.nomor === removed));
assert.equal(afterDelete.berikutnya,null);
assert.equal((await exportSheet()).rowCount,26);
console.log('OK: hapus pendaftar dengan sesi admin, tolak tanpa sesi atau dari situs lain, foto bersama tetap ada.');
console.log('OK: ekspor Excel admin, daftar kosong, seluruh halaman, nomor WhatsApp teks dan tanggal WITA.');
console.log('OK: pendaftar PATUA dan WANUA, bukti pengiriman ulang, akses admin, urutan dan halaman berikutnya.');
const video=await fetch(url+'video/rekap-2026.mp4',{headers:{Range:'bytes=0-31'}});
assert.equal(video.status,206);
assert.equal((await video.arrayBuffer()).byteLength,32);
const put=(id,data,version=0)=>fetch(api+'/'+id,{method:'PUT',headers:sessionHeaders,body:JSON.stringify({revision:version,data})});
const cards=state.informasi.data.slice(0,1);
const initialHtml = await (await fetch(url)).text();
assert(initialHtml.includes('<option>' + sitaro + '</option>'));
assert(initialHtml.includes('<li data-category="patua">'));
for (const photo of ['lokakarya', 'lapangan', 'peserta']) {
  const path = 'gambar/berita-' + photo + '.jpg';
  assert(initialHtml.includes('src="' + path + '"'));
  assert.equal((await fetch(url + path)).headers.get('content-type'), 'image/jpeg');
}
cards[0].title='Kartu <uji>';
cards[0].photo='peserta';
cards[0].category='wanua';
cards[0].subtitle='Sub <uji>';
cards[0].description='satu dua tiga empat lima';
assert.equal((await put('informasi',cards)).status,200);
assert.equal((await put('informasi',[{...cards[0],subtitle:'x'.repeat(201)}],1)).status,422);
assert.equal((await put('informasi',cards)).status,409);
assert.equal((await put('informasi',[{...cards[0],url:'javascript:1'}],1)).status,422);
assert.equal((await put('informasi',[{...cards[0],category:'lain'}],1)).status,422);
const profiles = state.profil.data;
assert.equal(profiles.length, 4);
for (const profile of profiles) {
  assert(initialHtml.includes(profile.name));
  for (const asset of [profile.logo, profile.photo]) {
    assert.equal((await fetch(url + asset)).status, 200);
  }
}
profiles[0].name = 'Poktan <uji>';
assert.equal((await put('profil',profiles)).status,200);
assert.equal((await put('profil',[{...profiles[1], description:''}],1)).status,422);
assert.equal((await put('profil',[{...profiles[0], logo:'javascript:0'}],1)).status,422);
const html=await (await fetch(url)).text();
assert.match(html, /<li data-category="wanua"><img class="info-photo" src="gambar\/berita-peserta\.jpg"[^>]+><h3>Kartu &lt;uji&gt;<\/h3><p class="info-subtitle">Sub &lt;uji&gt;<\/p><p class="info-summary">satu dua tiga… <span class="info-more">selengkapnya<\/span><\/p><p class="info-full" hidden>satu dua tiga empat lima<\/p>/);
assert(html.includes('Poktan &lt;uji&gt;') && html.includes(profiles[1].description));
async function upload(file, type, revision, auth = true) {
  const form = new FormData();
  form.set('payload',JSON.stringify({revision,data:cards}));
  form.set('file-0',new Blob([file],{type}),'media');
  return fetch(api+'/informasi',{method:'PUT',headers:auth ? {Cookie:cookie} : {},body:form});
}
const jpg = Buffer.from(await (await fetch(url+'gambar/berita-peserta.jpg')).arrayBuffer());
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=', 'base64');
async function uploadProfile(data, revision, files) {
  const form = new FormData();
  form.set('payload', JSON.stringify({data, revision}));
  for (const [key, file] of files) form.set(key, file, key);
  return fetch(api+'/profil', {method:'PUT', headers:{Cookie:cookie}, body:form});
}
const profileData = [...profiles, {...profiles[1], name:'Profil unggahan', logo:'', photo:''}];
const profileFiles = [
  ['logo-4', new Blob([png], {type:'image/png'})],
  ['photo-4', new Blob([jpg], {type:'image/jpeg'})]
];
assert.equal((await uploadProfile(profileData, 1, profileFiles.slice(0,1))).status,422);
assert.equal((await uploadProfile(profileData, 0, profileFiles)).status,409);
const profileUpload = await uploadProfile(profileData, 1, profileFiles);
assert.equal(profileUpload.status,200);
const uploadedProfiles = (await profileUpload.json()).data;
const newProfile = uploadedProfiles[4];
assert.match(newProfile.logo,/^\/media-profil\/[a-f0-9]{64}\.png$/);
assert.match(newProfile.photo,/^\/media-profil\/[a-f0-9]{64}\.jpg$/);
assert.deepEqual(uploadedProfiles.slice(0,4), profiles);
const publicProfiles = await (await fetch(url)).text();
for (const [path, bytes] of [[newProfile.logo, png], [newProfile.photo, jpg]]) {
  assert(publicProfiles.includes('src="'+path+'"'));
  assert.deepEqual(Buffer.from(await (await fetch(new URL(path,url))).arrayBuffer()),bytes);
}
const changedLogo = await uploadProfile(uploadedProfiles, 2, [['logo-4', profileFiles[1][1]]]);
assert.equal(changedLogo.status,200);
const changedProfile = (await changedLogo.json()).data[4];
assert.equal(changedProfile.photo,newProfile.photo);
assert.notEqual(changedProfile.logo,newProfile.logo);
assert.equal((await put('profil',[changedProfile],3)).status,200);
assert.equal((await upload(jpg,'image/jpeg',1,false)).status,401);
assert.equal((await upload(jpg,'video/mp4',1)).status,415);
assert.equal((await upload(jpg,'image/jpeg',0)).status,409);
const uploaded = await upload(jpg,'image/jpeg',1);
assert.equal(uploaded.status,200);
const imagePath = (await uploaded.json()).data[0].media;
assert.match(imagePath,/^\/media-informasi\/[a-f0-9]{64}\.jpg$/);
assert.deepEqual(Buffer.from(await (await fetch(new URL(imagePath,url))).arrayBuffer()),jpg);
assert((await (await fetch(url)).text()).includes('src="'+imagePath+'"'));
const clip = Buffer.from(await (await fetch(url+'video/rekap-2026.mp4',{headers:{Range:'bytes=0-4095'}})).arrayBuffer());
assert.equal((await uploadProfile([changedProfile], 4, [['logo-0', new Blob([clip], {type:'video/mp4'})]])).status,415);
console.log('OK: unggah dua gambar profil, ganti logo saja, pertahankan gambar lama dan tampilkan hasil di situs.');
// Per-file limits: photos up to 2 MB, videos up to 20 MB. Oversized files change nothing.
assert.equal((await upload(Buffer.concat([jpg, Buffer.alloc(2 * 1024 * 1024)]),'image/jpeg',2)).status,413);
assert.equal((await upload(Buffer.concat([clip, Buffer.alloc(20 * 1024 * 1024)]),'video/mp4',2)).status,413);
assert.equal((await uploadProfile([changedProfile], 4, [['photo-0', new Blob([Buffer.concat([jpg, Buffer.alloc(2 * 1024 * 1024)])], {type:'image/jpeg'})]])).status,413);
console.log('OK: tolak foto di atas 2 MB dan video di atas 20 MB.');
cards[0].category='kegiatan-patua-wanua';
const movie = await upload(clip,'video/mp4',2);
assert.equal(movie.status,200);
const moviePath = (await movie.json()).data[0].media;
const refreshed = await (await fetch(api,{headers:sessionHeaders})).json();
assert.equal(refreshed.informasi.data[0].media,moviePath);
assert.equal(refreshed.informasi.data[0].category,'kegiatan-patua-wanua');
assert((await (await fetch(url)).text()).includes('<li data-category="kegiatan-patua-wanua"><video class="info-photo" src="'+moviePath+'"'));
const ranged = await fetch(new URL(moviePath,url),{headers:{Range:'bytes=8-31'}});
assert.equal(ranged.status,206);
assert.equal(ranged.headers.get('content-type'),'video/mp4');
assert.deepEqual(Buffer.from(await ranged.arrayBuffer()),clip.subarray(8,32));
assert.equal((await put('informasi',cards,3)).status,200);
console.log('OK: unggahan gambar/video, publikasi, rentang video, revisi dan kembali ke foto bawaan.');
const counts=state.peta.data;const region=state.regions[0];
counts.patua[region]=0;delete counts.wanua[region];
assert.equal((await put('peta',counts)).status,200);
assert.equal((await (await fetch(url+'data/patua.json')).json())[region],0);
assert.equal((await (await fetch(url+'data/wanua.json')).json())[region],undefined);
counts.patua[region]=-1;assert.equal((await put('peta',counts,1)).status,422);
assert.equal((await fetch(sessionUrl,{method:'DELETE',headers:sessionHeaders})).status,200);
assert.equal((await fetch(api,{headers:sessionHeaders})).status,401);
console.log('OK: login, 15 wilayah termasuk Sitaro, 3 editor, tampilan publik, validasi dan konflik.');
const accountUrl=api+'/account';
const recoveryUrl=api+'/recovery';
const post=(endpoint,body,h=headers)=>fetch(endpoint,{method:'POST',headers:h,body:JSON.stringify(body)});
assert.equal((await fetch(accountUrl)).status,401);
assert.equal(new URL((await fetch(url+'akun-admin.html')).url).pathname,'/login-admin.html');
const recoveryPage=await fetch(url+'lupa-sandi.html');
assert.equal(recoveryPage.status,200);
const recoveryHtml=await recoveryPage.text();
assert(recoveryHtml.includes('href="patuawanua-pemulihan:akun"'));
assert(!recoveryHtml.includes('npm.cmd'));
const cookieOf=res=>({...headers,Cookie:res.headers.get('set-cookie').split(';')[0]});
const beforeReset=cookieOf(await attempt(key));
const resetPassword=randomUUID().slice(0,8);
assert.equal((await post(recoveryUrl,{code:'x'.repeat(32),newPassword:resetPassword})).status,401);
for (const length of [7,9]) {
  assert.equal((await post(recoveryUrl,{code:recoveryCode,newPassword:'x'.repeat(length)})).status,422);
}
assert.equal((await post(recoveryUrl,{code:recoveryCode,newPassword:resetPassword})).status,200);
assert.equal((await post(recoveryUrl,{code:recoveryCode,newPassword:resetPassword})).status,401);
assert.equal((await fetch(api,{headers:beforeReset})).status,401);
assert.equal((await attempt(key)).status,401);
const afterReset=cookieOf(await attempt(resetPassword));
assert.equal((await (await fetch(accountUrl,{headers:afterReset})).json()).username,'admin.uji');
const change={username:'pengelola.uji',password:resetPassword,newPassword:randomUUID().slice(0,8)};
assert.equal((await post(accountUrl,change)).status,401);
assert.equal((await post(accountUrl,{...change,password:'wrong'},afterReset)).status,401);
for (const length of [7,9]) {
  assert.equal((await post(accountUrl,{...change,newPassword:'x'.repeat(length)},afterReset)).status,422);
}
assert.equal((await post(accountUrl,change,afterReset)).status,200);
assert.equal((await fetch(accountUrl,{headers:afterReset})).status,401);
assert.equal((await attempt(resetPassword)).status,401);
assert.equal((await post(sessionUrl,{username:change.username,password:change.newPassword})).status,200);
console.log('OK: pemulihan sekali pakai, nama pengguna, ganti kata sandi, dan pencabutan sesi.');
await checkWindowsRecovery();
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{clearTimeout(timer);child.kill()});

async function checkWindowsRecovery() {
  const {Client}=require('pg');
  const {credentials,connection,resetFromWindows}=await import('../database.mjs');
  const {passwordHash}=await import('../admin-api.mjs');
  const db=new Client(connection(credentials('app')));
  await db.connect();
  try {
    await db.query('CREATE TEMP TABLE admin_account (LIKE public.admin_account INCLUDING ALL)');
    await db.query('SET search_path TO pg_temp');
    const oldSalt=Buffer.alloc(32,1);
    await db.query(`INSERT INTO admin_account(singleton,username,salt,hash,recovery_digest,recovery_until)
      VALUES(true,'pengelola.uji',$1,$2,$1,now())`,[oldSalt,Buffer.alloc(64)]);
    await assert.rejects(resetFromWindows(db,'pendek'));
    await assert.rejects(resetFromWindows(db,'x'.repeat(9)));
    const password='🌱' + randomUUID().slice(0,7);
    assert.equal(await resetFromWindows(db,password),'pengelola.uji');
    const {rows:[account]}=await db.query('SELECT * FROM admin_account');
    assert(!account.salt.equals(oldSalt));
    assert.deepEqual(account.hash,await passwordHash(password,account.salt));
    assert.equal(account.recovery_digest,null);
    assert.equal(account.recovery_until,null);
    console.log('OK: pemulihan Windows pada akun sementara.');
  } finally {await db.end();}
}
