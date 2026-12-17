// „Arbeitsnachweis als PDF“ direkt im Baustellen-Dialog: Zeitraum wählen → PDF mit Stundenliste, Summen und Material.
// Desktop: lädt direkt herunter. Handy: danach „Speichern / Teilen“ und „Öffnen“ (eigener Tipp nötig, sonst blockt das Handy).
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { baueArbeitsnachweis, dateinameArbeitsnachweis, zeitraumWahl, fmtStd } from '../lib/arbeitsnachweis'
import { liefereDatei } from '../lib/nachweisPdf'

export default function ArbeitsnachweisButton({ baustelle, stunden: stundenApp = [] }) {
  const [offen, setOffen] = useState(false)
  const [von, setVon] = useState(''); const [bis, setBis] = useState('')
  const [mitMaterial, setMitMaterial] = useState(true)
  const [material, setMaterial] = useState([])
  // Stunden dieser Baustelle direkt aus der Datenbank (vollständig, auch bei alten Archiv-Baustellen); Rückfall: die in der App geladenen
  const [stundenDb, setStundenDb] = useState(null)
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState('')
  const [pdf, setPdf] = useState(null)
  useEffect(() => () => { if (pdf && pdf.url) URL.revokeObjectURL(pdf.url) }, [pdf])
  useEffect(() => { setPdf(null) }, [von, bis, mitMaterial, baustelle && baustelle.id])
  useEffect(() => {
    if (!offen || !baustelle) return
    let weg = false
    ;(async () => {
      const alle = []
      for (let seite = 0; seite < 40; seite++) {
        const { data, error } = await supabase.from('stunden').select('*, profiles(name)').eq('baustelle_id', baustelle.id).eq('freigabe_status', 'freigegeben').order('datum').order('id').range(seite * 1000, seite * 1000 + 999)
        if (error) { if (!weg) setStundenDb(null); return }
        alle.push(...(data || []))
        if (!data || data.length < 1000) break
      }
      if (!weg) setStundenDb(alle)
    })()
    supabase.from('counter_saves').select('counts,custom,mode,updated_at').eq('baustelle_id', baustelle.id).order('updated_at', { ascending: false }).limit(10)
      .then(({ data }) => { if (!weg) setMaterial(data || []) })
    return () => { weg = true }
  }, [offen, baustelle && baustelle.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const nw = useMemo(() => baueArbeitsnachweis({ baustelle, stunden: stundenDb || stundenApp, von, bis, material }), [baustelle, stundenDb, stundenApp, von, bis, material])

  async function erstellen() {
    if (laeuft || nw.eintraege.length === 0) return
    setLaeuft(true); setPdf(null); setMeldung('')
    try {
      const { erzeugeArbeitsnachweisPdf } = await import('../lib/arbeitsnachweisPdf')
      const blob = await erzeugeArbeitsnachweisPdf({ nw, mitMaterial })
      const name = dateinameArbeitsnachweis(nw)
      const handy = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/i.test(navigator.platform)))
      if (!handy) { await liefereDatei(blob, name); setMeldung(`✓ ${name} heruntergeladen`) }
      else setPdf({ blob, name, url: URL.createObjectURL(blob), kb: Math.round(blob.size / 1024) })
    } catch (e) { setMeldung('PDF konnte nicht erstellt werden: ' + ((e && e.message) || e)) }
    setLaeuft(false)
  }
  const wahl = art => { const z = zeitraumWahl(art); setVon(z.von); setBis(z.bis) }

  if (!offen) return <button className="btn btn-secondary" style={{ marginBottom: '0.5rem' }} onClick={() => setOffen(true)}>📄 Arbeitsnachweis als PDF</button>
  return (
    <div className="card" style={{ background: '#f7fafc', padding: '0.85rem 1rem', marginBottom: '0.75rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--dark)' }}>📄 Arbeitsnachweis (PDF)</div>
        <button className="proj-link" onClick={() => setOffen(false)}>schließen</button>
      </div>
      <div className="lg-chips" style={{ marginBottom: 8 }}>
        {[['alles', 'Alles'], ['monat', 'Dieser Monat'], ['vormonat', 'Vormonat']].map(([k, t]) => <button key={k} className="proj-chip" onClick={() => wahl(k)}>{t}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: '0.5rem', marginBottom: 8 }}>
        <div className="form-group" style={{ marginBottom: 0 }}><label>Von</label><input type="date" style={{ minWidth: 0, width: '100%', boxSizing: 'border-box' }} value={von} onChange={e => setVon(e.target.value)} aria-label="Von" /></div>
        <div className="form-group" style={{ marginBottom: 0 }}><label>Bis</label><input type="date" style={{ minWidth: 0, width: '100%', boxSizing: 'border-box' }} value={bis} onChange={e => setBis(e.target.value)} aria-label="Bis" /></div>
      </div>
      {nw.material.length > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', marginBottom: 8 }}><input type="checkbox" checked={mitMaterial} onChange={e => setMitMaterial(e.target.checked)} /> Material-Counter anhängen</label>}
      <div className="text-sm text-muted" style={{ marginBottom: 8 }}>{nw.eintraege.length === 0 ? 'Im Zeitraum gibt es keine freigegebenen Stunden.' : `${nw.summe.eintraege} ${nw.summe.eintraege === 1 ? 'Eintrag' : 'Einträge'} · ${nw.summe.personen} Mitarbeiter · ${fmtStd(nw.summe.min)} Std`}</div>
      <button className="btn btn-primary" onClick={erstellen} disabled={laeuft || nw.eintraege.length === 0}>{laeuft ? 'PDF wird erstellt …' : '📄 PDF erstellen'}</button>
      {meldung && <div className="text-sm" style={{ marginTop: 8, color: meldung.startsWith('✓') ? '#276749' : '#c53030' }}>{meldung}</div>}
      {pdf && (
        <div className="pdf-fertig" style={{ marginTop: 8 }}>
          <div>✓ PDF fertig ({pdf.kb} KB)</div>
          <button className="btn btn-primary" onClick={async () => { const r = await liefereDatei(pdf.blob, pdf.name); if (r === 'geladen') setMeldung(`✓ ${pdf.name} gespeichert`) }}>💾 Speichern / Teilen</button>
          <a className="btn btn-secondary" href={pdf.url} target="_blank" rel="noreferrer">🔍 Öffnen</a>
        </div>
      )}
    </div>
  )
}
