// Copies registration photos to a Google Drive folder through a Google Apps Script web app
// (apps-script/simpan-foto-drive.gs). The photo in the database stays the main copy;
// Drive only receives a copy. Without DRIVE_SCRIPT_URL and DRIVE_SCRIPT_TOKEN nothing is sent.
import { extname } from 'node:path';

const scriptUrl = process.env.DRIVE_SCRIPT_URL;
const token = process.env.DRIVE_SCRIPT_TOKEN;
const mimeTypes = { '.jpg': 'image/jpeg', '.png': 'image/png' };
// Photos left over after a failed attempt are tried again at this interval.
const retryEvery = 10 * 60_000;
// Stop a round after this many failures in a row, so an outage does not fill the log.
const failureLimit = 3;

function fileName(row) {
  const name = `${row.receipt} - ${row.nama} - ${row.wilayah}`
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
  return name + extname(row.foto);
}

async function upload(store, row) {
  const photo = await store.registrationPhoto(row.receipt, false);
  if (!photo) throw Error('foto tidak ditemukan di database');
  const response = await fetch(scriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token, program: row.program, namaFile: fileName(row),
      mimeType: mimeTypes[extname(row.foto)] || 'application/octet-stream',
      data: Buffer.from(photo.data).toString('base64'),
    }),
    // Apps Script answers with a redirect; fetch follows it to read the result.
    redirect: 'follow',
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  let result;
  try { result = JSON.parse(text); } catch { throw Error(`jawaban bukan JSON (HTTP ${response.status})`); }
  if (!result.ok || typeof result.id !== 'string') throw Error(result.error || `HTTP ${response.status}`);
  await store.markDrive(row.receipt, result.id);
}

// Returns a function that starts a round; calling it while a round runs queues one more round.
export function startDriveUploads(store) {
  if (!scriptUrl || !token) return () => {};
  let running = false, again = false;
  async function run() {
    if (running) { again = true; return; }
    running = true;
    try {
      do {
        again = false;
        let failures = 0;
        for (const row of await store.driveQueue()) {
          try { await upload(store, row); failures = 0; }
          catch (error) {
            console.error(`Unggah Drive gagal untuk ${row.receipt}:`, error.message);
            if (++failures >= failureLimit) break;
          }
        }
      } while (again);
    } catch (error) {
      console.error('Unggah Drive gagal:', error.message);
    } finally {
      running = false;
    }
  }
  setTimeout(run, 15_000).unref();
  setInterval(run, retryEvery).unref();
  return run;
}
