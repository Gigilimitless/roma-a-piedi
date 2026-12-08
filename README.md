# A Piedi — city walks with audio guides

**Live app:** https://gigilimitless.github.io/roma-a-piedi/ · direct links: [#rome](https://gigilimitless.github.io/roma-a-piedi/#rome) · [#naples](https://gigilimitless.github.io/roma-a-piedi/#naples) · [#pompeii](https://gigilimitless.github.io/roma-a-piedi/#pompeii)

A small installable web app (PWA) with on-foot walking routes per city: one loop door to door, numbered stops colour-coded by priority (red must see → orange → yellow → green optional) on an OpenStreetMap map, a list view, "seen" ticks, and a spoken audio guide per stop. Guide mode follows your GPS and starts the story when you reach a stop.

| City | Route | Stops | Audio |
|---|---|---|---|
| Roma | Loop from Hotel Tempio di Pallade, ≈22 km | 36 | short descriptions, ≈4 min |
| Napoli | Loop from Corso Umberto I, ≈13 km | 26 | short descriptions, ≈3.5 min |
| Pompei | Porta Marina → Amphitheatre exit incl. Villa of the Mysteries, ≈8 km | 54 | full guide scripts, ≈45 min |

## Solution architecture

```mermaid
%%{init: {"theme":"base","themeVariables":{"primaryColor":"#F1EFE8","primaryBorderColor":"#888780","primaryTextColor":"#2C2C2A","lineColor":"#5F5E5A","clusterBkg":"#FAFAF8","clusterBorder":"#B4B2A9","fontFamily":"system-ui, sans-serif"}}}%%
flowchart TB
  phone["Your phone<br/>PWA · GPS · audio"]
  cdn["CDNs<br/>Leaflet · Google Fonts"]
  osm["OpenStreetMap<br/>map tiles"]

  subgraph gh["GitHub · public repo"]
    pages["GitHub Pages<br/>static site + CDN"]
    repo["Repo main<br/>code · cities · MP3s"]
    actions["GitHub Actions<br/>tts.yml"]
  end

  subgraph az["Azure · rg-apiedi · West Europe"]
    speech["Azure AI Speech F0<br/>neural voice Ava"]
  end

  mac["Your Mac<br/>one-time az + gh setup"]

  phone -->|HTTPS| pages
  phone --> cdn
  phone --> osm
  repo -->|deploy| pages
  actions -->|commit MP3s| repo
  actions <-->|SSML → MP3| speech
  mac -.->|create resource| speech
  mac -.->|repo secrets| actions

  classDef azure fill:#E6F1FB,stroke:#185FA5,color:#0C447C;
  classDef user fill:#E1F5EE,stroke:#0F6E56,color:#085041;
  classDef ext fill:#FFFFFF,stroke:#B4B2A9,color:#444441,stroke-dasharray:4 3;
  class speech azure;
  class phone user;
  class cdn,osm,mac ext;
  style az fill:#F4F9FE,stroke:#378ADD
```

Visitors only ever hit static hosts (GitHub Pages, CDNs, OpenStreetMap). Azure is used at build time only, so there is no backend to run, secure or pay for.

## Technical design

```mermaid
%%{init: {"theme":"base","themeVariables":{"primaryColor":"#F1EFE8","primaryBorderColor":"#888780","primaryTextColor":"#2C2C2A","lineColor":"#5F5E5A","clusterBkg":"#FAFAF8","clusterBorder":"#B4B2A9","fontFamily":"system-ui, sans-serif"}}}%%
flowchart LR
  subgraph app["App on the phone · index.html + sw.js"]
    direction LR
    data["City data<br/>cities/*.js"] --> ui["Map + list UI<br/>Leaflet + OSM"] --> player["Audio player<br/>MP3, else phone voice"]
    guide["Guide mode<br/>GPS · 30–60 m trigger"] --> player
    state["Local state<br/>seen · city · speed"]
    sw["Service worker<br/>app cache · apiedi-audio · 206 ranges"]
  end

  subgraph build["Audio build pipeline · on push to cities/**"]
    direction LR
    edit["Content edit<br/>cities/*.js"] --> gha["GitHub Action<br/>scripts/tts.mjs · changed stops only"] --> tts["Azure Speech<br/>SSML → MP3"] --> files["audio/&lt;city&gt;/*.mp3<br/>+ audio/index.json"]
  end

  files -->|fetched / downloaded| player
  sw -.->|serves offline| player

  classDef azure fill:#E6F1FB,stroke:#185FA5,color:#0C447C;
  class tts azure;
  style app fill:#F2FAF7,stroke:#1D9E75
  style build fill:#F4F9FE,stroke:#378ADD,stroke-dasharray:4 3
```

### How the pieces work

- **City data** (`cities/rome.js`, `naples.js`, `pompeii.js`): one object per city with a home/start point, optional end point, five colour-coded stretches (`zones`) and the ordered `stops`. Each stop has coordinates, a description, a "free / good to know" line and, optionally, a full audio script (`au`).
- **App shell** (`index.html`): one self-contained page. Hamburger menu to switch cities (`#rome`, `#naples`, `#pompeii`), map and list views, filters, previous/next, "seen" ticks per city in `localStorage`.
- **Audio player:** plays `audio/<city>/NN-stop.mp3` when `audio/index.json` lists it, with lock-screen controls via the Media Session API. Falls back to the phone's speech synthesis (sentence by sentence) when no MP3 exists.
- **Guide mode:** `navigator.geolocation.watchPosition` plus a screen wake lock. When you are within 30–60 m (depending on GPS accuracy) of a stop you have not seen, its audio starts; a finished story marks the stop as seen.
- **Offline:** `sw.js` caches the app shell (network first, so updates arrive) and keeps MP3s from the in-app "Download audio for offline" button in a separate `apiedi-audio` cache, answering Safari's byte-range requests with 206 responses. Map tiles are not cached (OpenStreetMap tile policy).
- **Positions:** checked against OpenStreetMap with `scripts/osm-check.mjs` (GitHub Action "OSM position check", report in `tools/osm-report.json`).
- **Installable:** `manifest.webmanifest` + icons; opens full screen on Android, standalone on iOS.

## Audio generation

`scripts/tts.mjs` loads every city file, builds the text per stop (`au` or name + description), and calls the Azure AI Speech REST API with SSML. It hashes voice + text, so only new or changed stops are regenerated, and removes MP3s that are no longer used. `.github/workflows/tts.yml` runs it on every push that touches `cities/**` (or manually), commits the audio and triggers a Pages rebuild.

**One-time setup** (already done): `scripts/azure-setup.sh`, run on a Mac with `az` and `gh` logged in, registers `Microsoft.CognitiveServices`, creates `rg-apiedi` with a free F0 Speech resource in West Europe, and stores `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` as repo secrets. The key goes straight from `az` to `gh` and is never printed.

**Change the voice:** set the repo variable `AZURE_TTS_VOICE` (for example `en-GB-SoniaNeural`) and run the workflow manually.

## Add a city

1. Copy a file in `cities/`, change `id`, `home`, `zones` and `stops` (add `au` scripts for a full guide).
2. Add a `<script src="cities/<id>.js">` tag and the id to `ORDER` in `index.html`, and the file to the shell list in `sw.js`.
3. Push. The workflow generates the audio; Pages publishes it.

## Repository layout

```
index.html              app (UI, map, audio player, guide mode)
sw.js                   service worker (offline, audio cache)
manifest.webmanifest    PWA manifest
icons/                  app icons
cities/*.js             route and stop data per city
audio/                  generated MP3s + index.json (by the workflow)
scripts/tts.mjs         Azure TTS generator
scripts/azure-setup.sh  one-time Azure + GitHub secrets setup
.github/workflows/      tts.yml
```

## Costs and limits

All on free tiers for personal use: GitHub Pages (1 GB site, 100 GB/month soft bandwidth), GitHub Actions (free on public repos), Azure AI Speech F0 (0.5M characters/month; this repo uses ≈22k). Map tiles come from OpenStreetMap's community servers: fine for a few friends, switch to a paid tile provider if usage grows. GitHub Pages is not meant for commercial use.

Map data © OpenStreetMap contributors.
