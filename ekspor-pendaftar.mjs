import ExcelJS from 'exceljs';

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
    {header:'Waktu pendaftaran (WITA)', key:'waktu', width:29, style:{numFmt:'dd/mm/yyyy hh:mm:ss'}}
  ];
  for (const record of records) {
    // Excel stores a date without a time zone. WITA is UTC+08:00.
    const waktu = new Date(record.waktu.getTime() + 8 * 60 * 60 * 1000);
    sheet.addRow({...record, waktu});
  }
  sheet.autoFilter = 'A1:G1';
  const header = sheet.getRow(1);
  header.height = 23;
  header.font = {bold:true, color:{argb:'FFFFFFFF'}};
  header.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF143B67'}};
  return book.xlsx.writeBuffer();
}
