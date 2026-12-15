// Kleine Helfer zum Bauen der Bildschirme.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** h('button.btn-primary', { onclick }, 'Text', child...) */
export function h(tag, attrs = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/** Einfaches Auswahlfenster. buttons: [{label, value, cls}] -> Promise<value|null> */
export function dialog(title, body, buttons) {
  return new Promise((resolve) => {
    const close = (v) => { overlay.remove(); resolve(v); };
    const overlay = h('div.overlay', { onclick: (e) => e.target === overlay && close(null) },
      h('div.dialog', {},
        h('h3', {}, title),
        body ? (body instanceof Node ? body : h('p', {}, body)) : null,
        h('div.dialog-buttons', {}, buttons.map((b) => h(`button.btn-block.${b.cls || 'x'}`, { onclick: () => close(typeof b.value === 'function' ? b.value() : b.value) }, b.label))),
      ));
    document.body.append(overlay);
  });
}

export const confirmDialog = (title, text, yes = 'Ja', cls = 'btn-primary') =>
  dialog(title, text, [{ label: yes, value: true, cls }, { label: 'Abbrechen', value: false }]);
