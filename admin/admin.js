import { $, $$, esc, normalize, safeColor, DRAFT_KEY } from '../core/store.js';
import { glyph, PROJECT_ICONS } from '../core/glyphs.js';
import * as gh from './github.js';

const PUBLISHED_KEY = 'portfolio:published';
const view = $('#view');
const dlg = $('#dlg');
let data;          // what is being edited
let files = {};    // new uploads: path -> data URL
let baseline = ''; // the content as last published, to detect changes
let tab = 'profile';
let openItem = null;

const clone = (o) => JSON.parse(JSON.stringify(o));
const content = () => { const { updated, ...rest } = data; return JSON.stringify(rest); };
const dirty = () => content() !== baseline || Object.keys(files).length > 0;

/* ---------- Load and keep a draft ---------- */
async function load() {
  const res = await fetch('../content.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not load content.json');
  let live = await res.json();
  // GitHub Pages can lag a few minutes behind; trust our own last publish if newer.
  try {
    const mine = JSON.parse(localStorage.getItem(PUBLISHED_KEY));
    if (mine && mine.updated > (live.updated || '')) live = mine;
  } catch { /* ignore */ }
  data = normalize(live);
  baseline = content();
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (draft?.data) {
      data = normalize({ ...draft.data, updated: draft.data.updated || live.updated });
      files = draft.files || {};
    }
  } catch { /* ignore a damaged draft */ }
}

let saveTimer;
let draftOk = true;
function saveDraft() {
  try {
    if (dirty()) localStorage.setItem(DRAFT_KEY, JSON.stringify({ data, files }));
    else localStorage.removeItem(DRAFT_KEY);
    draftOk = true;
  } catch {
    // Large uploads may not fit in browser storage; keep the text at least.
    draftOk = false;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ data, files: {} })); } catch { /* ignore */ }
  }
  status();
}
function changed() { clearTimeout(saveTimer); saveTimer = setTimeout(saveDraft, 250); status(); }
function status(text) {
  const d = dirty();
  $('#state').textContent = text || (d ? (draftOk ? 'Changes saved on this device, not published yet' : 'Uploads are too big to keep as a draft. Publish before closing this page.') : 'Everything is published');
  $('#discard').hidden = !d;
}
addEventListener('beforeunload', (e) => { clearTimeout(saveTimer); if (data) saveDraft(); if (!draftOk && dirty()) e.preventDefault(); });

/* ---------- Form helpers ---------- */
let bindings = [];
const bind = (obj, key, get) => { bindings.push([obj, key, get]); return bindings.length - 1; };
const field = (label, obj, key, { type = 'text', hint = '', rows, ph = '' } = {}) => {
  const id = bind(obj, key, (el) => el.value);
  const v = esc(obj[key]);
  return `<label class="f"><span>${label}</span>${rows ? `<textarea data-b="${id}" rows="${rows}" placeholder="${esc(ph)}">${v}</textarea>` : `<input type="${type}" data-b="${id}" value="${v}" placeholder="${esc(ph)}">`}${hint ? `<small>${hint}</small>` : ''}</label>`;
};
const lines = (label, obj, key, hint, sep = '\n') => {
  const id = bind(obj, key, (el) => el.value.split(sep === ',' ? /,|\n/ : /\n+/).map((s) => s.trim()).filter(Boolean));
  return `<label class="f"><span>${label}</span><textarea data-b="${id}" rows="${sep === ',' ? 2 : 4}">${esc((obj[key] || []).join(sep === ',' ? ', ' : sep))}</textarea><small>${hint}</small></label>`;
};
const check = (label, obj, key, invert = false) => {
  const id = bind(obj, key, (el) => (invert ? !el.checked : el.checked));
  return `<label class="check"><input type="checkbox" data-b="${id}"${(invert ? !obj[key] : obj[key] !== false) ? ' checked' : ''}><span>${label}</span></label>`;
};
const choose = (label, obj, key, options) => {
  const id = bind(obj, key, (el) => el.value);
  return `<label class="f"><span>${label}</span><select data-b="${id}">${options.map(([v, n]) => `<option value="${v}"${obj[key] === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
};
view.addEventListener('input', (e) => {
  const b = bindings[e.target.dataset.b];
  if (!b) return;
  b[0][b[1]] = b[2](e.target);
  const item = e.target.closest('.item');
  if (item && ['name', 'title', 'hidden', 'color', 'icon'].includes(b[1])) refreshHead(item);
  changed();
});

/* ---------- Editable lists ---------- */
const LISTS = {
  projects: {
    title: 'Projects', one: 'project', name: (x) => x.name, hint: 'The first project is the featured one. Use the arrows to reorder.',
    blank: () => ({ name: '', summary: '', highlights: [], tags: [], repo: '', demo: '', icon: 'code', color: '#2f6fd0', hidden: false }),
    form: (x) => `${field('Name', x, 'name')}${field('Short description', x, 'summary', { rows: 2 })}${lines('Key points', x, 'highlights', 'One per line. Two to four works best.')}
      ${lines('Technologies', x, 'tags', 'Separate with commas.', ',')}<div class="two">${field('Code link', x, 'repo', { type: 'url', ph: 'https://github.com/…' })}${field('Live demo link', x, 'demo', { type: 'url', ph: 'Optional' })}</div>
      ${iconPicker(x)}<label class="f"><span>Colour</span><input type="color" data-b="${bind(x, 'color', (el) => el.value)}" value="${esc(safeColor(x.color).slice(0, 7))}"></label>${check('Show on the site', x, 'hidden', true)}`,
  },
  experience: { title: 'Experience', one: 'entry', name: (x) => x.title, hint: 'Newest first.', blank: () => ({ title: '', organization: '', period: '', description: '', url: '' }), form: entryForm('Job title', 'Company') },
  education: { title: 'Education', one: 'entry', name: (x) => x.title, hint: 'This section stays off the site until you add something.', blank: () => ({ title: '', organization: '', period: '', description: '', url: '' }), form: entryForm('Degree', 'College or school') },
  skills: { title: 'Skills', one: 'group', name: (x) => x.title, hint: 'Skills are shown in groups.', blank: () => ({ title: '', items: [] }), form: (x) => `${field('Group name', x, 'title')}${lines('Skills', x, 'items', 'Separate with commas.', ',')}` },
};
function entryForm(a, b) {
  return (x) => `${field(a, x, 'title')}<div class="two">${field(b, x, 'organization')}${field('Dates', x, 'period', { ph: 'e.g. 2023 to 2027' })}</div>${field('Description', x, 'description', { rows: 3 })}${field('Link', x, 'url', { type: 'url', ph: 'Optional' })}`;
}
let pickers = 0;
function iconPicker(x) {
  const id = bind(x, 'icon', (el) => el.value);
  const name = `icon${pickers++}`;
  return `<fieldset class="icons"><legend>Icon</legend>${PROJECT_ICONS.map((i) => `<label title="${i}"><input type="radio" name="${name}" value="${i}" data-b="${id}" aria-label="${i}"${x.icon === i ? ' checked' : ''}>${glyph(i)}</label>`).join('')}</fieldset>`;
}
const headName = (key, x) => `${key === 'projects' ? `<span class="dot" style="background:${safeColor(x.color)}">${glyph(x.icon)}</span>` : ''}${esc(LISTS[key].name(x)) || `New ${LISTS[key].one}`}${x.hidden ? ' (hidden)' : ''}`;
function refreshHead(item) {
  const x = data[tab][item.dataset.i];
  $('.name', item).innerHTML = headName(tab, x);
  item.classList.toggle('off', !!x.hidden);
}
function listView(key) {
  const L = LISTS[key];
  const arr = data[key];
  return `<h1>${L.title}</h1><p class="hint">${L.hint}</p>${arr.map((x, i) => `<section class="item${x.hidden ? ' off' : ''}" data-i="${i}"><header>
      <button type="button" class="name" data-act="toggle" aria-expanded="${openItem === i}">${headName(key, x)}</button>
      <button type="button" class="ib" data-act="up" aria-label="Move up"${i ? '' : ' disabled'}>${glyph('up')}</button><button type="button" class="ib" data-act="down" aria-label="Move down"${i < arr.length - 1 ? '' : ' disabled'}>${glyph('down')}</button><button type="button" class="ib" data-act="del" aria-label="Delete">${glyph('trash')}</button></header>
      ${openItem === i ? `<div class="body">${L.form(x)}</div>` : ''}</section>`).join('')}
    <div class="row"><button type="button" class="btn" data-act="add">${glyph('plus')}Add ${L.one}</button>${key === 'projects' ? `<button type="button" class="btn" data-act="import">${glyph('github')}Add from GitHub</button>` : ''}</div>`;
}

/* ---------- Sections ---------- */
const fileUrl = (path) => files[path] || (path ? `../${path}?v=${encodeURIComponent(data.updated || '')}` : '');
const uploader = (label, note, accept, act, has) => `<div><b>${label}</b><small>${note}</small></div><label class="btn">${glyph('upload')}${has ? 'Replace' : 'Upload'}<input type="file" accept="${accept}" data-up="${act}"></label>${has ? `<button type="button" class="btn danger" data-act="rm-${act}">Remove</button>` : ''}`;

const TABS = {
  profile: ['Profile', 'user', () => {
    const p = data.profile;
    return `<h1>Profile</h1><p class="hint">Your name, introduction and contact details. Everything here is public.</p>
      <div class="two">${field('Name', p, 'name')}${field('Title', p, 'role')}</div>${field('One-line introduction', p, 'tagline')}${lines('About you', p, 'about', 'Press Enter to start a new paragraph.')}
      <div class="two">${field('Email', p, 'email', { type: 'email' })}${field('Location', p, 'location', { ph: 'Optional' })}${field('GitHub', p, 'github', { type: 'url' })}${field('LinkedIn', p, 'linkedin', { type: 'url', ph: 'https://www.linkedin.com/in/…', hint: 'Hidden on the site while empty.' })}</div>
      <h2>Photo and resume</h2>
      <div class="file">${p.photo ? `<img src="${esc(fileUrl(p.photo))}" alt="Your photo">` : ''}${uploader('Photo', p.photo ? 'Cropped to a square and compressed for you.' : 'Your initials are shown until you add one.', 'image/*', 'photo', p.photo)}</div>
      <div class="file">${uploader('Resume (PDF)', p.resume ? 'Visitors can read and download it.' : 'A resume is built from your content until you add one.', 'application/pdf', 'resume', p.resume)}</div>`;
  }],
  projects: ['Projects', 'code', () => listView('projects')],
  experience: ['Experience', 'briefcase', () => listView('experience')],
  education: ['Education', 'cap', () => listView('education')],
  skills: ['Skills', 'wrench', () => listView('skills')],
  music: ['Music', 'music', () => `<h1>Music</h1><p class="hint">The player comes with four built-in tunes. You can add your own files too. Only upload music you have the right to share, and keep files small so the site stays fast.</p>
      ${data.music.map((m, i) => `<div class="file"><div>${field('Title', m, 'title')}</div><button type="button" class="btn danger" data-act="rm-track" data-n="${i}">Remove</button></div>`).join('')}
      <div class="file">${uploader('Add a track', 'MP3, M4A or OGG, up to 8 MB.', 'audio/mpeg,audio/mp4,audio/ogg,.mp3,.m4a,.ogg', 'track', false)}</div>`],
  look: ['Appearance', 'palette', () => {
    const s = (k) => (data.sites[k] ||= {});
    const both = (k) => `${check('Play the start-up screen on first visit', s(k), 'intro')}${check('Sound on by default', s(k), 'sound')}`;
    return `<h1>Appearance</h1><p class="hint">Starting look for new visitors. They can still change it for themselves.</p><h2>Mac site</h2>${choose('Wallpaper', s('mac'), 'wallpaper', [['auto', 'Match light or dark mode'], ['dawn', 'Dawn'], ['night', 'Night']])}${both('mac')}
      <h2>XP site</h2>${choose('Wallpaper', s('xp'), 'wallpaper', [['meadow', 'Meadow'], ['dusk', 'Dusk'], ['blue', 'Plain blue']])}${both('xp')}`;
  }],
  connect: ['Publishing', 'key', () => `<h1>Publishing</h1><p class="hint">Connect once with a GitHub token so the Publish button can update your sites.</p>
      ${gh.token() ? `<p class="ok">Connected on this device.</p><button type="button" class="btn danger" data-act="logout">Disconnect</button>` : `${tokenHelp()}<button type="button" class="btn primary" data-act="login">Connect to GitHub</button>`}
      <h2>Site addresses</h2><p class="hint">Change these only if you rename a repository.</p>
      ${Object.entries(data.sites).map(([k, s]) => `<div class="two">${field(`${gh.LABEL[k] || k} repository`, s, 'repo')}${field(`${gh.LABEL[k] || k} link`, s, 'url', { type: 'url' })}</div>`).join('')}
      <h2>Backup</h2><p class="hint">Download a copy of your content, or restore one.</p><div class="row"><button type="button" class="btn" data-act="backup">${glyph('download')}Download backup</button><label class="btn">${glyph('upload')}Restore backup<input type="file" accept="application/json,.json" data-up="restore" hidden></label></div>`],
};
const tokenHelp = () => `<ol><li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub's new token page</a>.</li><li>Under Repository access, choose <b>Only select repositories</b> and pick <b>${Object.values(data.sites).map((s) => esc(s.repo.split('/')[1])).join('</b> and <b>')}</b>.</li><li>Under Permissions, set <b>Contents</b> to <b>Read and write</b>.</li><li>Generate the token and paste it here.</li></ol>`;

function draw() {
  bindings = [];
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, [n, g]]) => `<button type="button" data-tab="${k}"${k === tab ? ' aria-current="page"' : ''}>${glyph(g)}${n}</button>`).join('');
  view.innerHTML = TABS[tab][2]();
}
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  tab = b.dataset.tab;
  openItem = null;
  draw();
  scrollTo(0, 0);
  view.focus({ preventScroll: true });
});

/* ---------- Actions ---------- */
view.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const i = Number(b.closest('.item')?.dataset.i);
  const arr = data[tab];
  if (act === 'toggle') { openItem = openItem === i ? null : i; draw(); $(`[data-i="${i}"] .name`)?.focus({ preventScroll: true }); return; }
  if (act === 'up' || act === 'down') {
    const j = i + (act === 'up' ? -1 : 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
    if (openItem === i) openItem = j; else if (openItem === j) openItem = i;
    draw();
    ($(`[data-i="${j}"] [data-act=${act}]:enabled`) || $(`[data-i="${j}"] .name`)).focus({ preventScroll: true });
  } else if (act === 'del') {
    if (!(await ask(`Delete “${LISTS[tab].name(arr[i]) || 'this entry'}”?`, 'It is removed from the site the next time you publish.', 'Delete'))) return;
    arr.splice(i, 1);
    openItem = null;
    draw();
  } else if (act === 'add') { arr.push(LISTS[tab].blank()); openItem = arr.length - 1; draw(); $(`[data-i="${openItem}"] .body input`)?.focus(); }
  else if (act === 'import') return importRepos();
  else if (act === 'rm-photo' || act === 'rm-resume') { const k = act.slice(3); delete files[data.profile[k]]; data.profile[k] = ''; draw(); }
  else if (act === 'rm-track') { const [m] = data.music.splice(Number(b.dataset.n), 1); delete files[m.file]; draw(); }
  else if (act === 'login') { await login(); return draw(); }
  else if (act === 'logout') { gh.forget(); return draw(); }
  else if (act === 'backup') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'portfolio-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return;
  }
  changed();
});

const readUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
async function squarePhoto(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(img.width, img.height);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.min(400, s);
  const g = cv.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(img, (img.width - s) / 2, (img.height - s) / 3, s, s, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.85);
}
view.addEventListener('change', async (e) => {
  const kind = e.target.dataset.up;
  const file = e.target.files?.[0];
  if (!kind || !file) return;
  e.target.value = '';
  try {
    if (kind === 'photo') { data.profile.photo = 'assets/photo.jpg'; files['assets/photo.jpg'] = await squarePhoto(file); }
    else if (kind === 'resume') {
      if (file.type !== 'application/pdf') throw new Error('Please choose a PDF file.');
      if (file.size > 5e6) throw new Error('That PDF is over 5 MB. Please export a smaller one.');
      data.profile.resume = 'assets/resume.pdf';
      files['assets/resume.pdf'] = await readUrl(file);
    } else if (kind === 'track') {
      const ext = file.name.split('.').pop().toLowerCase();
      if (!['mp3', 'm4a', 'ogg'].includes(ext)) throw new Error('Please choose an MP3, M4A or OGG file.');
      if (file.size > 8e6) throw new Error('That track is over 8 MB. Please use a smaller file.');
      const title = file.name.replace(/\.\w+$/, '');
      const path = `assets/music/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'track'}-${Date.now().toString(36)}.${ext}`;
      files[path] = await readUrl(file);
      data.music.push({ title, file: path });
    } else if (kind === 'restore') {
      const next = JSON.parse(await file.text());
      if (!next.profile || !Array.isArray(next.projects)) throw new Error('That file is not a portfolio backup.');
      if (!(await ask('Restore this backup?', 'It replaces what is in the editor. Nothing goes live until you publish.', 'Restore'))) return;
      data = normalize({ ...next, updated: data.updated, sites: next.sites || data.sites });
      files = {};
    }
    draw();
    changed();
  } catch (err) { await tell('That file could not be used', err instanceof SyntaxError ? 'That file is not a portfolio backup.' : err.message || 'Please try another file.'); }
});

/* ---------- Dialogs ---------- */
function modal(html, setup) {
  return new Promise((done) => {
    dlg.innerHTML = html;
    dlg.returnValue = '';
    dlg.onclose = () => done(dlg.returnValue);
    dlg.showModal();
    setup?.();
  });
}
const tell = (title, text) => modal(`<form method="dialog"><h1>${esc(title)}</h1><p>${esc(text)}</p><div class="row"><button class="btn primary">OK</button></div></form>`);
const ask = async (title, text, yes) => (await modal(`<form method="dialog"><h1>${esc(title)}</h1><p>${esc(text)}</p><div class="row"><button class="btn primary" value="yes">${esc(yes)}</button><button class="btn" value="">Cancel</button></div></form>`)) === 'yes';

async function login() {
  await modal(`<form><h1>Connect to GitHub</h1>${tokenHelp()}<label class="f"><span>Token</span><input type="password" name="token" autocomplete="off" required placeholder="github_pat_…"></label>
    <label class="check"><input type="checkbox" name="keep"><span>Remember on this device. Leave this off on a shared computer.</span></label><p class="bad" role="alert"></p>
    <div class="row"><button class="btn primary">Connect</button><button type="button" class="btn" data-x>Cancel</button></div></form>`, () => {
    const form = $('form', dlg);
    $('[data-x]', dlg).onclick = () => dlg.close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const out = $('.bad', form);
      const go = $('.primary', form);
      go.disabled = true;
      out.textContent = '';
      try {
        await gh.connect(form.token.value.trim(), form.keep.checked, Object.values(data.sites).map((s) => s.repo));
        dlg.close();
      } catch (err) { out.textContent = err.message; go.disabled = false; }
    };
  });
  return !!gh.token();
}

async function importRepos() {
  const user = data.profile.github.match(/github\.com\/([\w-]+)/)?.[1];
  if (!user) return tell('Add your GitHub link first', 'Fill in the GitHub field in Profile, then try again.');
  let repos;
  try { repos = await gh.repos(user); } catch (err) { return tell('GitHub could not be reached', err.message); }
  const have = new Set(data.projects.map((p) => p.repo.toLowerCase().replace(/\/$/, '')));
  repos = repos.filter((r) => !r.fork && !have.has(r.html_url.toLowerCase()));
  let added = 0;
  await modal(`<h1>Add from GitHub</h1><p class="hint">Public repositories that are not on your site yet.</p>${repos.map((r, i) => `<div class="repo"><div><b>${esc(r.name)}</b><small>${esc(r.description || 'No description')}</small></div><button type="button" class="btn" data-r="${i}">Add</button></div>`).join('') || '<p>All your public repositories are already here.</p>'}<form method="dialog" class="row"><button class="btn primary">Done</button></form>`, () => {
    dlg.onclick = (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      const r = repos[b.dataset.r];
      data.projects.push({ ...LISTS.projects.blank(), name: r.name, summary: r.description || '', tags: [r.language, ...(r.topics || []).slice(0, 4)].filter(Boolean), repo: r.html_url, demo: /^https?:/.test(r.homepage || '') ? r.homepage : '' });
      b.disabled = true;
      b.textContent = 'Added';
      added++;
    };
  });
  dlg.onclick = null;
  if (added) { openItem = null; draw(); changed(); }
  return undefined;
}

/* ---------- Preview, discard, publish ---------- */
$('#preview').addEventListener('click', () => {
  clearTimeout(saveTimer);
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ data, files })); } catch { saveDraft(); }
  window.open('../?preview', 'portfolio-preview');
});
$('#discard').addEventListener('click', async () => {
  if (!(await ask('Discard your changes?', 'The editor goes back to what is published now. This cannot be undone.', 'Discard'))) return;
  data = normalize({ ...JSON.parse(baseline), updated: data.updated });
  files = {};
  openItem = null;
  saveDraft();
  draw();
});

function problems() {
  const bad = [];
  if (!data.profile.name.trim()) bad.push('Your name is empty.');
  const url = (v, what) => { if (v && !/^https?:\/\/\S+$/i.test(v)) bad.push(`${what} should start with https://`); };
  url(data.profile.github, 'The GitHub link'); url(data.profile.linkedin, 'The LinkedIn link');
  data.projects.forEach((p, i) => { if (!p.name.trim()) bad.push(`Project ${i + 1} has no name.`); url(p.repo, `The code link for ${p.name}`); url(p.demo, `The demo link for ${p.name}`); });
  for (const k of ['experience', 'education']) data[k].forEach((x) => { if (!x.title.trim()) bad.push(`An ${k} entry has no title.`); url(x.url, `The link for ${x.title}`); });
  return bad;
}

$('#publish').addEventListener('click', async () => {
  const bad = problems();
  if (bad.length) return tell('Please fix this first', bad.join(' '));
  if (!gh.token() && !(await login())) return undefined;
  const targets = Object.entries(data.sites).filter(([, s]) => s.repo);
  return modal(`<form><h1>Publish</h1><p>Choose which sites to update. Changes go live in about a minute.</p>${targets.map(([k, s]) => `<label class="check"><input type="checkbox" name="t" value="${k}" checked><span>${gh.LABEL[k] || k} <small>(${esc(s.repo)})</small></span></label>`).join('')}<ul class="log" role="status"></ul><div class="row"><button class="btn primary">Publish now</button><button type="button" class="btn" data-x>Cancel</button></div></form>`, () => {
    const form = $('form', dlg);
    const log = $('.log', dlg);
    const say = (html, cls = '') => { const li = document.createElement('li'); li.className = cls; li.innerHTML = html; log.append(li); return li; };
    const stay = (e) => e.preventDefault();
    $('[data-x]', dlg).onclick = () => dlg.close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const picked = $$('[name=t]:checked', form).map((x) => x.value);
      if (!picked.length) return;
      $$('button, input', form).forEach((x) => { x.disabled = true; });
      dlg.addEventListener('cancel', stay);
      const next = { ...clone(data), updated: new Date().toISOString() };
      const uploads = Object.fromEntries(Object.entries(files).map(([p, u]) => [p, u.split(',')[1]]));
      let failed = 0;
      for (const k of picked) {
        const li = say(`Updating ${gh.LABEL[k] || k}…`);
        try {
          await gh.publish(next.sites[k].repo, next, uploads, {
            seen: data.updated,
            confirmOverwrite: () => confirm(`${gh.LABEL[k] || k} was changed somewhere else since you opened this page. Overwrite it with your version?`),
          });
          li.className = 'ok';
          li.innerHTML = `${esc(gh.LABEL[k] || k)} published. <a href="${esc(next.sites[k].url)}" target="_blank" rel="noopener">Open site</a>`;
        } catch (err) { failed++; li.className = 'bad'; li.textContent = `${gh.LABEL[k] || k}: ${err.message}`; }
      }
      if (!failed) {
        data.updated = next.updated;
        baseline = content();
        files = {};
        try { localStorage.setItem(PUBLISHED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        saveDraft();
        const wait = say('Waiting for the site to refresh…');
        waitLive(next.updated).then((ok) => { wait.textContent = ok ? 'Your changes are live.' : 'Saved. The site is taking longer than usual to refresh, so check it in a few minutes.'; if (ok) wait.className = 'ok'; });
      } else say('Your changes are still saved here. You can try again.');
      dlg.removeEventListener('cancel', stay);
      const x = $('[data-x]', dlg);
      x.disabled = false;
      x.textContent = 'Close';
      if (failed) $$('button, input', form).forEach((el) => { el.disabled = false; });
    };
  });
});
async function waitLive(stamp) {
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    try { if ((await (await fetch(`../content.json?t=${Date.now()}`, { cache: 'no-store' })).json()).updated >= stamp) return true; } catch { /* keep waiting */ }
  }
  return false;
}

try { await load(); draw(); status(); } catch (err) { view.innerHTML = `<h1>The editor could not start</h1><p>${esc(err.message)}. Check your connection and refresh.</p>`; $('#state').textContent = ''; $('.top-act').hidden = true; }
