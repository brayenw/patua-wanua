import { addRegionLabels } from './label-wilayah.js';
import { addRegionSides } from './sisi-wilayah.js';
import { createParticipantCards, showProvinceTotals } from '../komponen/kartu-peserta.js';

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
const liveServer = ['http://127.0.0.1:5500', 'http://localhost:5500'].includes(location.origin);

// Dashboard changes are saved in the database. Live Server only has the static
// copy in dist/data, so it reads the saved counts from the local project server first.
function participantSources(file) {
  return liveServer ? ['http://127.0.0.1:52104/data/' + file, 'data/' + file] : ['data/' + file];
}

async function setupMap(participants) {
  const [response, programs] = await Promise.all([
    fetch('data/sulawesi-utara.geojson'),
    participants,
    import('../../vendor/leaflet/leaflet.js')
  ]);
  if (!response.ok) throw new Error('Batas wilayah tidak dapat dimuat');
  const boundaries = await response.json();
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
  const participantCards = createParticipantCards(programs, entries);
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
    participantCards.update(entry?.counts);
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
  for (const control of [search, ...filters, reset]) control.disabled = false;
}

async function loadMap() {
  mapElement.classList.add('is-loading');
  mapElement.setAttribute('aria-busy', 'true');
  const participants = Promise.all(['PATUA', 'WANUA'].map(async name => {
    for (const source of participantSources(name.toLowerCase() + '.json')) {
      try {
        const response = await fetch(source, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
        if (response.ok) return { name, counts: await response.json() };
      } catch {
        // Try the next source.
      }
    }
    return null;
  })).then(results => results.filter(Boolean));
  try {
    await setupMap(participants);
  } catch (error) {
    console.warn('Peta Sulawesi Utara gagal dimuat:', error);
    showProvinceTotals(await participants);
    status.textContent = 'Peta tidak dapat dimuat';
    const retry = document.createElement('a');
    retry.href = location.href;
    retry.textContent = 'Muat ulang untuk mencoba lagi';
    retry.addEventListener('click', event => {
      event.preventDefault();
      location.reload();
    });
    retry.style.color = 'inherit';
    detail.replaceChildren(retry);
    count.textContent = 'Daftar wilayah tidak tersedia.';
  } finally {
    mapElement.classList.remove('is-loading');
    mapElement.removeAttribute('aria-busy');
  }
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    loadMap();
  }, { rootMargin: '600px' });
  observer.observe(document.getElementById('peta'));
} else {
  loadMap();
}
