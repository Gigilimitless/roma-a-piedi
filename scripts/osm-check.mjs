// Looks up every stop (and each city's base/end) in OpenStreetMap via Nominatim and reports
// how far our coordinates are from OSM's. Output: tools/osm-report.json + a table in the job summary.
// Respects the Nominatim usage policy: 1 request per ~1.2 s, identifying User-Agent.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ctx = { window: {} }; vm.createContext(ctx);
for (const f of fs.readdirSync(path.join(root, "cities")).filter(f => f.endsWith(".js")))
  vm.runInContext(fs.readFileSync(path.join(root, "cities", f), "utf8"), ctx);
const CITIES = ctx.window.CITIES;

// Better search terms where our display name is not what OSM calls the place.
const HINT = {
  "Hotel Tempio di Pallade": "Hotel Tempio di Pallade, Roma",
  "Santa Maria Maggiore": "Basilica di Santa Maria Maggiore",
  "Santa Prassede": "Basilica di Santa Prassede",
  "Roman Forum viewpoint": "Foro Romano",
  "Piazza Venezia & Vittoriano": "Altare della Patria",
  "Portico d’Ottavia & the Ghetto": "Portico di Ottavia",
  "Largo di Torre Argentina": "Area Sacra di Largo Argentina",
  "Sant’Ignazio": "Sant'Ignazio di Loyola in Campo Marzio",
  "Piazza di Spagna & Spanish Steps": "Scalinata di Trinità dei Monti",
  "Castel & Ponte Sant’Angelo": "Ponte Sant'Angelo",
  "Gianicolo terrace": "Piazzale Giuseppe Garibaldi",
  "Tempietto del Bramante": "Tempietto di San Pietro in Montorio",
  "Santa Maria in Trastevere": "Basilica di Santa Maria in Trastevere",
  "San Gennaro mural by Jorit": "San Gennaro Jorit",
  "Duomo di Napoli": "Duomo di Napoli",
  "Banksy’s Madonna con la pistola": "Madonna con la pistola",
  "Purgatorio ad Arco": "Santa Maria delle Anime del Purgatorio ad Arco",
  "Corpo di Napoli (Nile statue)": "Statua del Nilo",
  "Piazza San Domenico Maggiore": "Piazza San Domenico Maggiore",
  "Santa Chiara": "Basilica di Santa Chiara",
  "Gesù Nuovo": "Chiesa del Gesù Nuovo",
  "Piazza Dante & Port’Alba": "Port'Alba",
  "Pignasecca market": "Via Pignasecca",
  "Pedamentina di San Martino": "Pedamentina",
  "Largo San Martino belvedere": "Largo San Martino",
  "Castel dell’Ovo & Borgo Marinari": "Castel dell'Ovo",
  "Fontana dell’Immacolatella": "Fontana dell'Immacolatella",
  "Castel Nuovo (Maschio Angioino)": "Maschio Angioino",
  "Mercato di Porta Nolana": "Porta Nolana",
  "Your base": null, "Corso Umberto I": null,
  "Porta Marina entrance": "Pompei Scavi Porta Marina",
  "Piazza Anfiteatro exit": "Piazza Anfiteatro, Pompei",
  "Sanctuary of Apollo": "Tempio di Apollo",
  "Forum": "Foro di Pompei",
  "Mensa Ponderaria": "Mensa Ponderaria",
  "Temple of Jupiter": "Tempio di Giove",
  "Forum Baths": "Terme del Foro",
  "House of the Tragic Poet": "Casa del Poeta Tragico",
  "House of the Faun": "Casa del Fauno",
  "House of the Vettii": "Casa dei Vettii",
  "Lupanar": "Lupanare",
  "Stabian Baths": "Terme Stabiane",
  "Holconius Crossroads": "Quadrivio di Olconio",
  "Temple of Isis": "Tempio di Iside",
  "Triangular Forum": "Foro Triangolare",
  "Large Theatre": "Teatro Grande",
  "Odeion (Small Theatre)": "Teatro Piccolo",
  "Quadriporticus (Gladiators’ Barracks)": "Quadriportico dei Teatri",
  "House of Menander": "Casa del Menandro",
  "House of the Ceii": "Casa dei Ceii",
  "Fullonica of Stephanus": "Fullonica di Stephanus",
  "Thermopolium of Vetutius Placidus": "Thermopolium di Vetutius Placidus",
  "House of Octavius Quartio": "Casa di Octavius Quartio",
  "Large Palaestra": "Palestra Grande",
  "Amphitheatre": "Anfiteatro di Pompei",
  "Garden of the Fugitives": "Orto dei Fuggiaschi",
  "Necropolis of Porta Nocera": "Necropoli di Porta Nocera",
  "Basilica": "Basilica di Pompei",
  "Porta Marina": "Porta Marina, Pompei",
  "House of the Small Fountain": "Casa della Fontana Piccola",
  "Porta Ercolano & Street of Tombs": "Porta Ercolano",
  "Villa of the Mysteries": "Villa dei Misteri",
  "Bakery of Modestus": "Panificio di Modesto",
  "Estate of Julia Felix": "Praedia di Giulia Felice",
  "House of Venus in the Shell": "Casa della Venere in Conchiglia",
  "Porta Magica": "Porta Alchemica",
  "House of the Dioscuri": "Casa dei Dioscuri",
  "House of the Golden Cupids": "Casa degli Amorini Dorati",
  "Villa of Diomedes": "Villa di Diomede",
  "Bakery of Popidius Priscus": "Panificio di Popidius Priscus",
  "House of the Wounded Bear": "Casa dell'Orso ferito",
  "House of Sirico": "Casa di Sirico",
  "House of the Silver Wedding": "Casa delle Nozze d'Argento",
  "Thermopolium of Regio V": "Scavi archeologici Regio V",
  "House of Leda and the Swan": "Casa di Leda e il Cigno",
  "House of Marcus Lucretius": "Casa di Marco Lucrezio",
  "Insula of the Chaste Lovers": "Casa dei Casti Amanti",
  "House of the Lararium of Achilles": "Casa del Larario di Achille",
  "House of Paquius Proculus": "Casa di Paquio Proculo",
  "House of the Ephebe": "Casa dell'Efebo",
  "House of Trebius Valens": "Casa di Trebio Valente",
  "Antiquarium": "Antiquarium, Pompei",
  "Temple of Venus": "Tempio di Venere, Pompei",
  "Building of Eumachia": "Edificio di Eumachia",
  "Temple of Vespasian": "Tempio di Vespasiano",
  "Temple of Fortuna Augusta & Arch": "Tempio della Fortuna Augusta",
  "House of Pansa": "Casa di Pansa",
  "House of Sallust": "Casa di Sallustio",
  "House of the Surgeon": "Casa del Chirurgo",
  "Central Baths": "Terme Centrali",
  "Basilica di San Clemente": "Basilica di San Clemente",
  "Portico d’Ottavia & the Ghetto": "Portico di Ottavia",
  "Fontana dell’Acqua Paola": "Fontana dell'Acqua Paola"
};
const clean = s => s.replace(/’/g, "'").replace(/\s*&.*$/, "").replace(/\s*\(.*\)$/, "");
const metres = (a, b) => { const kx = Math.cos(a.lat * Math.PI / 180) * 111320; return Math.round(Math.hypot((a.lon - b.lon) * kx, (a.lat - b.lat) * 110540)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = "a-piedi-osm-check/1.0 (https://github.com/Gigilimitless/roma-a-piedi)";

async function nominatim(q, box) {
  const u = new URL("https://nominatim.openstreetmap.org/search");
  u.search = new URLSearchParams({ q, format: "jsonv2", limit: "5", viewbox: box.join(","), bounded: "1", "accept-language": "it,en" });
  for (let a = 1; a <= 3; a++) {
    const r = await fetch(u, { headers: { "User-Agent": UA } });
    if (r.ok) return r.json();
    await sleep(3000 * a);
  }
  return [];
}

const report = {}; let md = "| City | Stop | Query | OSM match | Δ m |\n|---|---|---|---|---|\n";
const ONLY = (process.env.CITY || "").split(",").filter(Boolean);
for (const [id, c] of Object.entries(CITIES)) {
  if (ONLY.length && !ONLY.includes(id)) continue;
  const pts = [c.home, c.end, ...c.stops].filter(Boolean);
  const lats = pts.map(p => p.lat), lons = pts.map(p => p.lon), pad = 0.012;
  const box = [Math.min(...lons) - pad, Math.max(...lats) + pad, Math.max(...lons) + pad, Math.min(...lats) - pad];
  report[id] = [];
  for (const p of pts) {
    const q = p.n in HINT ? HINT[p.n] : clean(p.n);
    if (!q) { report[id].push({ n: p.n, skip: true }); continue; }
    let res = await nominatim(q, box); await sleep(1200);
    if (!res.length && q !== clean(p.n)) { res = await nominatim(clean(p.n), box); await sleep(1200); }
    const cands = res.map(r => ({ name: r.name || r.display_name.split(",")[0], type: `${r.category}/${r.type}`, lat: +(+r.lat).toFixed(5), lon: +(+r.lon).toFixed(5), d: metres(p, { lat: +r.lat, lon: +r.lon }) }));
    report[id].push({ n: p.n, q, lat: p.lat, lon: p.lon, cands });
    const b = cands[0];
    md += `| ${id} | ${p.n} | ${q} | ${b ? `${b.name} (${b.type})` : "—"} | ${b ? b.d : "—"} |\n`;
    console.log(`${id} · ${p.n} → ${b ? `${b.name} ${b.d} m` : "no match"}`);
  }
}
fs.mkdirSync(path.join(root, "tools"), { recursive: true });
fs.writeFileSync(path.join(root, "tools", "osm-report.json"), JSON.stringify(report, null, 1) + "\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, "## OSM position check\n\n" + md);
