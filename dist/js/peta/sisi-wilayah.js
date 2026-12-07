// Project the vertical sides of the administrative polygons into the same
// oblique view as their clickable top faces.
export function addRegionSides(map, boundaries) {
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
