// Reine Bericht-Logik ohne Bildschirm und Speicher (wird automatisch getestet).

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const clone = (x) => JSON.parse(JSON.stringify(x));
const round = (n) => Math.round(n * 100) / 100;

export function todayISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "2026-12-15" -> "15.12.2026" */
export function formatDate(iso) {
  const [y, m, d] = (iso || '').split('-');
  return y && m && d ? `${d}.${m}.${y}` : '';
}

export function parseHours(text) {
  const n = Number(String(text ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? round(n) : 0;
}

export function formatHours(h) {
  const n = round(Number(h) || 0);
  const s = Number.isInteger(n * 10) ? n.toFixed(1) : n.toFixed(2);
  return s.replace('.', ',');
}

function materialLine(ref, source, materialsById) {
  const m = materialsById[ref.materialId] || { name: '(unbekanntes Material)', maker: '', unit: 'Stk.' };
  return { key: uid(), materialId: ref.materialId, name: m.name, maker: m.maker || '', unit: m.unit || 'Stk.', qty: ref.qty, used: true, source };
}

export function newReport(template, settings, today, materialsById = {}) {
  const t = template || { name: '', keywords: '', steps: '', hours: 0, materials: [], questions: [] };
  const names = (settings.defaultMonteurIds || [])
    .map((id) => settings.monteure?.find((p) => p.id === id)?.name)
    .filter(Boolean);
  return {
    id: 'draft',
    date: today,
    templateId: template?.id ?? null,
    title: t.name,
    keywords: t.keywords || '',
    steps: t.steps || '',
    questions: clone(t.questions || []),
    questionsOn: [],
    materials: (t.materials || []).map((r) => materialLine(r, 'template', materialsById)),
    customer: { name: '', street: '', city: '' },
    monteure: names,
    timeMode: 'combined',
    hours: round(t.hours || 0),
    az: round(t.hours || 0),
    fz: 0,
    timeLabel: settings.timeLabel ?? 'Arbeitszeit + Fahrzeit',
    kfz: true,
    orderNo: '',
    signCustomer: null,
    signName: '',
    signPlace: '',
    signMonteur: null,
    createdAt: null,
  };
}

export function toggleQuestion(report, qId, materialsById = {}) {
  const r = clone(report);
  const q = r.questions.find((x) => x.id === qId);
  if (!q) return r;
  const on = r.questionsOn.includes(qId);
  const delta = on ? -(q.hours || 0) : q.hours || 0;
  if (r.timeMode === 'split') r.az = Math.max(0, round(r.az + delta));
  else r.hours = Math.max(0, round(r.hours + delta));
  if (on) {
    r.questionsOn = r.questionsOn.filter((x) => x !== qId);
    r.materials = r.materials.filter((m) => m.source !== `q:${qId}`);
  } else {
    r.questionsOn.push(qId);
    r.materials.push(...(q.materials || []).map((ref) => materialLine(ref, `q:${qId}`, materialsById)));
  }
  return r;
}

export function reportLines(report) {
  const steps = String(report.steps || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const qs = report.questions.filter((q) => report.questionsOn.includes(q.id)).map((q) => q.text.trim());
  return [...steps, ...qs];
}

export function timeLines(report) {
  const lines = [];
  if (report.timeMode === 'split') {
    lines.push(`Arbeitszeit: ${formatHours(report.az)} Std.`, `Fahrzeit: ${formatHours(report.fz)} Std.`);
  } else {
    const label = String(report.timeLabel || '').trim();
    lines.push(label ? `${label}: ${formatHours(report.hours)} Std.` : `${formatHours(report.hours)} Std.`);
  }
  if (report.kfz) lines.push('+ Kfz-Pauschale');
  return lines;
}

export function templateFromReport(report, name) {
  const qHours = report.questions
    .filter((q) => report.questionsOn.includes(q.id))
    .reduce((s, q) => s + (q.hours || 0), 0);
  const total = report.timeMode === 'split' ? report.az + report.fz : report.hours;
  const newMaterials = [];
  const materials = [];
  for (const m of report.materials) {
    if (!m.used || m.source.startsWith('q:')) continue;
    let materialId = m.materialId;
    if (!materialId) {
      materialId = uid();
      newMaterials.push({ id: materialId, name: m.name, maker: m.maker || '', unit: m.unit || 'Stk.' });
    }
    materials.push({ materialId, qty: m.qty });
  }
  return {
    template: {
      id: uid(),
      name,
      keywords: report.keywords || '',
      steps: report.steps,
      hours: Math.max(0, round(total - qHours)),
      materials,
      questions: clone(report.questions),
    },
    newMaterials,
  };
}

export function searchTemplates(templates, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  return templates
    .filter((t) => {
      const hay = `${t.name} ${t.keywords || ''}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export function archiveMatches(report, query) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  const c = report.customer || {};
  const hay = [c.name, c.street, c.city, report.date, formatDate(report.date), report.title, report.orderNo, ...reportLines(report)]
    .join(' ').toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function uniqueName(existing, name) {
  const taken = new Set(existing);
  if (!taken.has(name)) return name;
  let i = 2;
  while (taken.has(`${name} (${i})`)) i++;
  return `${name} (${i})`;
}
