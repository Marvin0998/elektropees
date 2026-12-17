// PDF „Arbeitsnachweis“ je Baustelle (jsPDF): Stundenliste, Summen je Mitarbeiter, optional Material, Unterschriften.
import { sauber, ladeDatei, bildFuerPdf } from './nachweisPdf'
import { fmtDat, fmtStd } from './arbeitsnachweis'

const A4 = { b: 210, h: 297 }
const R = { l: 14, r: 14, o: 14, u: 16 }
const BREITE = A4.b - R.l - R.r
const DUNKEL = [18, 26, 66]
const GRAU = [95, 105, 125]
const LINIE = [200, 208, 222]
const KOPF = [236, 240, 248]

export async function erzeugeArbeitsnachweisPdf({ nw, erstellt = new Date().toISOString().slice(0, 10), mitMaterial = true }) {
  const [{ jsPDF }, at] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const autoTable = at.autoTable || at.default
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const kopf = nw.kopf
  let y = R.o
  const unten = A4.h - R.u
  const platz = h => { if (y + h > unten) { doc.addPage(); y = R.o } }
  const farbe = c => doc.setTextColor(c[0], c[1], c[2])
  const text = (t, x, yy, opt) => doc.text(sauber(t), x, yy, opt)
  const tabelle = opt => {
    autoTable(doc, {
      margin: { left: R.l, right: R.r, top: R.o, bottom: R.u },
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 1.8, textColor: DUNKEL, lineColor: LINIE, lineWidth: 0.1, overflow: 'linebreak' },
      headStyles: { fillColor: KOPF, textColor: DUNKEL, fontStyle: 'bold' },
      footStyles: { fillColor: KOPF, textColor: DUNKEL, fontStyle: 'bold' },
      rowPageBreak: 'avoid',
      ...opt,
      startY: y,
    })
    y = (doc.lastAutoTable ? doc.lastAutoTable.finalY : y) + 3
  }
  const h2 = t => { platz(16); y += 3; doc.setFont('helvetica', 'bold'); doc.setFontSize(12); farbe(DUNKEL); text(t, R.l, y + 4); doc.setDrawColor(...LINIE); doc.setLineWidth(0.3); doc.line(R.l, y + 6, A4.b - R.r, y + 6); y += 9 }
  const absatz = (t, { size = 8.5, bold = false, col = GRAU } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); farbe(col)
    const zeilen = doc.splitTextToSize(sauber(t), BREITE)
    platz(zeilen.length * (size * 0.43) + 2)
    doc.text(zeilen, R.l, y + size * 0.35); y += zeilen.length * (size * 0.43) + 2
  }

  // ── Kopf ────────────────────────────────────────────────────────────────
  try {
    const logo = await bildFuerPdf(await ladeDatei('/logo_dunkel.png'), 900, 0.92)
    const lw = 52; doc.addImage(logo.data, 'JPEG', R.l, y - 1, lw, lw * logo.h / logo.w)
  } catch (e) { doc.setFont('helvetica', 'bold'); doc.setFontSize(14); farbe(DUNKEL); text('ELEKTRO PEES', R.l, y + 6) }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); farbe(DUNKEL); text('Arbeitsnachweis', A4.b - R.r, y + 6, { align: 'right' })
  y += 17; doc.setDrawColor(...DUNKEL); doc.setLineWidth(0.6); doc.line(R.l, y, A4.b - R.r, y); y += 3
  tabelle({
    theme: 'plain', styles: { fontSize: 9.5, cellPadding: 1.2, textColor: DUNKEL },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 26, textColor: GRAU }, 1: { cellWidth: 68 }, 2: { fontStyle: 'bold', cellWidth: 22, textColor: GRAU } },
    body: [
      ['Baustelle', kopf.baustelle, 'Zeitraum', `${fmtDat(kopf.von)} – ${fmtDat(kopf.bis)}`],
      ['Auftraggeber', kopf.kunde || '—', 'Erstellt', fmtDat(erstellt)],
      ['Objekt', kopf.adresse || '—', 'Einträge', String(nw.summe.eintraege)],
    ].map(r => r.map(sauber)),
  })

  // ── Stunden ─────────────────────────────────────────────────────────────
  h2('Geleistete Arbeitszeit')
  if (nw.eintraege.length === 0) absatz('Im gewählten Zeitraum gibt es keine freigegebenen Stunden.', { size: 9.5, col: DUNKEL })
  else {
    const mitNotiz = nw.eintraege.some(e => e.notiz)
    const spalten = ['Datum', 'Mitarbeiter', 'Von', 'Bis', 'Std.'].concat(mitNotiz ? ['Bemerkung'] : [])
    tabelle({
      head: [spalten],
      body: nw.eintraege.map(e => [`${e.wt} ${fmtDat(e.datum)}`, e.person, e.von, e.bis, fmtStd(e.min)].concat(mitNotiz ? [e.notiz] : []).map(sauber)),
      foot: [['Summe', '', '', '', fmtStd(nw.summe.min)].concat(mitNotiz ? [''] : [])],
      showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 40 }, 2: { cellWidth: 13 }, 3: { cellWidth: 13 }, 4: { cellWidth: 14, halign: 'right' } },
      didParseCell: d => { if (d.section === 'foot' && d.column.index === 0) d.cell.colSpan = 4; if (d.column.index === 4 && d.section !== 'body') d.cell.styles.halign = 'right' },
    })
    if (nw.personen.length > 0) {
      platz(36); h2('Summe je Mitarbeiter')
      tabelle({
        head: [['Mitarbeiter', 'Tage', 'Stunden']],
        body: nw.personen.map(p => [p.name, String(p.tage), fmtStd(p.min)].map(sauber)),
        foot: [['Gesamt', String(nw.summe.tage), `${fmtStd(nw.summe.min)} Std`]],
        showFoot: 'lastPage',
        columnStyles: { 1: { halign: 'right', cellWidth: 24 }, 2: { halign: 'right', cellWidth: 34 } },
        didParseCell: d => { if (d.section !== 'body' && d.column.index >= 1) d.cell.styles.halign = 'right' },
      })
      absatz('Berücksichtigt sind nur freigegebene Arbeitszeiten. Std. = erfasste Arbeitszeit lt. Stundenerfassung.')
    }
  }

  // ── Material ────────────────────────────────────────────────────────────
  if (mitMaterial && nw.material.length > 0) {
    platz(40); h2('Verbautes Material')
    nw.material.forEach(m => {
      platz(20)
      absatz(`${m.titel}${m.stand ? ` · Stand ${fmtDat(m.stand)}` : ''}`, { size: 9.5, bold: true, col: DUNKEL })
      tabelle({
        head: [['Position', 'Menge']],
        body: m.posten.map(p => [p.label, `${p.wert}${p.einheit ? ' ' + p.einheit : ''}`].map(sauber)),
        columnStyles: { 1: { halign: 'right', cellWidth: 34 } },
        didParseCell: d => { if (d.section === 'head' && d.column.index === 1) d.cell.styles.halign = 'right' },
      })
    })
  }

  // ── Unterschriften + Fuß ────────────────────────────────────────────────
  platz(34); y += 14
  doc.setDrawColor(...DUNKEL); doc.setLineWidth(0.3)
  const sw = (BREITE - 14) / 2
  ;[['Auftragnehmer · Elektro Pees', 'Ort, Datum, Unterschrift'], [`Auftraggeber · ${kopf.kunde || '—'}`, 'Name, Datum, Unterschrift']].forEach(([a, b], j) => {
    const x = R.l + j * (sw + 14)
    doc.line(x, y, x + sw, y)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); farbe(DUNKEL); text(a, x, y + 4.5)
    doc.setFontSize(7.5); farbe(GRAU); text(b, x, y + 8.5)
  })

  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); farbe(GRAU)
    text(`${kopf.baustelle} · Arbeitsnachweis`, R.l, A4.h - 8)
    text(`Seite ${i} / ${n}`, A4.b - R.r, A4.h - 8, { align: 'right' })
  }
  return doc.output('blob')
}
