// Vorlagen tauschen und Datensicherung – reine Logik (wird automatisch getestet).
import { uid, uniqueName } from './model.js';

const TEMPLATES_KIND = 'arbeitsbericht-vorlagen';
const BACKUP_KIND = 'arbeitsbericht-sicherung';
const BAD = { ok: false, error: 'Datei konnte nicht gelesen werden' };
const clone = (x) => JSON.parse(JSON.stringify(x));
const refsOf = (t) => [...(t.materials || []), ...(t.questions || []).flatMap((q) => q.materials || [])];
const matKey = (m) => `${String(m.name || '').trim().toLowerCase()}|${String(m.maker || '').trim().toLowerCase()}`;

function parse(input) {
  if (typeof input !== 'string') return input;
  try { return JSON.parse(input); } catch { return null; }
}

/** Nur Vorlagen + benutzte Materialien. Keine Namen, keine Kunden, keine Einstellungen. */
export function exportTemplates(templates, materials) {
  const used = new Set(templates.flatMap(refsOf).map((r) => r.materialId));
  return {
    kind: TEMPLATES_KIND,
    version: 1,
    templates: clone(templates).map(({ id, name, keywords, steps, hours, materials: m, questions }) => ({ id, name, keywords, steps, hours, materials: m, questions })),
    materials: materials.filter((m) => used.has(m.id)).map(({ id, name, maker, unit }) => ({ id, name, maker, unit })),
  };
}

const validTemplate = (t) => t && typeof t.name === 'string' && Array.isArray(t.materials) && Array.isArray(t.questions);

/**
 * Prüft eine Vorlagen-Datei. apply(choices) gibt zurück, was gespeichert werden soll.
 * choices: { [Name]: 'replace' | 'keep' | 'skip' } für Namen, die es schon gibt.
 */
export function planImport(input, existing) {
  const data = parse(input);
  if (!data || data.kind !== TEMPLATES_KIND || !Array.isArray(data.templates) || !Array.isArray(data.materials)
    || !data.templates.every(validTemplate)) return BAD;
  const names = new Set(existing.templates.map((t) => t.name));
  const conflicts = [...new Set(data.templates.map((t) => t.name).filter((n) => names.has(n)))];

  function apply(choices = {}) {
    const byKey = new Map(existing.materials.map((m) => [matKey(m), m.id]));
    const idMap = new Map();
    const newMaterials = [];
    for (const m of data.materials) {
      const known = byKey.get(matKey(m));
      if (known) { idMap.set(m.id, known); continue; }
      const id = uid();
      idMap.set(m.id, id);
      byKey.set(matKey(m), id);
      newMaterials.push({ id, name: String(m.name || ''), maker: String(m.maker || ''), unit: String(m.unit || 'Stk.') });
    }
    const takenNames = existing.templates.map((t) => t.name);
    const out = [];
    for (const src of data.templates) {
      const t = clone(src);
      const mapRefs = (refs) => refs.filter((r) => idMap.has(r.materialId)).map((r) => ({ materialId: idMap.get(r.materialId), qty: Number(r.qty) || 1 }));
      t.materials = mapRefs(t.materials);
      t.questions = t.questions.map((q) => ({ id: q.id || uid(), text: String(q.text || ''), hours: Number(q.hours) || 0, materials: mapRefs(q.materials || []) }));
      t.keywords = String(t.keywords || '');
      t.steps = String(t.steps || '');
      t.hours = Number(t.hours) || 0;
      const same = existing.templates.find((x) => x.name === t.name);
      if (same) {
        const c = choices[t.name] || 'skip';
        if (c === 'skip') continue;
        if (c === 'replace') t.id = same.id;
        else { t.id = uid(); t.name = uniqueName(takenNames, t.name); }
      } else {
        t.id = uid();
      }
      takenNames.push(t.name);
      out.push(t);
    }
    const usedIds = new Set(out.flatMap(refsOf).map((r) => r.materialId));
    return { templates: out, materials: newMaterials.filter((m) => usedIds.has(m.id)) };
  }
  return { ok: true, conflicts, count: data.templates.length, apply };
}

export function exportBackup(dump, now = new Date()) {
  return { kind: BACKUP_KIND, version: 1, createdAt: now.toISOString(), ...clone(dump) };
}

/** Gibt die Daten zurück oder null, wenn es keine gültige Sicherung ist. */
export function parseBackup(input) {
  const d = parse(input);
  if (!d || d.kind !== BACKUP_KIND) return null;
  const stores = ['settings', 'materials', 'templates', 'reports'];
  if (!stores.every((s) => Array.isArray(d[s]))) return null;
  return Object.fromEntries(stores.map((s) => [s, d[s]]));
}

export function needsBackupReminder(lastBackup, now = new Date(), reportCount = 0) {
  if (!reportCount) return false;
  if (!lastBackup) return true;
  return (now - new Date(lastBackup)) / 86400000 > 30;
}
