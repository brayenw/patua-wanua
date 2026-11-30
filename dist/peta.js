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

async function setupMap() {
  const [response, wanua] = await Promise.all([
    fetch('sulawesi-utara.geojson'),
    fetch('wanua.json').then(response => response.ok ? response.json() : null).catch(() => null)
  ]);
  if (!response.ok) throw new Error('Batas wilayah tidak dapat dimuat');
  const boundaries = await response.json();
  const map = L.map(mapElement, {
    attributionControl: false,
    scrollWheelZoom: false,
    zoomControl: false,
    zoomSnap: 0.25,
    maxZoom: 12
  });
  L.control.zoom({
    position: 'bottomright',
    zoomInTitle: 'Perbesar peta',
    zoomOutTitle: 'Perkecil peta'
  }).addTo(map);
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
      button.append(swatch, label);
      const participantCount = wanua?.[label];
      if (wanua) {
        const badge = document.createElement('span');
        badge.className = 'map-result-count';
        badge.setAttribute('aria-hidden', 'true');
        badge.textContent = participantCount === undefined ? '—' : number.format(participantCount);
        badge.classList.toggle('map-result-count-unlisted', participantCount === undefined);
        button.append(badge);
        button.setAttribute('aria-label', participantCount === undefined
          ? `${label}, belum tercantum dalam daftar WANUA`
          : `${label}, ${badge.textContent} peserta WANUA`);
      }
      row.append(button);

      const tooltip = document.createElement('span');
      tooltip.textContent = participantCount === undefined
        ? label
        : `${label} · ${number.format(participantCount)} peserta WANUA`;
      layer.bindTooltip(tooltip, { sticky: true });
      const entry = { row, button, label, kind, layer, participantCount };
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
  const cities = entries.filter(entry => entry.kind === 'Kota').length;
  const totalWanua = entries.reduce((total, entry) => total + (entry.participantCount ?? 0), 0);
  map.setMaxBounds(provinceBounds.pad(0.7));

  function frameRegion() {
    map.fitBounds(activeEntry ? activeEntry.layer.getBounds() : provinceBounds, {
      padding: [32, 28],
      maxZoom: activeEntry ? 10 : undefined,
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
    if (wanua) {
      const total = entry ? entry.participantCount : totalWanua;
      detail.textContent = total === undefined
        ? 'Belum tercantum dalam daftar WANUA'
        : `${number.format(total)} peserta WANUA tercatat`;
    }
    frameRegion();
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
  map.on('resize', frameRegion);

  updateResults();
  selectRegion();
  document.querySelector('#kolom-wanua').hidden = !wanua;
  document.querySelector('#sumber-wanua').hidden = !wanua;
  for (const control of [search, ...filters, reset]) control.disabled = false;
}

setupMap().catch(() => {
  status.textContent = 'Peta tidak dapat dimuat';
  detail.textContent = 'Muat ulang halaman untuk mencoba lagi.';
  count.textContent = 'Daftar wilayah tidak tersedia.';
});
