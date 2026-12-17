// Baustellen-Suche: ohne Groß-/Kleinschreibung und Umlaut-tolerant (Müller = Mueller = Muller, Straße = Strasse).
// Mehrere Wörter müssen alle vorkommen (UND), egal in welchem Feld.
const basis = s => String(s == null ? '' : s).toLowerCase().replace(/ß/g, 'ss')
const mitE = s => basis(s).replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const ohneE = s => basis(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export const SUCHFELDER = ['name', 'kunde', 'adresse', 'beschreibung', 'kontakt', 'telefon']

export function passtZuSuche(b, suche) {
  const woerter = String(suche == null ? '' : suche).split(/\s+/).filter(Boolean)
  if (woerter.length === 0) return true
  const text = SUCHFELDER.map(f => b && b[f]).filter(Boolean).join(' ')
  const a = mitE(text); const c = ohneE(text)
  return woerter.every(w => a.includes(mitE(w)) || c.includes(ohneE(w)))
}

export function filtereBaustellen(liste, suche) { return (liste || []).filter(b => passtZuSuche(b, suche)) }
