<h1 align="center">GeoMSRIT — 3D Indoor Campus Navigation Platform</h1>

<p align="center">
  A student-built, 100% serverless 3D interactive indoor campus map, room-to-room wayfinder, and free-roam explorer for the <b>Apex Block </b> at <b>M.S. Ramaiah Institute of Technology (MSRIT), Bengaluru</b>.
</p>

<p align="center">
  <a href="https://geomsrit.saivareesh1.workers.dev/"><img src="https://img.shields.io/badge/LIVE%20WEB-Cloudflare%20Workers-F38020?style=for-the-badge" alt="Live Web App"></a>
  <a href="https://saivareesh.github.io/geomsrit/"><img src="https://img.shields.io/badge/MIRROR-GitHub%20Pages-222222?style=for-the-badge" alt="GitHub Pages Mirror"></a>
  <a href="https://github.com/saivareesh/geomsrit/releases/tag/v3.0"><img src="https://img.shields.io/badge/ANDROID-v3.0%20Release-3DDC84?style=for-the-badge" alt="Android v3.0 Release"></a></a>
</p>

<p align="center">
  <a href="https://github.com/saivareesh/geomsrit/releases/tag/v3.0"><img src="https://img.shields.io/badge/Release-v3.0-blue?style=flat-square" alt="Release v3.0"></a>
  <a href="#system-architecture"><img src="https://img.shields.io/badge/Engine-Three.js%20v0.169.0-black?style=flat-square" alt="Three.js"></a>
  <a href="#controls"><img src="https://img.shields.io/badge/Platform-PC%20%7C%20Mobile%20%7C%20Android-informational?style=flat-square" alt="Platforms"></a>
</p>

<div align="center">

| **83 Nodes** | **6 Avatars** | **Floors 3 & 4** | **0 Backend** |
| :---: | :---: | :---: | :---: |
| Indoor coordinate graph with Dijkstra routing | Rigged, compressed `.glb` characters | Apex Block modeled in Blender | 100% client-side WebGL architecture |

</div>

> [!WARNING]
> **Navigation Accuracy & Safety Notice:** This 3D map is an academic prototype covering Floors 3 and 4 of the Apex Block. Room assignments and corridor access may change; always follow official physical campus signage and emergency exit instructions in person. Also note that `final.glb` and character models load over the network on first visit—use Wi-Fi or **Lite Mode** on metered connections.

> [!IMPORTANT]
> **Official Sources & Prototype Disclaimer:** Use only the [Cloudflare Workers deployment](https://geomsrit.saivareesh1.workers.dev/), the [GitHub Pages mirror](https://saivareesh.github.io/geomsrit/), or this repository's **Releases** tab for Android APK builds. All playable 3D characters, avatars, and guide personas included in GeoMSRIT are used strictly for academic project development, technical demonstration, and non-commercial prototype testing.

---

## Key Features

| Interactive Modes | 6 Rigged 3D Characters | Custom Visuals & Performance |
| :--- | :--- | :--- |
| **Free Roam Walk:** Explore Floors 3 and 4 freely, climb stairwells, jump, and inspect rooms in 1st-Person or 3rd-Person view.<br><br>**Guided Route (Wayfinder):** Select start and destination rooms for shortest-path routing with animated glowing path orbs, a destination beacon, and live turn-by-turn cards. | Lazy-loaded `.glb` avatars with idle, walk, sprint, and jump animations:<br>• **GeoRobo** (Robot)<br>• **Monkey D. Luffy**<br>• **Iron Man**<br>• **Thor**<br>• **Shadow** (Cid Kagenou)<br>• **Roronoa Zoro** *(Fun-only Easter egg — intentionally wanders to wrong rooms or stops at walls; not for real navigation)* | **GLSL Shaders:** Procedural corridor tiles, plastered walls, skirting boards, and stair treads.<br><br>**Atrium & Toggles:** Mist-faded 7-floor atrium context (Floors 1, 2, 5, 6, and 7 locked as "Coming Soon"), courtyard garden, Door Signs, Ghost Walls (X-ray view), and floor isolation.<br><br>**Dark Glass UI & Lite Mode:** Click/tap-outside frosted-glass drawer, fullscreen toggle, and Lite Mode that caps pixel ratio, disables PC shadows, simplifies raycasts, and frees inactive character RAM. |

---

## System Architecture

GeoMSRIT uses a **100% serverless, client-side architecture** with no backend API server or external database:

1. **Presentation & UI Layer (Client-Side)**
   * Vanilla HTML5, CSS3, and ES6 JavaScript (`index.html`, `main.js`) with Apple Liquid Glass styling.
   * Responsive PC (WASD + Mouse Pointer Lock) and Mobile Touch Joystick interfaces, plus an offline Android APK wrapper.
2. **3D Rendering & Interaction Engine (Three.js / WebGL)**
   * Browser-side WebGL pipeline in `main.js` using `GLTFLoader`, `DRACOLoader`, `MeshoptDecoder`, and `AnimationMixer`.
   * Custom GLSL wall, tile, and mist-atrium shaders, plus AABB-filtered raycast collision detection and smooth stair climbing.
3. **Navigation & Spatial Logic Layer (Client-Side JS)**
   * **Pathfinding Engine (`graph.js`):** Dijkstra's shortest-path algorithm operating across 83 indoor graph nodes (`AB` rooms, `H` hallway junctions, and `HS` stairwell nodes).
   * **Character & Visual Managers:** On-demand character GLB loading, camera collision avoidance, floor visibility filters, and locked-floor barriers.
4. **Static 3D Assets & Data Layer**
   * `final.glb`: Blender-modeled Apex Block compressed with Draco/Meshopt + WebP textures.
   * `characters/`: 6 compressed, rigged character `.glb` files.
   * External Static CDN (`unpkg.com`) for Three.js `v0.169.0` ES Modules and Draco/Meshopt WASM decoders.

---

## Deployment & Infrastructure

* **Development:** 3D modeling & GLB export in Blender, code editing in VS Code, and local testing via a static HTTP server.
* **Source & CI/CD:** Pushing to the `main` branch (`git push origin main`) triggers automated static deployments to **GitHub Pages** and **Cloudflare Workers & Pages**.
* **Client Delivery:** Browsers fetch static HTML/JS/GLB assets over HTTPS directly from the edge/static host, while Three.js modules and WASM decoders load from CDN.

---

## Project Structure

```text
geomsrit/
├── index.html                            # App entry point, HUD markup, and import maps
├── main.js                               # Three.js WebGL engine, shaders, physics, UI & controls
├── graph.js                              # 83-node indoor coordinate graph & Dijkstra pathfinder
├── final.glb                             # Compressed 3D model of Apex Block (Floors 3 & 4)
├── characters/                           # Rigged & compressed 3D character models (.glb)
│   ├── robot_final.compressed.glb
│   ├── luffy_final.compressed.glb
│   ├── iron_final.compressed.glb
│   ├── Thor_final.compressed.glb
│   ├── zoro_final.compressed.glb
│   └── Shadow_final_rigged.compressed.glb
├── docs/                                 # Presentation, poster & README banner assets
└── README.md                             # Project documentation
```
---

## Controls

### PC (Desktop)

| Input | Action |
| :--- | :--- |
| `W` `A` `S` `D` / Arrow Keys | Move character (Free Roam) |
| `Shift` | Sprint |
| `Space` | Jump |
| Mouse (Click canvas) / `Q` `E` | Look around / Rotate camera |
| `V` | Switch 1st-Person / 3rd-Person camera |
| `F` | Toggle Fullscreen |

### Mobile (Touch)

* **Left Virtual Joystick:** Move character
* **Right Screen Drag:** Look around / Orbit camera
* **Action Buttons:** `Jump`, `Sprint`, and `View` (1P/3P toggle)

---

---

## Disclaimers & Notices

* **Prototype & Character Disclaimer:** All playable 3D characters, avatars, and guide personas included in GeoMSRIT are used strictly for academic project development, technical demonstration, and non-commercial prototype testing.
* **Copyright & IP Notice:** All third-party character names, likenesses, and references remain the sole property of their respective copyright holders (including Eiichiro Oda / Shueisha / Toei Animation, Marvel Entertainment / The Walt Disney Company, and Daisuke Aizawa / Kadokawa). GeoMSRIT is an independent educational student project with no official affiliation.
* **Navigation Accuracy & Safety Notice:** This 3D map is an academic prototype covering Floors 3 and 4 of the Apex Block. Room assignments and corridor access may change; always follow official physical campus signage and emergency exit instructions in person.

---

© 2026 GeoMSRIT Team

Website Link: https://geomsrit.saivareesh1.workers.dev/
