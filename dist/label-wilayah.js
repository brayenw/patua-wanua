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

const labelDirections = Array.from({ length: 16 }, (_, index) => {
  const angle = index * Math.PI / 8;
  return [Math.cos(angle), Math.sin(angle)];
});

function placeRegionLabel(point, width, height, size, obstacles) {
  for (let radius = 0; radius <= Math.max(165, size.y * 0.6); radius += 11) {
    const directions = radius === 0 ? [[0, 0]] : labelDirections;
    for (const [dx, dy] of directions) {
      const left = Math.round(point.x + dx * radius - width / 2);
      const top = Math.round(point.y + dy * radius - height / 2);
      const right = left + width;
      const bottom = top + height;
      if (left < 3 || top < 3 || right > size.x - 3 || bottom > size.y - 3) continue;
      if (obstacles.some(box => left < box.right + 2 && right > box.left - 2 &&
        top < box.bottom + 2 && bottom > box.top - 2)) continue;
      return { left, top, right, bottom };
    }
  }
  return null;
}

function addRegionLabels(map, getActiveLabel) {
  const layer = document.createElement('div');
  layer.className = 'map-label-layer';
  layer.setAttribute('aria-hidden', 'true');
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const lines = document.createElementNS(svgNamespace, 'svg');
  lines.setAttribute('class', 'map-label-lines');
  layer.append(lines);

  const labels = Object.entries(regionLabelAnchors).map(([name, position]) => {
    const full = name.replace(/^(Kabupaten|Kota) /, '');
    const compact = full.replace(/^Kepulauan Siau Tagulandang Biaro$/, 'Kep. Sitaro')
      .replace(/^Kepulauan /, 'Kep. ')
      .replace(/^Bolaang Mongondow/, 'Bolmong')
      .replace(/^Minahasa (Selatan|Tenggara|Utara)$/, 'Minahasa\n$1');
    const node = document.createElement('span');
    node.className = 'map-region-label';
    node.hidden = true;
    const line = document.createElementNS(svgNamespace, 'line');
    const dot = document.createElementNS(svgNamespace, 'circle');
    dot.setAttribute('r', '2.5');
    lines.append(line, dot);
    layer.append(node);
    return { name, full, compact, position, node, line, dot };
  });
  map.getContainer().append(layer);

  let frame = 0;
  function draw() {
    frame = 0;
    const size = map.getSize();
    const active = getActiveLabel();
    const useCompactNames = size.x < 560 && map.getZoom() < 8.5;
    const visible = [];
    for (const label of labels) {
      const point = map.latLngToContainerPoint(label.position);
      const inside = point.x >= 0 && point.x <= size.x && point.y >= 0 && point.y <= size.y;
      label.node.hidden = !inside;
      label.line.style.display = 'none';
      label.dot.style.display = 'none';
      if (!inside) continue;
      const text = useCompactNames ? label.compact : label.full;
      if (label.node.textContent !== text) label.node.textContent = text;
      label.node.classList.toggle('is-active', label.name === active);
      visible.push({ ...label, point });
    }

    const occupied = [
      { left: size.x - 58, top: 0, right: size.x, bottom: 64 },
      { left: size.x - 61, top: size.y - 112, right: size.x, bottom: size.y },
      { left: 0, top: size.y - 30, right: 122, bottom: size.y }
    ];
    const anchorAreas = visible.map(({ point }) => ({
      left: point.x - 3, top: point.y - 3, right: point.x + 3, bottom: point.y + 3
    }));
    const labelSizes = visible.map(({ node }) => [node.offsetWidth, node.offsetHeight]);
    for (const [index, { point, node, line, dot }] of visible.entries()) {
      const [width, height] = labelSizes[index];
      const box = placeRegionLabel(point, width, height, size, [
        ...occupied, ...anchorAreas.filter((_, anchorIndex) => anchorIndex !== index)
      ]);
      if (!box) {
        node.hidden = true;
        continue;
      }
      occupied.push(box);
      node.style.transform = `translate(${box.left}px, ${box.top}px)`;
      const x = Math.max(box.left, Math.min(point.x, box.right));
      const y = Math.max(box.top, Math.min(point.y, box.bottom));
      if (Math.hypot(point.x - x, point.y - y) < 3) continue;
      line.setAttribute('x1', point.x);
      line.setAttribute('y1', point.y);
      line.setAttribute('x2', x);
      line.setAttribute('y2', y);
      dot.setAttribute('cx', point.x);
      dot.setAttribute('cy', point.y);
      line.style.display = '';
      dot.style.display = '';
    }
  }

  function scheduleDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  map.on('move resize zoomend', scheduleDraw);
  return scheduleDraw;
}
