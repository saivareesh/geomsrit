import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { NODE_COORDS, MANUAL_CONNECTIONS, buildAdjacency, findShortestPath } from './graph.js';

const MODEL_FILE = './final.glb';
const CHARACTER_SCALE_MULT = 1.8;
const CHARACTER_GLB_CONFIG = {
  robot:   { file: './characters/robot_final.compressed.glb', height: +(2.55 * CHARACTER_SCALE_MULT).toFixed(2), eyeHeight: +(2.40 * CHARACTER_SCALE_MULT).toFixed(2), rotY: 0 },
  ironman: { file: './characters/iron_final.compressed.glb', height: +(2.65 * CHARACTER_SCALE_MULT).toFixed(2), eyeHeight: +(2.55 * CHARACTER_SCALE_MULT).toFixed(2), rotY: 0 },
  luffy:   { file: './characters/luffy_final.compressed.glb', height: +(2.35 * CHARACTER_SCALE_MULT).toFixed(2), eyeHeight: +(2.20 * CHARACTER_SCALE_MULT).toFixed(2), rotY: 0 },
  shadow:  { file: './characters/Shadow_final_rigged.compressed.glb', height: +(2.65 * CHARACTER_SCALE_MULT).toFixed(2), eyeHeight: +(2.55 * CHARACTER_SCALE_MULT).toFixed(2), rotY: 0 },
  thor:    { file: './characters/Thor_final.compressed.glb', height: +(2.75 * CHARACTER_SCALE_MULT).toFixed(2), eyeHeight: +(2.62 * CHARACTER_SCALE_MULT).toFixed(2), rotY: 0 },
  zoro:    { file: './characters/zoro_final.compressed.glb', height: +(2.65 * CHARACTER_SCALE_MULT).toFixed(2), eyeHeight: +(2.55 * CHARACTER_SCALE_MULT).toFixed(2), rotY: 0 }
};
const FLOOR_HEIGHT = 18.6;
const MIST_HEX = 0xdbe4ee;
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
let liteMode = false;

const ROOM_TITLES = {
  AB609: 'Physics Staff Room',
  AB606: 'Physics Lab-1',
  AB605: 'Physics Lab-2',
  AB610: 'Male Washroom',
  AB515: 'Male Washroom',
  AB511: "Women's Washroom",
  AB608: "Women's Washroom"
};

function getFloorLabelFromCode(code) {
  return code.startsWith('AB6') ? 'Floor 4' : 'Floor 3';
}

function getRoomDisplayName(code) {
  const floor = getFloorLabelFromCode(code);
  const custom = ROOM_TITLES[code];
  return custom ? `${code} — ${custom} (${floor})` : `${code} (${floor})`;
}

function getShortRoomName(code) {
  const custom = ROOM_TITLES[code];
  return custom ? `${code} (${custom})` : code;
}

const container = document.getElementById('canvas-container');
const crosshairEl = document.getElementById('crosshair');
const drawerWrap = document.getElementById('drawer-wrap');
const drawerToggleBtn = document.getElementById('drawer-toggle-btn');

const mobileControlsEl = document.getElementById('mobile-controls');
const joyZone = document.getElementById('joy-zone');
const joyKnob = document.getElementById('joy-knob');
const mobSprintBtn = document.getElementById('mob-sprint');
const mobViewBtn = document.getElementById('mob-view');

const charRobotBtn = document.getElementById('char-robot');
const charLuffyBtn = document.getElementById('char-luffy');
const guideNameEl = document.getElementById('guide-name');

const CHARACTER_OPTIONS = [
  { key: 'robot', label: 'GeoRobo (Robot)', title: 'GeoRobo • Campus Guide' },
  { key: 'luffy', label: 'Monkey D. Luffy', title: 'Luffy • Campus Guide' },
  { key: 'ironman', label: 'Iron Man', title: 'Iron Man • Campus Guide' },
  { key: 'thor', label: 'Thor', title: 'Thor • Campus Guide' },
  { key: 'zoro', label: 'Roronoa Zoro (The Lost Man)', title: 'Zoro (The Lost Man)' },
  { key: 'shadow', label: 'Shadow (Cid Kagenou)', title: 'Shadow • Eminence Guide' }
];

// Single-option scrollable character selector matching the room dropdown style
function setupCharacterSelector() {
  const anchor = charRobotBtn || charLuffyBtn;
  if (!anchor || !anchor.parentElement) return null;

  const host = anchor.parentElement;
  if (charRobotBtn && charRobotBtn.parentElement === host) charRobotBtn.remove();
  if (charLuffyBtn && charLuffyBtn.parentElement === host) charLuffyBtn.remove();

  const selectEl = document.createElement('select');
  selectEl.id = 'char-select';
  selectEl.className = 'room-select';
  selectEl.style.cssText = `
    width: 100%;
    padding: 8px 10px;
    border-radius: 10px;
    border: 1px solid rgba(148, 163, 184, 0.35);
    background: rgba(15, 23, 42, 0.88);
    color: #f8fafc;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    outline: none;
  `;

  for (const opt of CHARACTER_OPTIONS) {
    selectEl.add(new Option(opt.label, opt.key));
  }

  host.appendChild(selectEl);
  return selectEl;
}

const charSelectEl = setupCharacterSelector();

// Ensure Jump button is available on mobile touch controls (even if omitted from index.html)
let mobJumpBtn = document.getElementById('mob-jump');
function ensureMobileJumpButton() {
  if (mobJumpBtn) return mobJumpBtn;
  const actionsWrap = mobileControlsEl?.querySelector('.mobile-actions');
  if (!actionsWrap) return null;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'mob-jump';
  btn.className = 'mob-btn';
  btn.textContent = 'Jump';
  actionsWrap.insertBefore(btn, actionsWrap.firstChild);
  mobJumpBtn = btn;
  return btn;
}
ensureMobileJumpButton();

// Add Zoro fun-only warning note right under the character dropdown
const zoroNoteEl = document.createElement('div');
zoroNoteEl.id = 'zoro-warning-note';
zoroNoteEl.style.cssText = `
  display: none;
  margin: 6px 0 10px;
  padding: 9px 11px;
  border-radius: 14px;
  background: linear-gradient(145deg, rgba(251, 191, 36, 0.22), rgba(245, 158, 11, 0.08));
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(253, 224, 71, 0.42);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35);
  color: #fef3c7;
  font-size: 12px;
  line-height: 1.45;
`;
zoroNoteEl.innerHTML = '<strong>Fun Only:</strong> Roronoa Zoro (The Lost Man) has a terrible sense of direction and <strong>cannot be used for real navigation</strong>—he intentionally picks wrong rooms or stops at walls.';
if (charSelectEl && charSelectEl.parentElement) {
  charSelectEl.parentElement.insertAdjacentElement('afterend', zoroNoteEl);
}

const startSelect = document.getElementById('start-node');
const endSelect = document.getElementById('end-node');
const findBtn = document.getElementById('navigate-btn');
const swapBtn = document.getElementById('swap-btn');
const pauseBtn = document.getElementById('pause-btn');
const replayBtn = document.getElementById('replay-btn');
const ghostBtn = document.getElementById('ghost-btn');
const signsBtn = document.getElementById('signs-btn');
const outputEl = document.getElementById('output');
const speechEl = document.getElementById('guide-speech');
const progressEl = document.getElementById('progress-label');

const modeNavBtn = document.getElementById('mode-nav');
const modeRoamBtn = document.getElementById('mode-roam');
const navControlsEl = document.getElementById('nav-controls');
const roamControlsEl = document.getElementById('roam-controls');
const modeBadgeEl = document.getElementById('mode-badge');
const camLabelEl = document.getElementById('cam-label');
const camPresetsEl = document.getElementById('cam-presets');

const navCamFreeBtn = document.getElementById('nav-cam-free');
const navCam3pBtn = document.getElementById('nav-cam-3p');
const navCam1pBtn = document.getElementById('nav-cam-1p');
const roamCam3pBtn = document.getElementById('roam-cam-3p');
const roamCam1pBtn = document.getElementById('roam-cam-1p');

// Inject Apple Liquid Glass UI, Fullscreen Toggle (Mobile & Desktop), Live Nav Card, About Developers & Collapsible Disclaimers
function injectEnhancedStylesAndFooter() {
  if (!document.getElementById('geomsrit-enhanced-styles')) {
    const style = document.createElement('style');
    style.id = 'geomsrit-enhanced-styles';
    style.textContent = `
      :root {
        --lg-surface: rgba(8, 13, 25, 0.80);
        --lg-surface-strong: rgba(6, 10, 20, 0.90);
        --lg-sheen: linear-gradient(145deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.03) 44%, rgba(56, 189, 248, 0.07) 100%);
        --lg-border: rgba(255, 255, 255, 0.22);
        --lg-border-soft: rgba(255, 255, 255, 0.14);
        --lg-specular: inset 0 1px 1px rgba(255, 255, 255, 0.32), inset 0 -1px 1px rgba(255, 255, 255, 0.06);
        --lg-shadow: 0 22px 48px rgba(4, 8, 18, 0.52);
        --lg-accent-grad: linear-gradient(180deg, rgba(64, 169, 255, 0.92) 0%, rgba(10, 132, 255, 0.95) 100%);
        --lg-accent-glow: 0 6px 20px rgba(10, 132, 255, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.55);
      }

      /* Apple Liquid Glass Drawer & Panel (pointer-events pass through empty space below arrow to close menu) */
      .drawer-wrap {
        z-index: 30 !important;
        pointer-events: none;
      }
      .panel, .collapse-btn {
        pointer-events: auto;
      }
      .panel {
        background: var(--lg-sheen), var(--lg-surface) !important;
        backdrop-filter: blur(28px) saturate(195%) !important;
        -webkit-backdrop-filter: blur(28px) saturate(195%) !important;
        border: 1px solid var(--lg-border) !important;
        border-radius: 24px !important;
        box-shadow: var(--lg-specular), var(--lg-shadow) !important;
        scrollbar-width: thin;
        scrollbar-color: rgba(255, 255, 255, 0.28) transparent;
      }
      .panel::-webkit-scrollbar { width: 5px; }
      .panel::-webkit-scrollbar-track { background: transparent; }
      .panel::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.25);
        border-radius: 999px;
      }

      .collapse-btn {
        background: var(--lg-sheen), var(--lg-surface-strong) !important;
        backdrop-filter: blur(24px) saturate(190%) !important;
        -webkit-backdrop-filter: blur(24px) saturate(190%) !important;
        border: 1px solid var(--lg-border) !important;
        border-radius: 15px !important;
        box-shadow: var(--lg-specular), 0 12px 28px rgba(10, 18, 34, 0.32) !important;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background 0.2s ease !important;
      }
      .collapse-btn:hover {
        background: linear-gradient(145deg, rgba(255, 255, 255, 0.3), rgba(56, 189, 248, 0.18)), var(--lg-surface-strong) !important;
        color: #ffffff !important;
      }
      .collapse-btn:active { transform: scale(0.94); }

      .brand h1 {
        letter-spacing: -0.2px !important;
        text-shadow: 0 1px 10px rgba(0, 0, 0, 0.25);
      }
      .badge {
        background: rgba(255, 255, 255, 0.14) !important;
        border: 1px solid rgba(255, 255, 255, 0.3) !important;
        color: #e0f2fe !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.38);
      }

      /* Liquid Glass Segmented Mode Control */
      .mode-switch {
        background: rgba(255, 255, 255, 0.08) !important;
        border: 1px solid var(--lg-border-soft) !important;
        border-radius: 999px !important;
        padding: 4px !important;
        box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.18);
      }
      .mode-btn {
        border-radius: 999px !important;
        color: rgba(241, 245, 249, 0.78) !important;
        transition: all 0.22s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      .mode-btn.active {
        background: var(--lg-accent-grad) !important;
        color: #ffffff !important;
        box-shadow: var(--lg-accent-glow) !important;
      }

      /* Frosted Selects & Inputs */
      select, #char-select {
        background: rgba(12, 19, 36, 0.72) !important;
        border: 1px solid rgba(255, 255, 255, 0.24) !important;
        border-radius: 13px !important;
        color: #ffffff !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 4px 12px rgba(0, 0, 0, 0.12) !important;
        backdrop-filter: blur(12px);
        transition: border-color 0.2s ease, background 0.2s ease;
      }
      select:focus, #char-select:focus {
        border-color: rgba(125, 211, 252, 0.85) !important;
        background: rgba(255, 255, 255, 0.16) !important;
      }
      select option, #char-select option {
        background: #0f172a;
        color: #f8fafc;
      }

      /* Liquid Glass Buttons & Chips */
      #navigate-btn {
        background: var(--lg-accent-grad) !important;
        border: 1px solid rgba(255, 255, 255, 0.34) !important;
        border-radius: 13px !important;
        box-shadow: var(--lg-accent-glow) !important;
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), filter 0.2s ease !important;
      }
      #navigate-btn:hover { filter: brightness(1.08); }
      #navigate-btn:active { transform: scale(0.97); }

      .secondary-btn, .chip-btn {
        background: rgba(255, 255, 255, 0.1) !important;
        border: 1px solid rgba(255, 255, 255, 0.22) !important;
        border-radius: 12px !important;
        color: #f1f5f9 !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26) !important;
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease !important;
      }
      .secondary-btn:hover, .chip-btn:hover {
        background: rgba(255, 255, 255, 0.18) !important;
        color: #ffffff !important;
      }
      .secondary-btn:active, .chip-btn:active { transform: scale(0.96); }
      .chip-btn.active {
        background: linear-gradient(180deg, rgba(56, 189, 248, 0.42), rgba(14, 165, 233, 0.48)) !important;
        border-color: rgba(186, 230, 253, 0.72) !important;
        color: #ffffff !important;
        box-shadow: 0 4px 14px rgba(56, 189, 248, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.52) !important;
      }

      /* Guide Box & Controls Card */
      .guide-box, .controls-card {
        background: rgba(6, 10, 20, 0.48) !important;
        border: 1px solid rgba(255, 255, 255, 0.2) !important;
        border-radius: 16px !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26) !important;
      }
      .guide-header { color: #bae6fd !important; }
      label, .sub-label { color: rgba(226, 232, 240, 0.82) !important; }
      #output { border-top-color: rgba(255, 255, 255, 0.18) !important; }
      .step-item:hover { background: rgba(255, 255, 255, 0.14) !important; }
      kbd {
        background: rgba(255, 255, 255, 0.14) !important;
        border: 1px solid rgba(255, 255, 255, 0.28) !important;
        border-radius: 6px !important;
      }

      /* Top-Right Apple Liquid Glass Floating HUD Capsule (Desktop + Mobile) */
      #mobile-nav-hud {
        position: fixed;
        top: 12px;
        right: 12px;
        z-index: 26;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 6px 8px 6px 12px;
        border-radius: 999px;
        background: var(--lg-sheen), var(--lg-surface-strong);
        backdrop-filter: blur(26px) saturate(195%);
        -webkit-backdrop-filter: blur(26px) saturate(195%);
        border: 1px solid var(--lg-border);
        box-shadow: var(--lg-specular), 0 12px 32px rgba(10, 18, 34, 0.34);
        color: #f8fafc;
        font-size: 12px;
        font-weight: 600;
        pointer-events: auto;
        transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #mobile-nav-hud .hud-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #34d399;
        box-shadow: 0 0 10px #34d399;
        flex: 0 0 auto;
      }
      #mobile-nav-hud .hud-floor {
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.14);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: #e0f2fe;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.2px;
      }
      #hud-mode-switch {
        padding: 5px 10px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.34);
        background: var(--lg-accent-grad);
        box-shadow: var(--lg-accent-glow);
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        flex: 0 0 auto;
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), filter 0.2s ease;
      }
      #hud-mode-switch:hover { filter: brightness(1.08); }
      #hud-mode-switch:active { transform: scale(0.95); }

      #hud-fullscreen-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        min-width: 32px;
        height: 28px;
        padding: 0 9px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.14);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.38);
        color: #ffffff;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        flex: 0 0 auto;
        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), background 0.2s ease;
      }
      #hud-fullscreen-btn:hover { background: rgba(255, 255, 255, 0.24); }
      #hud-fullscreen-btn:active { transform: scale(0.93); }
      #hud-fullscreen-btn.active {
        background: linear-gradient(180deg, rgba(52, 211, 153, 0.78), rgba(16, 185, 129, 0.88));
        border-color: rgba(167, 243, 208, 0.65);
      }

      /* Sleek Apple Maps Liquid Glass Turn-by-Turn Navigation Card */
      #live-nav-card {
        position: fixed;
        bottom: 16px;
        left: 50%;
        transform: translateX(-50%);
        width: min(430px, calc(100vw - 24px));
        z-index: 18;
        padding: 13px 15px;
        border-radius: 22px;
        background: var(--lg-sheen), var(--lg-surface-strong);
        backdrop-filter: blur(28px) saturate(195%);
        -webkit-backdrop-filter: blur(28px) saturate(195%);
        border: 1px solid var(--lg-border);
        box-shadow: var(--lg-specular), 0 20px 46px rgba(10, 18, 34, 0.42);
        color: #f8fafc;
        display: none;
        flex-direction: column;
        gap: 9px;
      }
      #live-nav-card.visible { display: flex; }
      .live-nav-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .live-nav-route {
        font-size: 12px;
        font-weight: 700;
        color: #bae6fd;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .live-nav-pct {
        font-size: 11.5px;
        font-weight: 800;
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(52, 211, 153, 0.22);
        color: #a7f3d0;
        border: 1px solid rgba(110, 231, 183, 0.42);
        flex: 0 0 auto;
      }
      .live-nav-step {
        font-size: 13.5px;
        font-weight: 600;
        line-height: 1.38;
        color: #ffffff;
      }
      .live-nav-bar {
        width: 100%;
        height: 6px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.16);
        overflow: hidden;
      }
      .live-nav-fill {
        width: 0%;
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #38bdf8 0%, #60a5fa 50%, #fde047 100%);
        transition: width 0.16s linear;
      }
      .live-nav-actions {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;
      }
      .live-nav-btn {
        padding: 8px 6px;
        border-radius: 12px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.11);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
        color: #f8fafc;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        transition: transform 0.15s ease, background 0.18s ease;
      }
      .live-nav-btn:active { transform: scale(0.95); }
      .live-nav-btn.primary {
        background: var(--lg-accent-grad);
        border-color: rgba(255, 255, 255, 0.36);
        box-shadow: var(--lg-accent-glow);
        color: #ffffff;
      }

      /* Collapsible Liquid Glass Accordions & Developer Pills */
      .menu-disclaimer {
        margin-top: 16px;
        padding-top: 12px;
        border-top: 1px solid rgba(255, 255, 255, 0.18);
        font-size: 11px;
        line-height: 1.55;
        color: rgba(226, 232, 240, 0.82);
      }
      .menu-disclaimer details {
        margin-bottom: 7px;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.2);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.24);
        overflow: hidden;
      }
      .menu-disclaimer summary {
        list-style: none;
        cursor: pointer;
        padding: 9px 11px;
        color: #f8fafc;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.35px;
        text-transform: uppercase;
        display: flex;
        align-items: center;
        justify-content: space-between;
        user-select: none;
      }
      .menu-disclaimer summary::-webkit-details-marker { display: none; }
      .menu-disclaimer summary .arrow {
        display: inline-block;
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        color: #7dd3fc;
        font-size: 13px;
        margin-left: 8px;
      }
      .menu-disclaimer details[open] summary .arrow {
        transform: rotate(90deg);
      }
      .menu-disclaimer .details-body {
        padding: 9px 11px 11px;
        color: rgba(226, 232, 240, 0.82);
        border-top: 1px solid rgba(255, 255, 255, 0.12);
      }
      .menu-disclaimer .details-body p { margin-bottom: 7px; }
      .menu-disclaimer .details-body p:last-child { margin-bottom: 0; }
      .dev-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 7px;
      }
      .dev-pill {
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.14);
        border: 1px solid rgba(255, 255, 255, 0.28);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.38);
        color: #ffffff;
        font-size: 11.5px;
        font-weight: 700;
        letter-spacing: 0.15px;
      }

      /* Invisible click/tap catcher outside the open menu rectangle on BOTH Mobile & PC */
      #drawer-backdrop {
        position: fixed;
        inset: 0;
        z-index: 24;
        display: none;
        background: transparent;
      }
      body.drawer-open #drawer-backdrop {
        display: block;
      }

      /* Unified Apple Liquid Glass Mobile Touch Controls (identical in BOTH portrait & landscape) */
      #joy-zone {
        position: fixed !important;
        bottom: 24px !important;
        left: 18px !important;
        top: auto !important;
        right: auto !important;
        transform: none !important;
        width: 118px !important;
        height: 118px !important;
        border-radius: 50% !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        touch-action: none !important;
        backdrop-filter: blur(22px) saturate(190%) !important;
        -webkit-backdrop-filter: blur(22px) saturate(190%) !important;
        background: radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.22) 0%, rgba(10, 16, 30, 0.56) 72%) !important;
        border: 1.5px solid rgba(255, 255, 255, 0.36) !important;
        box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.42), 0 14px 32px rgba(10, 18, 34, 0.42) !important;
      }
      #joy-knob {
        width: 48px !important;
        height: 48px !important;
        background: radial-gradient(circle at 32% 28%, rgba(255, 255, 255, 0.92), rgba(56, 189, 248, 0.85) 55%, rgba(10, 132, 255, 0.92)) !important;
        border: 1.5px solid rgba(255, 255, 255, 0.65) !important;
        box-shadow: 0 6px 18px rgba(10, 132, 255, 0.45), inset 0 1px 2px rgba(255, 255, 255, 0.85) !important;
      }
      .mobile-actions {
        bottom: 24px !important;
        right: 16px !important;
        gap: 9px !important;
      }
      .mob-btn {
        width: 78px !important;
        height: 44px !important;
        border-radius: 999px !important;
        backdrop-filter: blur(24px) saturate(195%) !important;
        -webkit-backdrop-filter: blur(24px) saturate(195%) !important;
        background: var(--lg-sheen), var(--lg-surface-strong) !important;
        border: 1px solid rgba(255, 255, 255, 0.30) !important;
        box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.38), 0 10px 24px rgba(10, 18, 34, 0.38) !important;
        color: #ffffff !important;
        letter-spacing: 0.2px;
        transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease;
      }
      .mob-btn:active { transform: scale(0.93); }
      .mob-btn.active {
        background: var(--lg-accent-grad) !important;
        border-color: rgba(255, 255, 255, 0.55) !important;
        box-shadow: var(--lg-accent-glow) !important;
      }

      @media (max-width: 900px) {
        .panel {
          width: min(390px, calc(100vw - 72px)) !important;
        }
        #mobile-nav-hud {
          top: 10px;
          right: 10px;
          padding: 5px 7px 5px 10px;
          gap: 5px;
          font-size: 11px;
        }
        body.drawer-open #mobile-nav-hud {
          opacity: 0;
          pointer-events: none;
          transform: translateY(-16px);
        }
        #hud-mode-text { display: none; }
      }

      /* Lite Mode keeps the exact same dark Liquid Glass look with a lighter GPU blur radius */
      body.lite-mode .panel,
      body.lite-mode .collapse-btn,
      body.lite-mode #mobile-nav-hud,
      body.lite-mode #live-nav-card,
      body.lite-mode #joy-zone,
      body.lite-mode .mob-btn,
      body.lite-mode #char-loading-pill {
        backdrop-filter: blur(12px) saturate(150%) !important;
        -webkit-backdrop-filter: blur(12px) saturate(150%) !important;
      }

      #char-loading-pill {
        position: fixed;
        bottom: 92px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 35;
        display: none;
        align-items: center;
        gap: 8px;
        padding: 8px 16px;
        border-radius: 999px;
        background: var(--lg-sheen), var(--lg-surface-strong);
        backdrop-filter: blur(20px) saturate(180%);
        -webkit-backdrop-filter: blur(20px) saturate(180%);
        border: 1px solid rgba(125, 211, 252, 0.45);
        box-shadow: var(--lg-specular), 0 10px 26px rgba(10, 18, 34, 0.4);
        color: #f0f9ff;
        font-size: 12.5px;
        font-weight: 700;
        pointer-events: none;
      }
      #char-loading-pill.visible { display: flex; }
      #char-loading-pill .spin-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        border: 2px solid rgba(125, 211, 252, 0.35);
        border-top-color: #38bdf8;
        animation: geomsSpin 0.7s linear infinite;
      }
      @keyframes geomsSpin { to { transform: rotate(360deg); } }

      #hud-lite-btn {
        padding: 4px 8px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        background: rgba(255, 255, 255, 0.12);
        color: #e2e8f0;
        font-size: 10.5px;
        font-weight: 700;
        cursor: pointer;
        flex: 0 0 auto;
      }
      #hud-lite-btn.active {
        background: rgba(34, 197, 94, 0.28);
        border-color: rgba(134, 239, 172, 0.55);
        color: #bbf7d0;
      }
    `;
    document.head.appendChild(style);
  }

  const panelEl = drawerWrap?.querySelector('.panel');
  if (panelEl && !document.getElementById('menu-disclaimer-footer')) {
    const footer = document.createElement('div');
    footer.id = 'menu-disclaimer-footer';
    footer.className = 'menu-disclaimer';
    footer.innerHTML = `
      <details>
        <summary><span>About Developers</span><span class="arrow">▸</span></summary>
        <div class="details-body">
          <p><strong>GeoMSRIT</strong> was designed, modeled, and developed by first-year engineering students at M.S. Ramaiah Institute of Technology (MSRIT) for the Innovation and Design Thinking Lab:</p>
          <div class="dev-pills">
            <span class="dev-pill">Ahmed</span>
            <span class="dev-pill">Abdulla</span>
            <span class="dev-pill">Sai Vareesh</span>
            <span class="dev-pill">Kaushik</span>
            <span class="dev-pill">Rahul</span>
          </div>
        </div>
      </details>

      <details>
        <summary><span>About GeoMSRIT Project</span><span class="arrow">▸</span></summary>
        <div class="details-body">
          <p><strong>GeoMSRIT</strong> is a student-built 3D interactive indoor campus map, room-to-room wayfinder, and free-roam exploration web application designed for the <strong>Apex Block (Floor 3 &amp; Floor 4)</strong> at M.S. Ramaiah Institute of Technology (MSRIT), Bengaluru.</p>
          <p>Created as part of the Innovation and Design Thinking Lab coursework, GeoMSRIT combines custom architectural 3D modeling in Blender, real-time WebGL rendering in Three.js, shortest-path graph routing (Dijkstra's algorithm across corridor and stairwell nodes), and cross-platform PC &amp; mobile controls to help students and visitors visualize indoor routes before walking them in person.</p>
        </div>
      </details>

      <details>
        <summary><span>Prototype &amp; Character Disclaimer</span><span class="arrow">▸</span></summary>
        <div class="details-body">
          <p>All playable 3D characters, avatars, rigged models, and guide personas included in GeoMSRIT (including anime-inspired, superhero-inspired, robot, and stylized 3D figures) are included <strong>strictly for academic project development, technical demonstration, and prototype testing purposes only</strong>.</p>
          <p>This website is a non-commercial student prototype and is not intended for sale, licensing, advertising, or commercial distribution. Placeholder character models may be replaced with original campus mascots in future production releases.</p>
          <p><strong>Special Note on Roronoa Zoro (The Lost Man):</strong> Zoro is included purely as a comedic Easter egg and <strong>cannot be used for real navigation</strong>—he intentionally wanders toward wrong rooms or stops in front of walls.</p>
        </div>
      </details>

      <details>
        <summary><span>Copyright &amp; Intellectual Property Notice</span><span class="arrow">▸</span></summary>
        <div class="details-body">
          <p>All third-party character names, visual likenesses, costumes, logos, and fictional references remain the sole property and registered trademarks of their respective copyright holders and creators, including but not limited to <strong>Eiichiro Oda / Shueisha / Toei Animation</strong> (One Piece: Monkey D. Luffy, Roronoa Zoro), <strong>Marvel Entertainment / The Walt Disney Company</strong> (Iron Man, Thor), and <strong>Daisuke Aizawa / Kadokawa</strong> (The Eminence in Shadow: Cid Kagenou / Shadow).</p>
          <p>GeoMSRIT is an independent educational student project and is not affiliated with, endorsed by, sponsored by, or officially connected to any of the above intellectual property owners or franchises. If any rights holder requests removal of a prototype asset, it will be taken down promptly.</p>
        </div>
      </details>

      <details>
        <summary><span>Navigation Accuracy &amp; Safety Notice</span><span class="arrow">▸</span></summary>
        <div class="details-body">
          <p>This 3D floor map, room-to-room pathfinder, door signage, and stairwell geometry represent an ongoing academic prototype currently covering <strong>Floor 3</strong> and <strong>Floor 4</strong> of the Apex Block. Floors 1, 2, 5, 6, and 7 are intentionally locked as "Coming Soon" placeholders.</p>
          <p>Room assignments, corridor access, and lab names may change over time. Always follow official physical campus signage, institutional rules, and emergency exit instructions while navigating inside the building.</p>
        </div>
      </details>

      <p style="margin-top:8px;color:rgba(203, 213, 225, 0.72);text-align:center;">© 2026 GeoMSRIT Team (Ahmed, Abdulla, Sai Vareesh, Kaushik, Rahul) • Prototype Build</p>
    `;
    panelEl.appendChild(footer);
  }
}
injectEnhancedStylesAndFooter();

// Floating Floor/Mode HUD + Fullscreen Button (Desktop & Mobile)
let mobileHudEl = document.getElementById('mobile-nav-hud');
if (!mobileHudEl) {
  mobileHudEl = document.createElement('div');
  mobileHudEl.id = 'mobile-nav-hud';
  mobileHudEl.innerHTML = `
    <span class="hud-dot"></span>
    <span id="hud-mode-text">Free Roam</span>
    <span class="hud-floor" id="hud-floor-text">Floor 3</span>
    <button type="button" id="hud-mode-switch" title="Switch Mode">🧭 Route</button>
    <button type="button" id="hud-lite-btn" title="Toggle Lite Performance Mode">Lite</button>
    <button type="button" id="hud-fullscreen-btn" title="Toggle Fullscreen" aria-label="Toggle Fullscreen">⛶</button>
  `;
  document.body.appendChild(mobileHudEl);
}
const hudModeText = document.getElementById('hud-mode-text');
const hudFloorText = document.getElementById('hud-floor-text');
const hudModeSwitchBtn = document.getElementById('hud-mode-switch');
const hudLiteBtn = document.getElementById('hud-lite-btn');
const hudFullscreenBtn = document.getElementById('hud-fullscreen-btn');

let charLoadingPill = document.getElementById('char-loading-pill');
if (!charLoadingPill) {
  charLoadingPill = document.createElement('div');
  charLoadingPill.id = 'char-loading-pill';
  charLoadingPill.innerHTML = `<span class="spin-dot"></span><span id="char-loading-text">Loading character...</span>`;
  document.body.appendChild(charLoadingPill);
}
const charLoadingText = document.getElementById('char-loading-text');

// Cross-browser Fullscreen helper for Desktop & Mobile
function getFullscreenElement() {
  return (
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement ||
    null
  );
}

function updateFullscreenButtonUI() {
  if (!hudFullscreenBtn) return;
  const active = Boolean(getFullscreenElement());
  hudFullscreenBtn.classList.toggle('active', active);
  hudFullscreenBtn.textContent = active ? '✕' : '⛶';
  hudFullscreenBtn.title = active ? 'Exit Fullscreen' : 'Enter Fullscreen';
}

async function toggleAppFullscreen() {
  const rootEl = document.documentElement;
  try {
    if (!getFullscreenElement()) {
      const req =
        rootEl.requestFullscreen ||
        rootEl.webkitRequestFullscreen ||
        rootEl.mozRequestFullScreen ||
        rootEl.msRequestFullscreen;
      if (req) {
        await req.call(rootEl);
      } else {
        if (isMobile) {
          setDrawerCollapsed(true);
        }
        showFloorTransitionToast('Tip: Add to Home Screen for full screen on iOS');
      }
    } else {
      const exit =
        document.exitFullscreen ||
        document.webkitExitFullscreen ||
        document.mozCancelFullScreen ||
        document.msExitFullscreen;
      if (exit) await exit.call(document);
    }
  } catch (err) {
    console.warn('[GeoMSRIT] Fullscreen toggle failed:', err);
    showFloorTransitionToast('Fullscreen blocked by browser');
  }
  updateFullscreenButtonUI();
}

if (hudFullscreenBtn) {
  hudFullscreenBtn.addEventListener('click', toggleAppFullscreen);
}
document.addEventListener('fullscreenchange', () => {
  updateFullscreenButtonUI();
  window.dispatchEvent(new Event('resize'));
});
document.addEventListener('webkitfullscreenchange', () => {
  updateFullscreenButtonUI();
  window.dispatchEvent(new Event('resize'));
});

// Live Turn-by-Turn Navigation Card for Guided Route (Apple Liquid Glass bottom sheet)
let liveNavCard = document.getElementById('live-nav-card');
if (!liveNavCard) {
  liveNavCard = document.createElement('div');
  liveNavCard.id = 'live-nav-card';
  liveNavCard.innerHTML = `
    <div class="live-nav-top">
      <div class="live-nav-route" id="live-nav-route">Ready to Navigate</div>
      <div class="live-nav-pct" id="live-nav-pct">0%</div>
    </div>
    <div class="live-nav-step" id="live-nav-step">Choose rooms in the menu and tap Show Path.</div>
    <div class="live-nav-bar"><div class="live-nav-fill" id="live-nav-fill"></div></div>
    <div class="live-nav-actions">
      <button type="button" class="live-nav-btn primary" id="live-nav-pause">❚❚ Pause</button>
      <button type="button" class="live-nav-btn" id="live-nav-replay">↺ Replay</button>
      <button type="button" class="live-nav-btn" id="live-nav-cam">3P Cam</button>
      <button type="button" class="live-nav-btn" id="live-nav-menu">☰ Menu</button>
    </div>
  `;
  document.body.appendChild(liveNavCard);
}
const liveNavRouteEl = document.getElementById('live-nav-route');
const liveNavPctEl = document.getElementById('live-nav-pct');
const liveNavStepEl = document.getElementById('live-nav-step');
const liveNavFillEl = document.getElementById('live-nav-fill');
const liveNavPauseBtn = document.getElementById('live-nav-pause');
const liveNavReplayBtn = document.getElementById('live-nav-replay');
const liveNavCamBtn = document.getElementById('live-nav-cam');
const liveNavMenuBtn = document.getElementById('live-nav-menu');

let lastAnnouncedFloor = '';
const floorTransitionToast = document.createElement('div');
floorTransitionToast.style.cssText = `
  position: fixed;
  top: 62px;
  left: 50%;
  transform: translateX(-50%) translateY(-10px);
  z-index: 38;
  padding: 8px 16px;
  border-radius: 999px;
  background: linear-gradient(145deg, rgba(255,255,255,0.22), rgba(255,255,255,0.06)), rgba(18, 26, 42, 0.72);
  backdrop-filter: blur(22px) saturate(190%);
  -webkit-backdrop-filter: blur(22px) saturate(190%);
  border: 1px solid rgba(255, 255, 255, 0.32);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.45), 0 12px 28px rgba(10, 18, 34, 0.34);
  color: #f0f9ff;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.25px;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.22s ease, transform 0.22s ease;
`;
document.body.appendChild(floorTransitionToast);
let floorToastTimer = null;
function showFloorTransitionToast(msg) {
  floorTransitionToast.textContent = msg;
  floorTransitionToast.style.opacity = '1';
  floorTransitionToast.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(floorToastTimer);
  floorToastTimer = setTimeout(() => {
    floorTransitionToast.style.opacity = '0';
    floorTransitionToast.style.transform = 'translateX(-50%) translateY(-10px)';
  }, 1800);
}

const barrierToast = document.createElement('div');
barrierToast.style.cssText = `
  position: fixed;
  top: 22px;
  left: 50%;
  transform: translateX(-50%) translateY(-16px);
  z-index: 40;
  padding: 10px 18px;
  border-radius: 999px;
  background: linear-gradient(145deg, rgba(255,255,255,0.20), rgba(251,191,36,0.12)), rgba(18, 26, 42, 0.72);
  backdrop-filter: blur(22px) saturate(190%);
  -webkit-backdrop-filter: blur(22px) saturate(190%);
  border: 1px solid rgba(253, 224, 71, 0.48);
  color: #fef08a;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.25px;
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.42), 0 14px 32px rgba(10, 18, 34, 0.36);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease, transform 0.2s ease;
`;
document.body.appendChild(barrierToast);

let barrierToastTimer = null;
function showComingSoonToast(msg) {
  barrierToast.textContent = msg;
  barrierToast.style.opacity = '1';
  barrierToast.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(barrierToastTimer);
  barrierToastTimer = setTimeout(() => {
    barrierToast.style.opacity = '0';
    barrierToast.style.transform = 'translateX(-50%) translateY(-16px)';
  }, 2200);
}

const spawn5Btn = document.getElementById('spawn-5-btn');
const spawn6Btn = document.getElementById('spawn-6-btn');
if (spawn5Btn) spawn5Btn.textContent = 'Floor 3 (H501)';
if (spawn6Btn) spawn6Btn.textContent = 'Floor 4 (H601)';

const floorButtons = {
  all: document.getElementById('floor-all'),
  5: document.getElementById('floor-5'),
  6: document.getElementById('floor-6')
};
if (floorButtons.all) floorButtons.all.textContent = 'All Floors';
if (floorButtons['5']) floorButtons['5'].textContent = 'Floor 3';
if (floorButtons['6']) floorButtons['6'].textContent = 'Floor 4';

let drawerCollapsed = isMobile;
function setDrawerCollapsed(collapsed) {
  drawerCollapsed = collapsed;
  drawerWrap.classList.toggle('collapsed', drawerCollapsed);
  drawerToggleBtn.textContent = drawerCollapsed ? '▶' : '◀';
  document.body.classList.toggle('drawer-open', !drawerCollapsed);
  if (!drawerCollapsed && document.pointerLockElement) {
    document.exitPointerLock();
  }
}
setDrawerCollapsed(drawerCollapsed);

let drawerBackdropEl = document.getElementById('drawer-backdrop');
if (!drawerBackdropEl) {
  drawerBackdropEl = document.createElement('div');
  drawerBackdropEl.id = 'drawer-backdrop';
  document.body.appendChild(drawerBackdropEl);
}
drawerBackdropEl.addEventListener('pointerdown', (e) => {
  if (!drawerCollapsed) {
    e.preventDefault();
    e.stopPropagation();
    setDrawerCollapsed(true);
  }
});

drawerToggleBtn.addEventListener('click', () => {
  setDrawerCollapsed(!drawerCollapsed);
});

const scene = new THREE.Scene();
scene.background = new THREE.Color(MIST_HEX);
scene.fog = new THREE.FogExp2(MIST_HEX, 0.0022);

function getResponsiveFov() {
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  return aspect < 0.85 ? 66 : (isMobile ? 60 : 56);
}

const camera = new THREE.PerspectiveCamera(getResponsiveFov(), window.innerWidth / window.innerHeight, 0.2, isMobile ? 900 : 1400);
const renderer = new THREE.WebGLRenderer({
  antialias: !isMobile,
  powerPreference: 'high-performance'
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
renderer.shadowMap.enabled = !isMobile;

function applyLiteModeState(enabled) {
  liteMode = enabled;
  document.body.classList.toggle('lite-mode', liteMode);
  if (hudLiteBtn) {
    hudLiteBtn.classList.toggle('active', liteMode);
    hudLiteBtn.textContent = liteMode ? 'Lite: ON' : 'Lite';
  }
  // Performance-only adjustments: keep all visual details, shadow/atrium floors, courtyard, and shaders identical
  renderer.setPixelRatio(liteMode ? 1 : Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
  const useShadowMap = !isMobile && !liteMode;
  renderer.shadowMap.enabled = useShadowMap;
  sunLight.castShadow = useShadowMap;
  if (liteMode) {
    for (const loadedKey of Object.keys(charRigDataByKey)) {
      if (loadedKey !== selectedChar) disposeCharacterGlb(loadedKey);
    }
  }
}
if (hudLiteBtn) {
  hudLiteBtn.classList.toggle('active', liteMode);
  hudLiteBtn.textContent = liteMode ? 'Lite: ON' : 'Lite';
  hudLiteBtn.addEventListener('click', () => {
    applyLiteModeState(!liteMode);
    showFloorTransitionToast(liteMode ? 'Lite Mode ON (Performance Boost)' : 'Lite Mode OFF (Standard)');
  });
}
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minPolarAngle = 0.18;
controls.maxPolarAngle = Math.PI - 0.18;

// Default to Free Roam when opening the website
let appMode = 'roam';
let navCamMode = '3p';
let roamCamMode = '3p';
let selectedChar = 'robot';

const navLookOffset = { yaw: 0, pitch: 0 };
const navDrag = { active: false, lastX: 0, lastY: 0, touchId: null };

let zoroRouteState = { isLost: false, stoppedAtWall: false, actualDest: null };

function getCharMeta(key) {
  return CHARACTER_OPTIONS.find((c) => c.key === key) || CHARACTER_OPTIONS[0];
}

function getActiveAvatar() {
  return avatarsByKey[selectedChar] || avatarsByKey.robot;
}

function getActiveLabel() {
  return getCharMeta(selectedChar).label;
}

const charLoadFailed = {};

function syncActiveCharacterVisibility() {
  const showInMode =
    (appMode === 'nav' && activeRoutePoints.length > 0 && navCamMode !== '1p') ||
    (appMode === 'roam' && roamCamMode !== '1p');

  const isWaitingForGlb = Boolean(
    CHARACTER_GLB_CONFIG[selectedChar] &&
    !charRigDataByKey[selectedChar] &&
    !charLoadFailed[selectedChar]
  );

  for (const [key, av] of Object.entries(avatarsByKey)) {
    if (key === selectedChar) {
      // Never flash the old procedural fallback while the real .glb is downloading
      av.visible = showInMode && !isWaitingForGlb;
    } else {
      av.visible = false;
    }
  }

  if (charLoadingPill) {
    charLoadingPill.classList.toggle('visible', isWaitingForGlb);
    if (isWaitingForGlb && charLoadingText) {
      charLoadingText.textContent = `Loading ${getActiveLabel()}...`;
    }
  }

  if (guideNameEl) {
    guideNameEl.textContent = getCharMeta(selectedChar).title;
  }
}

function setCharacterChoice(choice) {
  const prevAvatar = getActiveAvatar();
  selectedChar = choice;
  if (charSelectEl && charSelectEl.value !== choice) {
    charSelectEl.value = choice;
  }
  const nextAvatar = getActiveAvatar();

  if (prevAvatar && nextAvatar && prevAvatar !== nextAvatar) {
    nextAvatar.position.copy(prevAvatar.position);
    nextAvatar.rotation.copy(prevAvatar.rotation);
  }
  syncActiveCharacterVisibility();

  zoroNoteEl.style.display = choice === 'zoro' ? 'block' : 'none';

  const needsLoad = Boolean(CHARACTER_GLB_CONFIG[choice] && !charRigDataByKey[choice]);
  if (needsLoad) {
    speechEl.innerHTML = `Loading 3D animated model for <strong>${getActiveLabel()}</strong>...`;
    loadCharacterGlb(choice);
  } else if (choice === 'zoro') {
    speechEl.innerHTML = `Switched to <strong>Roronoa Zoro (The Lost Man)</strong>! <em>(Fun only — cannot be used for real navigation.)</em>`;
  } else if (choice === 'shadow') {
    speechEl.innerHTML = `Switched to <strong>Shadow (Cid Kagenou)</strong>! <em>"I am Atomic..."</em>`;
  } else {
    speechEl.innerHTML = `Switched to <strong>${getActiveLabel()}</strong>!`;
  }
}

if (charSelectEl) {
  charSelectEl.addEventListener('change', (e) => setCharacterChoice(e.target.value));
}

function setNavCamMode(mode) {
  navCamMode = mode;
  navLookOffset.yaw = 0;
  navLookOffset.pitch = 0;
  navCamFreeBtn.classList.toggle('active', mode === 'free');
  navCam3pBtn.classList.toggle('active', mode === '3p');
  navCam1pBtn.classList.toggle('active', mode === '1p');
  controls.enabled = appMode === 'nav' && mode === 'free';
  if (liveNavCamBtn) {
    liveNavCamBtn.textContent = mode === '3p' ? '3P Cam' : (mode === '1p' ? '1P Cam' : 'Free Cam');
  }
  syncActiveCharacterVisibility();
}

function setRoamCamMode(mode) {
  roamCamMode = mode;
  roamState.pitch = 0.0;
  roamCam3pBtn.classList.toggle('active', mode === '3p');
  roamCam1pBtn.classList.toggle('active', mode === '1p');
  syncActiveCharacterVisibility();
}

navCamFreeBtn.addEventListener('click', () => setNavCamMode('free'));
navCam3pBtn.addEventListener('click', () => setNavCamMode('3p'));
navCam1pBtn.addEventListener('click', () => setNavCamMode('1p'));

roamCam3pBtn.addEventListener('click', () => setRoamCamMode('3p'));
roamCam1pBtn.addEventListener('click', () => setRoamCamMode('1p'));

scene.add(new THREE.HemisphereLight(0xf8fafc, 0x8a95a5, 0.95));

const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.05);
sunLight.position.set(160, 320, 140);
sunLight.castShadow = !isMobile;
sunLight.shadow.mapSize.set(1024, 1024);
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.35);
fillLight.position.set(-180, 140, -160);
scene.add(fillLight);

const groundGroup = new THREE.Group();
scene.add(groundGroup);

const inactiveFloorsGroup = new THREE.Group();
scene.add(inactiveFloorsGroup);

const pathGroup = new THREE.Group();
scene.add(pathGroup);

const doorSignsGroup = new THREE.Group();
scene.add(doorSignsGroup);

function createPlasterBumpTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 112 + Math.floor(Math.random() * 34);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}
const plasterBumpTex = createPlasterBumpTexture();

// Lightweight empty anchor groups until each rigged .glb finishes loading (no old shape models ever shown)
function createEmptyAvatarAnchor(eyeHeight = 4.32) {
  const root = new THREE.Group();
  root.visible = false;
  root.userData = { eyeHeight };
  return root;
}

const avatarsByKey = {
  robot: createEmptyAvatarAnchor(CHARACTER_GLB_CONFIG.robot.eyeHeight),
  luffy: createEmptyAvatarAnchor(CHARACTER_GLB_CONFIG.luffy.eyeHeight),
  ironman: createEmptyAvatarAnchor(CHARACTER_GLB_CONFIG.ironman.eyeHeight),
  thor: createEmptyAvatarAnchor(CHARACTER_GLB_CONFIG.thor.eyeHeight),
  zoro: createEmptyAvatarAnchor(CHARACTER_GLB_CONFIG.zoro.eyeHeight),
  shadow: createEmptyAvatarAnchor(CHARACTER_GLB_CONFIG.shadow.eyeHeight)
};

for (const av of Object.values(avatarsByKey)) {
  scene.add(av);
}

// Single shared Draco + Meshopt loader pool for both final.glb and animated characters
const charRigDataByKey = {};
const charLoadPromises = {};

const sharedDracoLoader = new DRACOLoader();
sharedDracoLoader.setDecoderPath('https://unpkg.com/three@0.169.0/examples/jsm/libs/draco/');
sharedDracoLoader.setWorkerLimit(2);

const sharedGltfLoader = new GLTFLoader();
sharedGltfLoader.setDRACOLoader(sharedDracoLoader);

let meshoptInitPromise = null;
function ensureMeshoptDecoder() {
  if (!meshoptInitPromise) {
    meshoptInitPromise = import('three/addons/libs/meshopt_decoder.module.js')
      .then((mod) => {
        if (mod && mod.MeshoptDecoder) {
          sharedGltfLoader.setMeshoptDecoder(mod.MeshoptDecoder);
        }
      })
      .catch(() => {});
  }
  return meshoptInitPromise;
}

function findClipAction(actions, keywords) {
  const entries = Object.entries(actions);
  for (const kw of keywords) {
    const exact = entries.find(([name]) => name.toLowerCase() === kw);
    if (exact) return exact[1];
  }
  for (const kw of keywords) {
    const partial = entries.find(([name]) => name.toLowerCase().includes(kw));
    if (partial) return partial[1];
  }
  return null;
}

function disposeCharacterGlb(key) {
  const rig = charRigDataByKey[key];
  const av = avatarsByKey[key];
  if (!rig || !av) return;
  rig.mixer.stopAllAction();
  av.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap']) {
          if (m[k]) m[k].dispose();
        }
        m.dispose();
      }
    }
  });
  scene.remove(av);
  delete charRigDataByKey[key];
  delete charLoadPromises[key];
  // Restore lightweight empty group placeholder so position/rotation copy still works
  const placeholder = new THREE.Group();
  placeholder.visible = false;
  placeholder.userData = { eyeHeight: CHARACTER_GLB_CONFIG[key]?.eyeHeight || 4.32 };
  scene.add(placeholder);
  avatarsByKey[key] = placeholder;
}

function loadCharacterGlb(key) {
  const cfg = CHARACTER_GLB_CONFIG[key];
  if (!cfg) return Promise.resolve(null);
  if (charRigDataByKey[key]) return Promise.resolve(charRigDataByKey[key]);
  if (charLoadPromises[key]) return charLoadPromises[key];

  // In Lite Mode, dispose inactive cached characters when switching to keep RAM low
  if (liteMode) {
    for (const loadedKey of Object.keys(charRigDataByKey)) {
      if (loadedKey !== key) disposeCharacterGlb(loadedKey);
    }
  }

  charLoadPromises[key] = (async () => {
    try {
      await ensureMeshoptDecoder();
      const gltf = await sharedGltfLoader.loadAsync(cfg.file);
      const glbModel = gltf.scene;
      const prevAvatar = avatarsByKey[key];

      glbModel.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = !isMobile && !liteMode;
          child.receiveShadow = !isMobile && !liteMode;
        }
      });

      const box = new THREE.Box3().setFromObject(glbModel);
      const rawH = Math.max(box.max.y - box.min.y, 0.001);
      glbModel.scale.setScalar(cfg.height / rawH);
      glbModel.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(glbModel);
      glbModel.position.y -= scaledBox.min.y;
      glbModel.rotation.y = cfg.rotY || 0;

      const charRoot = new THREE.Group();
      charRoot.add(glbModel);

      const mixer = new THREE.AnimationMixer(glbModel);
      const rawActions = {};
      for (const clip of gltf.animations) {
        rawActions[clip.name] = mixer.clipAction(clip);
      }

      const mapped = {
        idle:   findClipAction(rawActions, ['idle', 'stand', 'breath']) || Object.values(rawActions)[0] || null,
        walk:   findClipAction(rawActions, ['walk', 'walking']) || null,
        sprint: findClipAction(rawActions, ['sprint', 'run', 'running', 'jog']) || null,
        jump:   findClipAction(rawActions, ['jump', 'jumping', 'hop']) || null
      };

      if (mapped.idle) {
        mapped.idle.reset().setEffectiveWeight(1).play();
      }

      if (prevAvatar) {
        charRoot.position.copy(prevAvatar.position);
        charRoot.rotation.copy(prevAvatar.rotation);
        charRoot.visible = prevAvatar.visible;
        scene.remove(prevAvatar);
      }

      charRoot.userData = {
        eyeHeight: cfg.eyeHeight,
        glbKey: key
      };

      scene.add(charRoot);
      avatarsByKey[key] = charRoot;
      charRigDataByKey[key] = { mixer, mapped, activeAction: mapped.idle };
      syncActiveCharacterVisibility();

      if (selectedChar === key) {
        if (key === 'zoro') {
          speechEl.innerHTML = `Switched to <strong>Roronoa Zoro (The Lost Man)</strong>! <em>(Fun only — cannot be used for real navigation.)</em>`;
        } else if (key === 'shadow') {
          speechEl.innerHTML = `Switched to <strong>Shadow (Cid Kagenou)</strong>! <em>"I am Atomic..."</em>`;
        } else {
          speechEl.innerHTML = `Switched to <strong>${getActiveLabel()}</strong>!`;
        }
      }

      return charRigDataByKey[key];
    } catch (err) {
      console.warn(`[GeoMSRIT] Could not load ${cfg.file}, keeping procedural fallback for ${key}:`, err);
      charLoadFailed[key] = true;
      delete charLoadPromises[key];
      syncActiveCharacterVisibility();
      if (selectedChar === key) {
        speechEl.innerHTML = `Switched to <strong>${getActiveLabel()}</strong>!`;
      }
      return null;
    }
  })();

  return charLoadPromises[key];
}

function createDoorSignSprite(roomCode) {
  const subtitle = ROOM_TITLES[roomCode] || (roomCode.startsWith('AB6') ? 'Floor 4 Room' : 'Floor 3 Room');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 152, 26);
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = ROOM_TITLES[roomCode] ? '#22c55e' : '#38bdf8';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roomCode, 256, 66);

  ctx.fillStyle = ROOM_TITLES[roomCode] ? '#86efac' : '#93c5fd';
  ctx.font = '600 30px Segoe UI, sans-serif';
  ctx.fillText(subtitle, 256, 124);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(6.0, 2.05, 1);
  return sprite;
}

const worldNodes = {};
for (const [name, [bx, by, bz]] of Object.entries(NODE_COORDS)) {
  worldNodes[name] = new THREE.Vector3(bx, bz, -by);
}

const adj = buildAdjacency(NODE_COORDS, MANUAL_CONNECTIONS);
const roomNames = Object.keys(NODE_COORDS)
  .filter((name) => name.startsWith('AB'))
  .sort();

for (const room of roomNames) {
  startSelect.add(new Option(getRoomDisplayName(room), room));
  endSelect.add(new Option(getRoomDisplayName(room), room));
}
if (roomNames.length > 1) endSelect.selectedIndex = 1;

let modelCenter = new THREE.Vector3();
let modelSize = new THREE.Vector3(200, 40, 200);
let activeCurve = null;
let activeCurveLength = 1;
let activeRoutePoints = [];
let stepAnchors = [];
let walkDistance = 0;
let isPaused = false;
let ghostWalls = false;
let showDoorSigns = true;
let currentFloorMode = 'all';
let lastVisKey = '';

const meshEntries = [];
const buildingMeshes = [];
const buildingMeshBounds = [];
const _nearbyMeshes = [];
const doorSignEntries = [];
const stairWorldPositions = [];

const GUIDED_WALK_SPEED = 8.2;
const ROAM_WALK_SPEED = 10.5;
const ROAM_SPRINT_SPEED = 20.0;

const roamState = {
  pos: new THREE.Vector3(),
  lastSafePos: new THREE.Vector3(),
  velY: 0,
  yaw: 0,
  pitch: 0.0,
  grounded: true,
  reverseHoldTime: 0,
  moveHoldTime: 0,
  manualLookCooldown: 0,
  reverseLatch: {
    active: false,
    basisYaw: 0
  }
};
const raycaster = new THREE.Raycaster();

const camConfig = {
  mobileDistanceWalk: 7.4,
  mobileDistanceSprint: 8.4,
  mobileShoulderRight: 0.48,
  desktopDistance: 7.8,
  autoAlignDelayDesktopMove: 1.5,
  autoAlignDelayDesktopReverse: 2.0,
  autoAlignDelayMobileMove: 0.08,
  autoAlignDelayMobileReverse: 0.85,
  initialized: false
};

// Visual navigation polish: animated glowing path orbs & pulsing destination beacon
let routePulseOrbs = [];
let destBeaconRing = null;
let navSmoothCamY = null;

const joyInput = { x: 0, y: 0, active: false, touchId: null };
const lookTouch = { active: false, touchId: null, lastX: 0, lastY: 0 };
let mobileSprint = false;

mobSprintBtn.addEventListener('click', () => {
  mobileSprint = !mobileSprint;
  mobSprintBtn.classList.toggle('active', mobileSprint);
});

mobViewBtn.addEventListener('click', () => {
  setRoamCamMode(roamCamMode === '3p' ? '1p' : '3p');
});

if (mobJumpBtn) {
  const triggerJump = (e) => {
    e.preventDefault();
    if (appMode === 'roam' && roamState.grounded) {
      roamState.velY = 7.8;
      roamState.grounded = false;
    }
  };
  mobJumpBtn.addEventListener('touchstart', triggerJump, { passive: false });
  mobJumpBtn.addEventListener('click', triggerJump);
}

joyZone.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.changedTouches[0];
  joyInput.active = true;
  joyInput.touchId = t.identifier;
  updateJoystick(t);
}, { passive: false });

joyZone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joyInput.touchId) updateJoystick(t);
  }
}, { passive: false });

function resetJoystick(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === joyInput.touchId) {
      joyInput.active = false;
      joyInput.touchId = null;
      joyInput.x = 0;
      joyInput.y = 0;
      joyKnob.style.transform = 'translate(0px, 0px)';
    }
  }
}
joyZone.addEventListener('touchend', resetJoystick);
joyZone.addEventListener('touchcancel', resetJoystick);

function updateJoystick(touch) {
  const rect = joyZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.38;
  let dx = touch.clientX - cx;
  let dy = touch.clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  joyInput.x = dx / maxR;
  joyInput.y = -dy / maxR;
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

renderer.domElement.addEventListener('touchstart', (e) => {
  if (appMode === 'roam') {
    for (const t of e.changedTouches) {
      if (!lookTouch.active && t.identifier !== joyInput.touchId) {
        lookTouch.active = true;
        lookTouch.touchId = t.identifier;
        lookTouch.lastX = t.clientX;
        lookTouch.lastY = t.clientY;
      }
    }
  } else if (appMode === 'nav' && navCamMode !== 'free' && !navDrag.active) {
    const t = e.changedTouches[0];
    navDrag.active = true;
    navDrag.touchId = t.identifier;
    navDrag.lastX = t.clientX;
    navDrag.lastY = t.clientY;
  }
}, { passive: true });

renderer.domElement.addEventListener('touchmove', (e) => {
  if (appMode === 'roam' && lookTouch.active) {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouch.touchId) {
        const dx = t.clientX - lookTouch.lastX;
        const dy = t.clientY - lookTouch.lastY;
        lookTouch.lastX = t.clientX;
        lookTouch.lastY = t.clientY;
        roamState.yaw -= dx * 0.0058;
        roamState.pitch = THREE.MathUtils.clamp(roamState.pitch + dy * 0.0042, -0.65, 0.85);
        roamState.manualLookCooldown = 0.7;
      }
    }
  } else if (appMode === 'nav' && navCamMode !== 'free' && navDrag.active) {
    for (const t of e.changedTouches) {
      if (t.identifier === navDrag.touchId) {
        const dx = t.clientX - navDrag.lastX;
        const dy = t.clientY - navDrag.lastY;
        navDrag.lastX = t.clientX;
        navDrag.lastY = t.clientY;
        navLookOffset.yaw = THREE.MathUtils.clamp(navLookOffset.yaw - dx * 0.0045, -0.78, 0.78);
        navLookOffset.pitch = THREE.MathUtils.clamp(navLookOffset.pitch + dy * 0.0035, -0.35, 0.35);
      }
    }
  }
}, { passive: true });

function endTouchLook(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === lookTouch.touchId) {
      lookTouch.active = false;
      lookTouch.touchId = null;
    }
    if (t.identifier === navDrag.touchId) {
      navDrag.active = false;
      navDrag.touchId = null;
    }
  }
}
renderer.domElement.addEventListener('touchend', endTouchLook);
renderer.domElement.addEventListener('touchcancel', endTouchLook);

renderer.domElement.addEventListener('mousedown', (e) => {
  if (appMode === 'nav' && navCamMode !== 'free') {
    navDrag.active = true;
    navDrag.lastX = e.clientX;
    navDrag.lastY = e.clientY;
  }
});

window.addEventListener('mouseup', () => {
  navDrag.active = false;
});

function getObjectCategory(obj) {
  let curr = obj;
  while (curr) {
    const n = (curr.name || '').toLowerCase();
    if (n.includes('lift') || n.includes('elevator')) return 'lift';
    if (n.includes('stair') || n.includes('step') || n.includes('handrail')) return 'stair';
    curr = curr.parent;
  }
  return 'building';
}

const enhancedMatCache = new Map();
const ghostMatCache = new Map();

function getCachedGhostMaterial(enhancedMat) {
  let ghost = ghostMatCache.get(enhancedMat);
  if (!ghost) {
    ghost = enhancedMat.clone();
    ghost.transparent = true;
    ghost.opacity = 0.24;
    ghost.depthWrite = false;
    ghostMatCache.set(enhancedMat, ghost);
  }
  return ghost;
}

function enhanceBuildingMaterial(mat, category = 'building') {
  if (!mat || !mat.isMeshStandardMaterial) return mat;
  if (category === 'lift') return mat;

  const cacheKey = `${mat.uuid}|${category}`;
  const cached = enhancedMatCache.get(cacheKey);
  if (cached) return cached;

  if (mat.metalness > 0.45) {
    const metalMat = mat.clone();
    metalMat.metalness = Math.max(metalMat.metalness, 0.52);
    metalMat.roughness = Math.min(metalMat.roughness, 0.36);
    metalMat.needsUpdate = true;
    enhancedMatCache.set(cacheKey, metalMat);
    return metalMat;
  }

  if (category === 'stair') {
    const stairMat = mat.clone();
    stairMat.roughness = 0.78;
    stairMat.customProgramCacheKey = () => 'geomsrit-stair-v1';
    stairMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStairNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStairNormal = normalize(mat3(modelMatrix) * objectNormal);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStairNormal;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 sn = normalize(vStairNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          if (sn.y > 0.55) {
            diffuseColor.rgb = vec3(0.46, 0.49, 0.54);
          } else {
            diffuseColor.rgb = vec3(0.76, 0.75, 0.72);
          }`
        );
    };
    stairMat.needsUpdate = true;
    enhancedMatCache.set(cacheKey, stairMat);
    return stairMat;
  }

  const archMat = mat.clone();
  archMat.bumpMap = plasterBumpTex;
  archMat.bumpScale = 0.06;
  archMat.roughness = Math.max(archMat.roughness, 0.85);
  archMat.customProgramCacheKey = () => 'geomsrit-arch-v1';

  archMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vArchWorldPos;
        varying vec3 vArchWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 archWp = modelMatrix * vec4(transformed, 1.0);
        vArchWorldPos = archWp.xyz;
        vArchWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vArchWorldPos;
        varying vec3 vArchWorldNormal;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 archN = normalize(vArchWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        float archLocalY = mod(vArchWorldPos.y + 0.35, 18.6);

        if (archN.y > 0.65) {
          float tileSize = 3.2;
          vec2 uvTile = vArchWorldPos.xz / tileSize;
          vec2 fw = max(fwidth(uvTile), vec2(0.002));
          vec2 grid = abs(fract(uvTile - 0.5) - 0.5) / fw;
          float grout = 1.0 - min(min(grid.x, grid.y), 1.0);
          vec2 cell = floor(uvTile);
          float shade = mod(cell.x + cell.y, 2.0) * 0.04;
          vec3 tileCol = mix(diffuseColor.rgb, vec3(0.56, 0.59, 0.63), 0.78) + shade;
          diffuseColor.rgb = mix(tileCol, vec3(0.28, 0.31, 0.35), grout * 0.68);
        } else if (archN.y < -0.65) {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.86, 0.89), 0.8);
        } else {
          float cLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          if (cLum > 0.36) {
            vec3 wallCol = mix(diffuseColor.rgb, vec3(0.84, 0.80, 0.71), 0.58);

            if (archLocalY > 15.6) {
              wallCol = mix(wallCol, vec3(0.92, 0.91, 0.88), 0.68);
            }

            if (archLocalY > 7.6 && archLocalY < 8.15) {
              wallCol = vec3(0.22, 0.19, 0.17);
            }

            if (archLocalY < 2.25) {
              float sCoord = (vArchWorldPos.x + vArchWorldPos.z) / 3.0;
              float sLine = smoothstep(0.02, 0.05, abs(fract(sCoord) - 0.5));
              vec3 skirtBase = vec3(0.32, 0.35, 0.39);
              wallCol = mix(vec3(0.18, 0.20, 0.23), skirtBase, sLine);
            }

            diffuseColor.rgb = wallCol;
          }
        }`
      );
  };
  archMat.needsUpdate = true;
  enhancedMatCache.set(cacheKey, archMat);
  return archMat;
}

function buildInactiveAtriumFloors(model, floorSplitY, center) {
  inactiveFloorsGroup.clear();

  const mistFadeMat = new THREE.MeshStandardMaterial({
    color: 0xc2bcb0,
    roughness: 0.9,
    metalness: 0.08
  });

  mistFadeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCenter = { value: center.clone() };
    shader.uniforms.uMistColor = { value: new THREE.Color(MIST_HEX) };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vInactivePos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vInactivePos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uCenter;
        uniform vec3 uMistColor;
        varying vec3 vInactivePos;`
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float distBelow = max(0.0, 0.0 - vInactivePos.y);
        float distAbove = max(0.0, vInactivePos.y - 37.0);
        float vDist = max(distBelow, distAbove);

        float floorFactor = clamp(vDist / 55.0, 0.0, 1.0);
        float radial = length(vInactivePos.xz - uCenter.xz);
        float depthFactor = smoothstep(45.0, 115.0, radial);

        float fogAmt = clamp(0.18 + floorFactor * 0.72 + depthFactor * 0.24, 0.0, 0.97);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uMistColor, fogAmt);`
      );
  };

  const makeClone = (yOffset, lowerFloorOnly = false) => {
    const clone = model.clone(true);
    clone.traverse((obj) => {
      if (NODE_COORDS[obj.name]) {
        obj.visible = false;
        return;
      }
      if (obj.isMesh) {
        if (lowerFloorOnly) {
          const b = new THREE.Box3().setFromObject(obj);
          const yc = b.getCenter(new THREE.Vector3()).y;
          if (yc > floorSplitY + 3.5) {
            obj.visible = false;
            return;
          }
        }
        obj.material = mistFadeMat;
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
    clone.position.y += yOffset;
    clone.updateMatrixWorld(true);
    clone.traverse((obj) => { obj.matrixAutoUpdate = false; });
    inactiveFloorsGroup.add(clone);
  };

  makeClone(-2 * FLOOR_HEIGHT, false);
  makeClone(2 * FLOOR_HEIGHT, false);
  makeClone(4 * FLOOR_HEIGHT, true);
}

function buildCourtyardGarden(center, groundY) {
  const gardenGroup = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.9 });
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.85 });
  const leafBrightMat = new THREE.MeshStandardMaterial({ color: 0x40916c, roughness: 0.85 });
  const flowerMats = [0xf43f5e, 0xfbbf24, 0xc084fc, 0x38bdf8].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
  );

  // Shared geometries cut VRAM & startup cost with zero visual difference
  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.75, 1, 7);
  const frondGeo = new THREE.ConeGeometry(2.6, 7.5, 5);
  const bushGeo = new THREE.DodecahedronGeometry(1, 0);
  const flowerGeo = new THREE.SphereGeometry(0.55, 8, 8);

  const cx = center.x;
  const cz = center.z;

  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + 0.3;
    const radius = 12 + (i % 3) * 14;
    const px = cx + Math.cos(angle) * radius;
    const pz = cz + Math.sin(angle) * radius;

    const plant = new THREE.Group();
    const h = 7 + (i % 4) * 2.5;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.scale.y = h;
    trunk.position.y = h / 2;
    plant.add(trunk);

    for (let f = 0; f < 6; f++) {
      const frond = new THREE.Mesh(frondGeo, f % 2 ? leafDarkMat : leafBrightMat);
      frond.position.y = h + 0.6;
      frond.rotation.z = 1.05;
      frond.rotation.y = (f / 6) * Math.PI * 2;
      frond.translateY(2.4);
      plant.add(frond);
    }

    plant.position.set(px, groundY, pz);
    gardenGroup.add(plant);
  }

  for (let i = 0; i < 45; i++) {
    const gx = cx + (Math.random() - 0.5) * 90;
    const gz = cz + (Math.random() - 0.5) * 90;
    const r = 1.4 + Math.random() * 1.4;

    const bush = new THREE.Mesh(bushGeo, i % 2 ? leafDarkMat : leafBrightMat);
    bush.position.set(gx, groundY + 0.8, gz);
    bush.scale.set(r, r * 0.65, r);
    gardenGroup.add(bush);

    if (i % 3 === 0) {
      const flower = new THREE.Mesh(flowerGeo, flowerMats[i % flowerMats.length]);
      flower.position.set(gx + 0.6, groundY + 1.8, gz - 0.4);
      gardenGroup.add(flower);
    }
  }

  const fogDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshBasicMaterial({
      color: MIST_HEX,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    })
  );
  fogDisc.rotation.x = -Math.PI / 2;
  fogDisc.position.set(cx, groundY + 12, cz);
  gardenGroup.add(fogDisc);

  gardenGroup.updateMatrixWorld(true);
  gardenGroup.traverse((obj) => { obj.matrixAutoUpdate = false; });
  groundGroup.add(gardenGroup);
}

function buildDoorSigns() {
  doorSignsGroup.clear();
  doorSignEntries.length = 0;

  for (const room of roomNames) {
    const pos = worldNodes[room];
    if (!pos) continue;

    const offset = new THREE.Vector3();
    const neighbors = adj[room] || [];
    if (neighbors.length > 0 && worldNodes[neighbors[0].node]) {
      const hallPos = worldNodes[neighbors[0].node];
      offset.subVectors(hallPos, pos);
      offset.y = 0;
      if (offset.lengthSq() > 0.001) {
        offset.normalize().multiplyScalar(2.0);
      }
    }

    const sprite = createDoorSignSprite(room);
    sprite.position.set(pos.x + offset.x, pos.y + 3.2, pos.z + offset.z);
    doorSignsGroup.add(sprite);
    doorSignEntries.push({ sprite, yPos: pos.y, floor: room.startsWith('AB6') ? '6' : '5' });
  }
}

function applyFloorAndGhostState(floorMode = 'all', guideY = null, force = false) {
  const floorSplitY = modelCenter.y + modelSize.y * 0.08;

  let effectiveMode = floorMode;
  if (floorMode === 'all' && appMode === 'nav' && navCamMode === '3p' && guideY !== null) {
    if (guideY < floorSplitY - 3.0) effectiveMode = '5';
    else if (guideY > floorSplitY + 3.0) effectiveMode = '6';
    else effectiveMode = 'all';
  }

  const visKey = `${effectiveMode}|${ghostWalls}|${showDoorSigns}`;
  if (!force && visKey === lastVisKey) return;
  lastVisKey = visKey;

  inactiveFloorsGroup.visible = (effectiveMode === 'all' && !ghostWalls);

  for (const { mesh, baseMaterial, ghostMaterial, yCenter } of meshEntries) {
    let visibleByFloor = true;
    if (effectiveMode === '5') {
      visibleByFloor = yCenter <= floorSplitY + 3.5;
    } else if (effectiveMode === '6') {
      visibleByFloor = yCenter >= floorSplitY - 3.5;
    }

    mesh.visible = visibleByFloor;
    if (!visibleByFloor) continue;

    mesh.material = ghostWalls ? ghostMaterial : baseMaterial;
  }

  for (const item of doorSignEntries) {
    if (!showDoorSigns) {
      item.sprite.visible = false;
      continue;
    }
    if (effectiveMode === '5') item.sprite.visible = item.floor === '5';
    else if (effectiveMode === '6') item.sprite.visible = item.floor === '6';
    else item.sprite.visible = true;
  }
}

function setInsideStartView() {
  setNavCamMode('free');
  applyFloorAndGhostState(currentFloorMode, null, true);

  const startNode = worldNodes['H501'] || modelCenter;
  const lookNode = worldNodes['H502'] || modelCenter;
  const lookDir = new THREE.Vector3().subVectors(lookNode, startNode);
  lookDir.y = 0;
  if (lookDir.lengthSq() < 0.001) lookDir.set(-1, 0, 0);
  lookDir.normalize();

  camera.position.set(startNode.x, startNode.y + 4.2, startNode.z);
  controls.target.set(
    startNode.x + lookDir.x * 22,
    startNode.y + 4.0,
    startNode.z + lookDir.z * 22
  );
  controls.update();
}

function setCameraOverview(topDown = false) {
  setNavCamMode('free');
  applyFloorAndGhostState(currentFloorMode, null);

  const maxDim = Math.max(modelSize.x, modelSize.z);
  controls.target.copy(modelCenter);
  if (topDown) {
    camera.position.set(modelCenter.x, modelCenter.y + maxDim * 0.9, modelCenter.z + 18);
  } else {
    camera.position.set(
      modelCenter.x + maxDim * 0.55,
      modelCenter.y + maxDim * 0.45,
      modelCenter.z + maxDim * 0.65
    );
  }
  controls.update();
}

function focusOnActiveRoute() {
  if (!activeRoutePoints.length) {
    setInsideStartView();
    return;
  }
  const box = new THREE.Box3().setFromPoints(activeRoutePoints);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z, 38);

  controls.target.copy(center);
  camera.position.set(center.x + span * 0.65, center.y + span * 0.75, center.z + span * 0.65);
  controls.update();
}

function focusAtGuide() {
  if (!activeRoutePoints.length) return;
  const gPos = getActiveAvatar().position;
  controls.target.set(gPos.x, gPos.y + 1.8, gPos.z);
  camera.position.set(gPos.x + 12, gPos.y + 9, gPos.z + 12);
  controls.update();
}

function spawnPlayerAtFloorFront(floorKey) {
  const spawnNode = floorKey === '6' ? 'H601' : 'H501';
  const lookAtNode = floorKey === '6' ? 'H602' : 'H502';
  const spawn = worldNodes[spawnNode] || modelCenter;
  const lookTarget = worldNodes[lookAtNode];

  roamState.pos.set(spawn.x, spawn.y + 0.25, spawn.z);
  roamState.lastSafePos.copy(roamState.pos);
  roamState.velY = 0;
  roamState.pitch = 0.06;
  roamState.reverseHoldTime = 0;
  roamState.moveHoldTime = 0;
  roamState.manualLookCooldown = 0;
  roamState.reverseLatch.active = false;
  roamState.reverseLatch.basisYaw = 0;
  roamState.grounded = true;
  camConfig.initialized = false;

  if (lookTarget) {
    const dx = lookTarget.x - spawn.x;
    const dz = lookTarget.z - spawn.z;
    roamState.yaw = Math.atan2(-dx, -dz);
  }

  const avatar = getActiveAvatar();
  avatar.position.copy(roamState.pos);
  avatar.rotation.set(0, roamState.yaw + Math.PI, 0);
  syncActiveCharacterVisibility();

  applyFloorAndGhostState(currentFloorMode, null, true);
  const floorName = floorKey === '6' ? 'Floor 4' : 'Floor 3';
  lastAnnouncedFloor = floorName;
  if (hudFloorText) hudFloorText.textContent = floorName;
  const label = floorKey === '6' ? 'Floor 4 (H601)' : 'Floor 3 (H501)';
  speechEl.innerHTML = `Spawned inside <strong>${label}</strong> as <strong>${getActiveLabel()}</strong>.`;
  progressEl.textContent = 'Free Roam';
}

function setAppMode(mode) {
  appMode = mode;
  const isRoam = mode === 'roam';

  modeNavBtn.classList.toggle('active', !isRoam);
  modeRoamBtn.classList.toggle('active', isRoam);
  navControlsEl.classList.toggle('hidden', isRoam);
  roamControlsEl.classList.toggle('hidden', !isRoam);
  camLabelEl.classList.toggle('hidden', isRoam);
  camPresetsEl.classList.toggle('hidden', isRoam);
  modeBadgeEl.textContent = isRoam ? 'Free Roam' : 'Wayfinder';
  if (hudModeText) hudModeText.textContent = isRoam ? 'Free Roam' : 'Guided Route';
  if (hudModeSwitchBtn) hudModeSwitchBtn.textContent = isRoam ? '🧭 Route' : '🚶 Roam';
  if (liveNavCard) liveNavCard.classList.toggle('visible', !isRoam && activeRoutePoints.length > 0);

  mobileControlsEl.classList.toggle('hidden', !(isRoam && ('ontouchstart' in window || isMobile)));

  if (!isRoam && document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }
  crosshairEl.classList.toggle('hidden', !isRoam || isMobile);

  if (isRoam) {
    controls.enabled = false;
    pathGroup.visible = false;
    const startFloor = startSelect.value && startSelect.value.startsWith('AB6') ? '6' : '5';
    spawnPlayerAtFloorFront(startFloor);
    if (isMobile) {
      setDrawerCollapsed(true);
    }
    outputEl.innerHTML = `<div class="meta">Free Roam Active</div>Walk directly up stairs between Floor 3 &amp; Floor 4. Press <strong>Jump</strong> / <strong>Space</strong> to hop.`;
  } else {
    pathGroup.visible = true;
    setNavCamMode(navCamMode);
    progressEl.textContent = 'Idle';
    speechEl.innerHTML = `Back in <strong>Guided Route</strong> mode! Choose rooms and tap <strong>Show Path</strong>.`;
    if (activeRoutePoints.length) {
      focusOnActiveRoute();
    } else {
      for (const av of Object.values(avatarsByKey)) av.visible = false;
      setInsideStartView();
    }
  }
}

modeNavBtn.addEventListener('click', () => setAppMode('nav'));
modeRoamBtn.addEventListener('click', () => setAppMode('roam'));

if (hudModeSwitchBtn) {
  hudModeSwitchBtn.addEventListener('click', () => {
    const nextMode = appMode === 'roam' ? 'nav' : 'roam';
    setAppMode(nextMode);
    if (nextMode === 'nav' && activeRoutePoints.length === 0 && isMobile) {
      setDrawerCollapsed(false);
    }
  });
}

if (liveNavPauseBtn) {
  liveNavPauseBtn.addEventListener('click', () => pauseBtn.click());
}
if (liveNavReplayBtn) {
  liveNavReplayBtn.addEventListener('click', () => replayBtn.click());
}
if (liveNavCamBtn) {
  liveNavCamBtn.addEventListener('click', () => {
    const next = navCamMode === '3p' ? '1p' : (navCamMode === '1p' ? 'free' : '3p');
    setNavCamMode(next);
  });
}
if (liveNavMenuBtn) {
  liveNavMenuBtn.addEventListener('click', () => {
    setDrawerCollapsed(!drawerCollapsed);
  });
}

if (spawn5Btn) spawn5Btn.addEventListener('click', () => spawnPlayerAtFloorFront('5'));
if (spawn6Btn) spawn6Btn.addEventListener('click', () => spawnPlayerAtFloorFront('6'));

renderer.domElement.addEventListener('click', () => {
  if (!isMobile && drawerCollapsed && appMode === 'roam' && document.pointerLockElement !== renderer.domElement) {
    renderer.domElement.requestPointerLock();
  }
});

window.addEventListener('mousemove', (e) => {
  if (appMode === 'roam' && document.pointerLockElement === renderer.domElement) {
    roamState.yaw -= e.movementX * 0.0024;
    roamState.pitch = THREE.MathUtils.clamp(roamState.pitch + e.movementY * 0.0022, -1.15, 1.15);
    roamState.manualLookCooldown = 1.6;
  } else if (appMode === 'nav' && navCamMode !== 'free' && navDrag.active) {
    const dx = e.clientX - navDrag.lastX;
    const dy = e.clientY - navDrag.lastY;
    navDrag.lastX = e.clientX;
    navDrag.lastY = e.clientY;
    navLookOffset.yaw = THREE.MathUtils.clamp(navLookOffset.yaw - dx * 0.004, -0.78, 0.78);
    navLookOffset.pitch = THREE.MathUtils.clamp(navLookOffset.pitch + dy * 0.003, -0.35, 0.35);
  }
});

// Load building with both Draco & Meshopt support, and start default character download in parallel
(async () => {
  await ensureMeshoptDecoder();
  if (CHARACTER_GLB_CONFIG[selectedChar] && !charRigDataByKey[selectedChar]) {
    loadCharacterGlb(selectedChar);
  }

  sharedGltfLoader.load(
    MODEL_FILE,
    (gltf) => {
      const model = gltf.scene;
      scene.add(model);
      model.updateMatrixWorld(true);

      model.traverse((obj) => {
        if (NODE_COORDS[obj.name]) {
          const pos = new THREE.Vector3();
          obj.getWorldPosition(pos);
          worldNodes[obj.name] = pos;
          obj.visible = false;
        }
      });

      stairWorldPositions.length = 0;
      for (const [name, pos] of Object.entries(worldNodes)) {
        if (name.startsWith('HS')) stairWorldPositions.push(pos);
      }

      buildingMeshes.length = 0;
      buildingMeshBounds.length = 0;
      const mBox = new THREE.Box3();
      const mCenter = new THREE.Vector3();
      const mSize = new THREE.Vector3();

      model.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = !isMobile && !liteMode;
          obj.receiveShadow = !isMobile && !liteMode;

          mBox.setFromObject(obj);
          mBox.getCenter(mCenter);
          mBox.getSize(mSize);
          const yCenter = mCenter.y;

          let category = getObjectCategory(obj);
          if (category === 'building' && mSize.x < 24 && mSize.z < 24 && mSize.y > 0.6) {
            for (const nPos of stairWorldPositions) {
              const dx = mCenter.x - nPos.x;
              const dz = mCenter.z - nPos.z;
              if (dx * dx + dz * dz < 11 * 11) {
                category = 'stair';
                break;
              }
            }
          }

          const origMats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const mats = origMats.map((m) => enhanceBuildingMaterial(m, category));
          obj.material = mats.length === 1 ? mats[0] : mats;

          const ghostMats = mats.map((m) => getCachedGhostMaterial(m));

          meshEntries.push({
            mesh: obj,
            baseMaterial: mats.length === 1 ? mats[0] : mats,
            ghostMaterial: ghostMats.length === 1 ? ghostMats[0] : ghostMats,
            yCenter
          });
          buildingMeshes.push(obj);
          buildingMeshBounds.push({
            mesh: obj,
            minX: mBox.min.x,
            maxX: mBox.max.x,
            minY: mBox.min.y,
            maxY: mBox.max.y,
            minZ: mBox.min.z,
            maxZ: mBox.max.z
          });
        }
      });

      const box = new THREE.Box3().setFromObject(model);
      box.getCenter(modelCenter);
      box.getSize(modelSize);

      const floorSplitY = modelCenter.y + modelSize.y * 0.08;
      buildInactiveAtriumFloors(model, floorSplitY, modelCenter);

      // Freeze static building matrices now that world transforms & atrium clones are finalized
      model.traverse((obj) => { obj.matrixAutoUpdate = false; });

      const groundY = box.min.y - 2 * FLOOR_HEIGHT - 0.2;
      const planeSize = Math.max(modelSize.x, modelSize.z) * 2.6;

      const groundMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(planeSize, planeSize),
        new THREE.MeshStandardMaterial({ color: 0x6b7c6e, roughness: 0.95, metalness: 0.02 })
      );
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.position.set(modelCenter.x, groundY, modelCenter.z);
      groundMesh.receiveShadow = !isMobile && !liteMode;
      groundMesh.updateMatrix();
      groundMesh.matrixAutoUpdate = false;
      groundGroup.add(groundMesh);

      buildCourtyardGarden(modelCenter, groundY);
      buildDoorSigns();

      // Start directly on Free Roam when the website opens
      setAppMode('roam');
      outputEl.innerHTML = `<div class="meta">Apex Block Ready — Free Roam</div>Walk around Floor 3 &amp; Floor 4 or switch to <strong>Guided Route</strong> in the menu.`;
    },
    undefined,
    (err) => {
      console.error(err);
      outputEl.textContent = `Could not load ${MODEL_FILE}. Make sure final.glb is in the same folder.`;
    }
  );
})();

function buildStairAwarePoints(route) {
  return route.map((name) => {
    const p = worldNodes[name].clone();
    p.y += 0.25;
    return p;
  });
}

function buildZoroLostRoute(startRoom, requestedEndRoom) {
  const wrongCandidates = roomNames.filter((r) => r !== startRoom && r !== requestedEndRoom);
  const wrongRoom =
    wrongCandidates[Math.floor(Math.random() * wrongCandidates.length)] || requestedEndRoom;

  let route = findShortestPath(adj, startRoom, wrongRoom);
  if (!route.length) {
    route = findShortestPath(adj, startRoom, requestedEndRoom);
  }

  const points = buildStairAwarePoints(route);
  const stopAtWall = Math.random() < 0.45 && points.length >= 2 && buildingMeshes.length > 0;

  if (!stopAtWall) {
    return { route, points, actualDest: wrongRoom, stoppedAtWall: false };
  }

  const midIdx = Math.max(1, Math.min(points.length - 1, Math.floor(points.length * (0.4 + Math.random() * 0.45))));
  const anchor = points[midIdx].clone();
  const prev = points[midIdx - 1];
  const dir = anchor.clone().sub(prev);
  dir.y = 0;
  if (dir.lengthSq() < 0.001) dir.set(1, 0, 0);
  dir.normalize();

  const sideSign = Math.random() < 0.5 ? 1 : -1;
  const sideDir = new THREE.Vector3(-dir.z * sideSign, 0, dir.x * sideSign);

  raycaster.set(new THREE.Vector3(anchor.x, anchor.y + 1.6, anchor.z), sideDir);
  const hits = raycaster.intersectObjects(buildingMeshes, false);

  for (const hit of hits) {
    if (hit.distance > 1.2 && hit.distance < 16.0) {
      if (hit.face) {
        const wn = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
        if (Math.abs(wn.y) > 0.45) continue;
      }
      const wallStopPoint = anchor.clone().addScaledVector(sideDir, Math.max(0.9, hit.distance - 1.15));
      wallStopPoint.y = anchor.y;
      const truncatedPoints = points.slice(0, midIdx + 1);
      truncatedPoints.push(wallStopPoint);
      return {
        route: route.slice(0, midIdx + 1),
        points: truncatedPoints,
        actualDest: wrongRoom,
        stoppedAtWall: true
      };
    }
  }

  return { route, points, actualDest: wrongRoom, stoppedAtWall: false };
}

function buildLinearCurvePath(points) {
  const curvePath = new THREE.CurvePath();
  for (let i = 0; i < points.length - 1; i++) {
    if (points[i].distanceToSquared(points[i + 1]) > 0.0001) {
      curvePath.add(new THREE.LineCurve3(points[i], points[i + 1]));
    }
  }
  return curvePath;
}

function buildHumanDirections(route, start, end) {
  if (route.length === 1) {
    return [{ text: `You are already at <strong>${getShortRoomName(start)}</strong>.`, point: worldNodes[start] }];
  }

  const getLevel = (n) => (n.includes('6') ? 'Floor 4' : 'Floor 3');
  const steps = [{
    text: `Step out of <strong>${getShortRoomName(start)}</strong> onto ${getLevel(start)}.`,
    point: worldNodes[start]
  }];

  let walkedCorridor = false;
  let usedStairs = false;

  for (let i = 1; i < route.length - 1; i++) {
    const prev = route[i - 1];
    const curr = route[i];

    if (curr.startsWith('HS') && !usedStairs && getLevel(start) !== getLevel(end)) {
      steps.push({
        text: `Take the stairwell to <strong>${getLevel(end)}</strong>.`,
        point: worldNodes[curr]
      });
      usedStairs = true;
      walkedCorridor = false;
    } else if (!walkedCorridor && !prev.startsWith('HS')) {
      steps.push({
        text: `Walk along the corridor past nearby rooms.`,
        point: worldNodes[curr]
      });
      walkedCorridor = true;
    }
  }

  steps.push({
    text: `Arrive at <strong>${getShortRoomName(end)}</strong>.`,
    point: worldNodes[end]
  });
  return steps;
}

function renderPath(route, start, end, customPoints = null) {
  pathGroup.clear();
  activeRoutePoints = customPoints || buildStairAwarePoints(route);
  if (!activeRoutePoints.length) return;

  if (activeRoutePoints.length >= 2) {
    activeCurve = buildLinearCurvePath(activeRoutePoints);
    activeCurveLength = Math.max(1, activeCurve.getLength());

    const segCount = Math.max(48, activeRoutePoints.length * 16);

    const coreGeo = new THREE.TubeGeometry(activeCurve, segCount, 0.4, 12, false);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfffdf5,
      emissive: 0xfde047,
      emissiveIntensity: 0.9,
      roughness: 0.2
    });
    pathGroup.add(new THREE.Mesh(coreGeo, coreMat));

    const haloGeo = new THREE.TubeGeometry(activeCurve, segCount, 0.78, 12, false);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    pathGroup.add(new THREE.Mesh(haloGeo, haloMat));
  } else {
    activeCurve = null;
    activeCurveLength = 1;
  }

  routePulseOrbs = [];
  if (activeCurve && activeRoutePoints.length >= 2) {
    const orbCount = Math.min(18, Math.max(5, Math.floor(activeCurveLength / 24)));
    const orbGeo = new THREE.SphereGeometry(0.46, 12, 12);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < orbCount; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.userData.phase = i / orbCount;
      pathGroup.add(orb);
      routePulseOrbs.push(orb);
    }
  }

  const pinGeo = new THREE.SphereGeometry(1.0, 20, 20);
  const startPin = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const endPin = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));

  startPin.position.copy(activeRoutePoints[0]);
  endPin.position.copy(activeRoutePoints[activeRoutePoints.length - 1]);
  pathGroup.add(startPin, endPin);

  // Pulsing beacon ring around destination for clearer visual guidance on phone
  const beaconGeo = new THREE.RingGeometry(1.1, 1.75, 32);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  destBeaconRing = new THREE.Mesh(beaconGeo, beaconMat);
  destBeaconRing.rotation.x = -Math.PI / 2;
  destBeaconRing.position.set(
    activeRoutePoints[activeRoutePoints.length - 1].x,
    activeRoutePoints[activeRoutePoints.length - 1].y + 0.12,
    activeRoutePoints[activeRoutePoints.length - 1].z
  );
  pathGroup.add(destBeaconRing);

  walkDistance = 0;
  navSmoothCamY = null;
  isPaused = false;
  pauseBtn.textContent = '❚❚';
  if (liveNavPauseBtn) liveNavPauseBtn.textContent = '❚❚ Pause';

  const startPos = activeRoutePoints[0];
  const avatar = getActiveAvatar();
  avatar.position.copy(startPos);
  setNavCamMode('3p');
  syncActiveCharacterVisibility();

  if (liveNavCard) {
    liveNavCard.classList.toggle('visible', appMode === 'nav');
    if (liveNavRouteEl) {
      liveNavRouteEl.textContent = selectedChar === 'zoro'
        ? `${getShortRoomName(start)} → ??? (Zoro)`
        : `${getShortRoomName(start)} → ${getShortRoomName(end)}`;
    }
    if (liveNavPctEl) liveNavPctEl.textContent = '0%';
    if (liveNavFillEl) liveNavFillEl.style.width = '0%';
  }

  if (isMobile) {
    setDrawerCollapsed(true);
  }

  if (selectedChar === 'zoro') {
    speechEl.innerHTML = `<strong>Roronoa Zoro (The Lost Man)</strong> says: "Leave it to me, I know a shortcut to <strong>${getShortRoomName(end)}</strong>..."`;
  } else {
    speechEl.innerHTML = `<strong>${getActiveLabel()}</strong> is leading you from <strong>${getShortRoomName(start)}</strong> to <strong>${getShortRoomName(end)}</strong>!`;
  }
  progressEl.textContent = '0%';
}

function triggerRoute() {
  const start = startSelect.value;
  const end = endSelect.value;

  if (selectedChar === 'zoro') {
    const zoroPlan = buildZoroLostRoute(start, end);
    if (!zoroPlan.points.length) {
      for (const av of Object.values(avatarsByKey)) av.visible = false;
      activeCurve = null;
      progressEl.textContent = 'Lost!';
      speechEl.textContent = `Zoro got completely lost before even starting.`;
      return;
    }

    zoroRouteState = {
      isLost: true,
      stoppedAtWall: zoroPlan.stoppedAtWall,
      actualDest: zoroPlan.actualDest
    };

    renderPath(zoroPlan.route, start, end, zoroPlan.points);
    stepAnchors = buildHumanDirections(zoroPlan.route, start, zoroPlan.actualDest);
    if (zoroPlan.stoppedAtWall) {
      stepAnchors[stepAnchors.length - 1] = {
        text: `Walk straight into a solid wall and stop.`,
        point: zoroPlan.points[zoroPlan.points.length - 1]
      };
    }

    outputEl.innerHTML = `
      <div class="meta">${getShortRoomName(start)} → ??? (Zoro — Fun Only)</div>
      <ol class="step-list">
        ${stepAnchors.map((s, idx) => `<li class="step-item" data-step="${idx}">${s.text}</li>`).join('')}
      </ol>
    `;
  } else {
    zoroRouteState = { isLost: false, stoppedAtWall: false, actualDest: end };
    const route = findShortestPath(adj, start, end);

    if (!route.length) {
      for (const av of Object.values(avatarsByKey)) av.visible = false;
      activeCurve = null;
      progressEl.textContent = 'No Route';
      speechEl.textContent = `Hmm, I don't have a connected walkway between ${getShortRoomName(start)} and ${getShortRoomName(end)} yet.`;
      outputEl.innerHTML = `<div class="meta">Route Unavailable</div>No connected walkway found between those two rooms.`;
      return;
    }

    renderPath(route, start, end);
    stepAnchors = buildHumanDirections(route, start, end);

    outputEl.innerHTML = `
      <div class="meta">${getShortRoomName(start)} → ${getShortRoomName(end)}</div>
      <ol class="step-list">
        ${stepAnchors.map((s, idx) => `<li class="step-item" data-step="${idx}">${s.text}</li>`).join('')}
      </ol>
    `;
  }

  outputEl.querySelectorAll('.step-item').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = Number(el.dataset.step);
      const anchor = stepAnchors[idx];
      if (!anchor) return;
      setNavCamMode('free');
      applyFloorAndGhostState(currentFloorMode, anchor.point.y);
      controls.target.copy(anchor.point);
      camera.position.set(anchor.point.x + 14, anchor.point.y + 11, anchor.point.z + 14);
      controls.update();
    });
  });
}

findBtn.addEventListener('click', triggerRoute);

swapBtn.addEventListener('click', () => {
  const temp = startSelect.value;
  startSelect.value = endSelect.value;
  endSelect.value = temp;
  triggerRoute();
});

pauseBtn.addEventListener('click', () => {
  isPaused = !isPaused;
  pauseBtn.textContent = isPaused ? '▶' : '❚❚';
  if (liveNavPauseBtn) liveNavPauseBtn.textContent = isPaused ? '▶ Play' : '❚❚ Pause';
});

replayBtn.addEventListener('click', () => {
  if (!activeRoutePoints.length) return;
  if (selectedChar === 'zoro') {
    triggerRoute();
    return;
  }
  walkDistance = 0;
  navSmoothCamY = null;
  isPaused = false;
  pauseBtn.textContent = '❚❚';
  if (liveNavPauseBtn) liveNavPauseBtn.textContent = '❚❚ Pause';
  const avatar = getActiveAvatar();
  avatar.position.copy(activeRoutePoints[0]);
  syncActiveCharacterVisibility();
  progressEl.textContent = '0%';
  speechEl.textContent = `Let's walk that route again with ${getActiveLabel()}!`;
});

function setFloorMode(mode) {
  currentFloorMode = mode;
  Object.entries(floorButtons).forEach(([key, btn]) => {
    if (btn) btn.classList.toggle('active', key === mode);
  });
  const avatar = getActiveAvatar();
  applyFloorAndGhostState(currentFloorMode, avatar.visible ? avatar.position.y : null, true);
}

if (floorButtons.all) floorButtons.all.addEventListener('click', () => setFloorMode('all'));
if (floorButtons['5']) floorButtons['5'].addEventListener('click', () => setFloorMode('5'));
if (floorButtons['6']) floorButtons['6'].addEventListener('click', () => setFloorMode('6'));

ghostBtn.addEventListener('click', () => {
  ghostWalls = !ghostWalls;
  ghostBtn.classList.toggle('active', ghostWalls);
  const avatar = getActiveAvatar();
  applyFloorAndGhostState(currentFloorMode, avatar.visible ? avatar.position.y : null, true);
});

signsBtn.addEventListener('click', () => {
  showDoorSigns = !showDoorSigns;
  signsBtn.classList.toggle('active', showDoorSigns);
  const avatar = getActiveAvatar();
  applyFloorAndGhostState(currentFloorMode, avatar.visible ? avatar.position.y : null, true);
});

document.getElementById('view-iso').addEventListener('click', () => setCameraOverview(false));
document.getElementById('view-top').addEventListener('click', () => setCameraOverview(true));
document.getElementById('view-route').addEventListener('click', () => {
  setNavCamMode('free');
  focusOnActiveRoute();
});
document.getElementById('view-guide').addEventListener('click', () => {
  setNavCamMode('free');
  focusAtGuide();
});

const keysPressed = new Set();
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  keysPressed.add(key);

  if (key === 'v') {
    if (appMode === 'roam') {
      setRoamCamMode(roamCamMode === '3p' ? '1p' : '3p');
    } else {
      setNavCamMode(navCamMode === '1p' ? '3p' : '1p');
    }
  }

  if (key === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
      toggleAppFullscreen();
    }
  }

  if (appMode === 'roam' && e.code === 'Space' && roamState.grounded) {
    roamState.velY = 7.8;
    roamState.grounded = false;
  }
});
window.addEventListener('keyup', (e) => keysPressed.delete(e.key.toLowerCase()));

window.addEventListener('resize', () => {
  camera.fov = getResponsiveFov();
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function shortestAngleDiff(current, target) {
  let diff = (target - current + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

function animateLimbs(group, isMoving, speedMult = 1, dt = 0.016, stateHint = {}) {
  const glbKey = group.userData?.glbKey;
  const rigData = glbKey ? charRigDataByKey[glbKey] : null;
  if (!rigData) return;

  const { mixer, mapped } = rigData;
  let next = mapped.idle;
  if (stateHint.jumping && mapped.jump) next = mapped.jump;
  else if (isMoving && stateHint.sprinting && mapped.sprint) next = mapped.sprint;
  else if (isMoving && mapped.walk) next = mapped.walk;
  else if (isMoving && mapped.sprint) next = mapped.sprint;

  if (next && next !== rigData.activeAction) {
    next.reset().setEffectiveTimeScale(speedMult).setEffectiveWeight(1).play();
    if (rigData.activeAction) {
      next.crossFadeFrom(rigData.activeAction, 0.14, true);
    }
    rigData.activeAction = next;
  }
  if (rigData.activeAction) {
    rigData.activeAction.setEffectiveTimeScale(isMoving ? speedMult : 1);
  }
  mixer.update(dt);
}

// Pre-allocated scratch vectors to eliminate per-frame garbage collection stutters
const _downDir = new THREE.Vector3(0, -1, 0);
const _rayOrigin = new THREE.Vector3();
const _fwdVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _sideVec = new THREE.Vector3();
const _faceNorm = new THREE.Vector3();
const _eyePos = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _camBackDir = new THREE.Vector3();
const _shoulderPivot = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _aheadPoint = new THREE.Vector3();
const _navPivot = new THREE.Vector3();
const _navBehind = new THREE.Vector3();
const _navLook = new THREE.Vector3();
const _navViewDir = new THREE.Vector3();

// Spatial AABB pre-filter: tests only building meshes whose bounds overlap the local ray volume
function collectNearbyMeshesXZ(x, z, padXZ, minY, maxY) {
  _nearbyMeshes.length = 0;
  for (let i = 0; i < buildingMeshBounds.length; i++) {
    const b = buildingMeshBounds[i];
    if (
      b.maxX >= x - padXZ && b.minX <= x + padXZ &&
      b.maxZ >= z - padXZ && b.minZ <= z + padXZ &&
      b.maxY >= minY && b.minY <= maxY
    ) {
      _nearbyMeshes.push(b.mesh);
    }
  }
  return _nearbyMeshes;
}

function sampleGroundHeight(x, z, refY) {
  const candidates = collectNearbyMeshesXZ(x, z, 0.2, refY - 22.0, refY + 3.4);
  if (candidates.length === 0) return null;
  _rayOrigin.set(x, refY + 3.2, z);
  raycaster.set(_rayOrigin, _downDir);
  raycaster.far = 26.0;
  const gHits = raycaster.intersectObjects(candidates, false);
  raycaster.far = Infinity;
  return gHits.length > 0 ? gHits[0].point.y : null;
}

function isNearAnyStair(pos) {
  for (const sp of stairWorldPositions) {
    const dx = pos.x - sp.x;
    const dz = pos.z - sp.z;
    if (dx * dx + dz * dz < 14 * 14) return true;
  }
  return false;
}

function updateFreeRoam(dt) {
  if (buildingMeshes.length === 0) return;

  const avatar = getActiveAvatar();
  const turnSpeed = 1.9;
  if (keysPressed.has('q')) {
    roamState.yaw += turnSpeed * dt;
    roamState.manualLookCooldown = 1.2;
  }
  if (keysPressed.has('e')) {
    roamState.yaw -= turnSpeed * dt;
    roamState.manualLookCooldown = 1.2;
  }

  roamState.manualLookCooldown = Math.max(0, roamState.manualLookCooldown - dt);

  // Compute raw directional input first so backward movement can latch its world heading
  let rawFwd = 0;
  let rawRight = 0;
  if (keysPressed.has('w') || keysPressed.has('arrowup')) rawFwd += 1;
  if (keysPressed.has('s') || keysPressed.has('arrowdown')) rawFwd -= 1;
  if (keysPressed.has('d') || keysPressed.has('arrowright')) rawRight += 1;
  if (keysPressed.has('a') || keysPressed.has('arrowleft')) rawRight -= 1;
  if (Math.abs(joyInput.y) > 0.08) rawFwd += joyInput.y;
  if (Math.abs(joyInput.x) > 0.08) rawRight += joyInput.x;

  // Latch movement basis yaw while holding backward so the camera auto-swing NEVER drags
  // the character in circles (breaks the 180-degree camera-vs-movement feedback loop)
  const isInputReversing = rawFwd < -0.25;
  if (isInputReversing && roamCamMode !== '1p') {
    if (!roamState.reverseLatch.active) {
      roamState.reverseLatch.active = true;
      roamState.reverseLatch.basisYaw = roamState.yaw;
    }
  } else {
    roamState.reverseLatch.active = false;
  }

  const moveBasisYaw = roamState.reverseLatch.active ? roamState.reverseLatch.basisYaw : roamState.yaw;
  _fwdVec.set(-Math.sin(moveBasisYaw), 0, -Math.cos(moveBasisYaw));
  _rightVec.set(Math.cos(moveBasisYaw), 0, -Math.sin(moveBasisYaw));

  _moveVec.set(0, 0, 0);
  if (Math.abs(rawFwd) > 0.001) _moveVec.addScaledVector(_fwdVec, rawFwd);
  if (Math.abs(rawRight) > 0.001) _moveVec.addScaledVector(_rightVec, rawRight);

  const isMoving = _moveVec.lengthSq() > 0.001;
  const isSprinting = keysPressed.has('shift') || mobileSprint;
  const speed = isSprinting ? ROAM_SPRINT_SPEED : ROAM_WALK_SPEED;
  const onStairs = isNearAnyStair(roamState.pos);

  if (isMoving) {
    _moveVec.normalize();

    _sideVec.set(-_moveVec.z, 0, _moveVec.x);
    let blocked = false;
    const lateralOffsets = liteMode ? [0] : [0, -0.52, 0.52];
    const checkHeights = onStairs ? [1.85, 2.55] : [1.55, 2.35];
    const wallCandidates = collectNearbyMeshesXZ(
      roamState.pos.x,
      roamState.pos.z,
      2.6,
      roamState.pos.y - 0.5,
      roamState.pos.y + 4.0
    );

    if (wallCandidates.length > 0) {
      raycaster.far = 0.85;
      for (const h of checkHeights) {
        if (blocked) break;
        for (const lat of lateralOffsets) {
          _rayOrigin.set(
            roamState.pos.x + _sideVec.x * lat,
            roamState.pos.y + h,
            roamState.pos.z + _sideVec.z * lat
          );
          raycaster.set(_rayOrigin, _moveVec);
          const hits = raycaster.intersectObjects(wallCandidates, false);
          for (const hit of hits) {
            if (hit.distance >= 0.82) break;
            if (hit.face) {
              _faceNorm.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
              if (Math.abs(_faceNorm.y) > 0.45) continue;
            }
            blocked = true;
            break;
          }
          if (blocked) break;
        }
      }
      raycaster.far = Infinity;
    }

    const stepX = roamState.pos.x + _moveVec.x * speed * dt;
    const stepZ = roamState.pos.z + _moveVec.z * speed * dt;

    if (!blocked) {
      const yA = sampleGroundHeight(stepX, stepZ, roamState.pos.y);
      const yB = sampleGroundHeight(roamState.pos.x + _moveVec.x * 1.2, roamState.pos.z + _moveVec.z * 1.2, roamState.pos.y);
      const yC = liteMode
        ? null
        : sampleGroundHeight(roamState.pos.x + _moveVec.x * 2.0, roamState.pos.z + _moveVec.z * 2.0, roamState.pos.y);
      let bestAhead = null;
      if (yA !== null) bestAhead = yA;
      if (yB !== null && (bestAhead === null || yB > bestAhead)) bestAhead = yB;
      if (yC !== null && (bestAhead === null || yC > bestAhead)) bestAhead = yC;

      if (bestAhead !== null && bestAhead < -1.1) {
        blocked = true;
        showComingSoonToast('Coming Soon — Floors 1 & 2 are locked');
      } else if (bestAhead !== null && bestAhead > 21.6) {
        blocked = true;
        showComingSoonToast('Coming Soon — Floors 5, 6 & 7 are locked');
      } else if (onStairs && bestAhead === null) {
        blocked = true;
        showComingSoonToast(roamState.pos.y < 6.0 ? 'Coming Soon — Floors 1 & 2 are locked' : 'Coming Soon — Floors 5, 6 & 7 are locked');
      } else if (!onStairs && (bestAhead === null || roamState.pos.y - bestAhead > 2.8)) {
        blocked = true;
      }
    }

    if (!blocked) {
      roamState.pos.x = stepX;
      roamState.pos.z = stepZ;
    }

    // Smoothly turn character toward travel direction
    const avatarTargetYaw = Math.atan2(_moveVec.x, _moveVec.z);
    avatar.rotation.y += shortestAngleDiff(avatar.rotation.y, avatarTargetYaw) * Math.min(1, dt * 15);

    // Camera alignment to movement (non-inverted, zero-circling)
    const desiredCamYaw = Math.atan2(-_moveVec.x, -_moveVec.z);

    if (isInputReversing) {
      roamState.reverseHoldTime += dt;
      roamState.moveHoldTime = 0;
    } else {
      roamState.moveHoldTime += dt;
      roamState.reverseHoldTime = 0;
    }

    if (roamCamMode !== '1p' && roamState.manualLookCooldown <= 0) {
      if (isMobile) {
        if (isInputReversing && roamState.reverseHoldTime >= camConfig.autoAlignDelayMobileReverse) {
          roamState.yaw += shortestAngleDiff(roamState.yaw, desiredCamYaw) * Math.min(1, dt * 4.4);
        } else if (!isInputReversing && roamState.moveHoldTime >= camConfig.autoAlignDelayMobileMove) {
          const turnGain = rawFwd > 0.2 ? 5.2 : 2.8;
          roamState.yaw += shortestAngleDiff(roamState.yaw, desiredCamYaw) * Math.min(1, dt * turnGain);
        }
      } else {
        if (isInputReversing && roamState.reverseHoldTime >= camConfig.autoAlignDelayDesktopReverse) {
          roamState.yaw += shortestAngleDiff(roamState.yaw, desiredCamYaw) * Math.min(1, dt * 2.6);
        } else if (rawFwd > 0.15 && Math.abs(rawRight) > 0.15 && roamState.moveHoldTime >= camConfig.autoAlignDelayDesktopMove) {
          roamState.yaw += shortestAngleDiff(roamState.yaw, desiredCamYaw) * Math.min(1, dt * 1.4);
        }
      }
    }
  } else {
    roamState.moveHoldTime = 0;
    roamState.reverseHoldTime = 0;
    roamState.reverseLatch.active = false;
    if (roamCamMode === '1p') {
      avatar.rotation.y = roamState.yaw + Math.PI;
    }
  }

  // Skip heavy ground raycasts when standing completely still on a solid floor
  if (isMoving || !roamState.grounded || Math.abs(roamState.velY) > 0.001) {
    roamState.velY -= 24 * dt;
    roamState.pos.y += roamState.velY * dt;

    const footR = 1.25;
    const diag = footR * 0.72;
    const samplePoints = liteMode
      ? [
          [roamState.pos.x, roamState.pos.z],
          [roamState.pos.x + footR, roamState.pos.z],
          [roamState.pos.x - footR, roamState.pos.z],
          [roamState.pos.x, roamState.pos.z + footR],
          [roamState.pos.x, roamState.pos.z - footR]
        ]
      : [
          [roamState.pos.x, roamState.pos.z],
          [roamState.pos.x + footR, roamState.pos.z],
          [roamState.pos.x - footR, roamState.pos.z],
          [roamState.pos.x, roamState.pos.z + footR],
          [roamState.pos.x, roamState.pos.z - footR],
          [roamState.pos.x + diag, roamState.pos.z + diag],
          [roamState.pos.x - diag, roamState.pos.z + diag],
          [roamState.pos.x + diag, roamState.pos.z - diag],
          [roamState.pos.x - diag, roamState.pos.z - diag]
        ];
    if (isMoving) {
      samplePoints.push([roamState.pos.x + _moveVec.x * 1.4, roamState.pos.z + _moveVec.z * 1.4]);
    }

    const maxStepUp = onStairs ? 2.4 : 1.85;
    let targetFloorY = null;
    for (let i = 0; i < samplePoints.length; i++) {
      const y = sampleGroundHeight(samplePoints[i][0], samplePoints[i][1], roamState.pos.y);
      if (y !== null && y - roamState.pos.y <= maxStepUp) {
        if (targetFloorY === null || y > targetFloorY) {
          targetFloorY = y;
        }
      }
    }

    if (targetFloorY !== null) {
      targetFloorY = THREE.MathUtils.clamp(targetFloorY, -0.8, 21.4);
      const heightDiff = targetFloorY - roamState.pos.y;
      if (roamState.grounded && heightDiff <= maxStepUp && heightDiff >= -2.2) {
        roamState.pos.y = THREE.MathUtils.lerp(roamState.pos.y, targetFloorY, 0.55);
        roamState.velY = 0;
        roamState.lastSafePos.copy(roamState.pos);
      } else if (roamState.pos.y <= targetFloorY + 0.05 && roamState.velY <= 0) {
        roamState.pos.y = targetFloorY;
        roamState.velY = 0;
        roamState.grounded = true;
        roamState.lastSafePos.copy(roamState.pos);
      }
    } else if (roamState.pos.y < -1.5) {
      roamState.pos.copy(roamState.lastSafePos);
      roamState.velY = 0;
      roamState.grounded = true;
    }
  }

  // Update floating HUD floor badge & subtle transition indicator
  if (hudFloorText) {
    const floorSplitY = modelCenter.y + modelSize.y * 0.08;
    const currentFlr = roamState.pos.y >= floorSplitY ? 'Floor 4' : 'Floor 3';
    if (hudFloorText.textContent !== currentFlr) {
      hudFloorText.textContent = currentFlr;
      if (lastAnnouncedFloor && lastAnnouncedFloor !== currentFlr) {
        showFloorTransitionToast(`Now on ${currentFlr}`);
      }
      lastAnnouncedFloor = currentFlr;
    }
  }

  avatar.position.copy(roamState.pos);
  animateLimbs(avatar, isMoving, isSprinting ? 1.5 : 1.0, dt, {
    sprinting: isSprinting,
    jumping: !roamState.grounded
  });

  const eyeHeight = avatar.userData.eyeHeight || 4.32;
  _eyePos.set(roamState.pos.x, roamState.pos.y + eyeHeight, roamState.pos.z);

  if (roamCamMode === '1p') {
    camera.position.copy(_eyePos);
    _lookDir.set(
      -Math.sin(roamState.yaw) * Math.cos(roamState.pitch),
      -Math.sin(roamState.pitch),
      -Math.cos(roamState.yaw) * Math.cos(roamState.pitch)
    ).normalize();
    _aheadPoint.copy(_eyePos).add(_lookDir);
    camera.lookAt(_aheadPoint);
    return;
  }

  if (isMobile) {
    const clampedPitch = THREE.MathUtils.clamp(roamState.pitch, -0.5, 0.85);
    _camBackDir.set(
      Math.sin(roamState.yaw) * Math.cos(clampedPitch),
      Math.sin(clampedPitch) + 0.14,
      Math.cos(roamState.yaw) * Math.cos(clampedPitch)
    ).normalize();

    _rightVec.set(Math.cos(roamState.yaw), 0, -Math.sin(roamState.yaw));
    _shoulderPivot.set(roamState.pos.x, roamState.pos.y + eyeHeight * 0.92, roamState.pos.z)
      .addScaledVector(_rightVec, camConfig.mobileShoulderRight);

    const desiredDist = isSprinting && isMoving ? camConfig.mobileDistanceSprint : camConfig.mobileDistanceWalk;
    const camCandidates = collectNearbyMeshesXZ(_eyePos.x, _eyePos.z, desiredDist + 2.0, _eyePos.y - 6.0, _eyePos.y + 8.0);
    let safeDist = desiredDist;
    if (camCandidates.length > 0) {
      raycaster.set(_eyePos, _camBackDir);
      raycaster.far = desiredDist;
      const wallHits = raycaster.intersectObjects(camCandidates, false);
      raycaster.far = Infinity;
      if (wallHits.length > 0 && wallHits[0].distance < desiredDist) {
        safeDist = Math.max(1.4, wallHits[0].distance - 0.5);
      }
    }

    _desiredCamPos.copy(_shoulderPivot).addScaledVector(_camBackDir, safeDist);
    if (!camConfig.initialized) {
      camera.position.copy(_desiredCamPos);
      camConfig.initialized = true;
    } else {
      camera.position.lerp(_desiredCamPos, 0.28);
    }

    _aheadPoint.set(
      roamState.pos.x - Math.sin(roamState.yaw) * 12.0,
      roamState.pos.y + eyeHeight * 0.86 - Math.sin(clampedPitch) * 4.5,
      roamState.pos.z - Math.cos(roamState.yaw) * 12.0
    );
    camera.lookAt(_aheadPoint);
  } else {
    const desiredDist = camConfig.desktopDistance;
    const clampedPitch = THREE.MathUtils.clamp(roamState.pitch, -0.85, 0.85);
    _camBackDir.set(
      Math.sin(roamState.yaw) * Math.cos(clampedPitch),
      Math.sin(clampedPitch) + 0.08,
      Math.cos(roamState.yaw) * Math.cos(clampedPitch)
    ).normalize();

    const camCandidates = collectNearbyMeshesXZ(_eyePos.x, _eyePos.z, desiredDist + 2.0, _eyePos.y - 6.0, _eyePos.y + 8.0);
    let safeDist = desiredDist;
    if (camCandidates.length > 0) {
      raycaster.set(_eyePos, _camBackDir);
      raycaster.far = desiredDist;
      const wallHits = raycaster.intersectObjects(camCandidates, false);
      raycaster.far = Infinity;
      if (wallHits.length > 0 && wallHits[0].distance < desiredDist) {
        safeDist = Math.max(1.4, wallHits[0].distance - 0.5);
      }
    }

    _desiredCamPos.copy(_eyePos).addScaledVector(_camBackDir, safeDist);
    if (!camConfig.initialized) {
      camera.position.copy(_desiredCamPos);
      camConfig.initialized = true;
    } else {
      camera.position.lerp(_desiredCamPos, 0.25);
    }

    _aheadPoint.set(
      roamState.pos.x - Math.sin(roamState.yaw) * 14.0,
      roamState.pos.y + eyeHeight * 0.92 - Math.sin(clampedPitch) * 6.0,
      roamState.pos.z - Math.cos(roamState.yaw) * 14.0
    );
    camera.lookAt(_aheadPoint);
  }
}

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  if (document.hidden) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  if (appMode === 'roam') {
    updateFreeRoam(dt);
    renderer.render(scene, camera);
    return;
  }

  if (activeCurve && activeRoutePoints.length) {
    const avatar = getActiveAvatar();
    const isMoving = !isPaused && walkDistance < activeCurveLength;
    if (isMoving) {
      walkDistance = Math.min(activeCurveLength, walkDistance + dt * GUIDED_WALK_SPEED);
    }

    const u = Math.min(1, walkDistance / activeCurveLength);
    const pos = activeCurve.getPointAt(u);
    const tangent = activeCurve.getTangentAt(Math.min(1, u + 0.01)).normalize();
    const smoothAheadTangent = activeCurve.getTangentAt(Math.min(1, u + 0.035)).normalize();

    // Animate glowing directional orbs along the route path
    if (routePulseOrbs.length > 0) {
      for (const orb of routePulseOrbs) {
        const tOrb = (orb.userData.phase + elapsed * 0.14) % 1;
        const oPos = activeCurve.getPointAt(tOrb);
        orb.position.set(oPos.x, oPos.y + 0.35, oPos.z);
        const pulse = 0.8 + Math.sin(elapsed * 5.0 + orb.userData.phase * Math.PI * 2) * 0.25;
        orb.scale.setScalar(pulse);
      }
    }
    if (destBeaconRing) {
      const bScale = 1.0 + Math.sin(elapsed * 3.8) * 0.22;
      destBeaconRing.scale.set(bScale, bScale, 1);
      destBeaconRing.material.opacity = 0.52 + Math.sin(elapsed * 3.8) * 0.28;
    }

    avatar.position.copy(pos);
    animateLimbs(avatar, isMoving, 1.2, isPaused ? 0 : dt, {
      sprinting: false,
      jumping: false
    });

    if (tangent.lengthSq() > 0.0001) {
      const lookTarget = pos.clone().add(tangent);
      lookTarget.y = avatar.position.y;
      avatar.lookAt(lookTarget);
    }

    const pct = Math.round(u * 100);
    progressEl.textContent = u >= 1 ? 'Arrived!' : `${pct}%`;

    // Update live Turn-by-Turn Navigation Card
    if (liveNavCard && appMode === 'nav') {
      liveNavCard.classList.add('visible');
      if (liveNavPctEl) liveNavPctEl.textContent = u >= 1 ? 'Arrived!' : `${pct}%`;
      if (liveNavFillEl) liveNavFillEl.style.width = `${pct}%`;
      if (liveNavStepEl && stepAnchors.length > 0) {
        const stepIdx = u >= 1
          ? stepAnchors.length - 1
          : Math.min(stepAnchors.length - 1, Math.floor(u * stepAnchors.length));
        liveNavStepEl.innerHTML = stepAnchors[stepIdx].text;
      }
    }

    if (hudFloorText) {
      const floorSplitY = modelCenter.y + modelSize.y * 0.08;
      const currentNavFlr = pos.y >= floorSplitY ? 'Floor 4' : 'Floor 3';
      if (hudFloorText.textContent !== currentNavFlr) {
        hudFloorText.textContent = currentNavFlr;
        if (lastAnnouncedFloor && lastAnnouncedFloor !== currentNavFlr) {
          showFloorTransitionToast(`Navigating onto ${currentNavFlr}`);
        }
        lastAnnouncedFloor = currentNavFlr;
      }
    }

    if (u >= 1) {
      if (selectedChar === 'zoro' && zoroRouteState.isLost) {
        if (zoroRouteState.stoppedAtWall) {
          speechEl.innerHTML = `<strong>Zoro (The Lost Man)</strong> stopped right in front of a wall: "What? This door wasn't here a second ago..." (Tap <strong>↺</strong>)`;
        } else {
          speechEl.innerHTML = `<strong>Zoro (The Lost Man)</strong> confidently arrived at <strong>${getShortRoomName(zoroRouteState.actualDest)}</strong> instead of <strong>${getShortRoomName(endSelect.value)}</strong>!`;
        }
      } else {
        speechEl.innerHTML = `<strong>${getActiveLabel()}</strong> arrived at <strong>${getShortRoomName(endSelect.value)}</strong>! Hit <strong>↺</strong> to replay.`;
      }
    }

    const eyeHeight = avatar.userData.eyeHeight || 4.32;
    const baseYaw = Math.atan2(smoothAheadTangent.x, smoothAheadTangent.z);
    const viewYaw = baseYaw + navLookOffset.yaw;
    _navViewDir.set(Math.sin(viewYaw), 0, Math.cos(viewYaw)).normalize();

    if (navCamMode === '3p') {
      applyFloorAndGhostState(currentFloorMode, pos.y);
      if (navSmoothCamY === null) navSmoothCamY = pos.y;
      navSmoothCamY = THREE.MathUtils.lerp(navSmoothCamY, pos.y, Math.min(1, dt * 6.5));

      const elevBias = isMobile ? 0.22 : 0.14;
      _navPivot.set(pos.x, navSmoothCamY + eyeHeight * (isMobile ? 0.98 : 0.92), pos.z);
      _navBehind.set(-_navViewDir.x, elevBias + navLookOffset.pitch * 0.5, -_navViewDir.z).normalize();

      let camDist = isMobile ? 8.4 : 8.8;
      const camCandidates = collectNearbyMeshesXZ(_navPivot.x, _navPivot.z, camDist + 2.0, _navPivot.y - 6.0, _navPivot.y + 8.0);
      if (camCandidates.length > 0) {
        raycaster.set(_navPivot, _navBehind);
        raycaster.far = camDist;
        const hits = raycaster.intersectObjects(camCandidates, false);
        raycaster.far = Infinity;
        if (hits.length > 0 && hits[0].distance < camDist) {
          camDist = Math.max(1.4, hits[0].distance - 0.5);
        }
      }

      _desiredCamPos.copy(_navPivot).addScaledVector(_navBehind, camDist);
      camera.position.lerp(_desiredCamPos, isMobile ? 0.14 : 0.18);
      _navLook.set(
        pos.x + _navViewDir.x * 13.0,
        navSmoothCamY + eyeHeight * 0.90 + smoothAheadTangent.y * 3.2 - navLookOffset.pitch * 4.0,
        pos.z + _navViewDir.z * 13.0
      );
      camera.lookAt(_navLook);
    } else if (navCamMode === '1p') {
      applyFloorAndGhostState(currentFloorMode, null);
      _eyePos.set(pos.x, pos.y + eyeHeight, pos.z);
      _navLook.set(
        _eyePos.x + _navViewDir.x * 12.0,
        _eyePos.y + tangent.y * 5.0 - navLookOffset.pitch * 5.0,
        _eyePos.z + _navViewDir.z * 12.0
      );
      camera.position.lerp(_eyePos, 0.25);
      camera.lookAt(_navLook);
    }
  }

  if (navCamMode === 'free') {
    controls.update();
  }
  renderer.render(scene, camera);
}
animate();
