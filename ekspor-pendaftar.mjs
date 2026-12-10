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

const photoBox = { width: 112, height: 84 };

export async function workbookPendaftar(records, site) {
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
    {header:'Foto produk/komoditas', key:'foto', width:18},
    {header:'Foto ukuran penuh', key:'tautan', width:20}
  ];
  for (const record of records) {
    // Excel stores a date without a time zone. WITA is UTC+08:00.
    const waktu = new Date(record.waktu.getTime() + 8 * 60 * 60 * 1000);
    const {gambar_kecil: thumbnail, ada_foto: hasPhoto, ...fields} = record;
    const row = sheet.addRow({...fields, waktu});
    if (!hasPhoto) {
      row.getCell('foto').value = 'Tidak ada foto';
      continue;
    }
    const link = site + '/api/admin/pendaftaran/foto/' + record.nomor;
    row.getCell('tautan').value = {text:'Lihat foto', hyperlink:link};
    row.getCell('tautan').font = {color:{argb:'FF0563C1'}, underline:true};
    const size = thumbnail && imageSize(thumbnail);
    if (!size?.width || !size.height) {
      row.getCell('foto').value = {text:'Buka foto', hyperlink:link};
      continue;
    }
    // Fit the picture inside the cell and keep its proportions.
    const scale = Math.min(photoBox.width / size.width, photoBox.height / size.height);
    row.height = 68;
    const image = book.addImage({buffer:thumbnail, extension:size.type});
    sheet.addImage(image, {
      tl:{col:7.08, row:row.number - 1 + 0.06},
      ext:{width:Math.round(size.width * scale), height:Math.round(size.height * scale)},
      editAs:'oneCell',
      hyperlinks:{hyperlink:link, tooltip:'Buka foto ukuran penuh'}
    });
  }
  sheet.eachRow((row, number) => { if (number > 1) row.alignment = {vertical:'middle'}; });
  sheet.autoFilter = 'A1:I1';
  const header = sheet.getRow(1);
  header.height = 23;
  header.font = {bold:true, color:{argb:'FFFFFFFF'}};
  header.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF143B67'}};
  return book.xlsx.writeBuffer();
}
