import { $, $$, esc, loadContent, asset, pref, isSmall, reducedMotion, isPreview } from '../core/store.js';
import { WindowManager } from '../core/wm.js';
import { openMenu, closeMenu } from '../core/menu.js';
import { glyph } from '../core/glyphs.js';
import { sound, sfx } from '../core/audio.js';
import * as apps from '../core/apps.js';
import { ICONS, PETALS, projectIcon, initials } from './icons.js';

const gate = $('#gate');
let C;
try { C = await loadContent(); } catch (err) {
  gate.innerHTML = '<div class="boot"><p>The portfolio could not load. Please refresh the page.</p></div>';
  throw err;
}
const P = C.profile;
const site = C.sites.xp || {};
const projects = C.projects.filter((p) => !p.hidden);
const first = P.name.split(/\s+/)[0] || 'My';
sound.init(site.sound !== false);
document.title = `${P.name} | ${P.role}`;
$('#site-name').textContent = P.name;

const WALLS = { meadow: 'Meadow', dusk: 'Dusk', blue: 'Plain blue' };
const wallKey = () => { const w = pref.get('xp-wall', site.wallpaper); return WALLS[w] ? w : 'meadow'; };
const wallCss = (k) => (k === 'blue' ? 'linear-gradient(#3a6ea5, #3a6ea5)' : `url("${new URL(`img/${k}.webp`, document.baseURI)}")`);
const applyWall = () => document.documentElement.style.setProperty('--wall', wallCss(wallKey()));
applyWall();

const avatar = () => (asset(P.photo) ? `<img class="avatar" src="${esc(asset(P.photo))}" alt="${esc(P.name)}">` : `<span class="avatar" aria-hidden="true">${initials(P.name)}</span>`);
const logo = (tag = true) => `<div class="brand">${PETALS()}<p><b>${esc(first)}</b><sup>xp</sup></p>${tag ? `<small>${esc(P.role)}</small>` : ''}</div>`;

/* ---------- Programs ---------- */
const APPS = {
  about: { name: 'About Me', width: 780, height: 560, render: about },
  projects: { name: 'My Projects', width: 840, height: 560, render: explorer, onReopen: (w) => w.go?.(null) },
  resume: { name: 'My Resume', width: 800, height: 620, render: (b) => { b.innerHTML = `${MENU_ROW}<div class="fill"></div>`; b.classList.add('stack'); apps.resume($('.fill', b), { content: C }); } },
  contact: { name: 'Contact Me', width: 600, height: 460, render: (b) => { b.innerHTML = `${MENU_ROW}<div class="fill"></div>`; b.classList.add('stack'); apps.contact($('.fill', b), { content: C }); } },
  computer: { name: 'My Computer', width: 740, height: 500, render: computer },
  terminal: { name: 'Command Prompt', width: 660, height: 400, render: (b, w) => apps.terminal(b, { content: C, prompt: 'C:\\Users\\Guest>', banner: [`${first} XP [Version ${new Date().getFullYear()}]`, ''], apps: names(), open, close: () => wm.close(w) }) },
  music: { name: 'Media Player', width: 420, height: 510, className: 'player', render: (b) => apps.music(b, { content: C }) },
  paint: { name: 'Paint', width: 820, height: 580, render: apps.paint },
  minesweeper: { name: 'Minesweeper', width: 284, height: 446, render: apps.minesweeper },
  display: { name: 'Display Properties', width: 400, height: 430, resizable: false, render: display },
  bin: { name: 'Recycle Bin', width: 560, height: 360, render: bin },
};
const names = () => Object.fromEntries(Object.entries(APPS).map(([k, a]) => [k, a.name]));
const DESK = ['about', 'projects', 'resume', 'contact', 'computer', 'bin'];

const wm = new WindowManager({
  layer: $('#windows'),
  chrome: (w) => `<span class="ti">${ICONS[w.id]()}</span><span class="win-title">${esc(w.title)}</span><button type="button" class="b-min" data-act="min" aria-label="Minimise"></button><button type="button" class="b-max" data-act="max" aria-label="Maximise"${w.resizable ? '' : ' disabled'}></button><button type="button" class="b-close" data-act="close" aria-label="Close"></button>`,
  area: () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight - (isSmall() ? 44 : 32) }),
  dockRect: (id) => $(`#tasks [data-app="${id}"]`)?.getBoundingClientRect(),
  onChange: refresh,
});

function open(id, arg) {
  closeStart();
  const a = APPS[id];
  if (!a) return undefined;
  $('.balloon')?.remove();
  if (!wm.get(id)) sfx('open');
  const w = wm.open(id, { ...a, title: a.name });
  if (arg !== undefined) w.go?.(arg);
  return w;
}

const MENU_ROW = `<div class="menurow">${['File', 'View', 'Help'].map((x) => `<button type="button" data-row="${x}">${x}</button>`).join('')}</div>`;
const box = (title, inner, cls = '') => `<details class="box ${cls}" open><summary>${esc(title)}</summary><div>${inner}</div></details>`;
const task = (id, label, icon) => `<button type="button" data-open="${id}">${icon || ICONS[id]()}<span>${esc(label)}</span></button>`;
const linkTasks = () => `${apps.ext(P.github, 'GitHub', 'task', 'github')}${apps.ext(P.linkedin, 'LinkedIn', 'task', 'linkedin')}`;
const onTasks = (body) => body.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) open(b.dataset.open); });

function about(body) {
  body.classList.add('stack');
  body.innerHTML = `${MENU_ROW}<div class="cols"><aside class="tasks">
      ${box(P.name, `<div class="card-me">${avatar()}<span>${esc(P.role)}${P.location ? `<br>${esc(P.location)}` : ''}</span></div>`, 'main-box')}
      ${box('Find out more', `${task('projects', 'See my projects')}${task('resume', 'Read my resume')}${task('contact', 'Send me a message')}`)}
      ${linkTasks() ? box('Links', linkTasks()) : ''}</aside>
    <div class="content about">
      <h2>${esc(P.tagline || P.name)}</h2>${P.about.map((t) => `<p>${esc(t)}</p>`).join('')}
      <h3 class="group">Skills</h3>${C.skills.map((s) => `<p class="skill"><b>${esc(s.title)}</b><span class="tags">${s.items.map((i) => `<span>${esc(i)}</span>`).join('')}</span></p>`).join('')}
      ${C.experience.length ? `<h3 class="group">Experience</h3>${apps.timeline(C.experience)}` : ''}
      ${C.education.length ? `<h3 class="group">Education</h3>${apps.timeline(C.education)}` : ''}
    </div></div>`;
  onTasks(body);
}

function explorer(body, win) {
  body.classList.add('stack');
  body.innerHTML = `${MENU_ROW}
    <div class="toolbar"><button type="button" data-nav="back">${orb('back')}Back</button><button type="button" data-nav="next" aria-label="Next project">${orb('forward')}</button><i></i><button type="button" data-nav="home">${ICONS.folder()}All projects</button></div>
    <div class="address"><span>Address</span><output></output></div>
    <div class="cols"><aside class="tasks"></aside><div class="content"></div></div>`;
  const content = $('.content', body);
  let at = null;
  win.go = (i) => {
    at = i;
    const p = i === null ? null : projects[i];
    $('output', body).innerHTML = `${ICONS.folder()}<span>C:\\${esc(first)}\\My Projects${p ? `\\${esc(p.name)}` : ''}</span>`;
    $('[data-nav=back]', body).disabled = $('[data-nav=home]', body).disabled = !p;
    $('.tasks', body).innerHTML = p
      ? box('Project tasks', `${apps.ext(p.demo, 'Open live demo', 'task', 'globe')}${apps.ext(p.repo, 'View source code', 'task', 'github')}`, 'main-box') + box('Other projects', projects.map((x, n) => (n === i ? '' : `<button type="button" data-p="${n}">${esc(x.name)}</button>`)).join(''))
      : box('About this folder', `<p>${projects.length} projects. ${isSmall() ? 'Tap' : 'Click'} one to see what it does.</p>`, 'main-box') + box('Other places', `${task('computer', 'My Computer')}${task('about', 'About Me')}${task('resume', 'My Resume')}`) + (P.github ? box('Links', linkTasks()) : '');
    content.innerHTML = p
      ? `<div class="pd-wrap">${projectIcon(p)}${apps.projectDetail(p)}</div>`
      : `<div class="tiles">${projects.map((x, n) => `<button type="button" class="tile" data-p="${n}">${projectIcon(x)}<span><b>${esc(x.name)}</b><small>${esc(x.tags.slice(0, 3).join(', '))}</small></span></button>`).join('')}</div>`;
    content.scrollTop = 0;
    wm.setTitle(win, p ? p.name : 'My Projects');
  };
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.p) win.go(Number(b.dataset.p));
    else if (b.dataset.nav === 'next') win.go(at === null ? 0 : (at + 1) % projects.length);
    else if (b.dataset.nav) win.go(null);
  });
  onTasks(body);
  win.go(null);
}
function orb(g) { return `<span class="orb">${glyph(g)}</span>`; }

function computer(body) {
  body.classList.add('stack');
  body.innerHTML = `${MENU_ROW}<div class="address"><span>Address</span><output>${ICONS.computer()}<span>My Computer</span></output></div>
    <div class="cols"><aside class="tasks">${box('System tasks', `${task('display', 'Change the wallpaper')}${task('terminal', 'Open Command Prompt')}`, 'main-box')}${box('Other places', `${task('projects', 'My Projects')}${task('contact', 'Contact Me')}`)}</aside>
    <div class="content"><h3 class="group">Files stored on this computer</h3><div class="tiles">${['projects', 'resume', 'about'].map((id) => `<button type="button" class="tile" data-open="${id}">${ICONS[id]()}<span><b>${APPS[id].name}</b></span></button>`).join('')}</div>
      <h3 class="group">Skill drives</h3>${C.skills.map((s, i) => `<details class="drive"${i ? '' : ' open'}><summary>${ICONS.drive()}<span><b>${esc(s.title)} (${String.fromCharCode(67 + i)}:)</b><small>${s.items.length} skills installed</small></span></summary><p class="tags">${s.items.map((x) => `<span>${esc(x)}</span>`).join('')}</p></details>`).join('')}
      <h3 class="group">Programs</h3><div class="tiles">${['terminal', 'music', 'paint', 'minesweeper'].map((id) => `<button type="button" class="tile" data-open="${id}">${ICONS[id]()}<span><b>${APPS[id].name}</b></span></button>`).join('')}</div></div></div>`;
  onTasks(body);
}

function display(body, win) {
  let pick = wallKey();
  body.innerHTML = `<div class="dialog"><div class="monitor"><div></div></div><fieldset><legend>Background</legend>${Object.entries(WALLS).map(([k, n]) => `<label><input type="radio" name="wall" value="${k}"${k === pick ? ' checked' : ''}> ${n}</label>`).join('')}</fieldset><div class="row"><button type="button" class="btn" data-k="ok">OK</button><button type="button" class="btn" data-k="no">Cancel</button><button type="button" class="btn" data-k="apply">Apply</button></div></div>`;
  const show = () => { $('.monitor div', body).style.backgroundImage = wallCss(pick); };
  body.addEventListener('change', (e) => { pick = e.target.value; show(); });
  body.addEventListener('click', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    if (k !== 'no') { pref.set('xp-wall', pick); applyWall(); }
    if (k !== 'apply') wm.close(win);
  });
  show();
}

function bin(body) {
  body.classList.add('stack');
  body.innerHTML = `${MENU_ROW}<table class="list"><thead><tr><th>Name</th><th>Original location</th><th>Size</th></tr></thead><tbody>
    <tr><td>final_model_v2_REAL_final.ipynb</td><td>C:\\Desktop</td><td>412 KB</td></tr><tr><td>accuracy_100_percent.png</td><td>C:\\Too good to be true</td><td>88 KB</td></tr><tr><td>todo_write_docs.txt</td><td>C:\\Someday</td><td>1 KB</td></tr></tbody></table>`;
}

/* ---------- Desktop and taskbar ---------- */
$('#icons').innerHTML = Object.keys(APPS).filter((k) => k !== 'display').map((id) => `<button type="button" class="app${DESK.includes(id) ? '' : ' small-only'}" data-app="${id}">${ICONS[id]()}<span>${APPS[id].name}</span></button>`).join('');
$('#icons').addEventListener('click', (e) => {
  const b = e.target.closest('.app');
  $$('#icons .app').forEach((x) => x.classList.toggle('sel', x === b));
  // Keyboard and touch open on one press; the mouse needs a double-click.
  if (b && (e.detail === 0 || isSmall() || matchMedia('(pointer: coarse)').matches)) open(b.dataset.app);
});
$('#icons').addEventListener('dblclick', (e) => { const b = e.target.closest('.app'); if (b && !isSmall()) open(b.dataset.app); });

$('#taskbar').innerHTML = `<button type="button" id="start" aria-expanded="false">${PETALS()}<span>start</span></button><div id="tasks" role="group" aria-label="Open windows"></div><div class="tray"><button type="button" data-tray="sound"></button><button type="button" data-tray="full" aria-label="Full screen" title="Full screen">${glyph('external')}</button><time></time></div>`;
const drawSound = () => { const b = $('[data-tray=sound]'); b.innerHTML = glyph(sound.on ? 'sound' : 'mute'); b.title = sound.on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-label', b.title); };
addEventListener('soundchange', drawSound);
drawSound();
const tick = () => { $('.tray time').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
tick();
setInterval(tick, 5000);

function refresh() {
  if (!wm) return;
  $('#tasks').innerHTML = wm.list.map((w) => `<button type="button" data-app="${w.id}" class="${w === wm.active ? 'on' : ''}" aria-pressed="${w === wm.active}" title="${esc(w.title)}">${ICONS[w.id]()}<span>${esc(w.title)}</span></button>`).join('');
}
$('#taskbar').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'start') { if ($('#startmenu')) closeStart(); else openStart(); } else if (b.dataset.app) { closeStart(); wm.toggle(wm.get(b.dataset.app)); } else if (b.dataset.tray === 'sound') sound.toggle();
  else if (b.dataset.tray === 'full') fullscreen();
});
const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}));

/* File, View and Help inside windows */
const ROWS = {
  File: (w) => [{ label: 'Open My Projects', act: () => open('projects') }, { label: 'Open My Resume', act: () => open('resume') }, '-', { label: 'Close', act: () => wm.close(w) }],
  View: (w) => [{ label: 'Maximise', checked: w.maximized, act: () => wm.maximize(w) }, { label: 'Minimise', act: () => wm.minimize(w) }, '-', { label: 'Full screen', checked: !!document.fullscreenElement, act: fullscreen }],
  Help: () => [{ label: `About ${P.name}`, act: () => open('about') }, { label: 'Contact Me', act: () => open('contact') }],
};
$('#windows').addEventListener('click', (e) => {
  const b = e.target.closest('[data-row]');
  if (!b || !wm.active) return;
  const r = b.getBoundingClientRect();
  openMenu(ROWS[b.dataset.row](wm.active), { x: r.x, y: r.bottom, label: b.textContent });
});

/* Start menu */
function closeStart(refocus) {
  if (!$('#startmenu')) return;
  $('#startmenu').remove();
  $('#start').setAttribute('aria-expanded', 'false');
  if (refocus) $('#start').focus();
}
function openStart() {
  const item = (id, name = APPS[id].name, sub = '') => `<button type="button" data-open="${id}">${ICONS[id]()}<span><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
  const el = document.createElement('div');
  el.id = 'startmenu';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Start menu');
  el.innerHTML = `<header>${avatar()}<b>${esc(P.name)}</b></header><div class="sm"><div class="sm-l">${item('projects', 'My Projects', 'What I have built')}${item('contact', 'Contact Me', 'Send a message')}<hr>${item('resume')}${item('terminal')}${item('music')}${item('paint')}${item('minesweeper')}</div>
    <div class="sm-r">${item('about')}${item('computer')}${item('bin')}<hr>${item('display', 'Change wallpaper')}<hr>${apps.ext(P.github, 'GitHub', '', 'github')}${apps.ext(P.linkedin, 'LinkedIn', '', 'linkedin')}</div></div>
    <footer><button type="button" data-end="log">${glyph('key')}Log off</button><button type="button" data-end="off">${glyph('close')}Turn off</button></footer>`;
  $('#desktop').append(el);
  $('#start').setAttribute('aria-expanded', 'true');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.open) open(b.dataset.open);
    else if (b?.dataset.end) { closeStart(); sfx('stop'); if (b.dataset.end === 'log') login(); else off(); }
  });
  $('button', el).focus({ preventScroll: true });
}
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#startmenu, #start')) closeStart(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeStart(true); $('.balloon')?.remove(); } });

$('#desktop').addEventListener('contextmenu', (e) => {
  if (e.target.closest('.win, #taskbar, #startmenu')) return;
  e.preventDefault();
  const id = e.target.closest('.app')?.dataset.app;
  openMenu(id ? [{ label: 'Open', act: () => open(id) }] : [
    { label: 'Open My Projects', act: () => open('projects') }, { label: 'Show the desktop', disabled: !wm.list.length, act: () => wm.minimizeAll() }, '-',
    { label: 'Sound', checked: sound.on, act: () => sound.toggle() }, { label: 'Full screen', checked: !!document.fullscreenElement, act: fullscreen }, '-', { label: 'Properties', act: () => open('display') }], { x: e.clientX, y: e.clientY });
});
$('#desktop').addEventListener('pointerdown', (e) => { if (e.target.id === 'desktop' || e.target.id === 'windows') { wm.blur(); $$('#icons .sel').forEach((x) => x.classList.remove('sel')); } });

function balloon() {
  if (pref.get('xp-hint', false)) return;
  const b = document.createElement('div');
  b.className = 'balloon';
  b.setAttribute('role', 'status');
  b.innerHTML = `<b>Welcome to ${esc(first)} XP</b><p>${isSmall() ? 'Tap an icon to open it.' : 'Double-click an icon, or open the Start menu.'}</p><button type="button" aria-label="Close tip">${glyph('close')}</button>`;
  $('button', b).addEventListener('click', () => { b.remove(); pref.set('xp-hint', true); });
  $('#desktop').append(b);
  setTimeout(() => b.remove(), 14000);
}

/* ---------- Start-up, log on, turn off ---------- */
function enter(quiet) {
  $('#desktop').hidden = false;
  const done = () => { gate.hidden = true; gate.innerHTML = ''; };
  if (!quiet) sfx('start');
  if (quiet || reducedMotion()) done();
  else { gate.innerHTML = '<div class="welcome"><p>welcome</p></div>'; setTimeout(done, 1100); }
  try { sessionStorage.setItem('portfolio:entered', '1'); } catch { /* ignore */ }
  setTimeout(() => { if (!wm.list.length && !isSmall()) open('about'); balloon(); }, quiet || reducedMotion() ? 0 : 1200);
}
function login() {
  closeMenu();
  gate.hidden = false;
  gate.innerHTML = `<div class="login"><div class="band"></div><div class="mid"><div class="left">${logo()}<p>To begin, click your user name</p></div><div class="right"><button type="button">${avatar()}<span><b>${esc(P.name)}</b><small>Click to log on</small></span></button></div></div><div class="band foot"><p>After you log on, have a look around.<br>Everything here opens.</p></div></div>`;
  const b = $('.right button', gate);
  b.addEventListener('click', () => enter(false), { once: true });
  b.focus({ preventScroll: true });
}
function off() {
  wm.closeAll();
  gate.hidden = false;
  gate.innerHTML = '<div class="boot off"><p>It is now safe to close this tab.</p><button type="button" class="btn">Start again</button></div>';
  $('button', gate).addEventListener('click', () => boot(true));
  $('button', gate).focus();
}
function boot(force) {
  let seen = false;
  try { seen = sessionStorage.getItem('portfolio:entered'); } catch { /* ignore */ }
  if (!force && (seen || site.intro === false || isPreview())) return enter(true);
  gate.hidden = false;
  $('#desktop').hidden = true;
  gate.innerHTML = `<div class="boot">${logo()}<div class="boot-bar"><i></i></div></div>`;
  return setTimeout(login, reducedMotion() ? 200 : 2300);
}
boot(false);
