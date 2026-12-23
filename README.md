# GeoMSRIT — 3D Indoor Campus Navigation Platform

**GeoMSRIT** is a student-built, serverless 3D interactive indoor campus map, room-to-room wayfinder, and free-roam exploration web application designed for the **Apex Block (Floors 3 & 4)** at **M.S. Ramaiah Institute of Technology (MSRIT), Bengaluru**.

Built for the **Innovation and Design Thinking Lab**, GeoMSRIT combines custom architectural 3D modeling in Blender, real-time WebGL rendering in Three.js, and client-side Dijkstra shortest-path routing to help students and visitors visualize indoor routes before walking them in person.

🌐 **Live Demo (GitHub Pages):** [https://saivareesh.github.io/geomsrit/](https://saivareesh.github.io/geomsrit/)

   **Official Website:**  https://geomsrit.saivareesh1.workers.dev/

---

## Key Features

* **Two Interactive Modes:**
  * **Free Roam Walk:** Explore Floors 3 and 4 freely, climb stairwells between levels, jump, and inspect rooms in 1st-Person or 3rd-Person view.
  * **Guided Route (Wayfinder):** Select any starting room and destination room to compute the shortest indoor path with animated glowing path orbs, a pulsing destination beacon, and a live turn-by-turn navigation card.
* **6 Rigged Animated 3D Characters:** Lazy-loaded `.glb` avatars with idle, walk, sprint, and jump animations:
  * **GeoRobo (Robot)**
  * **Monkey D. Luffy**
  * **Iron Man**
  * **Thor**
  * **Shadow (Cid Kagenou)**
  * **Roronoa Zoro (The Lost Man)** *(Fun-only Easter egg — intentionally wanders to wrong rooms or stops at walls; not for real navigation)*
* **Custom Architectural Visuals:**
  * Procedural GLSL shaders for corridor floor tiles, plastered walls, skirting boards, and stair treads.
  * Mist-faded 7-floor atrium context (Floors 1, 2, 5, 6, and 7 are locked as "Coming Soon" placeholders) and a courtyard garden.
  * Toggleable **Door Signs**, **Ghost Walls** (X-ray view), and **Floor 3 / Floor 4** isolation filters.
* **Dark Glass UI & Lite Mode:**
  * Sleek frosted-glass control drawer (click/tap outside to close on both PC and mobile), floating floor/mode HUD, and fullscreen toggle.
  * **Lite Mode:** Preserves all visual details while capping pixel ratio, disabling PC shadow maps, simplifying raycast checks, and freeing inactive character RAM on low-end devices.
* **Cross-Platform Support:** Full PC keyboard/mouse controls, unified portrait & landscape mobile touch controls, and a companion offline Android APK wrapper.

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
   * `final.glb`: Blender-modeled Apex Block (Floors 3 & 4) compressed with Draco/Meshopt + WebP textures.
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
├── index.html                          # App entry point, HUD markup, and import maps
├── main.js                             # Three.js WebGL engine, shaders, physics, UI & controls
├── graph.js                            # 83-node indoor coordinate graph & Dijkstra pathfinder
├── final.glb                           # Compressed 3D model of Apex Block (Floors 3 & 4)
├── characters/                         # Rigged & compressed 3D character models (.glb)
│   ├── robot_final.compressed.glb
│   ├── luffy_final.compressed.glb
│   ├── iron_final.compressed.glb
│   ├── Thor_final.compressed.glb
│   ├── zoro_final.compressed.glb
│   └── Shadow_final_rigged.compressed.glb
└── README.md                           # Project documentation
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

## Running Locally

Because GeoMSRIT uses ES modules and loads `.glb` assets via `fetch`, it must be served over a local HTTP server (opening `index.html` directly via `file://` will be blocked by browser CORS policies).

1. Clone the repository:
   ```bash
   git clone https://github.com/saivareesh/geomsrit.git
   cd geomsrit
   ```
2. Start a local static server:
   ```bash
   python -m http.server 8000
   ```
3. Open `http://localhost:8000` in any WebGL-enabled browser.

---

## Developers

Designed, modeled, and developed by first-year engineering students at **M.S. Ramaiah Institute of Technology (MSRIT)** for the Innovation and Design Thinking Lab:

* **Ahmed**
* **Abdulla**
* **Sai Vareesh**
* **Kaushik**
* **Rahul**

---

## Disclaimers & Notices

* **Prototype & Character Disclaimer:** All playable 3D characters, avatars, and guide personas included in GeoMSRIT are used strictly for academic project development, technical demonstration, and non-commercial prototype testing.
* **Copyright & IP Notice:** All third-party character names, likenesses, and references remain the sole property of their respective copyright holders (including Eiichiro Oda / Shueisha / Toei Animation, Marvel Entertainment / The Walt Disney Company, and Daisuke Aizawa / Kadokawa). GeoMSRIT is an independent educational student project with no official affiliation.
* **Navigation Accuracy & Safety Notice:** This 3D map is an academic prototype covering Floors 3 and 4 of the Apex Block. Room assignments and corridor access may change; always follow official physical campus signage and emergency exit instructions in person.

---

© 2026 GeoMSRIT Team

Website Link: https://geomsrit.saivareesh1.workers.dev/
