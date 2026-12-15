import { setTitle } from '../app.js';
import { all, get, put, getSettings, materialsById } from '../db.js';
import { newReport, searchTemplates, todayISO } from '../model.js';
import { h, confirmDialog } from './dom.js';
import { backupBanner } from './exchange-ui.js';

async function startReport(template) {
  if (await get('reports', 'draft')) {
    const ok = await confirmDialog('Angefangenen Bericht verwerfen?', 'Es gibt schon einen angefangenen Bericht. Wenn du einen neuen anfängst, wird er gelöscht.', 'Neuen Bericht anfangen', 'btn-danger');
    if (!ok) return;
  }
  const r = newReport(template, await getSettings(), todayISO(), await materialsById());
  await put('reports', r);
  location.hash = '#/bericht';
}

export async function render(el) {
  setTitle('Neuer Bericht');
  const templates = await all('templates');
  const draft = await get('reports', 'draft');
  const list = h('div');
  const input = h('input.search', { type: 'search', placeholder: 'Vorlage suchen, z.B. Treppenhaus', autocomplete: 'off', oninput: () => show() });

  function show() {
    const found = searchTemplates(templates, input.value);
    list.replaceChildren(
      ...found.map((t) => h('button.tpl', { onclick: () => startReport(t) }, t.name, h('small', {}, (t.steps || '').split('\n')[0]))),
      ...(found.length ? [] : [h('p.hint', {}, 'Keine Vorlage gefunden.')]),
    );
  }

  el.append(h('div', {},
    await backupBanner(),
    draft ? h('div.banner', {}, h('b', {}, 'Angefangener Bericht: '), draft.title || draft.customer?.name || 'ohne Titel',
      h('a.btn.btn-primary.btn-block', { href: '#/bericht' }, 'Weiter bearbeiten')) : null,
    input,
    h('h2', {}, 'Vorlagen'),
    list,
    h('button.btn-block', { onclick: () => startReport(null) }, '+ Leerer Bericht ohne Vorlage'),
  ));
  show();
}
