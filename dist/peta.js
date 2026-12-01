const mapElement = document.querySelector('#peta-wilayah');
const search = document.querySelector('#cari-wilayah');
const filters = [...document.querySelectorAll('.map-filters button')];
const list = document.querySelector('#daftar-wilayah');
const count = document.querySelector('#jumlah-wilayah');
const empty = document.querySelector('#wilayah-kosong');
const clear = document.querySelector('#hapus-filter');
const reset = document.querySelector('#atur-ulang-peta');
const status = document.querySelector('#status-peta');
const detail = document.querySelector('#rincian-peta');
const byName = new Intl.Collator('id');
const number = new Intl.NumberFormat('id-ID');

// Project the vertical sides of the administrative polygons into the same
// oblique view as their clickable top faces.
function addRegionSides(map, boundaries) {
  const canvas = document.createElement('canvas');
  canvas.className = 'map-region-sides';
  canvas.setAttribute('aria-hidden', 'true');
  map.getContainer().prepend(canvas);
  const context = canvas.getContext('2d');
  if (!context) return;
  const rings = boundaries.features.flatMap(({ geometry }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    return polygons.flat().map(ring => ring.map(([lng, lat]) => L.latLng(lat, lng)));
  });

  function draw() {
    const size = map.getSize();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.x * ratio);
    canvas.height = Math.round(size.y * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const depth = size.x < 500 ? 6 : 10;
    const shift = depth * 0.36;
    const faces = [];
    for (const ring of rings) {
      const points = ring.map(point => map.latLngToContainerPoint(point));
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        if (!a.equals(b)) faces.push({ a, b, y: (a.y + b.y) / 2 });
      }
    }
    faces.sort((a, b) => a.y - b.y);
    for (const { a, b } of faces) {
      const dx = b.x - a.x, dy = b.y - a.y;
      const light = Math.round(33 + 9 * (dx - dy) / Math.hypot(dx, dy));
      context.fillStyle = context.strokeStyle = 'hsl(154 24% ' + light + '%)';
      context.lineWidth = 0.6;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.lineTo(b.x + shift, b.y + depth);
      context.lineTo(a.x + shift, a.y + depth);
      context.closePath();
      context.fill();
      context.stroke();
    }
  }
  map.on('moveend resize', draw);
  draw();
}

async function setupMap() {
  const [response, ...programData] = await Promise.all([
    fetch('sulawesi-utara.geojson'),
    ...['PATUA', 'WANUA'].map(async name => {
      try {
        const response = await fetch(name.toLowerCase() + '.json');
        return response.ok ? { name, counts: await response.json() } : null;
      } catch {
        return null;
      }
    })
  ]);
  if (!response.ok) throw new Error('Batas wilayah tidak dapat dimuat');
  const boundaries = await response.json();
  const programs = programData.filter(Boolean);
  const map = L.map(mapElement, {
    crs: L.extend({}, L.CRS.EPSG3857, {
      transformation: new L.Transformation(0.5 / (Math.PI * 6378137), 0.5,
        -0.36 / (Math.PI * 6378137), 0.5)
    }),
    attributionControl: false,
    scrollWheelZoom: false,
    dragging: false,
    touchZoom: false,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
    zoomControl: false,
    zoomSnap: 0
  });
  L.control.scale({ imperial: false }).addTo(map);

  const entries = [];
  let activeEntry;
  let kindFilter = '';
  const regions = L.geoJSON(boundaries, {
    style: ({ properties }) => ({
      color: '#355b42',
      weight: 1.2,
      fillColor: properties.kind === 'Kota' ? '#f2d58c' : '#8db680',
      fillOpacity: 1
    }),
    onEachFeature: ({ properties: { label, kind } }, layer) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-result';
      button.setAttribute('aria-pressed', 'false');
      const swatch = document.createElement('span');
      swatch.className = 'map-swatch ' + (kind === 'Kota' ? 'swatch-city' : 'swatch-regency');
      swatch.setAttribute('aria-hidden', 'true');
      const regionName = document.createElement('span');
      regionName.className = 'map-result-label';
      regionName.textContent = label;
      button.append(swatch, regionName);
      const badges = document.createElement('span');
      badges.className = 'map-program-columns';
      badges.setAttribute('aria-hidden', 'true');
      const counts = programs.map(({ name, counts }) => ({ name, total: counts[label] }));
      for (const { name, total } of counts) {
        const badge = document.createElement('span');
        badge.className = 'map-result-count';
        badge.dataset.program = name;
        badge.textContent = total === undefined ? '—' : number.format(total);
        badge.classList.toggle('map-result-count-unlisted', total === undefined);
        badges.append(badge);
      }
      if (counts.length) {
        button.append(badges);
        button.setAttribute('aria-label', [label, ...counts.map(describeTotal)].join(', '));
      }
      row.append(button);

      const tooltip = document.createElement('span');
      tooltip.textContent = [label, ...counts.filter(({ total }) => total !== undefined).map(describeTotal)].join(' · ');
      layer.bindTooltip(tooltip, { sticky: true });
      const entry = { row, button, label, kind, layer, counts };
      entries.push(entry);
      layer.on('mouseover', () => {
        if (entry !== activeEntry) layer.setStyle({ weight: 2.2 });
      });
      layer.on('mouseout', () => {
        if (entry !== activeEntry) regions.resetStyle(layer);
      });
      layer.on('click', () => {
        layer.closeTooltip();
        selectRegion(entry);
      });
      button.addEventListener('click', event => {
        selectRegion(entry);
        const mapBounds = mapElement.getBoundingClientRect();
        if (event.detail > 0 && (mapBounds.top > window.innerHeight * 0.7 || mapBounds.bottom < window.innerHeight * 0.35)) {
          mapElement.scrollIntoView({ block: 'center' });
        }
      });
    }
  }).addTo(map);

  const provinceBounds = regions.getBounds();
  const updateLabels = addRegionLabels(map, () => activeEntry?.label);
  const cities = entries.filter(entry => entry.kind === 'Kota').length;
  const provinceTotals = programs.map(({ name, counts }) => ({
    name,
    total: entries.reduce((total, entry) => total + (counts[entry.label] ?? 0), 0)
  }));
  map.setMaxBounds(provinceBounds.pad(0.7));

  function describeTotal({ name, total }) {
    return total === undefined ? `${name}: belum tercantum` : `${name}: ${number.format(total)} peserta`;
  }

  function fitProvince() {
    map.fitBounds(provinceBounds, {
      padding: [12, 14],
      animate: false
    });
  }

  function selectRegion(entry) {
    if (activeEntry) {
      regions.resetStyle(activeEntry.layer);
      activeEntry.button.setAttribute('aria-pressed', 'false');
    }
    activeEntry = entry;
    if (entry) {
      entry.layer.setStyle({ color: '#122c21', fillColor: '#163b2b', weight: 2.6 });
      entry.layer.bringToFront();
      entry.button.setAttribute('aria-pressed', 'true');
    }
    status.textContent = entry ? entry.label : 'Sulawesi Utara';
    detail.textContent = entry ? 'Wilayah dipilih' : `${entries.length - cities} kabupaten dan ${cities} kota`;
    if (programs.length) {
      detail.textContent = (entry?.counts ?? provinceTotals).map(describeTotal).join(' · ');
    }
    updateLabels();
  }

  function updateResults() {
    const terms = search.value.trim().toLocaleLowerCase('id').split(/\s+/);
    let visible = 0;
    for (const entry of entries) {
      const matches = (!kindFilter || kindFilter === entry.kind) &&
        terms.every(term => entry.label.toLocaleLowerCase('id').includes(term));
      entry.row.hidden = !matches;
      if (matches) visible += 1;
    }
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.kind === kindFilter)));
    count.textContent = visible ? `${visible} wilayah` : 'Wilayah tidak ditemukan';
    empty.hidden = visible > 0;
  }

  entries.sort((left, right) => byName.compare(left.label, right.label));
  list.append(...entries.map(entry => entry.row));
  search.addEventListener('input', updateResults);
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter') list.querySelector('li:not([hidden]) button')?.focus();
  });
  filters.forEach(button => button.addEventListener('click', () => {
    kindFilter = button.dataset.kind;
    updateResults();
  }));
  clear.addEventListener('click', () => {
    search.value = '';
    kindFilter = '';
    updateResults();
    search.focus();
  });
  reset.addEventListener('click', () => selectRegion());
  map.on('resize', fitProvince);
  fitProvince();
  addRegionSides(map, boundaries);

  updateResults();
  selectRegion();
  const programColumns = document.querySelector('#kolom-program');
  for (const { name } of programs) {
    const column = document.createElement('span');
    column.textContent = name;
    programColumns.append(column);
  }
  document.querySelector('#sumber-peserta').hidden = !programs.length;
  for (const control of [search, ...filters, reset]) control.disabled = false;
}

setupMap().catch(() => {
  status.textContent = 'Peta tidak dapat dimuat';
  detail.textContent = 'Muat ulang halaman untuk mencoba lagi.';
  count.textContent = 'Daftar wilayah tidak tersedia.';
});
