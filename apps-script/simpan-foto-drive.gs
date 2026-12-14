// Google Apps Script web app that stores registration photos sent by the PATUA WANUA server
// in Google Drive. Setup steps: DATABASE.md, section "Salinan foto pendaftar di Google Drive".
//
// Script Properties (Project Settings → Script Properties):
//   TOKEN      the same secret as DRIVE_SCRIPT_TOKEN on the server
//   FOLDER_ID  the ID of the Drive folder that receives the photos
//
// Photos go to a subfolder per program (PATUA, WANUA). A photo that is sent again
// with the same file name is not stored twice.

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty('TOKEN');
    var body = JSON.parse(e.postData.contents);
    if (!token || body.token !== token) return reply({ ok: false, error: 'token tidak cocok' });
    if (['PATUA', 'WANUA'].indexOf(body.program) < 0 || !body.namaFile || !body.data) {
      return reply({ ok: false, error: 'data tidak lengkap' });
    }
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var folder = subfolder(DriveApp.getFolderById(props.getProperty('FOLDER_ID')), body.program);
      var existing = folder.getFilesByName(body.namaFile);
      var file = existing.hasNext() ? existing.next() : folder.createFile(
        Utilities.newBlob(Utilities.base64Decode(body.data), body.mimeType, body.namaFile));
      return reply({ ok: true, id: file.getId(), url: file.getUrl() });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  }
}

// Opening the web app address in a browser shows that the deployment works.
function doGet() {
  return reply({ ok: true, pesan: 'Skrip foto PATUA WANUA aktif.' });
}

function subfolder(parent, name) {
  var found = parent.getFoldersByName(name);
  return found.hasNext() ? found.next() : parent.createFolder(name);
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
