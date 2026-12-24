// Content loading and small helpers shared by the desktop and the editor.
export const DRAFT_KEY = 'portfolio:draft';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Only web, mail and same-site links may reach the page. */
export function safeUrl(url) {
  const u = String(url ?? '').trim();
  if (/^(https?:\/\/|mailto:)/i.test(u)) return u;
  return /^assets\/[\w./-]+$/.test(u) && !u.includes('..') ? u : '';
}

export const safeColor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#4a6fa5');

const arr = (v) => (Array.isArray(v) ? v : []);

/** Fill in anything missing so a partly edited file can never break the page. */
export function normalize(c = {}) {
  const p = c.profile || {};
  return {
    ...c,
    profile: { name: '', role: '', tagline: '', email: '', github: '', linkedin: '', location: '', photo: '', resume: '', ...p, about: arr(p.about) },
    projects: arr(c.projects).map((x) => ({ name: '', summary: '', repo: '', demo: '', icon: 'document', color: '#4a6fa5', hidden: false, ...x, highlights: arr(x.highlights), tags: arr(x.tags) })),
    experience: arr(c.experience),
    education: arr(c.education),
    skills: arr(c.skills).map((s) => ({ title: '', ...s, items: arr(s.items) })),
    music: arr(c.music),
    sites: c.sites || {},
  };
}

let version = '';
let draftFiles = {};
const blobs = new Map();

export const isPreview = () => new URLSearchParams(location.search).has('preview');

export async function loadContent() {
  if (isPreview()) {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
      if (draft?.data) {
        draftFiles = draft.files || {};
        return normalize(draft.data);
      }
    } catch { /* fall through to the published content */ }
  }
  const res = await fetch('content.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`content.json: ${res.status}`);
  const data = normalize(await res.json());
  version = data.updated || '';
  return data;
}

export function dataUrlToBlob(url) {
  const [head, body] = url.split(',');
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: head.slice(5).split(';')[0] });
}

/** Turn an uploaded file path into a URL, using the unsaved copy in preview. */
export function asset(path) {
  const clean = safeUrl(path);
  if (!clean || !clean.startsWith('assets/')) return clean;
  if (draftFiles[clean]) {
    if (!blobs.has(clean)) blobs.set(clean, URL.createObjectURL(dataUrlToBlob(draftFiles[clean])));
    return blobs.get(clean);
  }
  return version ? `${clean}?v=${encodeURIComponent(version)}` : clean;
}

export const pref = {
  get(key, fallback) {
    try { const v = localStorage.getItem(`portfolio:${key}`); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(`portfolio:${key}`, JSON.stringify(value)); } catch { /* private mode */ } },
};

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isSmall = () => matchMedia('(max-width: 720px)').matches;
