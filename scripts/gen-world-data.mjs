import fs from 'fs';
import { geoEqualEarth, geoPath, geoCentroid } from 'd3-geo';
const g = JSON.parse(fs.readFileSync('ne50.geojson', 'utf8'));
const W = 1000;
const feats = g.features.filter((f) => /^[A-Z]{2}$/.test(f.properties.ISO_A2_EH) && f.properties.CONTINENT !== 'Antarctica');
const proj = geoEqualEarth().fitWidth(W, { type: 'FeatureCollection', features: feats });
const path = geoPath(proj);
const H = Math.ceil(path.bounds({ type: 'FeatureCollection', features: feats })[1][1]);
const cont = (p) => {
  const c = p.CONTINENT, s = p.SUBREGION, code = p.ISO_A2_EH;
  if (code === 'MX') return 'na';
  if (c === 'North America') return s === 'Central America' ? 'ca' : 'na';
  if (c === 'South America') return 'sa';
  if (c === 'Europe') return 'eu';
  if (c === 'Asia') return 'as';
  if (c === 'Africa') return 'af';
  if (c === 'Oceania') return 'oc';
  if (c === 'Antarctica') return 'an';
  if (/Africa/.test(s)) return 'af';
  if (/Asia/.test(s)) return 'as';
  return 'af';
};
const TOL = 1.6;
function thin(d) {
  // Keep a point only when it is at least TOL px from the last kept one; drop rings that shrink to < 3 points.
  return d.split('Z').filter(Boolean).map((ring) => {
    const pts = ring.replace(/^M/, '').split('L').map((p) => p.split(',').map(Number));
    const out = [pts[0]];
    for (const q of pts.slice(1)) { const l = out[out.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) >= TOL) out.push(q); }
    if (out.length < 3) return '';
    return 'M' + out.map((q) => `${Math.round(q[0] * 2) / 2},${Math.round(q[1] * 2) / 2}`).join('L') + 'Z';
  }).join('');
}
const rows = []; const shapes = {};
const seen = new Set();
for (const f of g.features) {
  const p = f.properties, code = p.ISO_A2_EH;
  if (!/^[A-Z]{2}$/.test(code) || seen.has(code)) continue;
  seen.add(code);
  const [lon, lat] = geoCentroid(f);
  rows.push([code.toLowerCase(), p.NAME_EN, p.NAME_ES || p.NAME_EN, cont(p), +lat.toFixed(1), +lon.toFixed(1)]);
  if (p.CONTINENT === 'Antarctica') continue;
  // Drop specks: keep polygons bigger than ~0.4 px², always keep the biggest one.
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const scored = polys.map((c) => ({ c, a: path.area({ type: 'Polygon', coordinates: c }) })).sort((a, b) => b.a - a.a);
  const keep = scored.filter((x, i) => i === 0 || x.a > 0.4).map((x) => x.c);
  let d = path({ type: 'MultiPolygon', coordinates: keep }) || '';
  d = thin(d);
  const area = scored[0].a;
  const [cx, cy] = proj([lon, lat]);
  shapes[code.toLowerCase()] = [d, area < 6 ? [+cx.toFixed(1), +cy.toFixed(1)] : null];
}
rows.sort((a, b) => a[1].localeCompare(b[1]));
fs.writeFileSync('countries-data.ts', `// Generated from Natural Earth admin-0 countries (public domain), 1:50m.\n// [iso2, English name, Spanish name, continent, lat, lon]\nexport type ContinentKey = 'na' | 'ca' | 'sa' | 'eu' | 'af' | 'as' | 'oc' | 'an';\nexport const COUNTRY_ROWS: [string, string, string, ContinentKey, number, number][] = ${JSON.stringify(rows)};\n`);
fs.writeFileSync('world-map-data.ts', `// Generated from Natural Earth admin-0 countries (public domain), Equal Earth projection.\n// Each country: [svg path, dot position for countries too small to see on the map, or null].\nexport const MAP_W = ${W};\nexport const MAP_H = ${H};\nexport const MAP_SHAPES: Record<string, [string, [number, number] | null]> = ${JSON.stringify(shapes)};\n`);
console.log(rows.length, H, fs.statSync('world-map-data.ts').size, fs.statSync('countries-data.ts').size);
const byc = {}; rows.forEach((r) => (byc[r[3]] = (byc[r[3]] || 0) + 1)); console.log(byc);
