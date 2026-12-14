import ExcelJS from 'exceljs';
import { crc32 } from 'node:zlib';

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

// Builds the Excel file of all registrations. The full photos are not kept in memory together:
// the workbook is made with a 1-byte stand-in per photo, then each stand-in is replaced by the real
// photo while the file is sent, read from the database one at a time.
// records: rows without photo data; foto is the media path, ukuran_foto its size in bytes.
// readPhoto(path, length) returns the first `length` bytes of a photo.
export async function excelPendaftar(records, readPhoto) {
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
  for (const record of records) {
    // Excel stores a date without a time zone. WITA is UTC+08:00.
    const waktu = new Date(record.waktu.getTime() + 8 * 60 * 60 * 1000);
    const {foto: path, ukuran_foto: length, ada_foto: hasPhoto, ...fields} = record;
    const row = sheet.addRow({...fields, waktu});
    let size = null;
    if (hasPhoto && length) {
      size = imageSize(await readPhoto(path, Math.min(length, headBytes)) ?? Buffer.alloc(0));
      if (!size && length > headBytes) size = imageSize(await readPhoto(path, length) ?? Buffer.alloc(0));
    }
    if (!size?.width || !size.height) {
      row.getCell('foto').value = hasPhoto ? 'Foto tidak terbaca' : 'Tidak ada foto';
      continue;
    }
    // Fit the picture inside the cell and keep its proportions. Excel row height is in points (3/4 pixel).
    const scale = Math.min(photoBox.width / size.width, photoBox.height / size.height);
    row.height = (photoBox.height + 10) * 0.75;
    const image = book.addImage({buffer:Buffer.alloc(1), extension:size.type});
    // ExcelJS names the n-th picture xl/media/image<n>.
    photos.set(`xl/media/image${image + 1}.${size.type}`, {path, length});
    sheet.addImage(image, {
      tl:{col:7.03, row:row.number - 1 + 0.03},
      ext:{width:Math.round(size.width * scale), height:Math.round(size.height * scale)},
      editAs:'oneCell'
    });
  }
  sheet.eachRow((row, number) => { if (number > 1) row.alignment = {vertical:'middle'}; });
  sheet.autoFilter = 'A1:H1';
  const header = sheet.getRow(1);
  header.height = 23;
  header.font = {bold:true, color:{argb:'FFFFFFFF'}};
  header.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF143B67'}};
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
