// A small window manager: open, focus, drag, resize, minimise, maximise, close.
import { $, isSmall, reducedMotion } from './store.js';

const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const MIN_W = 260;
const MIN_H = 160;

export class WindowManager {
  /**
   * @param layer   element windows are added to
   * @param chrome  (win) => HTML of the title bar; buttons use data-act="min|max|close"
   * @param area    () => {x, y, w, h} the space windows may use
   * @param dockRect (id) => DOMRect a window minimises into
   * @param onChange called whenever the set, order or state of windows changes
   */
  constructor({ layer, chrome, area, dockRect, onChange }) {
    Object.assign(this, { layer, chrome, area, dockRect, onChange });
    this.windows = new Map();
    this.z = 10;
    this.active = null;
    this.count = 0;
    addEventListener('resize', () => this.windows.forEach((w) => this.#clamp(w)));
  }

  get list() { return [...this.windows.values()]; }
  get(id) { return this.windows.get(id); }

  open(id, opt) {
    const existing = this.windows.get(id);
    if (existing) {
      opt.onReopen?.(existing);
      this.restore(existing);
      return existing;
    }
    const a = this.area();
    const w = Math.min(opt.width || 640, a.w - 16);
    const h = Math.min(opt.height || 460, a.h - 16);
    const step = (this.count++ % 6) * 26;
    const el = document.createElement('section');
    el.className = `win ${opt.className || ''}`;
    el.tabIndex = -1;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', opt.title);
    const win = { id, el, title: opt.title, icon: opt.icon, resizable: opt.resizable !== false, minimized: false, maximized: false, opt };
    win.rect = {
      x: Math.max(a.x + 8, Math.min(a.x + (a.w - w) / 2 + step - 20, a.x + a.w - w - 8)),
      y: Math.max(a.y + 4, Math.min(a.y + (a.h - h) / 2.6 + step - 30, a.y + a.h - h - 8)),
      w, h,
    };
    el.innerHTML = `<header class="win-bar">${this.chrome(win)}</header><div class="win-body"></div>${win.resizable ? EDGES.map((d) => `<i class="rz rz-${d}" data-edge="${d}"></i>`).join('') : ''}`;
    win.body = $('.win-body', el);
    this.windows.set(id, win);
    this.layer.append(el);
    this.#apply(win);
    this.#bind(win);
    win.fit = (cw, ch) => {
      if (win.maximized || isSmall()) return;
      const r = win.rect;
      const { x, y, w: aw, h: ah } = this.area();
      r.w = Math.min(cw + el.offsetWidth - win.body.clientWidth, aw);
      r.h = Math.min(ch + el.offsetHeight - win.body.clientHeight, ah);
      r.x = Math.max(x, Math.min(r.x, x + aw - r.w));
      r.y = Math.max(y, Math.min(r.y, y + ah - r.h));
      this.#apply(win);
    };
    win.cleanup = opt.render(win.body, win);
    if (!reducedMotion()) el.animate([{ opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1 }], { duration: 170, easing: 'cubic-bezier(.2,.8,.3,1)' });
    this.focus(win);
    return win;
  }

  setTitle(win, title) {
    win.title = title;
    win.el.setAttribute('aria-label', title);
    const t = $('.win-title', win.el);
    if (t) t.textContent = title;
    this.onChange?.();
  }

  focus(win) {
    if (this.active !== win) {
      this.active?.el.classList.remove('active');
      this.active = win;
      win.el.classList.add('active');
      win.el.style.zIndex = ++this.z;
    }
    if (!win.el.contains(document.activeElement)) win.el.focus({ preventScroll: true });
    this.onChange?.();
  }

  blur() {
    this.active?.el.classList.remove('active');
    this.active = null;
    this.onChange?.();
  }

  #next() {
    const top = this.list.filter((w) => !w.minimized).sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0];
    if (top) this.focus(top); else this.blur();
  }

  restore(win) {
    if (win.minimized) {
      win.minimized = false;
      win.el.hidden = false;
      this.#fly(win, true);
    }
    this.focus(win);
  }

  async minimize(win) {
    if (win.minimized) return;
    win.minimized = true;
    this.active === win && this.#next();
    await this.#fly(win, false);
    if (win.minimized) win.el.hidden = true;
    this.onChange?.();
  }

  toggle(win) {
    if (win.minimized) this.restore(win);
    else if (this.active === win) this.minimize(win);
    else this.focus(win);
  }

  maximize(win) {
    if (!win.resizable) return;
    win.maximized = !win.maximized;
    win.el.classList.toggle('max', win.maximized);
    this.#apply(win);
    this.onChange?.();
  }

  close(win) {
    if (!this.windows.delete(win.id)) return;
    if (typeof win.cleanup === 'function') win.cleanup();
    if (this.active === win) this.#next();
    const done = () => win.el.remove();
    if (reducedMotion()) done();
    else {
      win.el.inert = true;
      win.el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.97 }], { duration: 110, fill: 'forwards' }).finished.then(done, done);
    }
    this.onChange?.();
  }

  closeAll() { this.list.forEach((w) => this.close(w)); }
  minimizeAll() { this.list.forEach((w) => this.minimize(w)); }

  #fly(win, incoming) {
    const target = this.dockRect?.(win.id);
    if (reducedMotion() || !target) return Promise.resolve();
    const r = win.el.getBoundingClientRect();
    if (!r.width) return Promise.resolve();
    const dx = target.x + target.width / 2 - (r.x + r.width / 2);
    const dy = target.y + target.height / 2 - (r.y + r.height / 2);
    const away = { transform: `translate(${dx}px, ${dy}px) scale(${Math.max(0.05, target.width / r.width)}, .05)`, opacity: 0 };
    const home = { transform: 'none', opacity: 1 };
    return win.el.animate(incoming ? [away, home] : [home, away], { duration: 230, easing: 'cubic-bezier(.4,0,.2,1)' }).finished.catch(() => {});
  }

  #apply(win) {
    const a = this.area();
    const r = win.maximized ? { x: a.x, y: a.y, w: a.w, h: a.h } : win.rect;
    Object.assign(win.el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  }

  #clamp(win) {
    const a = this.area();
    const r = win.rect;
    r.w = Math.max(MIN_W, Math.min(r.w, a.w));
    r.h = Math.max(MIN_H, Math.min(r.h, a.h));
    r.x = Math.max(a.x + 80 - r.w, Math.min(r.x, a.x + a.w - 80));
    r.y = Math.max(a.y, Math.min(r.y, a.y + a.h - 40));
    this.#apply(win);
  }

  #bind(win) {
    const { el } = win;
    const bar = $('.win-bar', el);
    el.addEventListener('pointerdown', () => this.focus(win), true);
    el.addEventListener('focusin', () => this.active !== win && this.focus(win));
    bar.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') this.close(win);
      else if (act === 'min') this.minimize(win);
      else if (act === 'max') this.maximize(win);
    });
    bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button, input, a')) this.maximize(win); });
    bar.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, a')) return;
      this.#track(e, bar, (dx, dy, start) => {
        if (win.maximized) return;
        win.rect.x = start.x + dx;
        win.rect.y = start.y + dy;
        this.#clamp(win);
      }, win);
    });
    el.querySelectorAll('.rz').forEach((h) => h.addEventListener('pointerdown', (e) => {
      const d = h.dataset.edge;
      this.#track(e, h, (dx, dy, s) => {
        const r = win.rect;
        if (d.includes('e')) r.w = Math.max(MIN_W, s.w + dx);
        if (d.includes('s')) r.h = Math.max(MIN_H, s.h + dy);
        if (d.includes('w')) { r.w = Math.max(MIN_W, s.w - dx); r.x = s.x + s.w - r.w; }
        if (d.includes('n')) {
          const top = Math.max(this.area().y, s.y + dy);
          r.h = Math.max(MIN_H, s.y + s.h - top);
          r.y = s.y + s.h - r.h;
        }
        this.#apply(win);
      }, win);
    }));
  }

  #track(e, handle, move, win) {
    if (e.button !== 0 || isSmall()) return;
    const start = { ...win.rect };
    const { clientX, clientY } = e;
    handle.setPointerCapture(e.pointerId);
    document.body.classList.add('dragging');
    const onMove = (ev) => move(ev.clientX - clientX, ev.clientY - clientY, start);
    const end = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('lostpointercapture', end);
      document.body.classList.remove('dragging');
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('lostpointercapture', end);
  }
}
