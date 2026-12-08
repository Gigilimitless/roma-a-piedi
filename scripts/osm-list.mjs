// Lists every named OSM feature inside a bounding box (default: the Pompeii excavations)
// with its key tags, so we can spot worthwhile stops we do not have yet.
// Output: tools/osm-features-<name>.json
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const NAME = process.env.AREA || "pompeii";
const BBOX = (process.env.BBOX || "40.7455,14.4760,40.7550,14.4995").split(",").map(Number); // S,W,N,E
const q = `[out:json][timeout:90];
(
  nwr["name"]["historic"](${BBOX});
  nwr["name"]["tourism"](${BBOX});
  nwr["name"]["amenity"~"place_of_worship|theatre|fountain|toilets|drinking_water|cafe|restaurant"](${BBOX});
  nwr["name"]["building"](${BBOX});
  nwr["name"]["leisure"](${BBOX});
  nwr["name"]["landuse"](${BBOX});
  nwr["ref"]["historic"](${BBOX});
);
out center tags;`;

const endpoints = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
let data;
for (let round = 0; round < 4 && !data; round++) for (const ep of endpoints) {
  if (data) break;
  if (round) await new Promise(r => setTimeout(r, 8000 * round));
  try {
    const r = await fetch(ep, { method: "POST", body: new URLSearchParams({ data: q }), headers: { "User-Agent": "a-piedi-osm-list/1.0 (https://github.com/Gigilimitless/roma-a-piedi)" } });
    const txt = await r.text();
    if (r.ok && txt.trim().startsWith("{")) { data = JSON.parse(txt); break; }
    console.warn(ep, r.status);
  } catch (e) { console.warn(ep, e.message); }
}
if (!data) { console.error("Overpass unavailable"); process.exit(1); }

const keep = ["name", "name:en", "name:it", "ref", "historic", "tourism", "amenity", "building", "leisure", "landuse", "archaeological_site", "site_type", "wikidata", "wikipedia", "opening_hours", "access", "description", "heritage"];
const items = data.elements.map(e => {
  const t = e.tags || {}, c = e.center || { lat: e.lat, lon: e.lon };
  const o = { type: e.type, id: e.id, lat: +c.lat.toFixed(5), lon: +c.lon.toFixed(5) };
  for (const k of keep) if (t[k]) o[k] = t[k];
  return o;
}).filter(o => o.name || o.ref);
items.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
fs.mkdirSync(path.join(root, "tools"), { recursive: true });
fs.writeFileSync(path.join(root, "tools", `osm-features-${NAME}.json`), JSON.stringify(items, null, 1) + "\n");
console.log(`${items.length} named features written`);
