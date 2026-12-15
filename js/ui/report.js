import { setTitle } from '../app.js';
import { get, put, getSettings, materialsById } from '../db.js';
import { toggleQuestion, parseHours, formatHours, uid } from '../model.js';
import { h, debounce } from './dom.js';
import { renderSign } from './signature.js';
import { pickMaterial } from './editors.js';

const STEP = 0.25;

export async function render(el, params) {
  let r = await get('reports', 'draft');
  if (!r) {
    setTitle('Bericht');
    el.append(h('div', {}, h('p.hint', {}, 'Kein angefangener Bericht.'), h('a.btn.btn-primary.btn-block', { href: '#/' }, 'Neuen Bericht anfangen')));
    return;
  }
  if (params.get('step') === 'sign') return renderSign(el, r);

  setTitle(r.title || 'Bericht');
  const settings = await getSettings();
  const mats = await materialsById();
  const saveNow = () => put('reports', r);
  const saveLater = debounce(saveNow, 300);
  const box = h('div');
  el.append(box);

  /** Ändern + speichern + neu zeichnen (für Antippen). */
  const change = async (fn) => {
    fn();
    await saveNow();
    draw();
  };

  const text = (label, get_, set, attrs = {}) => {
    const tag = attrs.multiline ? 'textarea' : 'input';
    return h('div', {},
      h('label', {}, label),
      h(tag, { ...attrs, multiline: null, value: get_() ?? '', oninput: (e) => { set(e.target.value); saveLater(); } }));
  };

  function hoursField(label, key) {
    const input = h('input.hours', {
      inputmode: 'decimal', value: formatHours(r[key]), 'aria-label': label,
      onchange: (e) => { r[key] = parseHours(e.target.value); e.target.value = formatHours(r[key]); saveNow(); },
    });
    const step = (d) => change(() => { r[key] = Math.max(0, Math.round((r[key] + d) * 100) / 100); });
    return h('div.stepper', {},
      h('button', { onclick: () => step(-STEP), 'aria-label': `${label} weniger` }, '−'),
      input, h('span.unit', {}, 'Std.'),
      h('button', { onclick: () => step(STEP), 'aria-label': `${label} mehr` }, '+'));
  }

  function circle(on) {
    return h(`span.circle${on ? '.on' : ''}`, { 'aria-hidden': 'true' }, on ? '✓' : '');
  }

  function questionCards() {
    if (!r.questions.length) return h('p.hint', {}, 'Diese Vorlage hat keine Zusatzfragen.');
    return h('div', {}, r.questions.map((q) => {
      const on = r.questionsOn.includes(q.id);
      return h(`button.qcard${on ? '.on' : ''}`, {
        'aria-pressed': on ? 'true' : 'false',
        onclick: () => change(() => { r = toggleQuestion(r, q.id, mats); }),
      }, h('span.qtext', {}, q.text), circle(on));
    }));
  }

  function materialRows() {
    return h('div', {},
      r.materials.length ? null : h('p.hint', {}, 'Noch kein Material.'),
      r.materials.map((m) => h(`div.mrow${m.used ? '.on' : ''}`, {},
        h('button.mtick', { onclick: () => change(() => { m.used = !m.used; }), 'aria-pressed': m.used ? 'true' : 'false', 'aria-label': `${m.name} verbaut` }, circle(m.used)),
        h('div.mname', { onclick: () => change(() => { m.used = !m.used; }) }, m.name, m.maker ? h('small', {}, m.maker) : null),
        h('div.mqty', {},
          h('button', { onclick: () => change(() => { m.qty = Math.max(0, Math.round((m.qty - 1) * 100) / 100); }), 'aria-label': 'weniger' }, '−'),
          h('input', { inputmode: 'decimal', value: String(m.qty).replace('.', ','), onchange: (e) => { m.qty = parseHours(e.target.value); saveNow(); } }),
          h('button', { onclick: () => change(() => { m.qty = Math.round((m.qty + 1) * 100) / 100; m.used = true; }), 'aria-label': 'mehr' }, '+')),
        h('span.munit', {}, m.unit))),
      h('button.btn-block', { onclick: addMaterial }, '+ Material hinzufügen'));
  }

  async function addMaterial() {
    const picked = await pickMaterial('once');
    if (picked) change(() => r.materials.push({ key: uid(), materialId: picked.id, name: picked.name, maker: picked.maker || '', unit: picked.unit || 'Stk.', qty: 1, used: true, source: 'extra' }));
  }

  function monteurChips() {
    const names = [...new Set([...settings.monteure.map((p) => p.name), ...r.monteure])];
    return h('div.chips', {}, names.map((n) => {
      const on = r.monteure.includes(n);
      return h(`button.chip${on ? '.on' : ''}`, { 'aria-pressed': on ? 'true' : 'false', onclick: () => change(() => { r.monteure = on ? r.monteure.filter((x) => x !== n) : [...r.monteure, n]; }) }, n);
    }));
  }

  function timeSection() {
    const kfz = h(`button.qcard.kfz${r.kfz ? '.on' : '.off'}`, {
      'aria-pressed': r.kfz ? 'true' : 'false',
      onclick: () => change(() => { r.kfz = !r.kfz; }),
    }, h('span.qtext', {}, r.kfz ? '+ Kfz-Pauschale' : 'Kfz-Pauschale ausgeblendet (antippen zum Einblenden)'), circle(r.kfz));
    if (r.timeMode === 'split') {
      return h('div.card', {},
        h('label', {}, 'Arbeitszeit'), hoursField('Arbeitszeit', 'az'),
        h('label', {}, 'Fahrzeit'), hoursField('Fahrzeit', 'fz'),
        kfz,
        h('button.linkish', { onclick: () => change(() => { r.timeMode = 'combined'; r.hours = Math.round((r.az + r.fz) * 100) / 100; }) }, 'Zusammengefasst eintragen'));
    }
    return h('div.card', {},
      h('label', {}, 'Text auf dem Bericht (frei änderbar)'),
      h('input', { value: r.timeLabel, oninput: (e) => { r.timeLabel = e.target.value; saveLater(); } }),
      h('label', {}, 'Zeit'), hoursField('Zeit', 'hours'),
      kfz,
      h('button.linkish', { onclick: () => change(() => { r.timeMode = 'split'; r.az = r.hours; r.fz = 0; }) }, 'Arbeitszeit und Fahrzeit getrennt eintragen'));
  }

  function draw() {
    const y = window.scrollY;
    box.replaceChildren(h('div', {},
      h('div.card', {},
        h('label', {}, 'Datum'),
        h('input', { type: 'date', value: r.date, onchange: (e) => { if (e.target.value) r.date = e.target.value; else e.target.value = r.date; saveNow(); } }),
        text('Arbeit (Überschrift)', () => r.title, (v) => { r.title = v; setTitle(v || 'Bericht'); }),
        text('Arbeitsschritte (eine Zeile pro Schritt)', () => r.steps, (v) => { r.steps = v; }, { multiline: true, rows: 4 })),
      h('h2', {}, 'Zusatzfragen'),
      questionCards(),
      h('h2', {}, 'Material'),
      h('div.card', {}, materialRows()),
      h('h2', {}, 'Kunde / Einsatzort'),
      h('div.card', {},
        text('Name', () => r.customer.name, (v) => { r.customer.name = v; }, { autocomplete: 'off' }),
        text('Straße', () => r.customer.street, (v) => { r.customer.street = v; }, { autocomplete: 'off' }),
        text('PLZ Ort', () => r.customer.city, (v) => { r.customer.city = v; }, { autocomplete: 'off' })),
      h('h2', {}, 'Monteur'),
      h('div.card', {}, monteurChips()),
      h('h2', {}, 'Zeit'),
      timeSection(),
      h('div.card', {}, text('Auftrags-/Rechnungsnummer (freiwillig)', () => r.orderNo, (v) => { r.orderNo = v; })),
      h('a.btn.btn-primary.btn-block.big', { href: '#/bericht?step=sign', onclick: () => saveNow() }, 'Weiter zur Unterschrift →'),
    ));
    window.scrollTo(0, y);
  }

  draw();
}
