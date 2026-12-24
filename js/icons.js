// XP-style icons, drawn for this site.
import { esc, safeColor } from '../core/store.js';
import { glyph } from '../core/glyphs.js';

let uid = 0;
const svg = (art, defs = '') => `<svg viewBox="0 0 48 48" class="icon" aria-hidden="true">${defs ? `<defs>${defs}</defs>` : ''}${art}</svg>`;
const lg = (id, a, b, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const rg = (id, a, b) => `<radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
const make = (fn) => () => { const k = `x${uid++}`; return fn(k); };
const folderArt = (k) => `<path d="M4 12q0-3 3-3h11l4 4h17q3 0 3 3v4H4z" fill="url(#${k}a)" stroke="#a97400"/><path d="M4 19h40l-3 19q-.5 2-3 2H7q-3 0-3-3z" fill="url(#${k}b)" stroke="#b98409"/><path d="M5.500 20.500h37" stroke="#fff" stroke-opacity=".8"/>`;
const folderDefs = (k) => lg(`${k}a`, '#ffe38a', '#e9ac25') + lg(`${k}b`, '#fff3b4', '#f7c545');

/** Four petals in the site colours. */
export const PETALS = (cls = 'petals') => {
  const k = `x${uid++}`;
  const petal = (c, r) => `<path transform="rotate(${r} 24 24)" d="M22.500 22.500C11 24 5 18 5.500 5.500 18 5 24 11 22.500 22.500z" fill="url(#${k}${c})"/><path transform="rotate(${r} 24 24)" d="M8 8c7 0 11 3 12.500 8" stroke="#fff" stroke-opacity=".55" stroke-width="1.600" fill="none" stroke-linecap="round"/>`;
  return `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true"><defs>${lg(`${k}r`, '#ff9a5a', '#d9380b', 1)}${lg(`${k}g`, '#b8e35a', '#3d940c', 1)}${lg(`${k}y`, '#ffe98a', '#efa500', 1)}${lg(`${k}b`, '#8fc3ff', '#1a50c8', 1)}</defs>${petal('r', 0)}${petal('g', 90)}${petal('y', 180)}${petal('b', 270)}</svg>`;
};

export const ICONS = {
  computer: make((k) => svg(`<path d="M9 6h30q2 0 2 2v21q0 2-2 2H9q-2 0-2-2V8q0-2 2-2z" fill="url(#${k}c)" stroke="#7c8596"/><rect x="10.500" y="9.500" width="27" height="17.500" rx="1" fill="url(#${k}s)" stroke="#33507f"/><path d="M11 21q8-7 14-3t12-4v13H11z" fill="#4fae2c" opacity=".9"/><path d="M19 31h10l2 5H17z" fill="#aeb7c6"/><path d="M8 36h32l4 6q0 1.500-2 1.500H6q-2 0-2-1.500z" fill="url(#${k}c)" stroke="#7c8596"/><path d="M10 38.500h22M9 41h24" stroke="#8d97a8"/>`, lg(`${k}c`, '#f8fafd', '#b8c1d0') + lg(`${k}s`, '#3f8df0', '#b6dcff'))),
  about: make((k) => svg(`<ellipse cx="24" cy="43" rx="17" ry="3" fill="#0003"/><path d="M7 41c0-11 7-16 17-16s17 5 17 16q-17 4-34 0z" fill="url(#${k}b)" stroke="#1d4f9f"/><path d="M19 25l5 8 5-8z" fill="#fff"/><circle cx="24" cy="15" r="9.500" fill="url(#${k}f)" stroke="#b87533"/><path d="M14.500 14C14 5 20 3.500 25 4c6 .5 9 4 8.500 10-3-1-5-3-6-5-3 3-8 5-13 5z" fill="#4a2c16"/>`, lg(`${k}b`, '#7db7ff', '#1f5fc4') + rg(`${k}f`, '#ffe3c2', '#efb27b'))),
  projects: make((k) => svg(`${folderArt(k)}<circle cx="33" cy="33" r="10" fill="url(#${k}g)" stroke="#0f3f96"/><path d="M23.500 33h19M33 23.500c6 6 6 13 0 19M33 23.500c-6 6-6 13 0 19" stroke="#fff" stroke-opacity=".85" fill="none" stroke-width="1.300"/>`, folderDefs(k) + rg(`${k}g`, '#a6d4ff', '#1b5fd0'))),
  folder: make((k) => svg(folderArt(k), folderDefs(k))),
  resume: make((k) => svg(`<path d="M10 4h20l9 9v31H10z" fill="url(#${k}p)" stroke="#7d8ba3"/><path d="M30 4v9h9z" fill="#d5dfef" stroke="#7d8ba3"/><rect x="14" y="10" width="10" height="11" fill="#cfe2ff" stroke="#6b8fc8"/><circle cx="19" cy="14" r="2.300" fill="#3f73c4"/><path d="M15 21c0-5 8-5 8 0z" fill="#3f73c4"/><path d="M27 17h8M27 20.500h8M14 26h21M14 30h21M14 34h21M14 38h13" stroke="#8796b0" stroke-width="1.500"/>`, lg(`${k}p`, '#fff', '#e3eaf6'))),
  contact: make((k) => svg(`<rect x="4" y="12" width="40" height="27" rx="1.500" fill="url(#${k}e)" stroke="#8c8052"/><path d="M4.500 38L19 25M43.500 38L29 25" stroke="#b5a873"/><path d="M4.500 13L24 30l19.500-17z" fill="#fffdf0" stroke="#8c8052" stroke-linejoin="round"/><circle cx="35.500" cy="35" r="8.500" fill="url(#${k}g)" stroke="#2f7a12"/><path d="M31 35h8M36 31l4 4-4 4" stroke="#fff" stroke-width="2.400" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, lg(`${k}e`, '#fffbe2', '#efe0a2') + rg(`${k}g`, '#b5ec7d', '#3b9a15'))),
  terminal: make((k) => svg(`<rect x="4" y="7" width="40" height="34" rx="2.500" fill="url(#${k}w)" stroke="#123b95"/><rect x="6.500" y="14" width="35" height="24.500" fill="#0a0a0a"/><path d="M11 20l6 4.500-6 4.500M20 30h9" stroke="#e9e9e9" stroke-width="2.400" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="36" y="9" width="3.500" height="3.500" rx=".8" fill="#e8502a"/>`, lg(`${k}w`, '#5e9bff', '#1c50c0'))),
  minesweeper: make((k) => svg(`<rect x="4" y="4" width="40" height="40" fill="#c0c0c0"/><path d="M4 44V4h40l-4 4H8v32z" fill="#fff"/><path d="M44 4v40H4l4-4h32V8z" fill="#7f7f7f"/><g stroke="#111" stroke-width="2.800" stroke-linecap="round"><path d="M24 11v26M11 24h26M15 15l18 18M33 15L15 33"/></g><circle cx="24" cy="24" r="9" fill="url(#${k}m)"/>`, rg(`${k}m`, '#aaa', '#0b0b0b'))),
  paint: make((k) => svg(`<path d="M9 17h24l-2.500 26h-19z" fill="url(#${k}c)" stroke="#5d6f8f"/><ellipse cx="21" cy="17" rx="12" ry="3.200" fill="#e7eefb" stroke="#5d6f8f"/><path d="M13 5l5 14" stroke="#d99a2b" stroke-width="3.500"/><path d="M12 9q-4-7 1-7 4 2 2.500 6z" fill="#d9331e"/><path d="M24 4l-2 15" stroke="#3f9a2a" stroke-width="3.500"/><path d="M22 7q0-6 3.500-5 3 3 .5 6z" fill="#2f6fd0"/><path d="M42 12L27 34" stroke="#c98526" stroke-width="4"/><path d="M29 29l4 3q-3 9-11 9 5-4 7-12z" fill="#8a3fb8" stroke="#5e2683"/>`, lg(`${k}c`, '#cfe0fb', '#7f9dcf', 1))),
  music: make((k) => svg(`<circle cx="24" cy="24" r="20" fill="url(#${k}o)" stroke="#11397f"/><circle cx="24" cy="24" r="14" fill="url(#${k}i)" stroke="#fff" stroke-opacity=".7"/><path d="M20 16.500v15l12-7.500z" fill="#fff"/><path d="M10 14q14-12 28 0" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none"/>`, lg(`${k}o`, '#ff9f43', '#2660c9') + rg(`${k}i`, '#8fd0ff', '#1552bd'))),
  bin: make((k) => svg(`<path d="M10 13h28l-4 29q-10 3.500-20 0z" fill="url(#${k}b)" stroke="#6d86a8"/><ellipse cx="24" cy="13" rx="14" ry="4" fill="#eaf3fd" stroke="#6d86a8"/><path d="M17 19l2 21M24 20v22M31 19l-2 21" stroke="#fff" stroke-opacity=".8" stroke-width="1.500"/><path d="M19 30l4-6 5 5M29 32h-9" stroke="#2f9a2a" stroke-width="2.600" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`, lg(`${k}b`, '#dbeafb', '#94b3d8', 1))),
  display: make((k) => svg(`<rect x="5" y="6" width="38" height="28" rx="2" fill="#e5ebf5" stroke="#7c8596"/><rect x="8" y="9" width="32" height="22" fill="url(#${k}s)"/><path d="M8 25q10-9 18-4t14-3v13H8z" fill="#5ab02f"/><path d="M18 34h12l2 6H16z" fill="#b6c0cf"/><rect x="12" y="40" width="24" height="3" rx="1.500" fill="#cdd5e2"/>`, lg(`${k}s`, '#2f7de0', '#c2e2ff'))),
  drive: make((k) => svg(`<path d="M5 20l6-8h26l6 8z" fill="#eef2f8" stroke="#7c8596"/><rect x="5" y="20" width="38" height="15" rx="2" fill="url(#${k}d)" stroke="#7c8596"/><rect x="9" y="25" width="17" height="4" rx="1" fill="#6c7689"/><circle cx="36" cy="27" r="2.500" fill="#58cf2b"/>`, lg(`${k}d`, '#e9eef6', '#a9b4c6'))),
};

/** A document sheet carrying the project's own colour and symbol. */
export const projectIcon = (p) => `<span class="picon">${svg('<path d="M9 3h22l9 9v33H9z" fill="#fff" stroke="#7d8ba3"/><path d="M31 3v9h9z" fill="#dbe4f1" stroke="#7d8ba3"/>')}<i style="background:${safeColor(p.color)}">${glyph(p.icon)}</i></span>`;

export const initials = (name) => esc(name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')) || '?';
