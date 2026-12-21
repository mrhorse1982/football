// Builds assets/map/shapes.json, the coastline and country outlines behind the
// grounds map. Only needs running again to change the map views.
//   npm i world-atlas topojson-client   (in any folder, then run with NODE_PATH set to its node_modules)
//   node scripts/build_map_shapes.mjs
// Outlines: Natural Earth via the world-atlas package (public domain).
import { createRequire } from "module";
import { writeFileSync } from "fs";
const require = createRequire(import.meta.url);
const { feature } = require("topojson-client");
const W = 1000;
// Each view: lon/lat box and the world-atlas detail level to draw it from.
const VIEWS = {
  uk: { name: "UK & Ireland", lon: [-10.7, 2.0], lat: [49.85, 56.4], src: "countries-10m.json", step: 0.6 },
  europe: { name: "Europe", lon: [-11, 36], lat: [34, 61.5], src: "countries-50m.json", step: 0.8 },
};
const merc = (lat) => (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const out = {};
for (const [key, v] of Object.entries(VIEWS)) {
  const topo = require("world-atlas/" + v.src);
  const geo = feature(topo, topo.objects.countries);
  const y0 = merc(v.lat[1]),
    y1 = merc(v.lat[0]),
    k = W / (v.lon[1] - v.lon[0]),
    H = Math.round((y1 - y0) * -k * -1),
    px = (lon) => (lon - v.lon[0]) * k,
    py = (lat) => (y0 - merc(lat)) * k;
  const pad = 3;
  const shapes = [];
  for (const f of geo.features) {
    const polys = f.geometry ? (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) : [];
    let d = "";
    for (const poly of polys)
      for (const ring of poly) {
        if (!ring.some(([lo, la]) => lo > v.lon[0] - pad && lo < v.lon[1] + pad && la > v.lat[0] - pad && la < v.lat[1] + pad)) continue;
        let pts = [],
          last;
        for (const [lo, la] of ring) {
          const p = [Math.round(px(lo) / v.step) * v.step, Math.round(py(la) / v.step) * v.step].map((n) => +n.toFixed(1));
          if (!last || p[0] !== last[0] || p[1] !== last[1]) pts.push(p), (last = p);
        }
        if (pts.length > 3) d += "M" + pts.map((p) => p.join(",")).join("L") + "Z";
      }
    if (d) shapes.push({ n: f.properties.name, d });
  }
  out[key] = { name: v.name, lon: v.lon, lat: v.lat, w: W, h: Math.round(-(y1 - y0) * k * -1) || H, shapes };
  out[key].h = Math.round((y0 - y1) * k);
}
writeFileSync(new URL("../assets/map/shapes.json", import.meta.url), JSON.stringify(out));
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.shapes.length} countries, ${v.w}x${v.h}`).join("\n"));
