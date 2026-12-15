import { setTitle } from '../app.js';
import { all, get, put, del } from '../db.js';
import { uid, parseHours, formatHours } from '../model.js';
import { h, debounce, dialog, confirmDialog } from './dom.js';

const byName = (a, b) => a.name.localeCompare(b.name, 'de');

/**
 * Material aus der Liste wählen.
 * mode 'once': Neues nur für diesen Bericht (id null). mode 'save': Neues kommt in die Materialliste.
 */
export async function pickMaterial(mode = 'save') {
  const list = (await all('materials')).sort(byName);
  const results = h('div.pick');
  const search = h('input', { type: 'search', placeholder: 'Material suchen', oninput: () => fill() });
  let finish;
  const done = new Promise((res) => { finish = res; });
  const choose = (m) => { document.querySelector('.overlay')?.remove(); finish(m); };
  const fill = () => {
    const q = search.value.toLowerCase().trim();
    results.replaceChildren(...list
      .filter((m) => `${m.name} ${m.maker}`.toLowerCase().includes(q))
      .map((m) => h('button.tpl', { onclick: () => choose(m) }, m.name, m.maker ? h('small', {}, m.maker) : null)));
    if (q) {
      results.append(h('button.tpl', {
        onclick: async () => {
          const m = { id: mode === 'save' ? uid() : null, name: search.value.trim(), maker: '', unit: 'Stk.' };
          if (mode === 'save') await put('materials', m);
          choose(m);
        },
      }, `+ „${search.value.trim()}“ als neues Material`, h('small', {}, mode === 'save' ? 'wird in die Materialliste aufgenommen' : 'nur für diesen Bericht')));
    }
  };
  fill();
  dialog('Material hinzufügen', h('div', {}, search, results), [{ label: 'Schließen', value: null }]).then(() => finish(null));
  setTimeout(() => search.focus(), 50);
  return done;
}

// ---------- Liste der Vorlagen ----------
async function renderList(el) {
  setTitle('Vorlagen');
  const templates = (await all('templates')).sort(byName);
  el.append(h('div', {},
    h('button.btn-primary.btn-block', {
      onclick: async () => {
        const t = { id: uid(), name: 'Neue Vorlage', keywords: '', steps: '', hours: 1, materials: [], questions: [] };
        await put('templates', t);
        location.hash = `#/vorlage?id=${t.id}`;
      },
    }, '+ Neue Vorlage'),
    templates.map((t) => h('a.tpl', { href: `#/vorlage?id=${t.id}` }, t.name, h('small', {}, `${t.questions.length} Zusatzfragen · ${t.materials.length} Material`))),
    h('a.btn.btn-block', { href: '#/vorlage?view=material' }, 'Materialliste bearbeiten'),
    h('a.btn.btn-block', { href: '#/einstellungen' }, '← Einstellungen'),
  ));
}

// ---------- Material-Mengen (für Vorlage und Zusatzfrage) ----------
function materialRefs(refs, mats, save, redraw) {
  return h('div', {},
    refs.map((ref, i) => {
      const m = mats[ref.materialId];
      return h('div.eref', {},
        h('span.ename', {}, m ? m.name : '(gelöscht)', m?.maker ? h('small', {}, m.maker) : null),
        h('input.eqty', { inputmode: 'decimal', value: String(ref.qty).replace('.', ','), 'aria-label': 'Menge', onchange: (e) => { ref.qty = parseHours(e.target.value) || 1; save(); } }),
        h('button.btn-danger.small', { onclick: () => { refs.splice(i, 1); save(); redraw(); }, 'aria-label': 'Entfernen' }, '✕'));
    }),
    h('button.small', {
      onclick: async () => {
        const m = await pickMaterial('save');
        if (!m) return;
        mats[m.id] = m;
        refs.push({ materialId: m.id, qty: 1 });
        save();
        redraw();
      },
    }, '+ Material'));
}

// ---------- Eine Vorlage bearbeiten ----------
async function renderTemplate(el, id) {
  const t = await get('templates', id);
  if (!t) { location.hash = '#/vorlage'; return; }
  setTitle('Vorlage bearbeiten');
  const mats = Object.fromEntries((await all('materials')).map((m) => [m.id, m]));
  const saveNow = () => put('templates', t);
  const save = debounce(saveNow, 300);
  const box = h('div');
  el.append(box);

  const field = (label, value, set, attrs = {}) => h('div', {}, h('label', {}, label),
    h(attrs.multiline ? 'textarea' : 'input', { ...attrs, multiline: null, value, oninput: (e) => { set(e.target.value); save(); } }));

  function draw() {
    const y = window.scrollY;
    box.replaceChildren(h('div', {},
      h('div.card', {},
        field('Name (erscheint in der Suche)', t.name, (v) => { t.name = v; }),
        field('Suchwörter (z.B. Treppenhaus Licht)', t.keywords || '', (v) => { t.keywords = v; }),
        field('Arbeitsschritte (eine Zeile pro Schritt)', t.steps, (v) => { t.steps = v; }, { multiline: true, rows: 4 }),
        h('label', {}, 'Zeit (Std.)'),
        h('input', { inputmode: 'decimal', value: formatHours(t.hours), onchange: (e) => { t.hours = parseHours(e.target.value); e.target.value = formatHours(t.hours); saveNow(); } })),
      h('h2', {}, 'Material der Vorlage'),
      h('div.card', {}, materialRefs(t.materials, mats, saveNow, draw)),
      h('h2', {}, 'Zusatzfragen'),
      t.questions.map((q, i) => h('div.card', {},
        field(`Zusatzfrage ${i + 1} (Text für den Bericht)`, q.text, (v) => { q.text = v; }, { multiline: true, rows: 2 }),
        h('label', {}, 'Zusätzliche Zeit beim Antippen (Std., meist 0)'),
        h('input', { inputmode: 'decimal', value: formatHours(q.hours || 0), onchange: (e) => { q.hours = parseHours(e.target.value); e.target.value = formatHours(q.hours); saveNow(); } }),
        h('label', {}, 'Material beim Antippen'),
        materialRefs(q.materials, mats, saveNow, draw),
        h('button.btn-danger.btn-block', {
          onclick: async () => {
            if (await confirmDialog('Zusatzfrage löschen?', q.text, 'Löschen', 'btn-danger')) { t.questions.splice(i, 1); await saveNow(); draw(); }
          },
        }, 'Zusatzfrage löschen'))),
      h('button.btn-block', { onclick: () => { t.questions.push({ id: uid(), text: '', hours: 0, materials: [] }); saveNow(); draw(); } }, '+ Zusatzfrage hinzufügen'),
      h('a.btn.btn-primary.btn-block.big', { href: '#/vorlage', onclick: () => saveNow() }, 'Fertig'),
      h('button.btn-danger.btn-block', {
        onclick: async () => {
          if (await confirmDialog('Vorlage löschen?', `„${t.name}“ wird gelöscht. Berichte im Archiv bleiben erhalten.`, 'Löschen', 'btn-danger')) {
            await del('templates', t.id);
            location.hash = '#/vorlage';
          }
        },
      }, 'Vorlage löschen'),
    ));
    window.scrollTo(0, y);
  }
  draw();
}

// ---------- Materialliste ----------
async function renderMaterials(el) {
  setTitle('Materialliste');
  const list = (await all('materials')).sort(byName);
  const templates = await all('templates');
  const rows = h('div');
  const search = h('input.search', { type: 'search', placeholder: 'Material suchen', oninput: () => show() });
  const usedIn = (id) => templates.filter((t) => [...t.materials, ...t.questions.flatMap((q) => q.materials)].some((r) => r.materialId === id)).length;

  function row(m) {
    const save = debounce(() => put('materials', m), 300);
    const inp = (label, key, cls) => h(`input.${cls}`, { value: m[key] || '', placeholder: label, 'aria-label': label, oninput: (e) => { m[key] = e.target.value; save(); } });
    return h('div.card', {},
      inp('Bezeichnung', 'name', 'mn'),
      h('div.row', {}, inp('Hersteller / Typ', 'maker', 'mm'), inp('Einheit', 'unit', 'mu')),
      h('button.btn-danger.btn-block', {
        onclick: async () => {
          const n = usedIn(m.id);
          const text = n ? `Es wird auch aus ${n} Vorlage(n) entfernt.` : 'Es wird aus der Liste gelöscht.';
          if (await confirmDialog(`„${m.name}“ löschen?`, text, 'Löschen', 'btn-danger')) {
            await del('materials', m.id);
            for (const t of templates) {
              const keep = (refs) => refs.filter((r) => r.materialId !== m.id);
              t.materials = keep(t.materials);
              for (const q of t.questions) q.materials = keep(q.materials);
              await put('templates', t);
            }
            list.splice(list.indexOf(m), 1);
            show();
          }
        },
      }, 'Löschen'));
  }
  function show() {
    const q = search.value.toLowerCase().trim();
    rows.replaceChildren(...list.filter((m) => `${m.name} ${m.maker}`.toLowerCase().includes(q)).map(row));
  }
  el.append(h('div', {},
    search,
    h('button.btn-primary.btn-block', {
      onclick: async () => {
        const m = { id: uid(), name: search.value.trim() || 'Neues Material', maker: '', unit: 'Stk.' };
        await put('materials', m);
        list.unshift(m);
        search.value = '';
        show();
      },
    }, '+ Neues Material'),
    rows,
    h('a.btn.btn-block', { href: '#/vorlage' }, '← Vorlagen'),
  ));
  show();
}

export async function render(el, params) {
  if (params.get('view') === 'material') return renderMaterials(el);
  if (params.get('id')) return renderTemplate(el, params.get('id'));
  return renderList(el);
}
