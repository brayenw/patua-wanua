// Interior anchor points derived from the largest polygon of each region.
const regionLabelAnchors = {
  "Kabupaten Bolaang Mongondow": [0.64846, 123.92379],
  "Kabupaten Bolaang Mongondow Selatan": [0.39696, 123.63161],
  "Kabupaten Bolaang Mongondow Timur": [0.64743, 124.46043],
  "Kabupaten Bolaang Mongondow Utara": [0.74322, 123.57363],
  "Kabupaten Kepulauan Sangihe": [3.5018, 125.55208],
  "Kabupaten Kepulauan Talaud": [4.36243, 126.77414],
  "Kota Bitung": [1.50239, 125.15473],
  "Kota Kotamobagu": [0.72067, 124.31565],
  "Kota Manado": [1.52955, 124.88282],
  "Kota Tomohon": [1.31882, 124.81901],
  "Kabupaten Minahasa": [1.16902, 124.96401],
  "Kabupaten Minahasa Selatan": [1.0472, 124.44495],
  "Kabupaten Minahasa Tenggara": [1.01173, 124.72539],
  "Kabupaten Minahasa Utara": [1.59621, 125.00887],
  "Kabupaten Kepulauan Siau Tagulandang Biaro": [2.77131, 125.40888]
};

export function addRegionLabels(map, getActiveLabel) {
  const layer = document.createElement('div');
  layer.className = 'map-label-layer';
  layer.setAttribute('aria-hidden', 'true');
  const labels = Object.entries(regionLabelAnchors).map(([name, position]) => {
    const node = document.createElement('span');
    node.className = 'map-region-label';
    node.textContent = name.replace(/^(Kabupaten|Kota) /, '');
    layer.append(node);
    return { name, position, node };
  });
  map.getContainer().append(layer);
  let frame = 0;
  function draw() {
    frame = 0;
    const size = map.getSize();
    const active = getActiveLabel();
    const occupied = [];
    const ordered = labels.slice().sort((a, b) => Number(b.name === active) - Number(a.name === active));
    for (const { name, position, node } of ordered) {
      const point = map.latLngToContainerPoint(position);
      const compact = map.getZoom() < 8.5;
      const full = name.replace(/^(Kabupaten|Kota) /, '');
      node.textContent = compact ? full.replace('Bolaang Mongondow', 'Bolmong').replace('Kepulauan Siau Tagulandang Biaro', 'Sitaro').replace('Kepulauan ', 'Kep. ') : full;
      node.classList.toggle('is-active', name === active);
      node.hidden = false;
      const w = node.offsetWidth / 2;
      const h = node.offsetHeight / 2;
      const box = { left: point.x-w, right: point.x+w, top: point.y-h, bottom: point.y+h };
      node.hidden = box.left < 0 || box.top < 0 || box.right > size.x || box.bottom > size.y ||
        occupied.some(other => box.left < other.right+4 && box.right > other.left-4 && box.top < other.bottom+3 && box.bottom > other.top-3);
      if (!node.hidden) {
        occupied.push(box);
        node.style.transform = 'translate(' + Math.round(box.left) + 'px,' + Math.round(box.top) + 'px)';
      }
    }
  }
  function update() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  map.on('move resize zoomend', update);
  return update;
}
