// Generates one MP3 per stop with Azure AI Speech (neural voice) and writes audio/index.json.
// Only stops whose text or voice changed are regenerated.
// Env: AZURE_SPEECH_KEY, AZURE_SPEECH_REGION, optional AZURE_TTS_VOICE.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";

const KEY = process.env.AZURE_SPEECH_KEY, REGION = process.env.AZURE_SPEECH_REGION;
const VOICE = process.env.AZURE_TTS_VOICE || "en-US-AvaMultilingualNeural";
if (!KEY || !REGION) { console.log("::notice::AZURE_SPEECH_KEY / AZURE_SPEECH_REGION not set yet, skipping audio generation."); process.exit(0); }

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ctx = { window: {} }; vm.createContext(ctx);
for (const f of fs.readdirSync(path.join(root, "cities")).filter(f => f.endsWith(".js")))
  vm.runInContext(fs.readFileSync(path.join(root, "cities", f), "utf8"), ctx);
const CITIES = ctx.window.CITIES;

const idxFile = path.join(root, "audio", "index.json");
const old = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, "utf8")) : {};
const out = {};
const slug = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const xml = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const textFor = p => p.au || `${p.n}. ${p.d}`;
let made = 0, kept = 0, chars = 0;

async function synth(text) {
  const ssml = `<speak version="1.0" xml:lang="en-US" xmlns="http://www.w3.org/2001/10/synthesis"><voice name="${VOICE}"><prosody rate="-4%">${xml(text)}</prosody></voice></speak>`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const r = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": KEY, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "a-piedi-tts" },
      body: ssml
    });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    const msg = `${r.status} ${await r.text().catch(() => "")}`;
    if (r.status === 429 || r.status >= 500) { console.warn(`retry ${attempt}: ${msg}`); await new Promise(s => setTimeout(s, 3000 * attempt)); continue; }
    throw new Error(`Azure TTS failed: ${msg}`);
  }
  throw new Error("Azure TTS failed after retries");
}

for (const [id, c] of Object.entries(CITIES)) {
  out[id] = {};
  const dir = path.join(root, "audio", id); fs.mkdirSync(dir, { recursive: true });
  for (const [i, p] of c.stops.entries()) {
    const text = textFor(p), h = crypto.createHash("sha1").update(VOICE + "|" + text).digest("hex").slice(0, 12);
    const rel = `audio/${id}/${String(i + 1).padStart(2, "0")}-${slug(p.n)}.mp3`;
    const prev = old[id] && old[id][p.n];
    if (prev && prev.h === h && fs.existsSync(path.join(root, prev.f))) {
      if (prev.f !== rel) fs.renameSync(path.join(root, prev.f), path.join(root, rel));
      out[id][p.n] = { f: rel, h, s: prev.s }; kept++; continue;
    }
    const buf = await synth(text);
    fs.writeFileSync(path.join(root, rel), buf);
    out[id][p.n] = { f: rel, h, s: Math.round(buf.length / 6000) }; // ≈ seconds at 48 kbit/s
    made++; chars += text.length;
    console.log(`✓ ${rel} (${text.length} chars)`);
  }
  // remove audio files no longer referenced
  const keep = new Set(Object.values(out[id]).map(x => path.basename(x.f)));
  for (const f of fs.readdirSync(dir)) if (!keep.has(f)) fs.unlinkSync(path.join(dir, f));
}
out._voice = VOICE;
fs.writeFileSync(idxFile, JSON.stringify(out, null, 1) + "\n");
console.log(`Done: ${made} generated (${chars} chars), ${kept} unchanged. Voice: ${VOICE}`);
