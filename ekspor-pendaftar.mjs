import ExcelJS from 'exceljs';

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

export async function workbookPendaftar(records) {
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
  for (const record of records) {
    // Excel stores a date without a time zone. WITA is UTC+08:00.
    const waktu = new Date(record.waktu.getTime() + 8 * 60 * 60 * 1000);
    const {gambar: photo, ada_foto: hasPhoto, ...fields} = record;
    const row = sheet.addRow({...fields, waktu});
    const size = hasPhoto && photo && imageSize(photo);
    if (!size?.width || !size.height) {
      row.getCell('foto').value = hasPhoto ? 'Foto tidak terbaca' : 'Tidak ada foto';
      continue;
    }
    // Fit the picture inside the cell and keep its proportions. Excel row height is in points (3/4 pixel).
    const scale = Math.min(photoBox.width / size.width, photoBox.height / size.height);
    row.height = (photoBox.height + 10) * 0.75;
    const image = book.addImage({buffer:photo, extension:size.type});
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
  // Photos are already compressed JPEG or PNG. Packing them without compressing again
  // makes the file about ten times faster to build and only about 1 % larger.
  return book.xlsx.writeBuffer({zip:{compression:'STORE'}});
}
