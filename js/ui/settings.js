import { setTitle } from '../app.js';
import { getSettings, saveSettings } from '../db.js';
import { uid } from '../model.js';
import { h, debounce, confirmDialog } from './dom.js';
import { exchangeSection } from './exchange-ui.js';


/** Bild verkleinern (max. 600 px breit) und als PNG-Text speichern. */
function readLogo(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 600 / img.width, 300 / img.height);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export async function render(el) {
  setTitle('Einstellungen');
  const s = await getSettings();
  const saveNow = () => saveSettings(s);
  const save = debounce(saveNow, 300);
  const box = h('div');
  el.append(box);

  function logoPart() {
    const file = h('input', {
      type: 'file', accept: 'image/*', style: 'display:none',
      onchange: async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        s.logo = await readLogo(f);
        await saveNow();
        draw();
      },
    });
    return h('div', {},
      s.logo ? h('img.logo-preview', { src: s.logo, alt: 'Logo' }) : h('p.hint', {}, 'Kein Logo.'),
      file,
      h('div.row', {},
        h('button', { onclick: () => file.click() }, s.logo ? 'Logo ändern' : 'Logo einfügen'),
        s.logo ? h('button.btn-danger', { onclick: async () => { s.logo = null; await saveNow(); draw(); } }, 'Logo entfernen') : null));
  }

  function monteurPart() {
    return h('div', {},
      h('p.hint', {}, 'Mit ★ markierte Namen sind bei jedem neuen Bericht schon ausgewählt.'),
      s.monteure.map((p) => {
        const isDefault = s.defaultMonteurIds.includes(p.id);
        return h('div.row.monteur', {},
          h('button.star', {
            'aria-label': 'Standard', 'aria-pressed': isDefault ? 'true' : 'false',
            onclick: async () => {
              s.defaultMonteurIds = isDefault ? s.defaultMonteurIds.filter((x) => x !== p.id) : [...s.defaultMonteurIds, p.id];
              await saveNow();
              draw();
            },
          }, isDefault ? '★' : '☆'),
          h('input', { value: p.name, 'aria-label': 'Name', oninput: (e) => { p.name = e.target.value; save(); } }),
          h('button.btn-danger.small', {
            'aria-label': 'Löschen',
            onclick: async () => {
              if (!await confirmDialog('Namen löschen?', p.name, 'Löschen', 'btn-danger')) return;
              s.monteure = s.monteure.filter((x) => x !== p);
              s.defaultMonteurIds = s.defaultMonteurIds.filter((x) => x !== p.id);
              await saveNow();
              draw();
            },
          }, '✕'));
      }),
      h('button.btn-block', { onclick: async () => { s.monteure.push({ id: uid(), name: '' }); await saveNow(); draw(); } }, '+ Namen hinzufügen (Kollege)'));
  }

  async function draw() {
    box.replaceChildren(h('div', {},
      h('h2', {}, 'Firmenadresse (oben links auf dem Bericht)'),
      h('div.card', {},
        h('label', {}, 'Eine Zeile pro Zeile auf dem Bericht'),
        h('textarea', { rows: 5, value: s.firmLines.join('\n'), oninput: (e) => { s.firmLines = e.target.value.split('\n'); save(); } })),
      h('h2', {}, 'Logo (freiwillig)'),
      h('div.card', {}, logoPart()),
      h('h2', {}, 'Monteure'),
      h('div.card', {}, monteurPart()),
      h('h2', {}, 'Vorlagen und Material'),
      h('div.card', {},
        h('a.btn.btn-block', { href: '#/vorlage' }, 'Vorlagen und Zusatzfragen bearbeiten'),
        h('a.btn.btn-block', { href: '#/vorlage?view=material' }, 'Materialliste bearbeiten')),
      await exchangeSection(),
    ));
  }
  await draw();
}
