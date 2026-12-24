// Built-in programs. Each takes (body, env) and returns an optional cleanup function.
import { $, $$, esc, asset, safeUrl } from './store.js';
import { glyph } from './glyphs.js';
import { Player, TUNES, sfx } from './audio.js';

const visible = (list) => list.filter((x) => !x.hidden);

/* ---------- Terminal ---------- */
export function terminal(body, env) {
  const { content: c } = env;
  const p = c.profile;
  const projects = visible(c.projects);
  body.innerHTML = `<div class="term"><div class="term-out" role="log" aria-live="polite"></div>
    <form class="term-line"><label for="term-in">${esc(env.prompt)}</label><input id="term-in" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Command"></form></div>`;
  const term = $('.term', body);
  const out = $('.term-out', body);
  const input = $('input', body);
  const history = [];
  let at = 0;

  const print = (text = '', cls = '') => {
    const div = document.createElement('div');
    div.className = cls;
    div.textContent = text;
    // Make web addresses clickable without ever inserting raw HTML.
    div.innerHTML = div.innerHTML.replace(/https?:\/\/[^\s<"']+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
    out.append(div);
  };
  const entry = (x) => { print(`${x.title}${x.period ? `  (${x.period})` : ''}`, 'hi'); if (x.organization) print(`  ${x.organization}`); if (x.description) print(`  ${x.description}`); };
  const find = (q) => projects[Number(q) - 1] || projects.find((x) => x.name.toLowerCase().replace(/\W/g, '').startsWith(q.toLowerCase().replace(/\W/g, '') || '?'));

  const commands = {
    help: ['Show this list', () => Object.entries(commands).forEach(([k, [d]]) => d && print(`  ${k.padEnd(12)}${d}`))],
    about: ['Who I am', () => { print(`${p.name}, ${p.role}`, 'hi'); p.about.forEach((t) => print(t)); }],
    projects: ['List my projects', () => { projects.forEach((x, i) => print(`  ${String(i + 1).padStart(2)}. ${x.name}`)); print('Type "project 1" to read about one.', 'dim'); }],
    project: ['Read about one, by number or name', (q) => {
      const x = q && find(q);
      if (!x) return print('No project found. Type "projects" to see the list.', 'err');
      print(x.name, 'hi'); print(x.summary); x.highlights.forEach((h) => print(`  - ${h}`));
      if (x.repo) print(`Code: ${x.repo}`); if (x.demo) print(`Live: ${x.demo}`);
    }],
    skills: ['What I work with', () => c.skills.forEach((s) => { print(s.title, 'hi'); print(`  ${s.items.join(', ')}`); })],
    experience: ['Where I have worked', () => c.experience.forEach(entry)],
    ...(c.education.length ? { education: ['Where I studied', () => c.education.forEach(entry)] } : {}),
    contact: ['How to reach me', () => { for (const k of ['email', 'github', 'linkedin']) if (p[k]) print(`  ${k.padEnd(10)}${p[k]}`); }],
    open: ['Open a program, e.g. "open paint"', (q = '') => {
      const id = Object.keys(env.apps).find((k) => k === q.toLowerCase() || env.apps[k].toLowerCase() === q.toLowerCase());
      if (id) env.open(id); else print(`Try: ${Object.keys(env.apps).join(', ')}`, 'dim');
    }],
    date: ['Current date and time', () => print(new Date().toString())],
    clear: ['Clear the screen', () => { out.textContent = ''; }],
    exit: ['Close this window', () => env.close()],
    whoami: ['', () => print('A visitor with good taste.')],
    ls: ['', () => print(['about.txt', 'projects/', 'skills/', p.resume ? 'resume.pdf' : 'resume.txt'].join('   '))],
    echo: ['', (...a) => print(a.join(' '))],
    sudo: ['', () => print('Nice try. This incident has been reported to nobody.', 'err')],
  };
  commands.dir = ['', commands.ls[1]];
  commands.cls = ['', commands.clear[1]];

  env.banner.forEach((l) => print(l));
  print('Type "help" to see what you can do.', 'dim');

  $('form', body).addEventListener('submit', (e) => {
    e.preventDefault();
    const line = input.value.trim();
    input.value = '';
    print(`${env.prompt} ${line}`, 'cmd');
    if (line) {
      history.push(line);
      at = history.length;
      const [name, ...args] = line.split(/\s+/);
      const cmd = Object.hasOwn(commands, name.toLowerCase()) && commands[name.toLowerCase()];
      if (cmd) cmd[1](...(name === 'echo' ? args : [args.join(' ')].filter(Boolean)));
      else print(`${name}: command not found. Type "help".`, 'err');
    }
    term.scrollTop = term.scrollHeight;
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      at = Math.max(0, Math.min(history.length, at + (e.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[at] || '';
    } else if (e.key === 'Tab' && input.value && !e.shiftKey) {
      const hit = Object.keys(commands).find((k) => k.startsWith(input.value));
      if (hit) { e.preventDefault(); input.value = hit; }
    }
  });
  term.addEventListener('click', () => { if (!String(getSelection())) input.focus({ preventScroll: true }); });
  setTimeout(() => input.closest('.win.active') && matchMedia('(pointer: fine)').matches && input.focus({ preventScroll: true }), 30);
}

/* ---------- Minesweeper ---------- */
const LEVELS = { Beginner: [9, 9, 10], Intermediate: [16, 16, 40], Expert: [30, 16, 99] };

export function minesweeper(body, win) {
  let W, H, M, cells, state, left, opened, timer, secs, flagMode = false;
  body.innerHTML = `<div class="mines">
    <div class="mines-opts"><label>Level <select>${Object.keys(LEVELS).map((l) => `<option>${l}</option>`).join('')}</select></label>
      <button type="button" class="btn flag-mode" aria-pressed="false">Flag mode</button></div>
    <div class="mines-frame"><div class="mines-top"><output class="lcd" aria-label="Mines left"></output><button type="button" class="face" aria-label="New game"></button><output class="lcd" aria-label="Seconds"></output></div>
    <div class="mines-scroll"><div class="mines-grid" role="grid" aria-label="Minefield"></div></div></div>
    <p class="mines-tip">Right-click, long-press or press F to flag.</p></div>`;
  const grid = $('.mines-grid', body);
  const [leftOut, timeOut] = $$('.lcd', body);
  const face = $('.face', body);
  const level = $('select', body);
  const pad = (n) => (n < 0 ? `-${String(-n).padStart(2, '0')}` : String(Math.min(n, 999)).padStart(3, '0'));
  const FACES = { ready: '🙂', playing: '🙂', won: '😎', lost: '😵' };

  const near = (i) => {
    const x = i % W, y = (i / W) | 0, list = [];
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H) list.push(ny * W + nx);
    }
    return list;
  };
  const setState = (s) => { state = s; face.textContent = FACES[s]; if (s === 'won' || s === 'lost') clearInterval(timer); };
  const paint = (i) => {
    const c = cells[i], el = grid.children[i];
    const lost = state === 'lost';
    el.className = `cell${c.open ? ' open' : ''}${c.open && c.n ? ` n${c.n}` : ''}${c.hit ? ' hit' : ''}`;
    el.textContent = c.open ? (c.mine ? '✹' : c.n || '') : c.flag ? (lost && !c.mine ? '✗' : '⚑') : lost && c.mine ? '✹' : '';
    el.setAttribute('aria-label', `Row ${((i / W) | 0) + 1}, column ${(i % W) + 1}: ${c.open ? (c.mine ? 'mine' : c.n || 'empty') : c.flag ? 'flagged' : 'covered'}`);
  };
  const reset = () => {
    [W, H, M] = LEVELS[level.value];
    clearInterval(timer);
    cells = Array.from({ length: W * H }, () => ({ mine: false, open: false, flag: false, n: 0 }));
    left = M; opened = 0; secs = 0;
    setState('ready');
    leftOut.textContent = pad(left); timeOut.textContent = pad(0);
    grid.style.setProperty('--w', W);
    grid.innerHTML = cells.map((_, i) => `<button type="button" class="cell" data-i="${i}" tabindex="${i ? -1 : 0}"></button>`).join('');
    cells.forEach((_, i) => paint(i));
  };
  const plant = (safe) => {
    const banned = new Set([safe, ...near(safe)]);
    const spots = cells.map((_, i) => i).filter((i) => !banned.has(i));
    for (let k = 0; k < M; k++) {
      const j = k + Math.floor(Math.random() * (spots.length - k));
      [spots[k], spots[j]] = [spots[j], spots[k]];
      cells[spots[k]].mine = true;
    }
    cells.forEach((c, i) => { c.n = near(i).filter((j) => cells[j].mine).length; });
    setState('playing');
    timer = setInterval(() => { timeOut.textContent = pad(++secs); }, 1000);
  };
  const reveal = (i) => {
    if (cells[i].flag || cells[i].open || state === 'won' || state === 'lost') return;
    if (state === 'ready') plant(i);
    if (cells[i].mine) {
      cells[i].open = cells[i].hit = true;
      setState('lost');
      cells.forEach((_, j) => paint(j));
      sfx('error');
      return;
    }
    const queue = [i];
    while (queue.length) {
      const j = queue.pop();
      const c = cells[j];
      if (c.open || c.flag) continue;
      c.open = true; opened++;
      paint(j);
      if (!c.n) queue.push(...near(j));
    }
    if (opened === W * H - M) {
      cells.forEach((c, j) => { if (c.mine) { c.flag = true; paint(j); } });
      leftOut.textContent = pad(0);
      setState('won');
      sfx('win');
    }
  };
  const flag = (i) => {
    if (cells[i].open || state === 'won' || state === 'lost') return;
    cells[i].flag = !cells[i].flag;
    left += cells[i].flag ? -1 : 1;
    leftOut.textContent = pad(left);
    paint(i);
  };
  const press = (i) => {
    const c = cells[i];
    if (!c.open) return flagMode ? flag(i) : reveal(i);
    const n = near(i);
    if (c.n && n.filter((j) => cells[j].flag).length === c.n) n.forEach(reveal);
  };
  const idx = (e) => { const el = e.target.closest('.cell'); return el ? Number(el.dataset.i) : -1; };
  let hold, held = false;
  grid.addEventListener('click', (e) => { const i = idx(e); if (held) held = false; else if (i >= 0) press(i); });
  grid.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); const i = idx(e); if (i >= 0 && !held) flag(i); });
  grid.addEventListener('pointerdown', (e) => {
    held = false;
    const i = idx(e);
    if (e.pointerType !== 'mouse' && i >= 0) hold = setTimeout(() => { held = true; flag(i); navigator.vibrate?.(20); }, 420);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointermove']) grid.addEventListener(ev, (e) => { if (ev !== 'pointermove' || Math.hypot(e.movementX, e.movementY) > 4) clearTimeout(hold); });
  grid.addEventListener('keydown', (e) => {
    const i = idx(e);
    const to = { ArrowLeft: i % W ? i - 1 : i, ArrowRight: (i + 1) % W ? i + 1 : i, ArrowUp: i - W, ArrowDown: i + W }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      if (cells[to]) { grid.children[i].tabIndex = -1; grid.children[to].tabIndex = 0; grid.children[to].focus(); }
    } else if (e.key.toLowerCase() === 'f') flag(i);
  });
  $('.flag-mode', body).addEventListener('click', (e) => { flagMode = !flagMode; e.currentTarget.setAttribute('aria-pressed', flagMode); });
  face.addEventListener('click', reset);
  const fit = () => { const m = $('.mines', body); win?.fit?.(grid.offsetWidth + 60, m.scrollHeight); };
  level.addEventListener('change', () => { reset(); fit(); });
  reset();
  fit();
  return () => { clearInterval(timer); clearTimeout(hold); };
}

/* ---------- Paint ---------- */
const COLORS = ['#000000', '#7f7f7f', '#8b1a1a', '#e03131', '#f08c00', '#ffd43b', '#2f9e44', '#1c7ed6', '#3b2fb5', '#9c36b5', '#ffffff', '#ced4da', '#a0673d', '#ffa8a8', '#ffd8a8', '#fff3bf', '#b2f2bb', '#a5d8ff', '#bac8ff', '#eebefa'];
const TOOLS = [
  ['brush', 'Brush', '<path d="M20 4L10 14M9 14c-3 0-3 3-5 5 4 1 8 0 8-2.500z"/>'],
  ['eraser', 'Eraser', '<path d="M9 19l-5-5L14 4l6 6-9 9zM9 9l6 6M11 19h9"/>'],
  ['fill', 'Fill', '<path d="M5 12l7-7 7 7-7 7zM9 4l3 3M20.500 15c1 2 1 4 0 4s-1-2 0-4z"/>'],
  ['pick', 'Pick colour', '<path d="M4 20l1-4 8-8 3 3-8 8zM13 6l5 5M15 8l3-4 2 2-4 3"/>'],
  ['line', 'Line', '<path d="M5 19L19 5"/>'],
  ['rect', 'Rectangle', '<rect x="4" y="6" width="16" height="12"/>'],
  ['oval', 'Oval', '<ellipse cx="12" cy="12" rx="8.500" ry="6"/>'],
];

export function paint(body) {
  body.innerHTML = `<div class="paint">
    <div class="paint-tools" role="toolbar" aria-label="Tools">${TOOLS.map(([id, name, d], i) => `<button type="button" class="tool" data-tool="${id}" title="${name}" aria-label="${name}" aria-pressed="${!i}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg></button>`).join('')}
      <label class="paint-size">Size <input type="range" min="1" max="40" value="4"></label></div>
    <div class="paint-stage"><canvas aria-label="Drawing area"></canvas></div>
    <div class="paint-foot"><div class="swatches" role="group" aria-label="Colours"><input type="color" value="#000000" aria-label="Custom colour">${COLORS.map((c) => `<button type="button" style="background:${c}" data-c="${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
      <div class="paint-act"><button type="button" class="btn" data-do="undo">Undo</button><button type="button" class="btn" data-do="clear">Clear</button><button type="button" class="btn" data-do="save">Save picture</button></div></div></div>`;
  const stage = $('.paint-stage', body);
  const cv = $('canvas', body);
  const g = cv.getContext('2d', { willReadFrequently: true });
  const custom = $('input[type=color]', body);
  const size = $('input[type=range]', body);
  cv.width = Math.max(280, Math.min(1400, stage.clientWidth - 12));
  cv.height = Math.max(200, Math.min(900, stage.clientHeight - 12));
  g.fillStyle = '#fff';
  g.fillRect(0, 0, cv.width, cv.height);
  g.lineCap = g.lineJoin = 'round';
  let tool = 'brush', color = '#000000', from = null, base = null;
  const undo = [];
  const snap = () => { undo.push(g.getImageData(0, 0, cv.width, cv.height)); if (undo.length > 12) undo.shift(); };
  const setTool = (t) => { tool = t; $$('.tool', body).forEach((b) => b.setAttribute('aria-pressed', b.dataset.tool === t)); };
  const setColor = (c) => { color = c; custom.value = c; };
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.x) * cv.width) / r.width, y: ((e.clientY - r.y) * cv.height) / r.height }; };

  const flood = (x, y) => {
    x |= 0; y |= 0;
    const img = g.getImageData(0, 0, cv.width, cv.height);
    const px = new Uint32Array(img.data.buffer);
    const n = parseInt(color.slice(1), 16);
    const to = (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0;
    const was = px[y * cv.width + x];
    if (was === to) return;
    const stack = [[x, y]];
    while (stack.length) {
      let [a, b] = stack.pop();
      let i = b * cv.width + a;
      while (a > 0 && px[i - 1] === was) { a--; i--; }
      let up = false, down = false;
      for (; a < cv.width && px[i] === was; a++, i++) {
        px[i] = to;
        if (b > 0) { const m = px[i - cv.width] === was; if (m && !up) stack.push([a, b - 1]); up = m; }
        if (b < cv.height - 1) { const m = px[i + cv.width] === was; if (m && !down) stack.push([a, b + 1]); down = m; }
      }
    }
    g.putImageData(img, 0, 0);
  };
  const stroke = (a, b) => {
    g.strokeStyle = tool === 'eraser' ? '#ffffff' : color;
    g.lineWidth = size.value * (tool === 'eraser' ? 3 : 1);
    g.beginPath();
    if (tool === 'rect') g.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    else if (tool === 'oval') g.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, 7);
    else { g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); }
    g.stroke();
  };
  cv.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const p = pos(e);
    if (tool === 'pick') {
      const d = g.getImageData(p.x, p.y, 1, 1).data;
      setColor(`#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
      return setTool('brush');
    }
    snap();
    if (tool === 'fill') return flood(p.x, p.y);
    cv.setPointerCapture(e.pointerId);
    from = p;
    base = undo[undo.length - 1];
    if (tool === 'brush' || tool === 'eraser') stroke(p, p);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!from) return;
    if (tool === 'brush' || tool === 'eraser') for (const ev of e.getCoalescedEvents?.() || [e]) { const p = pos(ev); stroke(from, p); from = p; }
    else { g.putImageData(base, 0, 0); stroke(from, pos(e)); }
  });
  cv.addEventListener('lostpointercapture', () => { from = null; });
  const doUndo = () => { const last = undo.pop(); if (last) g.putImageData(last, 0, 0); };
  body.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.tool) setTool(t.dataset.tool);
    else if (t.dataset.c) setColor(t.dataset.c);
    else if (t.dataset.do === 'undo') doUndo();
    else if (t.dataset.do === 'clear') { snap(); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); }
    else if (t.dataset.do === 'save') { const a = document.createElement('a'); a.download = 'drawing.png'; a.href = cv.toDataURL(); a.click(); }
  });
  custom.addEventListener('input', () => { color = custom.value; });
  body.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); doUndo(); } });
}

/* ---------- Music ---------- */
export function music(body, env) {
  const own = env.content.music.map((m) => ({ title: m.title || 'Untitled', src: asset(m.file) })).filter((m) => m.src);
  const player = new Player([...own, ...TUNES]);
  body.innerHTML = `<div class="music">
    <div class="music-now"><canvas width="560" height="150" aria-hidden="true"></canvas><p class="music-title" aria-live="polite"></p></div>
    <input class="music-seek" type="range" min="0" max="1000" value="0" aria-label="Position">
    <div class="music-ctl"><span class="music-time">0:00</span>
      <span class="music-btns"><button type="button" data-m="prev" aria-label="Previous">${glyph('prev')}</button><button type="button" class="big" data-m="play" aria-label="Play">${glyph('play')}</button><button type="button" data-m="next" aria-label="Next">${glyph('next')}</button></span>
      <label class="music-vol">${glyph('sound')}<input type="range" min="0" max="100" value="70" aria-label="Volume"></label></div>
    <ol class="music-list">${player.tracks.map((t, i) => `<li><button type="button" data-i="${i}">${esc(t.title)}</button></li>`).join('')}</ol></div>`;
  const cv = $('canvas', body);
  const g = cv.getContext('2d');
  const seek = $('.music-seek', body);
  const playBtn = $('[data-m=play]', body);
  const bars = new Uint8Array(64);
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  let raf, seeking = false, shown = null;
  const sync = () => {
    $('.music-title', body).textContent = player.track.title;
    $$('.music-list button', body).forEach((b, i) => b.toggleAttribute('aria-current', i === player.index));
  };
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (shown !== player.playing) {
      shown = player.playing;
      playBtn.innerHTML = glyph(shown ? 'pause' : 'play');
      playBtn.setAttribute('aria-label', shown ? 'Pause' : 'Play');
    }
    if (player.analyser) player.analyser.getByteFrequencyData(bars);
    g.clearRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 40; i++) {
      const h = Math.max(3, (bars[i] / 255) * 120);
      g.fillStyle = `hsl(${195 + i * 3.5} 85% ${50 + i / 3}%)`;
      g.fillRect(i * 14 + 2, cv.height - h, 10, h);
    }
    if (!seeking) {
      seek.value = player.duration ? (player.time / player.duration) * 1000 : 0;
      $('.music-time', body).textContent = `${mmss(player.time)} / ${mmss(player.duration)}`;
    }
  };
  player.onEnd = () => { player.select(player.index + 1); sync(); player.play(); };
  body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.i) { player.select(Number(b.dataset.i)); player.play(); }
    else if (b.dataset.m === 'play') { if (player.playing) player.pause(); else player.play(); }
    else if (b.dataset.m) player.select(player.index + (b.dataset.m === 'next' ? 1 : -1));
    sync();
  });
  seek.addEventListener('input', () => { seeking = true; });
  seek.addEventListener('change', () => { player.seek(seek.value / 1000); seeking = false; });
  $('.music-vol input', body).addEventListener('input', (e) => player.setVolume(e.target.value / 100));
  sync();
  frame();
  return () => { cancelAnimationFrame(raf); player.destroy(); };
}

/* ---------- Pieces both desktops share ---------- */
export const ext = (url, label, cls = '', icon = 'external') => (safeUrl(url) ? `<a class="${cls}" href="${esc(safeUrl(url))}" target="_blank" rel="noopener">${glyph(icon)}${esc(label)}</a>` : '');

export function projectDetail(p) {
  return `<article class="pd"><h2>${esc(p.name)}</h2><p class="pd-sum">${esc(p.summary)}</p>
    ${p.highlights.length ? `<ul>${p.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
    ${p.tags.length ? `<p class="tags">${p.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</p>` : ''}
    <p class="pd-links">${ext(p.demo, 'Open live demo', 'btn primary')}${ext(p.repo, 'View code', 'btn', 'github')}</p></article>`;
}

export const timeline = (list) => `<ul class="tl">${list.map((x) => `<li><h3>${esc(x.title)}</h3><p class="tl-meta">${[x.organization, x.period].filter(Boolean).map(esc).join(' · ')}</p>${x.description ? `<p>${esc(x.description)}</p>` : ''}${ext(x.url, 'See the work')}</li>`).join('')}</ul>`;

/** Shows the uploaded PDF, or a printable page built from the site content. */
export function resume(body, { content: c }) {
  const p = c.profile;
  const pdf = asset(p.resume);
  const row = (x) => `<div class="cv-row"><div><b>${esc(x.title)}</b>${x.organization ? `, ${esc(x.organization)}` : ''}</div><span>${esc(x.period)}</span></div>${x.description ? `<p>${esc(x.description)}</p>` : ''}`;
  const bare = (u) => esc(u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''));
  const sheet = `<article class="cv"><h1>${esc(p.name)}</h1><p class="cv-role">${esc(p.role)}</p>
    <p class="cv-contact">${[p.location && esc(p.location), p.email && `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`, ...[p.github, p.linkedin].filter(safeUrl).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${bare(u)}</a>`)].filter(Boolean).join(' &nbsp;|&nbsp; ')}</p>
    ${c.experience.length ? `<h2>Experience</h2>${c.experience.map(row).join('')}` : ''}
    ${c.education.length ? `<h2>Education</h2>${c.education.map(row).join('')}` : ''}
    <h2>Projects</h2>${visible(c.projects).slice(0, 6).map((x) => `<div class="cv-row"><div><b>${esc(x.name)}</b></div><span>${esc(x.tags.slice(0, 3).join(', '))}</span></div><p>${esc(x.summary)}</p>`).join('')}
    <h2>Skills</h2>${c.skills.map((s) => `<p><b>${esc(s.title)}:</b> ${esc(s.items.join(', '))}</p>`).join('')}</article>`;
  body.innerHTML = `<div class="doc"><div class="doc-bar">${pdf
    ? `<a class="btn" href="${esc(pdf)}" download="${esc(p.name.replace(/\s+/g, '-'))}-Resume.pdf">${glyph('download')}Download</a><a class="btn" href="${esc(pdf)}" target="_blank" rel="noopener">${glyph('external')}Open in new tab</a>`
    : `<button type="button" class="btn" data-print>${glyph('print')}Print or save as PDF</button>`}</div>
    <div class="doc-page">${pdf ? `<iframe title="Resume" src="${esc(pdf)}"></iframe>` : sheet}</div></div>`;
  $('[data-print]', body)?.addEventListener('click', () => {
    const copy = document.createElement('div');
    copy.id = 'print-sheet';
    copy.innerHTML = sheet;
    document.body.append(copy);
    addEventListener('afterprint', () => copy.remove(), { once: true });
    print();
  });
}

/** A mail form that hands the message to the visitor's own email app. */
export function contact(body, { content: c }) {
  const p = c.profile;
  body.innerHTML = `<form class="mail"><div class="mail-bar"><button class="btn primary">${glyph('mail')}Send</button>${ext(p.github, 'GitHub', 'btn', 'github')}${ext(p.linkedin, 'LinkedIn', 'btn', 'linkedin')}</div>
    <div class="mail-row"><span>To</span><b>${esc(p.name)}</b> <button type="button" class="linky" data-copy>${esc(p.email)}</button></div>
    <label class="mail-row"><span>Subject</span><input name="subject" autocomplete="off" required></label>
    <textarea name="message" aria-label="Message" placeholder="Write your message here" required></textarea>
    <p class="mail-foot" role="status">Send opens this message in your own email app. Click the address to copy it.</p></form>`;
  const form = $('form', body);
  const foot = $('.mail-foot', body);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    location.href = `mailto:${p.email}?subject=${encodeURIComponent(form.subject.value)}&body=${encodeURIComponent(form.message.value)}`;
    foot.textContent = 'Your email app should have opened. If it did not, copy the address above.';
    sfx('ding');
  });
  $('[data-copy]', body).addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(p.email); foot.textContent = 'Email address copied.'; } catch { foot.textContent = `Copy failed. The address is ${p.email}`; }
  });
}
