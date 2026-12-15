import { setTitle } from '../app.js';
import { all, put, del, getSettings, saveSettings } from '../db.js';
import { uid, formatDate, archiveMatches, templateFromReport, uniqueName } from '../model.js';
import { buildPdf, pdfFileName } from '../pdf.js';
import { h, dialog, confirmDialog } from './dom.js';

/** Datei über das Teilen-Menü weitergeben (Outlook, Dateien …), sonst herunterladen. */
export async function shareFile(blob, name, type) {
  const file = new File([blob], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if (e?.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

async function sharePdf(report) {
  const settings = await getSettings();
  return shareFile(buildPdf(report, settings), pdfFileName(report), 'application/pdf');
}

async function viewPdf(report) {
  const url = URL.createObjectURL(buildPdf(report, await getSettings()));
  window.open(url, '_blank');
}

export async function askSaveTemplate(report) {
  const input = h('input', { value: report.title || '', placeholder: 'Name der Vorlage' });
  const name = await dialog('Als Vorlage speichern?',
    h('div', {}, h('p', {}, 'Gespeichert werden Arbeitsschritte, Zeit, Material und Zusatzfragen – ohne Kunde und Datum.'), h('label', {}, 'Name der Vorlage'), input),
    [{ label: 'Ja, als Vorlage speichern', value: () => input.value.trim() || 'Neue Vorlage', cls: 'btn-primary' }, { label: 'Nein', value: null }]);
  if (!name) return;
  const templates = await all('templates');
  const { template, newMaterials } = templateFromReport(report, name);
  const same = templates.find((t) => t.name === name);
  if (same) {
    const choice = await dialog(`„${name}“ gibt es schon`, 'Was soll passieren?', [
      { label: 'Alte Vorlage ersetzen', value: 'replace', cls: 'btn-primary' },
      { label: 'Zusätzlich behalten', value: 'keep' },
      { label: 'Abbrechen', value: null },
    ]);
    if (!choice) return;
    if (choice === 'replace') template.id = same.id;
    else template.name = uniqueName(templates.map((t) => t.name), name);
  }
  for (const m of newMaterials) await put('materials', m);
  await put('templates', template);
  await dialog('Vorlage gespeichert', `„${template.name}“ ist jetzt in der Suche.`, [{ label: 'OK', value: true, cls: 'btn-primary' }]);
}

/** Bericht abschließen: ins Archiv, PDF teilen, danach „Als Vorlage speichern?“ */
export async function finishReport(draft) {
  const settings = await getSettings();
  if (draft.timeMode === 'combined' && draft.timeLabel !== settings.timeLabel) {
    await saveSettings({ ...settings, timeLabel: draft.timeLabel });
  }
  const report = { ...draft, id: uid(), createdAt: new Date().toISOString() };
  await put('reports', report);
  await del('reports', 'draft');
  // Eigener Knopf zum Teilen: das iPhone erlaubt das Teilen-Menü nur direkt nach einem Antippen.
  let again = true;
  while (again) {
    const act = await dialog('PDF ist fertig ✓', 'Der Bericht ist im Archiv gespeichert.', [
      { label: 'PDF teilen / speichern', value: 'share', cls: 'btn-primary' },
      { label: 'PDF ansehen', value: 'view' },
      { label: 'Weiter', value: null },
    ]);
    if (act === 'share') await sharePdf(report);
    else if (act === 'view') await viewPdf(report);
    else again = false;
  }
  await askSaveTemplate(report);
  location.hash = '#/archiv';
}

export async function render(el) {
  setTitle('Archiv');
  const reports = (await all('reports')).filter((r) => r.id !== 'draft')
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  const list = h('div');
  const input = h('input.search', { type: 'search', placeholder: 'Suchen: Kunde, Datum, Arbeit', oninput: () => show() });

  async function open(r) {
    const act = await dialog(`${formatDate(r.date)} · ${r.customer?.name || 'ohne Kunde'}`, r.title || '', [
      { label: 'PDF teilen / speichern', value: 'share', cls: 'btn-primary' },
      { label: 'PDF ansehen', value: 'view' },
      { label: 'Als Vorlage speichern', value: 'tpl' },
      { label: 'Bericht löschen', value: 'del', cls: 'btn-danger' },
      { label: 'Schließen', value: null },
    ]);
    if (act === 'share') await sharePdf(r);
    if (act === 'view') await viewPdf(r);
    if (act === 'tpl') await askSaveTemplate(r);
    if (act === 'del' && await confirmDialog('Bericht löschen?', 'Der Bericht wird endgültig aus dem Archiv gelöscht.', 'Endgültig löschen', 'btn-danger')) {
      await del('reports', r.id);
      reports.splice(reports.indexOf(r), 1);
      show();
    }
  }

  function show() {
    const found = reports.filter((r) => archiveMatches(r, input.value));
    list.replaceChildren(...found.map((r) => h('button.tpl', { onclick: () => open(r) },
      `${formatDate(r.date)} · ${r.customer?.name || 'ohne Kunde'}`,
      h('small', {}, [r.title, r.customer?.city].filter(Boolean).join(' · ')))));
    if (!found.length) list.append(h('p.hint', {}, reports.length ? 'Nichts gefunden.' : 'Noch keine Berichte im Archiv.'));
  }

  el.append(h('div', {}, input, h('h2', {}, `${reports.length} Berichte`), list));
  show();
}
