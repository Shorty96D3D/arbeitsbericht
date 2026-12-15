import { setTitle } from '../app.js';
import { put } from '../db.js';
import { h, debounce } from './dom.js';
import { finishReport } from './archive.js';

/** Unterschriftenfeld für den Finger. onChange(dataUrl|null) */
export function signaturePad(container, { onChange, initial = null }) {
  const canvas = h('canvas.sigpad');
  container.append(canvas);
  const ctx = canvas.getContext('2d');
  let ink = false;
  let drawing = false;
  let bounds = null;

  function size() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const hgt = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b2a6b';
  }

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const grow = ([x, y]) => {
    bounds = bounds
      ? [Math.min(bounds[0], x), Math.min(bounds[1], y), Math.max(bounds[2], x), Math.max(bounds[3], y)]
      : [x, y, x, y];
  };

  function exportPng() {
    if (!ink || !bounds) return null;
    const pad = 6;
    const [x0, y0, x1, y1] = [Math.max(0, bounds[0] - pad), Math.max(0, bounds[1] - pad),
      Math.min(canvas.clientWidth, bounds[2] + pad), Math.min(canvas.clientHeight, bounds[3] + pad)];
    const dpr = canvas.width / canvas.clientWidth;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round((x1 - x0) * dpr));
    out.height = Math.max(1, Math.round((y1 - y0) * dpr));
    const o = out.getContext('2d');
    o.fillStyle = '#fff';
    o.fillRect(0, 0, out.width, out.height);
    o.drawImage(canvas, x0 * dpr, y0 * dpr, out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }
  const report = debounce(() => onChange(exportPng()), 200);

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    const p = pos(e);
    grow(p);
    ctx.beginPath();
    ctx.moveTo(...p);
    ctx.lineTo(p[0] + 0.1, p[1] + 0.1);
    ctx.stroke();
    ink = true;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pos(e);
    grow(p);
    ctx.lineTo(...p);
    ctx.stroke();
  });
  const end = () => { if (drawing) { drawing = false; report(); } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  let ready = false;
  // Erst zeichnen, wenn das Feld sichtbar ist (z.B. aufgeklappte Monteur-Unterschrift).
  new ResizeObserver(() => {
    if (ready || !canvas.clientWidth) return;
    ready = true;
    size();
    if (initial) {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(canvas.clientWidth / img.width, canvas.clientHeight / img.height, 1);
        const w = img.width * s;
        const hh = img.height * s;
        const x = (canvas.clientWidth - w) / 2;
        const y = (canvas.clientHeight - hh) / 2;
        ctx.drawImage(img, x, y, w, hh);
        ink = true;
        bounds = [x, y, x + w, y + hh];
      };
      img.src = initial;
    }
  }).observe(canvas);

  return {
    clear() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ink = false;
      bounds = null;
      onChange(null);
    },
  };
}

export async function renderSign(el, r) {
  setTitle('Unterschrift');
  const save = () => put('reports', r);
  if (!r.signPlace) r.signPlace = String(r.customer.city || '').replace(/^\s*\d{4,5}\s*/, '').trim();

  const custBox = h('div.sigbox');
  const monBox = h('div.sigbox');
  const custPad = signaturePad(custBox, { initial: r.signCustomer, onChange: (d) => { r.signCustomer = d; save(); } });
  const monDetails = h('details', r.signMonteur ? { open: true } : {},
    h('summary', {}, 'Unterschrift Monteur (freiwillig)'), monBox,
    h('button.btn-block', { onclick: () => monPad.clear() }, 'Monteur-Unterschrift löschen'));
  const monPad = signaturePad(monBox, { initial: r.signMonteur, onChange: (d) => { r.signMonteur = d; save(); } });

  const input = (label, key) => h('div', {}, h('label', {}, label),
    h('input', { value: r[key] || '', autocomplete: 'off', oninput: (e) => { r[key] = e.target.value; save(); } }));

  el.append(h('div', {},
    h('div.card', {},
      h('p.hint', {}, 'Kunde unterschreibt hier mit dem Finger:'),
      custBox,
      h('button.btn-block', { onclick: () => custPad.clear() }, 'Unterschrift löschen'),
      input('Name in Druckschrift', 'signName'),
      input('Ort', 'signPlace')),
    h('div.card', {}, monDetails),
    h('button.btn.btn-primary.btn-block.big', { onclick: () => finishReport(r) }, 'PDF erstellen'),
    h('a.btn.btn-block', { href: '#/bericht' }, '← Zurück zum Bericht'),
  ));
}
