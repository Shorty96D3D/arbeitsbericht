// A4-Arbeitsbericht als PDF (jsPDF liegt in vendor/ und wird in index.html geladen).
import { formatDate, reportLines, timeLines } from './model.js';

const PAGE_W = 210;
const PAGE_H = 297;
const M = 20; // Rand
const CONTENT_W = PAGE_W - 2 * M;
const BOX_W = 80;
const BOX_X = PAGE_W - M - BOX_W;
const SIG_H = 42;
const BLUE = [31, 78, 121];
const GREY = [110, 110, 110];

export function pdfFileName(report) {
  const name = String(report.customer?.name || '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  return `Arbeitsbericht_${report.date}${name ? `_${name}` : ''}.pdf`;
}

const qtyText = (q) => String(Math.round((Number(q) || 0) * 100) / 100).replace('.', ',');

export function buildPdfDoc(report, settings) {
  const { jsPDF } = globalThis.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: false });
  doc.setLineHeightFactor(1.25);
  let y = M;

  const font = (size, style = 'normal', color = [0, 0, 0]) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const lineH = (size) => size * 0.3528 * 1.3;
  const newPage = () => { doc.addPage(); y = M; };
  const ensure = (needed) => { if (y + needed > PAGE_H - M - 8) { newPage(); return true; } return false; };

  // --- Kopf links: Logo + Firmenadresse ---
  let leftY = M;
  if (settings.logo) {
    try {
      const p = doc.getImageProperties(settings.logo);
      const s = Math.min(45 / p.width, 22 / p.height);
      doc.addImage(settings.logo, M, leftY, p.width * s, p.height * s);
      leftY += p.height * s + 3;
    } catch { /* kaputtes Logo: ohne weiter */ }
  }
  const firm = (settings.firmLines || []).map((l) => l.trim()).filter(Boolean);
  firm.forEach((line, i) => {
    font(i === 0 ? 12 : 10, i === 0 ? 'bold' : 'normal');
    const parts = doc.splitTextToSize(line, BOX_X - M - 6);
    doc.text(parts, M, leftY + lineH(i === 0 ? 12 : 10) * 0.8);
    leftY += lineH(i === 0 ? 12 : 10) * parts.length;
  });

  // --- Kopf rechts: Kasten ---
  const boxLines = [];
  boxLines.push({ t: `Datum: ${formatDate(report.date)}`, size: 10 });
  if (String(report.orderNo || '').trim()) boxLines.push({ t: `Auftrags-Nr.: ${report.orderNo.trim()}`, size: 10 });
  if (report.monteure?.length) boxLines.push({ t: `Monteur: ${report.monteure.join(', ')}`, size: 10 });
  const tl = timeLines(report);
  tl.forEach((t, i) => {
    const isKfz = t.startsWith('+ Kfz');
    boxLines.push({ t, size: isKfz ? 10 : 11, style: isKfz ? 'normal' : 'bold', gap: i === 0 ? 1.5 : 0 });
  });
  let by = M + 5;
  const boxStart = M;
  const rendered = [];
  for (const b of boxLines) {
    font(b.size, b.style);
    const parts = doc.splitTextToSize(b.t, BOX_W - 8);
    by += b.gap || 0;
    rendered.push({ ...b, parts, y: by });
    by += lineH(b.size) * parts.length;
  }
  const boxH = by - boxStart + 1.5;
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.4);
  doc.roundedRect(BOX_X, boxStart, BOX_W, boxH, 2, 2);
  for (const b of rendered) {
    font(b.size, b.style);
    doc.text(b.parts, BOX_X + 4, b.y);
  }

  y = Math.max(leftY, boxStart + boxH) + 10;

  // --- Kunde / Einsatzort ---
  const cust = [report.customer?.name, report.customer?.street, report.customer?.city].map((s) => String(s || '').trim()).filter(Boolean);
  if (cust.length) {
    font(9, 'bold', GREY);
    doc.text('Kunde / Einsatzort', M, y);
    y += 5;
    cust.forEach((line, i) => {
      font(11, i === 0 ? 'bold' : 'normal');
      doc.text(line, M, y);
      y += lineH(11);
    });
    y += 6;
  }

  // --- Arbeitsbericht ---
  font(14, 'bold', BLUE);
  doc.text('Arbeitsbericht', M, y);
  y += 7;
  if (String(report.title || '').trim()) {
    font(11, 'bold');
    const parts = doc.splitTextToSize(report.title.trim(), CONTENT_W);
    doc.text(parts, M, y);
    y += lineH(11) * parts.length + 1;
  }
  font(11);
  for (const line of reportLines(report)) {
    const parts = doc.splitTextToSize(line, CONTENT_W - 6);
    ensure(lineH(11) * parts.length);
    font(11);
    doc.text('–', M + 1, y);
    doc.text(parts, M + 6, y);
    y += lineH(11) * parts.length + 0.8;
  }
  y += 6;

  // --- Material ---
  const used = (report.materials || []).filter((m) => m.used && Number(m.qty) > 0);
  if (used.length) {
    const colQ = M + 16; // rechtsbündig
    const colU = M + 20;
    const colN = M + 38;
    const header = () => {
      font(14, 'bold', BLUE);
      doc.text('Material', M, y);
      y += 4;
      doc.setFillColor(232, 240, 248);
      doc.rect(M, y, CONTENT_W, 7, 'F');
      font(9, 'bold');
      doc.text('Menge', colQ, y + 4.8, { align: 'right' });
      doc.text('Einheit', colU, y + 4.8);
      doc.text('Bezeichnung', colN, y + 4.8);
      y += 7 + 4.5;
    };
    ensure(25);
    header();
    for (const m of used) {
      font(10);
      const name = m.maker ? `${m.name} (${m.maker})` : m.name;
      const parts = doc.splitTextToSize(name, PAGE_W - M - colN);
      if (ensure(lineH(10) * parts.length + 2)) header();
      font(10);
      doc.text(qtyText(m.qty), colQ, y, { align: 'right' });
      doc.text(m.unit || '', colU, y);
      doc.text(parts, colN, y);
      y += lineH(10) * parts.length;
      doc.setDrawColor(220, 224, 230);
      doc.setLineWidth(0.2);
      doc.line(M, y - 2.6, PAGE_W - M, y - 2.6);
      y += 1.2;
    }
  }

  // --- Unterschriften unten auf der letzten Seite ---
  const rows = report.signMonteur ? 2 : 1;
  const needed = SIG_H * rows;
  if (y + needed > PAGE_H - M - 8) newPage();
  let sy = PAGE_H - M - 8 - needed;
  const sigLine = (x, w, label, img, below) => {
    const lineY = sy + 26;
    if (img) {
      try {
        const p = doc.getImageProperties(img);
        const s = Math.min(w / p.width, 20 / p.height);
        doc.addImage(img, x + (w - p.width * s) / 2, lineY - 1 - p.height * s, p.width * s, p.height * s);
      } catch { /* ohne Bild */ }
    }
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.line(x, lineY, x + w, lineY);
    font(8, 'normal', GREY);
    doc.text(label, x, lineY + 4);
    if (below) {
      font(10);
      doc.text(below, x, lineY + 9);
    }
  };
  const place = [String(report.signPlace || '').trim(), formatDate(report.date)].filter(Boolean).join(', ');
  // Ort, Datum links
  font(11);
  doc.text(place, M, sy + 24);
  sigLine(M, 75, 'Ort, Datum', null, null);
  sigLine(BOX_X, BOX_W, 'Unterschrift Kunde', report.signCustomer, String(report.signName || '').trim() || null);
  if (report.signMonteur) {
    sy += SIG_H;
    sigLine(M, 75, 'Unterschrift Monteur', report.signMonteur, report.monteure?.[0] || null);
  }

  // --- Seitenzahlen ---
  const n = doc.getNumberOfPages();
  if (n > 1) {
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      font(8, 'normal', GREY);
      doc.text(`Seite ${i} von ${n}`, PAGE_W - M, PAGE_H - 10, { align: 'right' });
    }
  }
  return doc;
}

export function buildPdf(report, settings) {
  return buildPdfDoc(report, settings).output('blob');
}
