const mapElement = document.querySelector('#peta-wilayah');
const regionSelect = document.querySelector('#wilayah');
const resetButton = document.querySelector('#atur-ulang-peta');
const mapStatus = document.querySelector('#status-peta');
const regionLayers = new Map();
const byName = new Intl.Collator('id');

async function setupMap() {
  const response = await fetch('sulawesi-utara.geojson');
  if (!response.ok) throw new Error('Batas wilayah tidak dapat dimuat');
  const boundaries = await response.json();
  const map = L.map(mapElement, {
    attributionControl: false,
    scrollWheelZoom: false,
    zoomControl: false,
    zoomSnap: 0.25,
    maxZoom: 12
  });
  L.control.zoom({ zoomInTitle: 'Perbesar peta', zoomOutTitle: 'Perkecil peta' }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  let activeLayer;

  const regions = L.geoJSON(boundaries, {
    style: ({ properties }) => ({
      color: '#355b42',
      weight: 1.2,
      fillColor: properties.kind === 'Kota' ? '#f2d58c' : '#8db680',
      fillOpacity: 1
    }),
    onEachFeature: ({ properties }, layer) => {
      const label = document.createElement('span');
      label.textContent = properties.label;
      layer.bindTooltip(label, { sticky: true });
      layer.on('click', () => selectRegion(properties.label));
      regionLayers.set(properties.label, layer);
    }
  }).addTo(map);

  const provinceBounds = regions.getBounds();
  map.setMaxBounds(provinceBounds.pad(0.7));

  function selectRegion(label) {
    if (activeLayer) regions.resetStyle(activeLayer);
    regionSelect.value = label;
    activeLayer = regionLayers.get(label);
    if (activeLayer) {
      activeLayer.setStyle({ color: '#17382b', weight: 2.6 });
      activeLayer.bringToFront();
    }
    mapStatus.textContent = label || '11 kabupaten dan 4 kota';
    map.fitBounds(activeLayer ? activeLayer.getBounds() : provinceBounds, {
      padding: [38, 36],
      maxZoom: activeLayer ? 10 : undefined,
      animate: false
    });
  }

  for (const label of [...regionLayers.keys()].sort(byName.compare)) {
    regionSelect.add(new Option(label, label));
  }
  regionSelect.addEventListener('change', () => selectRegion(regionSelect.value));
  resetButton.addEventListener('click', () => selectRegion(''));
  regionSelect.disabled = false;
  resetButton.disabled = false;
  selectRegion('');
}

setupMap().catch(() => {
  mapStatus.textContent = 'Peta belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.';
});
