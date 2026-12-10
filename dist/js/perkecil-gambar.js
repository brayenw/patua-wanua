// Shrinks a JPG or PNG in the browser before it is uploaded from the dashboard.
// Re-encoding also drops camera metadata such as location.
// reencode: always write a new JPG, even for a small file, so its metadata is removed.
export async function shrinkImage(file, maxSide, { keepPng = false, reencode = false } = {}) {
  if (!['image/jpeg', 'image/png'].includes(file.type) || typeof createImageBitmap !== 'function') return file;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const png = keepPng && file.type === 'image/png';
  // Small files that already fit are kept as they are.
  if (!reencode && scale === 1 && file.size <= 400 * 1024) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!png) {
    // JPG has no transparency, so transparent PNG areas become white.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, png ? 'image/png' : 'image/jpeg', 0.82));
  if (!blob || (!reencode && blob.size >= file.size && scale === 1)) return file;
  const name = file.name.replace(/\.[^.]*$/, '') + (png ? '.png' : '.jpg');
  return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
}

const units = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
export function formatBytes(bytes) {
  return bytes >= 1024 * 1024 ? units.format(bytes / 1024 / 1024) + ' MB' : units.format(Math.max(1, Math.round(bytes / 1024))) + ' KB';
}
