// Arbeitsnachweis je Baustelle aus den freigegebenen Stunden (reine Logik, ohne Browser/Netz → testbar).
import { LABELS_B, LABELS_W, UNITS_W, sortiereCounter } from './counterLabels'

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const tag = d => String(d || '').slice(0, 10)
const hhmm = t => String(t || '').slice(0, 5)
export const wochentag = d => { const [y, m, t] = tag(d).split('-').map(Number); return WT[new Date(Date.UTC(y, m - 1, t)).getUTCDay()] }
export const fmtDat = d => { const [y, m, t] = tag(d).split('-'); return d ? `${t}.${m}.${y}` : '—' }
export const fmtDatKurz = d => { const [, m, t] = tag(d).split('-'); return d ? `${t}.${m}.` : '—' }
export const fmtStd = min => (Math.round(Number(min) || 0) / 60).toFixed(2).replace('.', ',')

// Material-Counter-Zeilen (counter_saves) → [{titel, stand, posten:[{label, wert, einheit}]}], leere Zeilen entfallen
export function normalisiereMaterial(zeilen) {
  return (zeilen || []).map(row => {
    const wp = row.mode === 'waermepumpe'
    const labels = wp ? LABELS_W : LABELS_B; const einh = wp ? UNITS_W : {}
    const counts = row.counts || {}
    const eigene = new Set((row.custom || []).map(c => c.id))
    const posten = sortiereCounter(Object.entries(counts).filter(([k, v]) => Number(v) > 0 && !eigene.has(k)), row.mode).map(([k, v]) => ({ label: labels[k] || k, wert: Number(v), einheit: einh[k] || '' }))
    ;(row.custom || []).forEach(c => { if (Number(counts[c.id]) > 0) posten.push({ label: c.label || c.id, wert: Number(counts[c.id]), einheit: '' }) })
    return { titel: wp ? 'Wärmepumpe' : 'Elektro-Material', stand: tag(row.updated_at), posten }
  }).filter(m => m.posten.length > 0)
}

// stunden: Zeilen der Tabelle stunden (mit profiles.name); von/bis: 'YYYY-MM-DD' oder leer (= alles)
export function baueArbeitsnachweis({ baustelle, stunden, von = '', bis = '', material = [] }) {
  const id = String(baustelle && baustelle.id)
  const rein = (stunden || []).filter(s => String(s.baustelle_id) === id && s.freigabe_status === 'freigegeben' && (!von || tag(s.datum) >= von) && (!bis || tag(s.datum) <= bis))
    .sort((a, b) => tag(a.datum).localeCompare(tag(b.datum)) || String(a.start_zeit).localeCompare(String(b.start_zeit)) || String((a.profiles && a.profiles.name) || '').localeCompare(String((b.profiles && b.profiles.name) || ''), 'de'))
  const eintraege = rein.map(s => ({ id: s.id, datum: tag(s.datum), wt: wochentag(s.datum), person: (s.profiles && s.profiles.name) || '—', von: hhmm(s.start_zeit), bis: hhmm(s.end_zeit), min: Math.round((Number(s.dauer) || 0) * 60), notiz: String(s.notiz || '').trim() }))
  const personen = []
  eintraege.forEach(e => {
    let p = personen.find(x => x.name === e.person)
    if (!p) { p = { name: e.person, tage: new Set(), min: 0 }; personen.push(p) }
    p.tage.add(e.datum); p.min += e.min
  })
  personen.forEach(p => { p.tage = p.tage.size })
  personen.sort((a, b) => b.min - a.min || a.name.localeCompare(b.name, 'de'))
  const tageGesamt = new Set(eintraege.map(e => e.datum)).size
  const min = eintraege.reduce((a, e) => a + e.min, 0)
  return {
    kopf: { baustelle: baustelle.name || '', kunde: baustelle.kunde || '', adresse: baustelle.adresse || '', von: von || (eintraege[0] && eintraege[0].datum) || '', bis: bis || (eintraege.length ? eintraege[eintraege.length - 1].datum : '') },
    eintraege, personen, material: normalisiereMaterial(material),
    summe: { min, eintraege: eintraege.length, tage: tageGesamt, personen: personen.length },
  }
}

export function dateinameArbeitsnachweis(nw) {
  const b = String(nw.kopf.baustelle || 'Baustelle').normalize('NFKD').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 40) || 'Baustelle'
  return `Arbeitsnachweis_${b}_${nw.kopf.von || 'start'}_${nw.kopf.bis || 'heute'}.pdf`
}

// Zeitraum-Schnellwahl → {von, bis}
export function zeitraumWahl(art, heute = new Date()) {
  const y = heute.getFullYear(); const m = heute.getMonth()
  const iso = (yy, mm, dd) => `${yy}-${String(mm + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
  if (art === 'monat') return { von: iso(y, m, 1), bis: iso(y, m, new Date(y, m + 1, 0).getDate()) }
  if (art === 'vormonat') { const d = new Date(y, m - 1, 1); return { von: iso(d.getFullYear(), d.getMonth(), 1), bis: iso(d.getFullYear(), d.getMonth(), new Date(y, m, 0).getDate()) } }
  return { von: '', bis: '' }
}
