// Lets the admin choose which part of a profile photo shows on the site, before it is uploaded.
// The frame has the same shape as the photo on a profile card, so what is chosen here is what
// visitors see. The result is a new JPG of exactly that shape.

export const frameRatio = 2.15;
const output = { width: 1600, height: Math.round(1600 / frameRatio) };

// Average colour of the outer edge, used to fill the frame when the whole photo is made smaller.
function edgeColour(bitmap) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, 32, 32);
  const pixels = context.getImageData(0, 0, 32, 32).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if (x > 1 && x < 30 && y > 1 && y < 30) continue;
      const i = (y * 32 + x) * 4;
      // Transparent PNG areas count as white, as they become white in a JPG.
      const a = pixels[i + 3] / 255;
      r += pixels[i] * a + 255 * (1 - a);
      g += pixels[i + 1] * a + 255 * (1 - a);
      b += pixels[i + 2] * a + 255 * (1 - a);
      n++;
    }
  }
  return `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`;
}

let dialog;
function buildDialog() {
  dialog = document.createElement('dialog');
  dialog.className = 'frame-dialog';
  dialog.setAttribute('aria-labelledby', 'judul-atur-foto');
  dialog.innerHTML = `
    <h3 id="judul-atur-foto">Atur tampilan foto</h3>
    <p>Bingkai ini sama dengan foto di kartu profil. Geser foto untuk memilih bagian yang tampil, lalu atur ukurannya agar seluruh produk terlihat.</p>
    <canvas class="frame-canvas" tabindex="0" aria-label="Pratinjau foto. Geser dengan mouse, jari, atau tombol panah."></canvas>
    <label class="frame-size">Ukuran foto
      <input type="range" min="0" max="1000" step="1">
    </label>
    <div class="frame-quick">
      <button type="button" data-fit="contain">Tampilkan seluruh foto</button>
      <button type="button" data-fit="cover">Penuhi bingkai</button>
    </div>
    <div class="confirm-actions">
      <button type="button" value="batal">Batal</button>
      <button type="button" value="pakai" class="frame-use">Pakai tampilan ini</button>
    </div>`;
  document.body.append(dialog);
}

// Opens the framing dialog for an image Blob. Resolves with a JPG File and the chosen view,
// or with null when the admin cancels. `view` restores an earlier choice for the same photo.
export async function framePhoto(source, view) {
  // Only one photo is framed at a time.
  if (dialog?.open) return null;
  if (!dialog) buildDialog();
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  const canvas = dialog.querySelector('canvas');
  const slider = dialog.querySelector('input[type=range]');
  canvas.width = 860;
  canvas.height = Math.round(860 / frameRatio);
  const fill = edgeColour(bitmap);
  // Scales are relative to the frame width. contain shows the whole photo, cover fills the frame.
  const contain = Math.min(1 / bitmap.width, 1 / frameRatio / bitmap.height);
  const cover = Math.max(1 / bitmap.width, 1 / frameRatio / bitmap.height);
  const largest = cover * 4;
  // The slider moves on a log scale, so small and large sizes are equally easy to set.
  const toSlider = scale => Math.round(Math.log(scale / contain) / Math.log(largest / contain) * 1000);
  const fromSlider = value => contain * (largest / contain) ** (value / 1000);
  // centre: the point of the photo (0..1) shown in the middle of the frame.
  let scale = view?.scale ?? cover;
  let centre = { ...(view?.centre ?? { x: 0.5, y: 0.5 }) };

  function clampCentre() {
    // Where the photo is larger than the frame, its edge may not move inside the frame.
    for (const [axis, size, frame] of [['x', bitmap.width, 1], ['y', bitmap.height, 1 / frameRatio]]) {
      const half = frame / 2 / (size * scale);
      centre[axis] = half >= 0.5 ? 0.5 : Math.min(1 - half, Math.max(half, centre[axis]));
    }
  }
  function draw(target, width) {
    const context = target.getContext('2d');
    const height = width / frameRatio;
    const pixels = width * scale;
    context.fillStyle = fill;
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, width / 2 - centre.x * bitmap.width * pixels, height / 2 - centre.y * bitmap.height * pixels,
      bitmap.width * pixels, bitmap.height * pixels);
  }
  function update() {
    clampCentre();
    slider.value = toSlider(scale);
    draw(canvas, canvas.width);
  }
  update();

  const controller = new AbortController();
  const { signal } = controller;
  let drag;
  canvas.addEventListener('pointerdown', event => {
    drag = { x: event.clientX, y: event.clientY, centre: { ...centre } };
    canvas.setPointerCapture(event.pointerId);
  }, { signal });
  canvas.addEventListener('pointermove', event => {
    if (!drag) return;
    const pixels = canvas.getBoundingClientRect().width * scale;
    centre = { x: drag.centre.x - (event.clientX - drag.x) / (bitmap.width * pixels), y: drag.centre.y - (event.clientY - drag.y) / (bitmap.height * pixels) };
    update();
  }, { signal });
  canvas.addEventListener('pointerup', () => { drag = undefined; }, { signal });
  canvas.addEventListener('pointercancel', () => { drag = undefined; }, { signal });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    scale = Math.min(largest, Math.max(contain, scale * (event.deltaY < 0 ? 1.08 : 1 / 1.08)));
    update();
  }, { signal, passive: false });
  canvas.addEventListener('keydown', event => {
    const step = 0.03 / (scale / cover);
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!move) return;
    event.preventDefault();
    centre = { x: centre.x + move[0], y: centre.y + move[1] };
    update();
  }, { signal });
  slider.addEventListener('input', () => { scale = fromSlider(slider.valueAsNumber); update(); }, { signal });
  dialog.querySelector('.frame-quick').addEventListener('click', event => {
    const fit = event.target.closest('button')?.dataset.fit;
    if (!fit) return;
    scale = fit === 'contain' ? contain : cover;
    centre = { x: 0.5, y: 0.5 };
    update();
  }, { signal });

  const choice = await new Promise(resolve => {
    dialog.querySelector('.confirm-actions').addEventListener('click', event => {
      const value = event.target.closest('button')?.value;
      if (value) resolve(value);
    }, { signal });
    dialog.addEventListener('cancel', () => resolve('batal'), { signal });
    dialog.showModal();
    canvas.focus();
  });
  controller.abort();
  dialog.close();
  if (choice !== 'pakai') {
    bitmap.close();
    return null;
  }
  const result = document.createElement('canvas');
  result.width = output.width;
  result.height = output.height;
  draw(result, output.width);
  bitmap.close();
  const blob = await new Promise(resolve => result.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) return null;
  return { file: new File([blob], 'foto-profil.jpg', { type: 'image/jpeg' }), view: { scale, centre } };
}
