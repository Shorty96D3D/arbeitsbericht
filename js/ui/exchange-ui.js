// Vorlagen tauschen und Datensicherung – Bildschirm-Teil.
import { all, put, dumpAll, replaceAll, getSettings, saveSettings } from '../db.js';
import { todayISO, formatDate } from '../model.js';
import { exportTemplates, planImport, exportBackup, parseBackup, needsBackupReminder } from '../exchange.js';
import { shareFile } from './archive.js';
import { h, dialog, confirmDialog } from './dom.js';

const ok = (title, text) => dialog(title, text, [{ label: 'OK', value: true, cls: 'btn-primary' }]);

/** Datei auswählen lassen und als Text lesen. (Ohne accept, weil das iPhone .json-Dateien sonst manchmal ausgraut.) */
function pickFileText() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', style: 'display:none' });
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.remove();
      resolve(f ? await f.text().catch(() => null) : null);
    });
    document.body.append(input);
    input.click();
  });
}

const jsonBlob = (obj) => new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });

async function shareTemplates() {
  const templates = (await all('templates')).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const materials = await all('materials');
  const chosen = new Set();
  const boxes = templates.map((t) => {
    const btn = h('button.qcard', {
      onclick: () => {
        if (chosen.has(t)) chosen.delete(t); else chosen.add(t);
        btn.classList.toggle('on', chosen.has(t));
        btn.querySelector('.circle').classList.toggle('on', chosen.has(t));
        btn.querySelector('.circle').textContent = chosen.has(t) ? '✓' : '';
      },
    }, h('span.qtext', {}, t.name), h('span.circle', {}, ''));
    return btn;
  });
  const act = await dialog('Welche Vorlagen teilen?',
    h('div', {}, h('p.hint', {}, 'Namen von Monteur und Kunden werden nie mitgeschickt.'), h('div.pick', {}, boxes)),
    [{ label: 'Ausgewählte teilen', value: 'share', cls: 'btn-primary' }, { label: 'Alle teilen', value: 'all' }, { label: 'Abbrechen', value: null }]);
  if (!act) return;
  const list = act === 'all' ? templates : templates.filter((t) => chosen.has(t));
  if (!list.length) { await ok('Keine Vorlage ausgewählt', 'Bitte mindestens eine Vorlage antippen.'); return; }
  await shareFile(jsonBlob(exportTemplates(list, materials)), `Vorlagen_${todayISO()}.json`, 'application/json');
}

async function importTemplates() {
  const text = await pickFileText();
  if (text == null) return;
  const plan = planImport(text, { templates: await all('templates'), materials: await all('materials') });
  if (!plan.ok) { await ok('Fehler', plan.error); return; }
  const choices = {};
  for (const name of plan.conflicts) {
    const c = await dialog(`„${name}“ gibt es schon`, 'Was soll mit der Vorlage passieren?', [
      { label: 'Ersetzen', value: 'replace', cls: 'btn-primary' },
      { label: 'Zusätzlich behalten', value: 'keep' },
      { label: 'Überspringen', value: 'skip' },
    ]);
    choices[name] = c || 'skip';
  }
  const res = plan.apply(choices);
  for (const m of res.materials) await put('materials', m);
  for (const t of res.templates) await put('templates', t);
  await ok('Import fertig', `${res.templates.length} Vorlage(n) übernommen.`);
}

async function backupNow(redraw) {
  const s = await getSettings();
  const dump = await dumpAll();
  const shared = await shareFile(jsonBlob(exportBackup(dump)), `Arbeitsbericht-Sicherung_${todayISO()}.json`, 'application/json');
  if (shared) {
    await saveSettings({ ...s, lastBackup: new Date().toISOString() });
    redraw?.();
  }
}

async function restore() {
  const text = await pickFileText();
  if (text == null) return;
  const data = parseBackup(text);
  if (!data) { await ok('Fehler', 'Datei konnte nicht gelesen werden'); return; }
  const n = data.reports.length;
  if (!await confirmDialog('Sicherung einspielen?', `Alle Daten auf dem Handy werden ersetzt (Sicherung enthält ${n} Berichte und ${data.templates.length} Vorlagen). Fortfahren?`, 'Ja, ersetzen', 'btn-danger')) return;
  await replaceAll(data);
  await ok('Fertig', 'Die Sicherung wurde eingespielt.');
  location.hash = '#/';
}

export async function backupBanner() {
  const s = await getSettings();
  const count = (await all('reports')).filter((r) => r.id !== 'draft').length;
  if (!needsBackupReminder(s.lastBackup, new Date(), count)) return null;
  return h('div.banner', {},
    h('b', {}, s.lastBackup ? 'Letzte Sicherung vor über 30 Tagen. ' : 'Noch keine Datensicherung. '),
    'Wenn das Handy kaputt geht, sind sonst alle Berichte weg.',
    h('button.btn-primary.btn-block', { onclick: () => backupNow(() => document.querySelector('.banner')?.remove()) }, 'Jetzt sichern'));
}

export async function exchangeSection() {
  const s = await getSettings();
  const last = h('p.hint', {}, `Letzte Sicherung: ${s.lastBackup ? formatDate(s.lastBackup.slice(0, 10)) : 'noch nie'}`);
  return h('div', {},
    h('h2', {}, 'Vorlagen mit Kollegen tauschen'),
    h('div.card', {},
      h('button.btn-block', { onclick: shareTemplates }, 'Vorlagen teilen'),
      h('button.btn-block', { onclick: importTemplates }, 'Vorlagen importieren'),
      h('p.hint', {}, 'Datei vom Kollegen zuerst in „Dateien“ speichern, dann hier importieren.')),
    h('h2', {}, 'Datensicherung'),
    h('div.card', {},
      last,
      h('button.btn-primary.btn-block', { onclick: () => backupNow(() => { last.textContent = `Letzte Sicherung: ${formatDate(todayISO())}`; }) }, 'Alles sichern (Datei)'),
      h('button.btn-danger.btn-block', { onclick: restore }, 'Sicherung einspielen')));
}
