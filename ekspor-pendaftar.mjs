import ExcelJS from 'exceljs';
import { crc32 } from 'node:zlib';
import { programForms, answerText } from './dist/js/formulir-program.js';

// Pixel size of a JPG or PNG, read from its header, so the picture keeps its shape in Excel.
function imageSize(bytes) {
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47) {
    return { type: 'png', width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length && bytes[offset] === 0xff) {
      const marker = bytes[offset + 1];
      const length = bytes.readUInt16BE(offset + 2);
      // Start-of-frame markers hold the size. C4, C8 and CC are other segment types.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { type: 'jpeg', height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
      }
      offset += 2 + length;
    }
  }
  return null;
}

// Size of the photo in its cell. The picture keeps its full resolution, so it can be enlarged in Excel.
const photoBox = { width: 200, height: 150 };
// Program documents are smaller in their cells, because one row holds several of them.
const documentBox = { width: 160, height: 120 };

// The first part of a file is enough to read the picture size in almost every photo.
const headBytes = 256 * 1024;

// Entries of a zip file, read from its central directory.
function zipEntries(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let offset = zip.readUInt32LE(end + 16);
  const entries = [];
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const nameLength = zip.readUInt16LE(offset + 28);
    const local = zip.readUInt32LE(offset + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const packed = zip.readUInt32LE(offset + 20);
    entries.push({
      name: zip.subarray(offset + 46, offset + 46 + nameLength),
      method: zip.readUInt16LE(offset + 10), time: zip.readUInt16LE(offset + 12), date: zip.readUInt16LE(offset + 14),
      crc: zip.readUInt32LE(offset + 16), packed, size: zip.readUInt32LE(offset + 24),
      data: zip.subarray(start, start + packed)
    });
    offset += 46 + nameLength + zip.readUInt16LE(offset + 30) + zip.readUInt16LE(offset + 32);
  }
  return entries;
}

function entryHeader(entry, central, offset) {
  const header = Buffer.alloc(central ? 46 : 30);
  let at = 0;
  const u16 = value => { header.writeUInt16LE(value, at); at += 2; };
  const u32 = value => { header.writeUInt32LE(value >>> 0, at); at += 4; };
  u32(central ? 0x02014b50 : 0x04034b50);
  if (central) u16(20);
  u16(20); u16(0x0800); u16(entry.method); u16(entry.time); u16(entry.date);
  u32(entry.crc); u32(entry.packed); u32(entry.size); u16(entry.name.length); u16(0);
  if (central) { u16(0); u16(0); u16(0); u32(0); u32(offset); }
  return Buffer.concat([header, entry.name]);
}

// Resolves when the response can take more data, or when the download was cancelled.
function drained(out) {
  return new Promise(resolve => {
    const done = () => { out.off('drain', done); out.off('close', done); resolve(); };
    out.on('drain', done);
    out.on('close', done);
  });
}

function styleHeader(sheet, lastColumn) {
  sheet.eachRow((row, number) => { if (number > 1) row.alignment = {vertical:'middle', wrapText:true}; });
  sheet.autoFilter = 'A1:' + lastColumn + '1';
  const header = sheet.getRow(1);
  header.height = 23;
  header.font = {bold:true, color:{argb:'FFFFFFFF'}};
  header.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF143B67'}};
}

// Builds the Excel file of all registrations. The full photos are not kept in memory together:
// the workbook is made with a 1-byte stand-in per photo, then each stand-in is replaced by the real
// photo while the file is sent, read from the database one at a time.
// records: rows without photo data; foto is the media path, ukuran_foto its size in bytes.
// detail holds the program answers, with the paths of the documents in detail.berkas and their sizes in ukuran_berkas.
// readPhoto(path, length) returns the first `length` bytes of a photo.
// linkBase: address of the site, for links to documents that cannot be shown in a cell (PDF).
export async function excelPendaftar(records, readPhoto, linkBase = '') {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Pendaftar 2027', {views:[{state:'frozen', ySplit:1}]});
  sheet.columns = [
    {header:'Nomor bukti', key:'nomor', width:34},
    {header:'Program', key:'program', width:13},
    {header:'Nama lengkap', key:'nama', width:32},
    {header:'Email', key:'email', width:36},
    {header:'Nomor WhatsApp', key:'whatsapp', width:22, style:{numFmt:'@'}},
    {header:'Kabupaten atau kota', key:'wilayah', width:43},
    {header:'Waktu pendaftaran (WITA)', key:'waktu', width:29, style:{numFmt:'dd/mm/yyyy hh:mm:ss'}},
    {header:'Foto produk/komoditas', key:'foto', width:30}
  ];
  const photos = new Map();
  // Puts a picture in a cell. Returns false when the file is not a picture that can be read.
  async function placeImage(target, row, column, path, length, box) {
    let size = null;
    if (path && length) {
      size = imageSize(await readPhoto(path, Math.min(length, headBytes)) ?? Buffer.alloc(0));
      if (!size && length > headBytes) size = imageSize(await readPhoto(path, length) ?? Buffer.alloc(0));
    }
    if (!size?.width || !size.height) return false;
    // Fit the picture inside the cell and keep its proportions. Excel row height is in points (3/4 pixel).
    const scale = Math.min(box.width / size.width, box.height / size.height);
    row.height = Math.max(row.height || 0, (box.height + 10) * 0.75);
    const image = book.addImage({buffer:Buffer.alloc(1), extension:size.type});
    // ExcelJS names the n-th picture xl/media/image<n>.
    photos.set(`xl/media/image${image + 1}.${size.type}`, {path, length});
    target.addImage(image, {
      tl:{col:column + 0.03, row:row.number - 1 + 0.03},
      ext:{width:Math.round(size.width * scale), height:Math.round(size.height * scale)},
      editAs:'oneCell'
    });
    return true;
  }
  // Excel stores a date without a time zone. WITA is UTC+08:00.
  const wita = date => new Date(date.getTime() + 8 * 60 * 60 * 1000);
  for (const record of records) {
    const {foto: path, ukuran_foto: length, ada_foto: hasPhoto, detail, ukuran_berkas, ...fields} = record;
    const row = sheet.addRow({...fields, waktu:wita(record.waktu)});
    if (!await placeImage(sheet, row, 7, hasPhoto && path, length, photoBox)) {
      row.getCell('foto').value = hasPhoto ? 'Foto tidak terbaca' : 'Tidak ada foto';
    }
  }
  styleHeader(sheet, 'H');

  // The answers and documents of each program on its own sheet, one row per registration, newest first.
  for (const [program, form] of Object.entries(programForms)) {
    const details = book.addWorksheet('Detail ' + program, {views:[{state:'frozen', xSplit:2, ySplit:1}]});
    details.columns = [
      {header:'Nomor bukti', key:'nomor', width:34},
      {header:'Nama lengkap', key:'nama', width:32},
      ...form.fields.map(field => ({header:field.label, key:field.name, width:field.multiline || field.max > 200 || field.multi ? 45 : 28,
        style:field.type === 'date' ? {numFmt:'dd/mm/yyyy'} : {}})),
      ...form.files.map(file => ({header:file.label, key:file.name, width:24}))
    ];
    const firstFile = 2 + form.fields.length;
    for (const record of records) {
      const detail = record.detail;
      if (record.program !== program || !detail) continue;
      const answers = {};
      for (const field of form.fields) {
        const value = detail[field.name];
        answers[field.name] = field.type === 'date' && value ? new Date(value + 'T00:00:00Z') : answerText(value);
      }
      const row = details.addRow({nomor:record.nomor, nama:record.nama, ...answers});
      row.height = 45;
      for (const [index, file] of form.files.entries()) {
        const path = detail.berkas?.[file.name];
        const cell = row.getCell(firstFile + index + 1);
        if (!path) { cell.value = 'Tidak ada'; continue; }
        if (path.endsWith('.pdf')) {
          // A PDF cannot be shown in a cell. The link opens it for an admin who is signed in.
          cell.value = {text:'Buka PDF', hyperlink:`${linkBase}/api/admin/pendaftaran/berkas/${record.nomor}/${file.name}`};
          cell.font = {color:{argb:'FF0B57D0'}, underline:true};
          continue;
        }
        if (!await placeImage(details, row, firstFile + index, path, record.ukuran_berkas?.[file.name], documentBox)) {
          cell.value = 'Foto tidak terbaca';
        }
      }
    }
    styleHeader(details, details.getColumn(details.columnCount).letter);
  }
  // Photos are already compressed JPEG or PNG, so they are stored without compressing again.
  const entries = zipEntries(Buffer.from(await book.xlsx.writeBuffer({zip:{compression:'STORE'}})));
  for (const entry of entries) {
    const photo = photos.get(entry.name.toString());
    if (photo) Object.assign(entry, {photo, method:0, packed:photo.length, size:photo.length, data:null});
  }
  const size = entries.reduce((total, entry) => total + 76 + 2 * entry.name.length + entry.packed, 22);
  return {
    size,
    async write(out) {
      let offset = 0;
      const put = async chunk => {
        if (out.destroyed) throw Error('Unduhan Excel dibatalkan.');
        offset += chunk.length;
        if (!out.write(chunk)) await drained(out);
      };
      for (const entry of entries) {
        entry.offset = offset;
        let data = entry.data;
        if (entry.photo) {
          data = await readPhoto(entry.photo.path, entry.photo.length);
          // The size was already announced, so a photo that changed meanwhile cannot be sent.
          if (data?.length !== entry.photo.length) throw Error('Foto pendaftar berubah saat Excel dibuat.');
          entry.crc = crc32(data);
        }
        await put(entryHeader(entry, false));
        await put(data);
      }
      const directory = offset;
      for (const entry of entries) await put(entryHeader(entry, true, entry.offset));
      const end = Buffer.alloc(22);
      end.writeUInt32LE(0x06054b50, 0);
      end.writeUInt16LE(entries.length, 8);
      end.writeUInt16LE(entries.length, 10);
      end.writeUInt32LE(offset - directory, 12);
      end.writeUInt32LE(directory, 16);
      await put(end);
    }
  };
}
