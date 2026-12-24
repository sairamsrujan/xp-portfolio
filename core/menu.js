// Popup menus with keyboard support, used for menu bars and right-click menus.
let current = null;

export function closeMenu(refocus = false) {
  if (!current) return;
  const { el, off, opener, onClose } = current;
  current = null;
  off();
  el.remove();
  onClose?.();
  if (refocus) opener?.focus?.();
}

/** items: {label, act, checked, disabled, hint} or '-' for a separator */
export function openMenu(items, { x, y, alignRight = false, up = false, onClose, onSide, label = 'Menu' }) {
  closeMenu();
  const opener = document.activeElement;
  const el = document.createElement('div');
  el.className = 'menu';
  el.setAttribute('role', 'menu');
  el.setAttribute('aria-label', label);
  for (const it of items) {
    if (it === '-') { const hr = document.createElement('hr'); el.append(hr); continue; }
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', it.checked === undefined ? 'menuitem' : 'menuitemcheckbox');
    if (it.checked !== undefined) b.setAttribute('aria-checked', it.checked);
    b.disabled = !!it.disabled;
    const s = document.createElement('span');
    s.textContent = it.label;
    b.append(s);
    if (it.hint) { const k = document.createElement('kbd'); k.textContent = it.hint; b.append(k); }
    b.addEventListener('click', () => { closeMenu(true); it.act?.(); });
    b.addEventListener('pointerenter', () => b.focus({ preventScroll: true }));
    el.append(b);
  }
  document.body.append(el);
  const r = el.getBoundingClientRect();
  el.style.left = `${Math.max(4, Math.min(alignRight ? x - r.width : x, innerWidth - r.width - 4))}px`;
  el.style.top = `${Math.max(4, Math.min(up ? y - r.height : y, innerHeight - r.height - 4))}px`;
  const buttons = [...el.querySelectorAll('button:not(:disabled)')];
  const onKey = (e) => {
    const i = buttons.indexOf(document.activeElement);
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); buttons[(i + 1) % buttons.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); buttons[(i - 1 + buttons.length) % buttons.length]?.focus(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') onSide?.(e.key === 'ArrowRight' ? 1 : -1);
  };
  const onDown = (e) => { if (!el.contains(e.target)) closeMenu(); };
  document.addEventListener('keydown', onKey, true);
  const t = setTimeout(() => document.addEventListener('pointerdown', onDown, true));
  addEventListener('blur', closeOnBlur);
  current = { el, opener, onClose, off() { clearTimeout(t); document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true); removeEventListener('blur', closeOnBlur); } };
  el.tabIndex = -1;
  el.focus({ preventScroll: true });
}
const closeOnBlur = () => closeMenu();
export const menuOpen = () => !!current;
