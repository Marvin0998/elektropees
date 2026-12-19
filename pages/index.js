import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { ProjektPage, ProjektKarte, ProjektSchrittForm, ProjektModusAdmin, useDokuEntwurf, istProjekt } from '../components/Projekt'
import TeamErfassung from '../components/ProjektTeam'
import ArbeitsnachweisButton from '../components/ArbeitsnachweisButton'
import { filtereBaustellen } from '../lib/baustellenSuche'
import * as PRJ from '../lib/projekt'
import * as PRJD from '../lib/projektdaten'
import { LABELS_B, LABELS_W, UNITS_W, REIHENFOLGE_W, sortiereCounter } from '../lib/counterLabels'

const IconHome = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
const IconHardHat = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 18h20v2a1 1 0 01-1 1H3a1 1 0 01-1-1v-2z"/><path d="M12 2a9 9 0 019 9H3a9 9 0 019-9z"/></svg>
const IconUser = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
const IconStar = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
const IconClock = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
const IconCounter = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><circle cx="8" cy="10" r="1" fill="currentColor"/><circle cx="12" cy="10" r="1" fill="currentColor"/><circle cx="16" cy="10" r="1" fill="currentColor"/></svg>
const IconBuch = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="13" y2="15"/></svg>
const IconKalender = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
const IconSun = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>

function formatDate(d) { if(!d)return'—'; const [y,m,day]=d.split('-'); return `${day}.${m}.${y}` }
function getWeekStart(d) { const day=new Date(d); const dow=day.getDay(); const diff=dow===0?-6:1-dow; day.setDate(day.getDate()+diff); day.setHours(0,0,0,0); return day }
function calcDauer(start,end) { const [sh,sm]=start.split(':').map(Number); const [eh,em]=end.split(':').map(Number); const mins=(eh*60+em)-(sh*60+sm); return mins>0?parseFloat((mins/60).toFixed(2)):0 }
function initials(name) { return name.split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2) }
function today() { const n=new Date(); return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0') }
function getDayName(dateStr) { const days=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag']; return days[new Date(dateStr).getDay()] }
// Datums-Mathe läuft bewusst über UTC-Kalendertage statt über lokale Uhrzeit: bei der
// Zeitumstellung (Ende Oktober/März) rutscht sonst der letzte Tag eines Zeitraums raus
// (z.B. wurden 14.09.–30.11. als 44 statt 45 Arbeitstage gezählt).
const TAG_MS=86400000
function utcTag(s) { const [y,m,d]=String(s).slice(0,10).split('-').map(Number); return Date.UTC(y,m-1,d) }
function tagString(ms) { return new Date(ms).toISOString().slice(0,10) }
function countWorkdays(from,to) { let count=0; for(let t=utcTag(from); t<=utcTag(to); t+=TAG_MS){const dow=new Date(t).getUTCDay(); if(dow>=1&&dow<=4)count++} return count }
// Montag der Woche eines Datums ('YYYY-MM-DD') und ISO-Kalenderwoche dieses Montags.
// (Nicht über toISOString() auf lokaler Mitternacht: das rutscht in Deutschland auf den Vortag = Sonntag.)
function montagVonDatum(datum) { const t = utcTag(datum); return tagString(t - ((new Date(t).getUTCDay() + 6) % 7) * TAG_MS) }
function isoKalenderwoche(montag) { const donnerstag = utcTag(montag) + 3 * TAG_MS; const jahr = new Date(donnerstag).getUTCFullYear(); return Math.floor((donnerstag - Date.UTC(jahr, 0, 1)) / (7 * TAG_MS)) + 1 }
// Das Stundenkonto beginnt am 01.06.2026 (ab da wurde die App genutzt): frühere Einträge und
// Wochen ohne Eintrag davor werden nicht gewertet.
const KONTO_START = '2026-06-01'
// Genommener Urlaub = Arbeitstage (Mo–Do) aller GENEHMIGTEN Anträge im Kalenderjahr. Wird direkt
// aus den Anträgen berechnet statt über einen hochgezählten Zähler im Profil: so hängt der Wert
// nicht davon ab, ob ein Schreibzugriff beim Genehmigen geklappt hat, und eine spätere
// Korrektur/Ablehnung stimmt automatisch.
function urlaubTageImJahr(antrag, jahr) {
  const von = antrag.von_datum < `${jahr}-01-01` ? `${jahr}-01-01` : antrag.von_datum
  const bis = antrag.bis_datum > `${jahr}-12-31` ? `${jahr}-12-31` : antrag.bis_datum
  return von > bis ? 0 : countWorkdays(von, bis)
}
function urlaubTageGenommen(antraege, userId, jahr = new Date().getFullYear()) {
  return (antraege||[]).filter(a=>a.user_id===userId && a.status==='genehmigt').reduce((sum,a)=>sum+urlaubTageImJahr(a,jahr),0)
}
function fmtStd(h) {
  // Deutsche Stundenformatierung: 9,5 Std. / 0,0 Std.
  return h.toFixed(1).replace('.',',') + ' Std.'
}
function istLaufendeWoche(weekStart) {
  const heute = new Date(); heute.setHours(0,0,0,0)
  const ws = new Date(weekStart); ws.setHours(0,0,0,0)
  const we = new Date(ws); we.setDate(we.getDate()+6)
  return heute >= ws && heute <= we
}
function vergangeneArbeitstageDieseWoche() {
  const heute = new Date()
  const dow = heute.getDay() // 0=So,1=Mo,...,6=Sa
  // Mo-Do zählen, bis heute
  if(dow === 0) return 0 // Sonntag
  return Math.min(dow, 4) // max 4 (Do)
}

// ─── STUNDENKONTO ─────────────────────────────────────────────────────────────
// Vergleicht pro Woche die geleisteten (freigegebenen) Stunden mit der Regelarbeitszeit
// (regelStunden pro Woche, verteilt auf Mo–Do). Optionen:
//   regelStunden – Wochenstunden laut Profil (Standard 38)
//   urlaub       – GENEHMIGTE Urlaubsanträge dieses Mitarbeiters ({von_datum, bis_datum});
//                  Urlaubstage (Mo–Do) ohne eigenen Eintrag senken das Soll der Woche –
//                  aber pro Kalenderjahr nur bis zum Urlaubsanspruch, in zeitlicher Reihenfolge.
//                  Genehmigte Tage darüber hinaus werden nicht gutgeschrieben (→ Minus).
//   urlaubAnspruch – Urlaubstage pro Jahr laut Profil (Standard 24)
//   leereWochen  – true: komplett vergangene Wochen OHNE jeden Eintrag zählen ab der Woche
//                  des ersten Eintrags als Minusstunden. Wochen mit nur ausstehenden
//                  (noch nicht freigegebenen) Einträgen bleiben neutral, bis entschieden ist.
//   kontoStart   – erster gewerteter Tag (Standard KONTO_START); alles davor zählt nicht
//   heute        – nur für Tests ('YYYY-MM-DD')
function berechneStundenkonto(stunden, { regelStunden = 38, urlaub = [], urlaubAnspruch = 24, leereWochen = false, kontoStart = KONTO_START, heute = today() } = {}) {
  const tagesSoll = regelStunden / 4
  const heuteMs = utcTag(heute)
  const startMontag = montagVonDatum(kontoStart)

  // Gutgeschriebene Urlaubstage: je Jahr die ersten `urlaubAnspruch` genehmigten Mo–Do-Tage
  const urlaubAlle = new Set()
  urlaub.forEach(a => {
    for (let t = utcTag(a.von_datum); t <= utcTag(a.bis_datum); t += TAG_MS) {
      const dow = new Date(t).getUTCDay()
      if (dow >= 1 && dow <= 4) urlaubAlle.add(tagString(t))
    }
  })
  const urlaubGutgeschrieben = new Set()
  const proJahr = {}
  Array.from(urlaubAlle).sort().forEach(tag => {
    const jahr = tag.slice(0, 4)
    proJahr[jahr] = (proJahr[jahr] || 0) + 1
    if (proJahr[jahr] <= urlaubAnspruch) urlaubGutgeschrieben.add(tag)
  })
  const montagVon = montagVonDatum
  const ddmm = (key) => key.slice(8, 10) + '.' + key.slice(5, 7) + '.'

  const wochen = {}              // Montag → { geleistet, freigegeben }
  const tageMitEintrag = new Set() // Urlaub wird nie zusätzlich zu einem eingetragenen Tag gutgeschrieben
  let start = null               // Montag der ersten Woche mit Eintrag
  stunden.forEach(s => {
    if (s.freigabe_status === 'abgelehnt') return
    const key = montagVon(s.datum)
    if (key < startMontag) return // vor Kontostart: nicht gewertet
    const w = wochen[key] || (wochen[key] = { geleistet: 0, freigegeben: false })
    if (s.freigabe_status === 'freigegeben') { w.freigegeben = true; w.geleistet += parseFloat(s.dauer) || 0 }
    tageMitEintrag.add(String(s.datum).slice(0, 10))
    if (start === null || key < start) start = key
  })

  // Urlaubstage (Mo–Do, bis einschließlich bisTag) dieser Woche ohne eigenen Eintrag:
  // [gutgeschrieben, über dem Jahresanspruch und deshalb nicht gutgeschrieben,
  //  offene Tage = weder Eintrag noch gutgeschriebener Urlaub (z.B. für den Berufsschule-Nachtrag)]
  const urlaubsTage = (key, bisTag) => {
    let ok = 0, ueber = 0
    const offen = []
    for (let i = 0; i < 4; i++) {
      const tag = tagString(utcTag(key) + i * TAG_MS)
      if (tag > bisTag) break
      if (tageMitEintrag.has(tag)) continue
      if (urlaubGutgeschrieben.has(tag)) ok++
      else { offen.push(tag); if (urlaubAlle.has(tag)) ueber++ }
    }
    return [ok, ueber, offen]
  }

  const keys = new Set(Object.keys(wochen).filter(k => wochen[k].freigegeben))
  if (leereWochen && start !== null) {
    // inkl. laufender Woche: dort zählen nur die bereits abgeschlossenen Arbeitstage (ohne heute)
    for (let t = utcTag(start); t <= heuteMs; t += 7 * TAG_MS) {
      const key = tagString(t)
      if (!wochen[key]) keys.add(key) // gar nichts eingetragen (auch nichts Ausstehendes)
    }
  }

  let saldo = 0
  const verlauf = []
  Array.from(keys).sort().forEach(key => {
    const leer = !wochen[key]
    const geleistet = leer ? 0 : wochen[key].geleistet
    const montagMs = utcTag(key)
    const donnerstagMs = montagMs + 3 * TAG_MS
    let regel = regelStunden
    let bisTag = tagString(donnerstagMs)
    if (montagMs > heuteMs) {
      regel = 0
    } else if (donnerstagMs >= heuteMs) {
      // laufende Woche (heute ist Mo–Do): nur die bisher vergangenen Arbeitstage zählen.
      // Bei einer Woche ohne jeden Eintrag nur die abgeschlossenen (ohne heute), damit jemand
      // montags nicht schon vor dem ersten Eintrag im Minus steht.
      const wt = new Date(heuteMs).getUTCDay() || 7 // Mo=1 … So=7
      regel = (leer ? wt - 1 : Math.min(wt, 4)) * tagesSoll
      bisTag = leer ? tagString(heuteMs - TAG_MS) : heute
    }
    const [uTage, uUeber, offeneTage] = regel > 0 ? urlaubsTage(key, bisTag) : [0, 0, []]
    regel = Math.max(0, regel - uTage * tagesSoll)
    if (leer && regel <= 0) return // ganze Woche Urlaub → neutral, kein Eintrag nötig
    const differenz = geleistet - regel
    saldo += differenz
    const label = `KW ${isoKalenderwoche(key)} · ${ddmm(key)}–${ddmm(tagString(donnerstagMs))}`
    verlauf.push({ key, label, geleistet, regelstunden: regel, differenz, leer, urlaubTage: uTage, urlaubUeberAnspruch: uUeber, offeneTage })
  })
  return { saldo, verlauf }
}

// Für wen zählen Wochen ohne Eintrag automatisch als Minusstunden? (Büro/Minijob und Admin: nein)
const hatAutoMinus = (role) => role === 'mitarbeiter' || role === 'azubi'

const freigabeBadge=(s)=>{
  if(s==='freigegeben')return <span style={{background:'#c6f6d5',color:'#276749',padding:'2px 8px',borderRadius:20,fontSize:'0.68rem',fontWeight:600}}>✓ Freigegeben</span>
  if(s==='abgelehnt')return <span style={{background:'#fed7d7',color:'#9b2c2c',padding:'2px 8px',borderRadius:20,fontSize:'0.68rem',fontWeight:600}}>✗ Abgelehnt</span>
  return <span style={{background:'#fef3c7',color:'#92400e',padding:'2px 8px',borderRadius:20,fontSize:'0.68rem',fontWeight:600}}>⏳ Ausstehend</span>
}
const urlaubBadge=(s)=>{
  if(s==='genehmigt')return <span style={{background:'#c6f6d5',color:'#276749',padding:'2px 8px',borderRadius:20,fontSize:'0.68rem',fontWeight:600}}>✓ Genehmigt</span>
  if(s==='abgelehnt')return <span style={{background:'#fed7d7',color:'#9b2c2c',padding:'2px 8px',borderRadius:20,fontSize:'0.68rem',fontWeight:600}}>✗ Abgelehnt</span>
  return <span style={{background:'#fef3c7',color:'#92400e',padding:'2px 8px',borderRadius:20,fontSize:'0.68rem',fontWeight:600}}>⏳ Ausstehend</span>
}

function LoginPage({onLogin}) {
  const [profiles,setProfiles]=useState([])
  const [selectedEmail,setSelectedEmail]=useState('')
  const [password,setPassword]=useState('')
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(false)

  useEffect(()=>{
    supabase.from('profiles').select('name, email').order('name').then(({data})=>{
      setProfiles(data||[])
    })
  },[])

  async function handleLogin(e) {
    e.preventDefault(); setError(''); setLoading(true)
    if(!selectedEmail){setError('Bitte einen Namen auswaehlen.'); setLoading(false); return}
    const {data,error}=await supabase.auth.signInWithPassword({email:selectedEmail,password})
    if(error){setError('Passwort falsch. Bitte erneut versuchen.'); setLoading(false); return}
    const {data:profile}=await supabase.from('profiles').select('*').eq('id',data.user.id).single()
    onLogin({...data.user,profile}); setLoading(false)
  }

  return (
    <div className="login-page">
      <div style={{textAlign:'center',marginBottom:'2rem'}}>
        <img src="/logo.png" alt="Elektro Pees" style={{height:'90px',width:'auto',display:'block',margin:'0 auto 1.25rem'}} onError={e=>{e.target.style.display='none'}}/>
      </div>
      <div className="login-card">
        <h2 style={{color:'#0A0A44',fontSize:'1.2rem',marginBottom:'1.5rem',textAlign:'center'}}>Anmelden</h2>
        {error&&<div className="alert alert-error">{error}</div>}
        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label>Name auswaehlen</label>
            <select value={selectedEmail} onChange={e=>setSelectedEmail(e.target.value)} required style={{fontSize:'1rem'}}>
              <option value="">Bitte auswaehlen</option>
              {profiles.map(p=>(
                <option key={p.email} value={p.email}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Passwort</label>
            <input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Passwort eingeben" required/>
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>{loading?'Wird angemeldet...':'Anmelden'}</button>
        </form>
      </div>
    </div>
  )
}

function HomePage({user,allUsers=[],stunden,baustellen,termine,onStunden,onDelete,isAdmin,isBuero,onKrank,onBerufsschule,onProjekt,onErfassenProjekt,onTeamProjekt}) {
  const myStunden=stunden.filter(s=>s.user_id===user.id)
  const now=new Date(); const weekStart=getWeekStart(now); const weekEnd=new Date(weekStart); weekEnd.setDate(weekEnd.getDate()+6)
  const freigegebeneStunden=myStunden.filter(s=>s.freigabe_status==='freigegeben')
  const wocheStunden=freigegebeneStunden.filter(s=>{const d=new Date(s.datum);return d>=weekStart&&d<=weekEnd}).reduce((a,s)=>a+s.dauer,0)
  const ausstehend=myStunden.filter(s=>s.freigabe_status==='ausstehend').length
  const regelStunden=user.profile?.regel_stunden||38
  const diff=wocheStunden-regelStunden
  // Nur vergangene Arbeitstage als Soll berechnen (laufende Woche)
  const laufend=istLaufendeWoche(weekStart)
  const vergangTage=laufend?vergangeneArbeitstageDieseWoche():4
  const sollBisHeute=laufend?(vergangTage*9.5):regelStunden
  const echteFehlstunden=wocheStunden-sollBisHeute
  const pct=Math.min(100,(wocheStunden/regelStunden)*100)
  const [showAll,setShowAll]=useState(false)
  const sorted=[...myStunden].sort((a,b)=>b.datum.localeCompare(a.datum))
  const recent=showAll?sorted:sorted.slice(0,4)
  const [deleteConfirm,setDeleteConfirm]=useState(null)

  const StundenListe=({list})=>list.map(s=>{
    const b=baustellen.find(b=>b.id===s.baustelle_id)
    const isFri=new Date(s.datum).getDay()===5
    const kannLoeschen=isAdmin===true||s.freigabe_status==='ausstehend'
    const isDeleting=deleteConfirm===s.id
    const dotClass = s.freigabe_status==='freigegeben'?'approved':s.freigabe_status==='abgelehnt'?'rejected':'pending'
    return (
      <div key={s.id} className="entry-item">
        <div className={`entry-dot ${dotClass}`}/>
        <div className="entry-info">
          <div className="entry-site">
            {s.notiz==='🤒 Krank'?<span style={{color:'#c53030',fontWeight:700}}>🤒 Krankmeldung</span>:s.notiz==='🎓 Berufsschule'?<span style={{color:'var(--blue)',fontWeight:700}}>🎓 Berufsschule</span>:(b?.name||'—')}
            {isFri&&s.notiz!=='🤒 Krank'&&<span className="badge badge-pending" style={{marginLeft:6,fontSize:'0.62rem'}}>Freitag</span>}
          </div>
          <div className="entry-meta">{getDayName(s.datum)}, {formatDate(s.datum)} · {s.start_zeit}–{s.end_zeit}{s.notiz&&s.notiz!=='🤒 Krank'&&s.notiz!=='🎓 Berufsschule'?` · ${s.notiz}`:''}{s.erfasst_von&&s.erfasst_von!==s.user_id&&<span style={{color:'var(--blue)',fontWeight:600}}> · ✍️ von {(allUsers.find(u=>u.id===s.erfasst_von)?.name||'Kollege').split(' ')[0]} eingetragen</span>}</div>
        </div>
        <div className="entry-right">
          <div className="entry-hours">{s.dauer.toFixed(1)}h</div>
          <div className={`entry-badge ${dotClass}`}>{s.freigabe_status==='freigegeben'?'✓ Freigegeben':s.freigabe_status==='abgelehnt'?'✗ Abgelehnt':'⏳ Ausstehend'}</div>
        </div>
        {kannLoeschen&&!isDeleting&&(
          <button onClick={()=>setDeleteConfirm(s.id)} style={{marginTop:'0.625rem',background:'var(--red-pale)',border:'1px solid rgba(214,62,62,0.2)',color:'var(--red)',borderRadius:'var(--r-sm)',padding:'7px 14px',fontSize:'0.78rem',fontWeight:600,cursor:'pointer',width:'100%',minHeight:36,fontFamily:'inherit'}}>
            🗑️ Eintrag löschen
          </button>
        )}
        {kannLoeschen&&isDeleting&&(
          <div className="delete-confirm">
            <p>Wirklich löschen?</p>
            <div className="delete-confirm-btns">
              <button onClick={()=>{onDelete(s.id);setDeleteConfirm(null)}} style={{background:'var(--red)',color:'white',fontWeight:700}}>✓ Ja, löschen</button>
              <button onClick={()=>setDeleteConfirm(null)} style={{background:'var(--bg)',color:'var(--text)',border:'1px solid var(--border2)'}}>Abbrechen</button>
            </div>
          </div>
        )}
      </div>
    )
  })

  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Guten Morgen' : hour < 17 ? 'Guten Tag' : 'Guten Abend'

  // ── Dashboard-Infos: nächster Termin, aktuelle/nächste Baustelle, heutige Stunden ──
  const heuteStr=today()
  const meineTermine=(termine||[]).filter(t=>t.zugewiesen_an?.includes(user.id)||t.erstellt_von===user.id)
  const naechsterTermin=meineTermine.filter(t=>t.datum>=heuteStr).sort((a,b)=>a.datum.localeCompare(b.datum)||(a.uhrzeit||'').localeCompare(b.uhrzeit||''))[0]
  const terminBaustelle=naechsterTermin?baustellen.find(b=>b.id===naechsterTermin.baustelle_id):null
  const letzteStunde=[...myStunden].sort((a,b)=>b.datum.localeCompare(a.datum))[0]
  const letzteBaustelle=letzteStunde?baustellen.find(b=>b.id===letzteStunde.baustelle_id):null
  const aktuelleBaustelle=terminBaustelle||letzteBaustelle
  const heuteStunden=myStunden.filter(s=>s.datum===heuteStr).reduce((a,s)=>a+s.dauer,0)

  return (
    <div className="page-content">
      <div style={{marginBottom:'0.75rem',paddingTop:'0.25rem'}}>
        <div style={{fontSize:'0.8rem',color:'var(--text3)'}}>{greet},</div>
        <div style={{fontSize:'1.1rem',fontWeight:700,color:'var(--dark)'}}>{(user.profile?.name||user.email).split(' ')[0]}</div>
      </div>
      <button className="hero-btn" onClick={onStunden}>
        <div className="hero-icon"><IconClock/></div>
        <div className="hero-text">
          <div className="hero-label">Hauptaktion</div>
          <div className="hero-title">Stunden erfassen</div>
          <div className="hero-sub">Arbeitszeit für heute eintragen</div>
        </div>
        <div className="hero-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg></div>
      </button>
      <a className="lg-home" href="/lager"><span style={{fontSize:'1.4rem'}}>📦</span><span style={{flex:1}}><span style={{display:'block',fontSize:'0.9rem',fontWeight:600,color:'var(--dark)'}}>Lager</span><span style={{display:'block',fontSize:'0.72rem',color:'var(--text3)'}}>Barcode scannen · entnehmen · einlagern</span></span><span style={{color:'var(--text3)'}}>›</span></a>
      {baustellen.filter(b=>b.status==='aktiv'&&istProjekt(b)).map(b=><ProjektKarte key={b.id} baustelle={b} stunden={stunden} onOpen={()=>onProjekt(b.id)} onErfassen={isBuero?null:()=>onErfassenProjekt(b.id)} onTeam={onTeamProjekt?()=>onTeamProjekt(b):null}/>)}
      {!isBuero&&<button onClick={onKrank} style={{width:'100%',display:'flex',alignItems:'center',gap:'0.75rem',background:'white',border:'1px solid #fecaca',borderRadius:'var(--r-lg)',padding:'0.625rem 1rem',marginBottom:'0.75rem',cursor:'pointer',textAlign:'left',fontFamily:'inherit'}}>
        <div style={{width:32,height:32,borderRadius:'50%',background:'#fee2e2',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1rem',flexShrink:0}}>🤒</div>
        <div style={{flex:1}}>
          <div style={{fontSize:'0.85rem',fontWeight:600,color:'#b91c1c'}}>Krank / Abwesenheit melden</div>
          <div style={{fontSize:'0.72rem',color:'#9ca3af',marginTop:1}}>Arbeitszeit wird nach Prüfung berücksichtigt</div>
        </div>
        <span style={{color:'#fca5a5',fontSize:'1rem'}}>›</span>
      </button>}
      {user.profile?.role==='azubi'&&<button onClick={onBerufsschule} style={{width:'100%',display:'flex',alignItems:'center',gap:'0.75rem',background:'white',border:'1px solid #bee3f8',borderRadius:'var(--r-lg)',padding:'0.625rem 1rem',marginBottom:'0.75rem',cursor:'pointer',textAlign:'left',fontFamily:'inherit'}}>
        <div style={{width:32,height:32,borderRadius:'50%',background:'#ebf8ff',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1rem',flexShrink:0}}>🎓</div>
        <div style={{flex:1}}>
          <div style={{fontSize:'0.85rem',fontWeight:600,color:'#2c5282'}}>Berufsschule eintragen</div>
          <div style={{fontSize:'0.72rem',color:'#9ca3af',marginTop:1}}>Schultag oder Block: automatisch 9,5 Std. pro Tag</div>
        </div>
        <span style={{color:'#90cdf4',fontSize:'1rem'}}>›</span>
      </button>}
      <div className="dash-row">
        <div className="dash-card">
          <div className="dash-card-icon" style={{background:'var(--blue-pale)'}}>🏗️</div>
          <div className="dash-card-body">
            <div className="dash-card-label">{naechsterTermin&&terminBaustelle?'Nächste Baustelle':'Zuletzt gebucht'}</div>
            <div className="dash-card-title">{aktuelleBaustelle?.name||'Keine Baustelle zugeordnet'}</div>
            {aktuelleBaustelle&&<div className="dash-card-sub">{aktuelleBaustelle.kunde}</div>}
          </div>
        </div>
        <div className="dash-card">
          <div className="dash-card-icon" style={{background:'#FFF7ED'}}>📅</div>
          <div className="dash-card-body">
            <div className="dash-card-label">Nächster Termin</div>
            <div className="dash-card-title">{naechsterTermin?naechsterTermin.titel:'Keine anstehenden Termine'}</div>
            {naechsterTermin&&<div className="dash-card-sub">{getDayName(naechsterTermin.datum)}, {formatDate(naechsterTermin.datum)}{naechsterTermin.uhrzeit?` · ${naechsterTermin.uhrzeit.slice(0,5)} Uhr`:''}</div>}
          </div>
        </div>
        <div className="dash-card">
          <div className="dash-card-icon" style={{background:'var(--green-pale)'}}>⏱</div>
          <div className="dash-card-body">
            <div className="dash-card-label">Heute erfasst</div>
            <div className="dash-card-title">{heuteStunden>0?`${heuteStunden.toFixed(1)} Std.`:'Noch nichts erfasst'}</div>
          </div>
        </div>
      </div>
      {ausstehend>0&&(
        <div style={{background:'#fef3c7',border:'1px solid #f6e05e',borderRadius:12,padding:'0.75rem 1rem',marginBottom:'0.75rem'}}>
          <span style={{fontSize:'0.85rem',color:'#92400e'}}>⏳ {ausstehend} Eintrag{ausstehend>1?'e':''} wartet auf Freigabe</span>
        </div>
      )}
      <div className="card" style={{marginBottom:'0.75rem'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:6}}>
          <div>
            <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em'}}>Diese Woche</div>
            <div style={{fontSize:'1.4rem',fontWeight:800,color:'var(--dark)',fontFamily:"'DM Mono',monospace",marginTop:2}}>
              {wocheStunden.toFixed(1).replace('.',',')} <span style={{fontSize:'0.85rem',fontWeight:400,color:'var(--text3)'}}>von {regelStunden.toFixed(0)},0 Std.</span>
            </div>
          </div>
          <div style={{textAlign:'right'}}>
            {echteFehlstunden>=0
              ? <div style={{fontSize:'0.82rem',fontWeight:700,color:'var(--green)'}}>+{echteFehlstunden.toFixed(1).replace('.',',')} Std.</div>
              : laufend&&vergangTage===0
                ? <div style={{fontSize:'0.78rem',color:'var(--text3)'}}>Woche beginnt heute</div>
                : laufend
                  ? <div style={{fontSize:'0.82rem',color:'var(--blue)',fontWeight:600}}>{Math.abs(echteFehlstunden).toFixed(1).replace('.',',')} Std. offen</div>
                  : <div style={{fontSize:'0.82rem',fontWeight:700,color:'var(--red)'}}>−{Math.abs(diff).toFixed(1).replace('.',',')} Fehlstunden</div>
            }
            <div style={{fontSize:'0.68rem',color:'var(--text3)',marginTop:2}}>{laufend?`${vergangTage} von 4 Tagen`:'Woche abgeschlossen'}</div>
          </div>
        </div>
        <div className="progress-bar">
          <div className="progress-fill" style={{width:`${pct.toFixed(0)}%`,background:pct>=100?'var(--green)':'var(--blue)'}}/>
        </div>
        <div style={{fontSize:'0.72rem',color:'var(--text3)',marginTop:4}}>
          {laufend&&echteFehlstunden<0?`Noch ${Math.abs(diff).toFixed(1).replace('.',',')} Std. bis Wochenziel`:`${pct.toFixed(0)} % des Wochenziels`}
        </div>
      </div>
      <div className="card">
        <div className="section-header">
          <span className="section-title">Meine Einträge ({myStunden.length})</span>
          {myStunden.length>4&&<button className="btn btn-outline btn-sm" onClick={()=>setShowAll(!showAll)}>{showAll?'Weniger anzeigen':'Alle anzeigen'}</button>}
        </div>
        {sorted.length===0?<p className="text-muted text-sm">Noch keine Einträge.</p>:<StundenListe list={recent}/>}
      </div>
    </div>
  )
}

function BaustellenCounterOverview({baustelleId}) {
  const [counterData, setCounterData] = useState(null)
  useEffect(()=>{
    if(!baustelleId) return
    supabase.from('counter_saves').select('counts,custom,mode,updated_at').eq('baustelle_id', baustelleId).order('updated_at',{ascending:false}).limit(10).then(({data})=>{
      if(data&&data.length>0) setCounterData(data)
      else setCounterData([])
    })
  },[baustelleId])
  if(!counterData||counterData.length===0) return null
  return (
    <div style={{marginBottom:'0.75rem'}}>
      <div style={{fontWeight:700,fontSize:'0.85rem',color:'var(--dark)',marginBottom:8}}>📦 Material-Counter</div>
      {counterData.map((row,i)=>{
        const allLabels = row.mode==='waermepumpe'?LABELS_W:LABELS_B
        const allUnits = row.mode==='waermepumpe'?UNITS_W:{}
        const eigeneIds = new Set((row.custom||[]).map(c=>c.id))
        const eintraege = sortiereCounter(Object.entries(row.counts||{}).filter(([k,v])=>v>0&&!eigeneIds.has(k)),row.mode)
        const customEintraege = (row.custom||[]).filter(c=>row.counts[c.id]>0)
        if(eintraege.length===0&&customEintraege.length===0) return null
        return (
          <div key={i} className="card" style={{padding:'0.75rem',marginBottom:6,background:'#f7fafc'}}>
            <div style={{fontSize:'0.7rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',marginBottom:6}}>{row.mode==='waermepumpe'?'🌡️ Wärmepumpe':'🏗️ Elektro-Material'}</div>
            <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
              {eintraege.map(([k,v])=>(
                <span key={k} style={{fontSize:'0.78rem',background:'var(--blue-pale)',color:'var(--blue)',padding:'3px 10px',borderRadius:20,fontWeight:600}}>
                  {allLabels[k]||k}: {v}{allUnits[k]?' '+allUnits[k]:''}
                </span>
              ))}
              {customEintraege.map(c=>(
                <span key={c.id} style={{fontSize:'0.78rem',background:'#f0fff4',color:'#276749',padding:'3px 10px',borderRadius:20,fontWeight:600}}>
                  {c.label}: {row.counts[c.id]}
                </span>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function BaustellenPage({baustellen,stunden,isAdmin,isBuero,onRefresh,user,allUsers,onProjekt}) {
  const [filter,setFilter]=useState('aktiv'); const [showDetail,setShowDetail]=useState(null); const [showNew,setShowNew]=useState(false); const [bsDeleteConfirm,setBsDeleteConfirm]=useState(false)
  const [editMode,setEditMode]=useState(false); const [editForm,setEditForm]=useState({})
  const [showVerschieben,setShowVerschieben]=useState(false); const [verschiebeZiel,setVerschiebeZiel]=useState(''); const [verschiebing,setVerschiebing]=useState(false)
  const [form,setForm]=useState({name:'',kunde:'',adresse:'',beschreibung:'',kontakt:'',telefon:'',foto_link:''}); const [saving,setSaving]=useState(false)
  const kannBueroBaustelle=isAdmin||isBuero
  const [suche,setSuche]=useState('')
  const sichtbar=baustellen.filter(b=>kannBueroBaustelle||b.name!=='Büro')
  const list=filtereBaustellen(sichtbar.filter(b=>b.status===filter),suche)
  const andererStatus=filter==='aktiv'?'abgeschlossen':'aktiv'
  const trefferAnderer=suche.trim()?filtereBaustellen(sichtbar.filter(b=>b.status===andererStatus),suche).length:0
  // Projekt-Baustellen (Doku-Modus) stehen als angepinnte Karte oben; ihre Details/Verwaltung bleiben über die Karte erreichbar.
  const projektListe=filter==='aktiv'?list.filter(b=>istProjekt(b)):[]
  const normalListe=list.filter(b=>!projektListe.includes(b))
  function openDetail(b){setShowDetail(b.id);setEditMode(false);setEditForm({name:b.name,kunde:b.kunde,adresse:b.adresse||'',beschreibung:b.beschreibung||'',kontakt:b.kontakt||'',telefon:b.telefon||'',foto_link:b.foto_link||''})}
  async function handleSave() {
    if(!form.name||!form.kunde){alert('Name und Kunde sind Pflichtfelder!');return}
    setSaving(true); await supabase.from('baustellen').insert([{...form,status:'aktiv',erstellt_von:user?.id}]); await onRefresh()
    setForm({name:'',kunde:'',adresse:'',beschreibung:'',kontakt:'',telefon:''}); setShowNew(false); setSaving(false)
  }
  async function handleAbschliessen(id) {
    await supabase.from('baustellen').update({status:'abgeschlossen'}).eq('id',id)
    await onRefresh(); setShowDetail(null)
  }
  async function handleEdit(id) {
    await supabase.from('baustellen').update({name:editForm.name,kunde:editForm.kunde,adresse:editForm.adresse,beschreibung:editForm.beschreibung,kontakt:editForm.kontakt,telefon:editForm.telefon,foto_link:editForm.foto_link||''}).eq('id',id)
    await onRefresh(); setEditMode(false)
  }
  async function handleLoeschen(id) {
    setBsDeleteConfirm(false)
    await supabase.from('baustellen').delete().eq('id',id)
    await onRefresh(); setShowDetail(null)
  }
  async function handleVerschieben(vonId, nachId) {
    if(!nachId){alert('Bitte eine Ziel-Baustelle auswaehlen!');return}
    setVerschiebing(true)
    await supabase.from('stunden').update({baustelle_id:nachId}).eq('baustelle_id',vonId)
    await onRefresh()
    setShowVerschieben(false); setVerschiebeZiel(''); setVerschiebing(false)
    alert('Stunden wurden verschoben! Duplikat kann jetzt geloescht werden.')
  }
  const detailBs=baustellen.find(b=>b.id===showDetail)
  const detailStunden=stunden.filter(s=>s.baustelle_id===showDetail&&s.freigabe_status==='freigegeben')
  const detailTotal=detailStunden.reduce((a,s)=>a+s.dauer,0)
  return (
    <div className="page-content">
      <div className="section-header"><span className="section-title">Baustellen</span><button className="btn btn-outline btn-sm" onClick={()=>setShowNew(true)}>+ Neu</button></div>
      <div className="tab-row">{['aktiv','abgeschlossen'].map(f=><button key={f} className={`tab-btn ${filter===f?'active':''}`} onClick={()=>setFilter(f)}>{f==='aktiv'?'Aktiv':'Archiv'}</button>)}</div>
      <div className="bs-suche">
        <input type="search" value={suche} onChange={e=>setSuche(e.target.value)} placeholder={filter==='aktiv'?'Baustelle suchen: Name, Kunde, Adresse …':'Im Archiv suchen: Name, Kunde, Adresse …'} aria-label="Baustellen durchsuchen" autoCapitalize="off" autoCorrect="off"/>
        {suche&&<button className="bs-suche-x" onClick={()=>setSuche('')} aria-label="Suche löschen">✕</button>}
      </div>
      {suche.trim()&&<div className="text-xs text-muted" style={{margin:'-0.25rem 0 0.6rem'}}>{list.length} Treffer{filter==='abgeschlossen'?' im Archiv':' bei den aktiven Baustellen'}{trefferAnderer>0&&<> · <button className="proj-link" onClick={()=>setFilter(andererStatus)}>{trefferAnderer} {andererStatus==='abgeschlossen'?'im Archiv':'bei den aktiven'} anzeigen</button></>}</div>}
      {projektListe.map(b=>(
        <div key={b.id}>
          <ProjektKarte baustelle={b} stunden={stunden} onOpen={()=>onProjekt(b.id)}/>
          <button className="proj-karte-details" onClick={()=>openDetail(b)}>Details &amp; Verwaltung ›</button>
        </div>
      ))}
      {list.length===0?<p className="text-muted text-sm">{suche.trim()?'Keine Baustelle gefunden.':'Keine Baustellen.'}</p>:normalListe.map(b=>{
        const hours=stunden.filter(s=>s.baustelle_id===b.id&&s.freigabe_status==='freigegeben').reduce((a,s)=>a+s.dauer,0)
        return (
          <div key={b.id} className="card" onClick={()=>openDetail(b)} style={{cursor:'pointer'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
              <div style={{flex:1}}><div className="font-bold" style={{color:'#0A0A44'}}>{b.name}</div><div className="text-xs text-muted" style={{marginTop:3}}>{b.kunde} · {b.adresse}</div></div>
              <span className={`badge ${b.status==='aktiv'?'badge-active':'badge-done'}`}>{b.status==='aktiv'?'Aktiv':'Fertig'}</span>
            </div>
            <div style={{marginTop:'0.75rem',paddingTop:'0.75rem',borderTop:'1px solid #e2e8f0',display:'flex',justifyContent:'space-between'}}>
              <span className="text-sm text-muted">Freigegebene Stunden</span><span className="font-bold text-blue">{hours.toFixed(1)} Std</span>
            </div>
          </div>
        )
      })}
      {showDetail&&detailBs&&(
        <div className="modal-overlay open"><div className="modal-sheet">
          <div className="modal-handle"/><div className="modal-title">{detailBs.name}</div>
          <span className={`badge ${detailBs.status==='aktiv'?'badge-active':'badge-done'}`} style={{marginBottom:'0.75rem',display:'inline-block'}}>{detailBs.status==='aktiv'?'Aktiv':'Abgeschlossen'}</span>
          <div className="card" style={{background:'#f7fafc',padding:'0.75rem 1rem',marginBottom:'0.75rem',fontSize:'0.82rem',color:'#4a5568',lineHeight:1.8}}>
            <div>👤 <strong>Kunde:</strong> {detailBs.kunde}</div><div>📍 <strong>Adresse:</strong> {detailBs.adresse}</div>
            {detailBs.kontakt&&<div>📞 <strong>Kontakt:</strong> {detailBs.kontakt} {detailBs.telefon&&`· ${detailBs.telefon}`}</div>}
            {detailBs.beschreibung&&<div>📝 {detailBs.beschreibung}</div>}
            {detailBs.erstellt_von&&<div>🧑‍💼 <strong>Erstellt von:</strong> {allUsers.find(u=>u.id===detailBs.erstellt_von)?.name||'—'}</div>}
            {detailBs.foto_link&&<div style={{marginTop:4}}><a href={detailBs.foto_link} target="_blank" rel="noreferrer" style={{color:'var(--blue)',fontWeight:600,fontSize:'0.82rem',display:'inline-flex',alignItems:'center',gap:4}}>📷 Fotogalerie öffnen</a></div>}
          </div>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'0.75rem'}}>
            <span className="text-sm text-muted">Freigegebene Stunden</span><span style={{fontSize:'1.3rem',fontWeight:800,color:'#1B52DD'}}>{detailTotal.toFixed(1)} Std</span>
          </div>
          <div className="card" style={{padding:0,overflow:'hidden',marginBottom:'0.75rem'}}>
            {detailStunden.length===0?<p className="text-muted text-sm" style={{padding:'1rem'}}>Noch keine freigegebenen Stunden.</p>:detailStunden.sort((a,b)=>b.datum.localeCompare(a.datum)).map(s=>(
              <div key={s.id} className="list-item" style={{padding:'0.6rem 1rem'}}>
                <div className="list-item-left">
                  <span className="list-item-title text-sm">{s.profiles?.name||'—'}</span>
                  <span className="list-item-sub">{getDayName(s.datum)}, {formatDate(s.datum)} · {s.start_zeit}–{s.end_zeit}</span>
                  {s.notiz&&<span style={{fontSize:'0.72rem',color:'#49A7D6'}}>{s.notiz}</span>}
                </div>
                <span className="font-bold text-blue">{s.dauer.toFixed(1)}h</span>
              </div>
            ))}
          </div>
          <MaterialCounterEditor baustelleId={showDetail} user={user}/>
          <BaustellenCounterOverview baustelleId={showDetail}/>
          {istProjekt(detailBs)&&<button className="btn btn-primary" style={{marginBottom:'0.5rem'}} onClick={()=>{setShowDetail(null);onProjekt(detailBs.id)}}>🏗️ Projektbereich öffnen</button>}
          {(isAdmin||isBuero)&&detailBs.name!=='Büro'&&!istProjekt(detailBs)&&<ArbeitsnachweisButton baustelle={detailBs} stunden={stunden}/>}
          {(isAdmin||isBuero)&&detailBs.name!=='Büro'&&<a className="btn btn-secondary" style={{display:'block',textAlign:'center',textDecoration:'none',marginBottom:'0.5rem'}} href={`/projekt-export?b=${detailBs.id}`}>📄 Zeitnachweis exportieren</a>}
          {isAdmin&&!editMode&&detailBs.name!=='Büro'&&<ProjektModusAdmin baustelle={detailBs} onRefresh={onRefresh}/>}
          {!editMode&&(
            <button className="btn btn-secondary" style={{marginBottom:'0.5rem'}} onClick={()=>setEditMode(true)}>✏️ Baustelle bearbeiten</button>
          )}
          {editMode&&(
            <div style={{background:'var(--bg)',borderRadius:'var(--r-md)',padding:'1rem',marginBottom:'0.75rem',border:'1px solid var(--border2)'}}>
              <div style={{fontWeight:600,color:'var(--dark)',marginBottom:'0.75rem',fontSize:'0.9rem'}}>✏️ Bearbeiten</div>
              {['name','kunde','adresse','beschreibung','kontakt','telefon','foto_link'].map(field=>(
                <div key={field} className="form-group" style={{marginBottom:'0.5rem'}}>
                  <label style={{fontSize:'0.68rem',fontWeight:600,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.07em',display:'block',marginBottom:3}}>{field==='name'?'Name':field==='kunde'?'Kunde':field==='adresse'?'Adresse':field==='beschreibung'?'Beschreibung':field==='kontakt'?'Kontakt':field==='telefon'?'Telefon':'Foto-Link (URL)'}</label>
                  <input style={{width:'100%',padding:'0.5rem 0.75rem',border:'1.5px solid var(--border2)',borderRadius:'var(--r-sm)',fontSize:'0.85rem',fontFamily:'inherit'}} value={editForm[field]||''} onChange={e=>setEditForm(f=>({...f,[field]:e.target.value}))}/>
                </div>
              ))}
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0.5rem',marginTop:'0.5rem'}}>
                <button className="btn btn-primary" style={{marginBottom:0,padding:'0.6rem',fontSize:'0.85rem'}} onClick={()=>handleEdit(detailBs.id)}>✓ Speichern</button>
                <button className="btn btn-secondary" style={{marginBottom:0,padding:'0.6rem',fontSize:'0.85rem'}} onClick={()=>setEditMode(false)}>Abbrechen</button>
              </div>
            </div>
          )}
          {detailBs.status==='aktiv'&&!editMode&&(
            <button className="btn btn-danger" style={{marginBottom:'0.5rem'}} onClick={()=>handleAbschliessen(detailBs.id)}>🔒 Archivieren</button>
          )}
          {isAdmin&&!editMode&&!bsDeleteConfirm&&(
            <button className="btn" style={{marginBottom:'0.5rem',background:'#742a2a',color:'white',border:'none',borderRadius:'var(--r-sm)',padding:'0.875rem',width:'100%',fontFamily:'inherit',fontWeight:600,fontSize:'0.95rem',cursor:'pointer'}} onClick={()=>setBsDeleteConfirm(true)}>🗑️ Löschen</button>
          )}
          {isAdmin&&bsDeleteConfirm&&(
            <div className="delete-confirm" style={{marginBottom:'0.5rem'}}>
              <p>Baustelle wirklich löschen?</p>
              <div className="delete-confirm-btns">
                <button onClick={()=>handleLoeschen(detailBs.id)} style={{background:'var(--red)',color:'white',fontWeight:700}}>✓ Ja, löschen</button>
                <button onClick={()=>setBsDeleteConfirm(false)} style={{background:'var(--bg)',color:'var(--text)',border:'1px solid var(--border2)'}}>Abbrechen</button>
              </div>
            </div>
          )}
          {isAdmin&&!editMode&&!showVerschieben&&(
            <button className="btn btn-outline btn-sm" style={{marginBottom:'0.5rem',width:'100%',padding:'0.75rem',fontSize:'0.85rem',color:'var(--blue)',borderColor:'var(--blue)'}} onClick={()=>{setShowVerschieben(true);setVerschiebeZiel('')}}>🔀 Stunden verschieben (Duplikat)</button>
          )}
          {isAdmin&&showVerschieben&&(
            <div style={{background:'#ebf8ff',border:'1px solid #bee3f8',borderRadius:'var(--r-md)',padding:'1rem',marginBottom:'0.5rem'}}>
              <div style={{fontWeight:600,color:'#2b6cb0',marginBottom:'0.5rem',fontSize:'0.88rem'}}>🔀 Alle Stunden verschieben nach:</div>
              <div style={{fontSize:'0.78rem',color:'#4a5568',marginBottom:'0.75rem'}}>Alle {stunden.filter(s=>s.baustelle_id===detailBs.id).length} Einträge dieser Baustelle werden auf die Ziel-Baustelle umgehängt.</div>
              <select value={verschiebeZiel} onChange={e=>setVerschiebeZiel(e.target.value)} style={{width:'100%',padding:'0.6rem 0.75rem',border:'1.5px solid #bee3f8',borderRadius:'var(--r-sm)',fontSize:'0.85rem',fontFamily:'inherit',marginBottom:'0.75rem',background:'white'}}>
                <option value="">— Ziel-Baustelle auswählen —</option>
                {baustellen.filter(b=>b.id!==detailBs.id).map(b=><option key={b.id} value={b.id}>{b.name} {b.status!=='aktiv'?'(Archiv)':''}</option>)}
              </select>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0.5rem'}}>
                <button onClick={()=>handleVerschieben(detailBs.id,verschiebeZiel)} disabled={!verschiebeZiel||verschiebing} style={{padding:'0.6rem',background:'var(--blue)',color:'white',border:'none',borderRadius:'var(--r-sm)',fontWeight:600,cursor:'pointer',fontFamily:'inherit',fontSize:'0.85rem',opacity:(!verschiebeZiel||verschiebing)?0.5:1}}>{verschiebing?'Wird verschoben...':'✓ Verschieben'}</button>
                <button onClick={()=>{setShowVerschieben(false);setVerschiebeZiel('')}} style={{padding:'0.6rem',background:'white',color:'var(--text)',border:'1px solid var(--border2)',borderRadius:'var(--r-sm)',cursor:'pointer',fontFamily:'inherit',fontSize:'0.85rem'}}>Abbrechen</button>
              </div>
            </div>
          )}
          <button className="btn btn-secondary" onClick={()=>{setShowDetail(null);setBsDeleteConfirm(false);setEditMode(false);setShowVerschieben(false);setVerschiebeZiel('')}}>Schließen</button>
        </div></div>
      )}
      {showNew&&(
        <div className="modal-overlay open"><div className="modal-sheet">
          <div className="modal-handle"/><div className="modal-title">🏗️ Neue Baustelle</div>
          {['name','kunde','adresse','beschreibung','kontakt','telefon','foto_link'].map(field=>(
            <div key={field} className="form-group">
              <label>{field==='name'?'Baustellenname *':field==='kunde'?'Kunde *':field==='foto_link'?'Foto-Link (URL)':field.charAt(0).toUpperCase()+field.slice(1)}</label>
              {field==='beschreibung'?<textarea value={form[field]} onChange={e=>setForm(f=>({...f,[field]:e.target.value}))} placeholder="Beschreibung..."/>:<input type={field==='telefon'?'tel':field==='foto_link'?'url':'text'} value={form[field]} onChange={e=>setForm(f=>({...f,[field]:e.target.value}))} placeholder={field==='foto_link'?'https://...':''}/>}
            </div>
          ))}
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving?'Wird gespeichert...':'✓ Baustelle speichern'}</button>
          <button className="btn btn-secondary" onClick={()=>setShowNew(false)}>Abbrechen</button>
        </div></div>
      )}
    </div>
  )
}

function UrlaubPage({user,isAdmin,isBuero,allUsers,embedded=false,onChanged}) {
  // embedded=true: wird innerhalb von ProfilPage angezeigt, die die Urlaubszahlen
  // (Gesamt/Genommen/Verbleibend) bereits in ihrer eigenen Karte zeigt — hier daher
  // ohne die doppelte "Urlaubskonto"-Karte, nur Anträge + Beantragen-Button.
  const [antraege,setAntraege]=useState([])
  const [showNew,setShowNew]=useState(false)
  const [form,setForm]=useState({von:'',bis:'',notiz:''})
  const [saving,setSaving]=useState(false)
  const [msg,setMsg]=useState({text:'',type:''})
  useEffect(()=>{loadAntraege()},[])
  async function loadAntraege() {
    const {data}=await supabase.from('urlaubsantraege').select('*, profiles(name,urlaub_gesamt,urlaub_genommen)').order('created_at',{ascending:false})
    setAntraege(data||[])
  }
  const tage=form.von&&form.bis?countWorkdays(form.von,form.bis):0
  const myAntraege=antraege.filter(a=>a.user_id===user.id)
  async function handleAntrag() {
    if(!form.von||!form.bis){alert('Bitte Von- und Bis-Datum angeben!');return}
    if(tage<=0){alert('Ungültiger Zeitraum!');return}
    setSaving(true)
    const {error}=await supabase.from('urlaubsantraege').insert([{user_id:user.id,von_datum:form.von,bis_datum:form.bis,tage,notiz:form.notiz,status:'ausstehend'}])
    if(error){alert('Antrag konnte nicht gespeichert werden: '+error.message); setSaving(false); return}
    setMsg({text:'✓ Urlaubsantrag wurde eingereicht!',type:'success'})
    setForm({von:'',bis:'',notiz:''}); setShowNew(false); await loadAntraege(); setSaving(false)
    onChanged&&onChanged()
    setTimeout(()=>setMsg({text:'',type:''}),3000)
  }
  async function handleEntscheidung(id,entscheidung) {
    // Der genommene Urlaub wird aus den genehmigten Anträgen berechnet (urlaubTageGenommen) —
    // hier wird daher nur noch der Status gesetzt, kein Zähler im Profil mehr hochgezählt.
    const {error}=await supabase.from('urlaubsantraege').update({status:entscheidung}).eq('id',id)
    if(error){setMsg({text:'Fehler beim Speichern: '+error.message,type:'error'}); return}
    setMsg({text:entscheidung==='genehmigt'?'✓ Urlaub genehmigt!':'Urlaub abgelehnt.',type:entscheidung==='genehmigt'?'success':'error'})
    await loadAntraege(); onChanged&&onChanged(); setTimeout(()=>setMsg({text:'',type:''}),3000)
  }
  return (
    <div className={embedded?'':'page-content'}>
      {msg.text&&<div className={`alert alert-${msg.type}`}>{msg.text}</div>}
      {!(isAdmin||isBuero)&&(
        <>
          {!embedded&&(
            <>
              <div className="section-header"><span className="section-title">Mein Urlaub</span><button className="btn btn-outline btn-sm" onClick={()=>setShowNew(true)}>+ Beantragen</button></div>
              <div className="card">
                <div className="card-title">🏖️ Urlaubskonto {new Date().getFullYear()}</div>
                {allUsers.filter(u2=>u2.id===user.id).map(u2=>{
                  const ug=u2.urlaub_gesamt||24; const un=urlaubTageGenommen(antraege,u2.id); const rest=Math.max(0,ug-un); const ueber=Math.max(0,un-ug); const pct=((un/ug)*100).toFixed(0)
                  return (
                    <div key={u2.id}>
                      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:'0.5rem',textAlign:'center',marginBottom:'0.75rem'}}>
                        <div><div style={{fontSize:'1.3rem',fontWeight:800,color:'#0A0A44'}}>{ug}</div><div className="text-xs text-muted">Gesamt</div></div>
                        <div><div style={{fontSize:'1.3rem',fontWeight:800,color:'#e53e3e'}}>{un}</div><div className="text-xs text-muted">Genommen</div></div>
                        <div><div style={{fontSize:'1.3rem',fontWeight:800,color:rest>0?'#38a169':'#d69e2e'}}>{rest}</div><div className="text-xs text-muted">Verbleibend</div></div>
                      </div>
                      <div className="progress-bar"><div className="progress-fill" style={{width:`${Math.min(100,pct)}%`,background:'linear-gradient(90deg,#38a169,#68d391)'}}/></div>
                      <div className="text-xs text-muted" style={{textAlign:'right',marginTop:4}}>{pct}% verbraucht</div>
                      {ueber>0&&<div className="text-xs" style={{marginTop:6,color:'#b7791f'}}>⚠️ {ueber} {ueber===1?'Tag':'Tage'} über dem Anspruch – wird im Stundenkonto als Minusstunden verrechnet.</div>}
                    </div>
                  )
                })}
              </div>
            </>
          )}
          <div className="card">
            <div className="section-header" style={{marginBottom:embedded?'0.875rem':undefined}}>
              <span className="card-title" style={{marginBottom:0}}>📋 Meine Anträge</span>
              {embedded&&<button className="btn btn-outline btn-sm" onClick={()=>setShowNew(true)}>+ Beantragen</button>}
            </div>
            {myAntraege.length===0?<p className="text-muted text-sm">Noch keine Anträge.</p>:myAntraege.map(a=>(
              <div key={a.id} className="list-item">
                <div className="list-item-left">
                  <span className="list-item-title text-sm">{formatDate(a.von_datum)} – {formatDate(a.bis_datum)}</span>
                  <span className="list-item-sub">{countWorkdays(a.von_datum,a.bis_datum)} Arbeitstage (Mo–Do){a.notiz&&` · ${a.notiz}`}</span>
                  <div style={{marginTop:3}}>{urlaubBadge(a.status)}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {(isAdmin||isBuero)&&(
        <>
          <div className="section-header"><span className="section-title">Urlaubsanträge</span></div>
          {antraege.filter(a=>a.status==='ausstehend').length===0
            ?<div className="card"><p className="text-muted text-sm">Keine ausstehenden Anträge. ✓</p></div>
            :antraege.filter(a=>a.status==='ausstehend').map(a=>(
              <div key={a.id} className="card" style={{borderLeft:'3px solid #f6e05e'}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:'0.75rem'}}>
                  <div>
                    <div className="font-bold" style={{color:'#0A0A44'}}>{a.profiles?.name||'—'}</div>
                    <div className="text-sm text-muted">{formatDate(a.von_datum)} – {formatDate(a.bis_datum)}</div>
                    <div className="text-sm" style={{color:'#1B52DD',fontWeight:600}}>{countWorkdays(a.von_datum,a.bis_datum)} Arbeitstage (Mo–Do)</div>
                    {a.notiz&&<div className="text-xs text-muted" style={{marginTop:2}}>📝 {a.notiz}</div>}
                  </div>
                  {urlaubBadge(a.status)}
                </div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0.5rem'}}>
                  <button className="btn btn-success" style={{marginBottom:0,padding:'0.6rem'}} onClick={()=>handleEntscheidung(a.id,'genehmigt')}>✓ Genehmigen</button>
                  <button className="btn btn-danger" style={{marginBottom:0,padding:'0.6rem'}} onClick={()=>handleEntscheidung(a.id,'abgelehnt')}>✗ Ablehnen</button>
                </div>
              </div>
            ))
          }
          <div className="card" style={{marginTop:'0.75rem'}}>
            <div className="card-title">📋 Entschiedene Anträge</div>
            {antraege.filter(a=>a.status!=='ausstehend').length===0?<p className="text-muted text-sm">Noch keine.</p>:antraege.filter(a=>a.status!=='ausstehend').map(a=>(
              <div key={a.id} className="list-item">
                <div className="list-item-left">
                  <span className="list-item-title text-sm">{a.profiles?.name||'—'}</span>
                  <span className="list-item-sub">{formatDate(a.von_datum)} – {formatDate(a.bis_datum)} · {countWorkdays(a.von_datum,a.bis_datum)} Tage</span>
                  <div style={{marginTop:3}}>{urlaubBadge(a.status)}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="card" style={{marginTop:'0.75rem'}}>
            <div className="card-title">🏖️ Urlaubsübersicht</div>
            {allUsers.filter(u=>u.role!=='admin'&&u.role!=='extern'&&u.role!=='lager').map(u=>{
              const ug=u.urlaub_gesamt||24; const un=urlaubTageGenommen(antraege,u.id); const rest=Math.max(0,ug-un); const ueber=Math.max(0,un-ug); const pct=((un/ug)*100).toFixed(0)
              return (
                <div key={u.id} style={{marginBottom:'1rem',paddingBottom:'1rem',borderBottom:'1px solid #e2e8f0'}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4}}>
                    <span className="font-bold">{u.name}</span><span className="text-sm text-muted">{un}/{ug} Tage</span>
                  </div>
                  <div className="progress-bar"><div className="progress-fill" style={{width:`${Math.min(100,pct)}%`}}/></div>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:'0.72rem',marginTop:4}}>
                    <span className="text-muted">Verbraucht: {pct}%</span><span className={ueber>0?'font-bold':'text-green font-bold'} style={ueber>0?{color:'#b7791f'}:undefined}>Rest: {rest} Tage{ueber>0?` · ${ueber} über Anspruch → Minusstunden`:''}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
      {showNew&&(
        <div className="modal-overlay open"><div className="modal-sheet">
          <div className="modal-handle"/><div className="modal-title">🏖️ Urlaub beantragen</div>
          <div className="form-row">
            <div className="form-group"><label>Von *</label><input type="date" value={form.von} onChange={e=>setForm(f=>({...f,von:e.target.value}))}/></div>
            <div className="form-group"><label>Bis *</label><input type="date" value={form.bis} onChange={e=>setForm(f=>({...f,bis:e.target.value}))}/></div>
          </div>
          {tage>0&&<div className="card" style={{background:'#ebf8ff',padding:'0.75rem 1rem',marginBottom:'1rem'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><span style={{color:'#2b6cb0',fontSize:'0.85rem'}}>Arbeitstage (Mo–Do):</span><span style={{fontSize:'1.2rem',fontWeight:800,color:'#0A0A44'}}>{tage} Tage</span></div></div>}
          <div className="form-group"><label>Notiz (optional)</label><textarea value={form.notiz} onChange={e=>setForm(f=>({...f,notiz:e.target.value}))} placeholder="z.B. Familienurlaub..."/></div>
          <button className="btn btn-primary" onClick={handleAntrag} disabled={saving||tage<=0}>{saving?'Wird gesendet...':'✓ Antrag einreichen'}</button>
          <button className="btn btn-secondary" onClick={()=>setShowNew(false)}>Abbrechen</button>
        </div></div>
      )}
    </div>
  )
}

function ProfilPage({user,stunden,baustellen,allUsers,urlaub=[],isAdmin,isBuero,setPage,onLogout,installAvailable,onInstall}) {
  const profile=user.profile||{}
  const isAzubi=profile.role==='azubi'
  const kannUrlaubBeantragen=!isAdmin&&!isBuero
  const [showUrlaub,setShowUrlaub]=useState(false)
  const [showAusbildung,setShowAusbildung]=useState(false)
  const [showEinstellungen,setShowEinstellungen]=useState(false)
  const myStunden=stunden.filter(s=>s.user_id===user.id)
  const freigegebene=myStunden.filter(s=>s.freigabe_status==='freigegeben')
  const total=freigegebene.reduce((a,s)=>a+s.dauer,0)
  const regelStunden=profile.regel_stunden||38
  const now=new Date(); const weekStart=getWeekStart(now); const weekEnd=new Date(weekStart); weekEnd.setDate(weekEnd.getDate()+6)
  const woche=freigegebene.filter(s=>{const d=new Date(s.datum);return d>=weekStart&&d<=weekEnd}).reduce((a,s)=>a+s.dauer,0)
  const diff=woche-regelStunden
  const urlaubGesamt=profile.urlaub_gesamt||24; const urlaubGenommen=urlaubTageGenommen(urlaub,user.id)
  const resturlaub=Math.max(0,urlaubGesamt-urlaubGenommen); const urlaubUeber=Math.max(0,urlaubGenommen-urlaubGesamt); const urlaubPct=((urlaubGenommen/urlaubGesamt)*100).toFixed(0)
  const recent=[...myStunden].sort((a,b)=>b.datum.localeCompare(a.datum)).slice(0,8)
  return (
    <div className="page-content">
      <div className="card">
        <div style={{display:'flex',alignItems:'center',gap:'1rem',marginBottom:'1.25rem'}}>
          <div className="employee-avatar" style={{width:56,height:56,fontSize:'1.1rem'}}>{initials(profile.name||user.email)}</div>
          <div>
            <div className="font-bold" style={{fontSize:'1.1rem',color:'#0A0A44'}}>{profile.name||user.email}</div>
            <div className="text-xs text-muted">{profile.role==='admin'?'Administrator':profile.role==='buero'?'Büro / Minijob':profile.role==='azubi'?'Azubi':'Mitarbeiter'}</div>
            <div className="text-xs text-muted">{user.email}</div>
          </div>
        </div>
        <div className="stats-row" style={{marginBottom:0}}>
          <div className="stat-card"><div className="stat-num">{total.toFixed(1)}</div><div className="stat-label">Freigegebene Std.</div></div>
          <div className="stat-card"><div className="stat-num">{woche.toFixed(1)}</div><div className="stat-label">Std. diese Woche</div></div>
          {!isBuero&&<div className={`stat-card ${diff>=0?'success':'danger'}`}>
            <div className="stat-label">{diff>=0?'Überstunden':'Fehlstunden'}</div>
            <div className={`stat-num ${diff>=0?'plus':'minus'}`}>{diff>=0?'+':''}{diff.toFixed(1)}</div>
          </div>}
          {!isBuero&&<div className="stat-card"><div className="stat-num">{regelStunden}</div><div className="stat-label">Regelstunden/Wo</div></div>}
          {isBuero&&<div className="stat-card"><div className="stat-num" style={{fontSize:'0.85rem',color:'var(--blue)'}}>Minijob</div><div className="stat-label">Flex-Arbeitszeit</div></div>}
        </div>
      </div>
      <div className="card">
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
          <div className="card-title" style={{marginBottom:0}}>🏖️ Urlaub {new Date().getFullYear()}</div>
          {kannUrlaubBeantragen&&<button onClick={()=>setShowUrlaub(s=>!s)} style={{fontSize:'0.75rem',padding:'4px 12px',background:'var(--blue)',color:'white',border:'none',borderRadius:20,cursor:'pointer',fontFamily:'inherit',fontWeight:600}}>{showUrlaub?'Ausblenden':'+ Beantragen'}</button>}
        </div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:'0.5rem',textAlign:'center',marginBottom:'0.75rem'}}>
          <div><div style={{fontSize:'1.3rem',fontWeight:800,color:'#0A0A44'}}>{urlaubGesamt}</div><div className="text-xs text-muted">Gesamt</div></div>
          <div><div style={{fontSize:'1.3rem',fontWeight:800,color:'#e53e3e'}}>{urlaubGenommen}</div><div className="text-xs text-muted">Genommen</div></div>
          <div><div style={{fontSize:'1.3rem',fontWeight:800,color:resturlaub>0?'#38a169':'#d69e2e'}}>{resturlaub}</div><div className="text-xs text-muted">Verbleibend</div></div>
        </div>
        <div className="progress-bar"><div className="progress-fill" style={{width:`${Math.min(100,urlaubPct)}%`,background:'linear-gradient(90deg,#38a169,#68d391)'}}/></div>
        <div className="text-xs text-muted" style={{textAlign:'right',marginTop:4}}>{urlaubPct}% verbraucht</div>
        {urlaubUeber>0&&<div className="text-xs" style={{marginTop:6,color:'#b7791f'}}>⚠️ {urlaubUeber} {urlaubUeber===1?'Tag':'Tage'} über dem Anspruch – wird im Stundenkonto als Minusstunden verrechnet.</div>}
      </div>
      {kannUrlaubBeantragen&&showUrlaub&&(
        <div style={{marginTop:'-0.25rem'}}>
          <UrlaubPage user={user} isAdmin={false} isBuero={false} allUsers={allUsers} embedded/>
        </div>
      )}

      {/* ── STUNDENKONTO ── */}
      {!isBuero&&(()=>{
        const mitLeerWochen = hatAutoMinus(profile.role)
        const { saldo, verlauf } = berechneStundenkonto(myStunden, {
          regelStunden,
          urlaub: urlaub.filter(a=>a.user_id===user.id && a.status==='genehmigt'),
          urlaubAnspruch: urlaubGesamt,
          leereWochen: mitLeerWochen
        })
        const positiv = saldo >= 0
        return (
          <div className="card">
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
              <div className="card-title" style={{marginBottom:0}}>⏱ Stundenkonto</div>
              <span style={{
                fontWeight:800, fontSize:'1.3rem',
                color: positiv ? 'var(--green)' : 'var(--red)',
                background: positiv ? '#e8f8f0' : '#fdeaea',
                borderRadius:10, padding:'3px 14px'
              }}>
                {positiv ? '+' : ''}{saldo.toFixed(1)}h
              </span>
            </div>
            <div style={{fontSize:'0.72rem',color:'#888',marginBottom:10}}>
              Freigegebene Stunden ab {formatDate(KONTO_START)} vs. Regelarbeitszeit ({regelStunden}h/Woche Mo–Do)
              {mitLeerWochen&&` · Wochen ohne Einträge zählen als Minusstunden, genehmigter Urlaub wird bis zu deinen ${urlaubGesamt} Tagen/Jahr gutgeschrieben`}
              {isAzubi&&' · Berufsschultage bitte über „Berufsschule eintragen“ auf der Startseite dokumentieren'}
            </div>
            {verlauf.length === 0
              ? <p className="text-muted text-sm">Noch keine freigegebenen Einträge.</p>
              : <div style={{maxHeight:220,overflowY:'auto'}}>
                  {verlauf.slice().reverse().map(w => {
                    const pos = w.differenz >= 0
                    return (
                      <div key={w.key} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'7px 0',borderBottom:'1px solid #f0f0f0',fontSize:'0.82rem'}}>
                        <span style={{color:'#555'}}>
                          {w.label}
                          {w.leer&&<span style={{display:'block',fontSize:'0.68rem',color:'var(--red)'}}>nicht ausgefüllt</span>}
                          {w.urlaubTage>0&&<span style={{display:'block',fontSize:'0.68rem',color:'#b7791f'}}>🏖️ {w.urlaubTage} {w.urlaubTage===1?'Urlaubstag':'Urlaubstage'} gutgeschrieben</span>}
                          {w.urlaubUeberAnspruch>0&&<span style={{display:'block',fontSize:'0.68rem',color:'var(--red)'}}>⚠️ {w.urlaubUeberAnspruch} {w.urlaubUeberAnspruch===1?'Urlaubstag':'Urlaubstage'} über dem Anspruch – nicht gutgeschrieben</span>}
                        </span>
                        <div style={{display:'flex',gap:10,alignItems:'center'}}>
                          <span style={{color:'#aaa',fontFamily:"'DM Mono',monospace"}}>{w.geleistet.toFixed(1)}h</span>
                          <span style={{fontWeight:700,minWidth:54,textAlign:'right',color:pos?'var(--green)':'var(--red)',fontFamily:"'DM Mono',monospace"}}>
                            {pos?'+':''}{w.differenz.toFixed(1)}h
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
            }
          </div>
        )
      })()}

      {/* Büro: Tätigkeitsprotokoll */}
      {isBuero&&(
        <div className="card" style={{background:'#ebf8ff',border:'1px solid #bee3f8'}}>
          <div className="card-title">📋 Tätigkeitsprotokoll</div>
          <div style={{fontSize:'0.78rem',color:'#4a5568',marginBottom:8}}>Alle deine Einträge werden mit Tätigkeit gespeichert und sind für Betriebsprüfungen nachvollziehbar.</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,textAlign:'center',padding:'8px 0'}}>
            <div><div style={{fontSize:'1.3rem',fontWeight:800,color:'var(--blue)'}}>{myStunden.filter(s=>s.freigabe_status==='freigegeben').length}</div><div style={{fontSize:'0.7rem',color:'#888'}}>Freigegebene Einträge</div></div>
            <div><div style={{fontSize:'1.3rem',fontWeight:800,color:'var(--dark)'}}>{myStunden.filter(s=>s.freigabe_status==='ausstehend').length}</div><div style={{fontSize:'0.7rem',color:'#888'}}>Ausstehend</div></div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">📋 Meine Einträge</div>
        {recent.length===0?<p className="text-muted text-sm">Noch keine Einträge.</p>:recent.map(s=>{
          const b=baustellen?.find(b=>b.id===s.baustelle_id)
          const isFri=new Date(s.datum).getDay()===5
          return (
            <div key={s.id} className="list-item">
              <div className="list-item-left">
                <span className="list-item-title text-sm">{b?.name||s.baustellen?.name||'—'}{isFri&&<span style={{fontSize:'0.7rem',background:'#fef3c7',color:'#92400e',padding:'1px 6px',borderRadius:'10px',marginLeft:4}}>Freitag</span>}</span>
                <span className="list-item-sub">{getDayName(s.datum)}, {formatDate(s.datum)} · {s.start_zeit}–{s.end_zeit}</span>
                <div style={{marginTop:2}}>{freigabeBadge(s.freigabe_status||'ausstehend')}</div>
              </div>
              <span className="font-bold text-blue">{s.dauer.toFixed(1)}h</span>
            </div>
          )
        })}
      </div>

      {isAzubi&&(
        <>
          <button className="profil-section-toggle" onClick={()=>setShowAusbildung(s=>!s)}>
            <div className="profil-section-toggle-icon">📘</div>
            <div style={{flex:1}}>
              <div className="profil-section-toggle-label">Ausbildungsheft</div>
              <div className="profil-section-toggle-sub">Wochenberichte eintragen &amp; einreichen</div>
            </div>
            <span className="profil-section-toggle-chev">{showAusbildung?'▲':'▼'}</span>
          </button>
          {showAusbildung&&(
            <div className="profil-section-body">
              <BerichtsheftPage user={user} allUsers={allUsers} isAdmin={isAdmin} isBuero={isBuero}/>
            </div>
          )}
        </>
      )}

      <button className="profil-section-toggle" onClick={()=>setShowEinstellungen(s=>!s)}>
        <div className="profil-section-toggle-icon">⚙️</div>
        <div style={{flex:1}}>
          <div className="profil-section-toggle-label">Einstellungen</div>
          <div className="profil-section-toggle-sub">App &amp; Konto</div>
        </div>
        <span className="profil-section-toggle-chev">{showEinstellungen?'▲':'▼'}</span>
      </button>
      {showEinstellungen&&(
        <div className="profil-section-body card">
          {installAvailable&&<button className="btn btn-secondary" onClick={onInstall}>📱 App auf Homescreen installieren</button>}
          <button className="btn" style={{background:'var(--red-pale)',color:'var(--red)',border:'1px solid rgba(214,62,62,0.2)'}} onClick={onLogout}>🚪 Abmelden</button>
        </div>
      )}
    </div>
  )
}

function AdminPage({stunden,baustellen,allUsers,urlaub=[],onRefresh,currentUser,isAdmin}) {
  const [tab,setTab]=useState('freigabe')
  const [menuOpen,setMenuOpen]=useState(false)
  const [showNewUser,setShowNewUser]=useState(false)
  const [selectedMitarbeiter,setSelectedMitarbeiter]=useState(null)
  const [weekOffsets,setWeekOffsets]=useState({})
  const [newUser,setNewUser]=useState({name:'',email:'',password:'',rolle:'mitarbeiter',regel_stunden:38,urlaub_gesamt:24})
  const [saving,setSaving]=useState(false); const [msg,setMsg]=useState('')
  const [stundenDetail,setStundenDetail]=useState(null)
  const [bsSaving,setBsSaving]=useState(null) // Montag der Woche, die gerade als Berufsschule eingetragen wird
  const [nachtragFuer,setNachtragFuer]=useState(null) // Mitarbeiter-ID, für die gerade Krank/Berufsschule nachgetragen wird
  // "Mitarbeiter" = echte Elektro-Pees-Angestellte — externe Partnerfirmen (role
  // 'extern', z.B. über "Extern einladen" bei der Wärmepumpe) sind keine
  // Mitarbeiter und gehören nicht in Freigaben/Auswertung/Mitarbeiter-Liste/Urlaub.
  const mitarbeiter=allUsers.filter(u=>u.role!=='admin'&&u.role!=='extern'&&u.role!=='lager')
  const bueroUserId=allUsers.find(u=>u.role==='buero')?.id
  const ausstehend=stunden.filter(s=>{
    if(s.freigabe_status!=='ausstehend') return false
    // Büro-User darf keine eigenen Stunden freigeben, Admin darf alles
    const istBueroStunde=allUsers.find(u=>u.id===s.user_id)?.role==='buero'
    if(!isAdmin&&istBueroStunde) return false
    return true
  })

  // Projekt-Baustellen: zeigt in der Freigabe, ob Arbeitsschritte + Fotos dokumentiert wurden (nur Hinweis, keine Sperre).
  const [dokuInfo,setDokuInfo]=useState(null)
  const dokuKey=ausstehend.filter(s=>istProjekt(baustellen.find(b=>b.id===s.baustelle_id))).map(s=>s.id).join(',')
  useEffect(()=>{
    if(!dokuKey){setDokuInfo(null);return}
    let live=true
    const ids=dokuKey.split(',')
    const felder='id,stunden_id,weitere_stunden_ids,dauer_min,projekt_fotos(id)'
    // Schritte hängen an der Zeile der ersten Person; bei Team-Einträgen verweist weitere_stunden_ids auf die übrigen Zeilen
    Promise.all([
      supabase.from('projekt_schritte').select(felder).in('stunden_id',ids),
      supabase.from('projekt_schritte').select(felder).overlaps('weitere_stunden_ids',ids)
    ]).then(([a,b])=>{
      if(!live||a.error||!a.data) return
      const rows=new Map(); [...a.data,...((b&&!b.error&&b.data)||[])].forEach(r=>rows.set(r.id,r))
      const wanted=new Set(ids)
      const m={}; rows.forEach(r=>{[r.stunden_id,...(r.weitere_stunden_ids||[])].map(String).filter(id=>wanted.has(id)).forEach(id=>{const e=m[id]||(m[id]={n:0,min:0,fotos:0}); e.n++; e.min+=r.dauer_min; e.fotos+=(r.projekt_fotos||[]).length})})
      setDokuInfo(m)
    },()=>{})
    return ()=>{live=false}
  },[dokuKey])
  async function handleFreigabe(id,entscheidung) {
    await supabase.from('stunden').update({freigabe_status:entscheidung}).eq('id',id)
    setMsg(entscheidung==='freigegeben'?'✓ Stunden freigegeben!':'Stunden abgelehnt.')
    await onRefresh(); setTimeout(()=>setMsg(''),3000)
  }
  // Admin trägt eine nicht ausgefüllte Azubi-Woche als Berufsschule ein: je offenem Mo–Do-Tag 9,5 Std.,
  // direkt freigegeben (der Admin entscheidet ja selbst).
  async function berufsschuleNachtragen(u,w) {
    if(isAdmin!==true||!w.offeneTage||w.offeneTage.length===0) return
    const stunden_=w.offeneTage.length*9.5
    if(!confirm(`${u.name}: ${w.label}\n${w.offeneTage.length} Tage Berufsschule × 9,5 Std. = ${stunden_.toFixed(1).replace('.',',')} Std. eintragen und direkt freigeben?`)) return
    setBsSaving(w.key)
    const schulBaustelle=baustellen.find(b=>b.name==='Büro')||baustellen.find(b=>b.status==='aktiv')
    const {error}=await supabase.from('stunden').insert(w.offeneTage.map(datum=>({
      user_id:u.id, baustelle_id:schulBaustelle?.id||null, datum,
      start_zeit:'07:30', end_zeit:'17:00', pause_min:45, dauer:9.5,
      notiz:'🎓 Berufsschule', freigabe_status:'freigegeben'
    })))
    setBsSaving(null)
    if(error){alert('Konnte nicht eingetragen werden: '+error.message+'\n\nFalls hier „row-level security“ steht, fehlt in Supabase die Admin-Berechtigung zum Anlegen von Stunden für andere Mitarbeiter.');return}
    setMsg(`✓ ${w.offeneTage.length} Berufsschultage für ${u.name} eingetragen`)
    await onRefresh(); setTimeout(()=>setMsg(''),3000)
  }
  async function handleAlleFreigeben() {
    if(isAdmin) {
      // Admin gibt alles frei
      await supabase.from('stunden').update({freigabe_status:'freigegeben'}).eq('freigabe_status','ausstehend')
    } else {
      // Büro gibt nur Monteur-Stunden frei (nicht Büro-Stunden)
      const monteurIds=allUsers.filter(u=>u.role==='mitarbeiter').map(u=>u.id)
      for(const id of monteurIds) {
        await supabase.from('stunden').update({freigabe_status:'freigegeben'}).eq('freigabe_status','ausstehend').eq('user_id',id)
      }
    }
    setMsg(`✓ ${ausstehend.length} Einträge freigegeben!`); await onRefresh(); setTimeout(()=>setMsg(''),3000)
  }
  async function handleNewUser() {
    if(!newUser.name||!newUser.password){alert('Name und Passwort sind Pflicht!');return}
    if(newUser.password.length<6){alert('Passwort muss mindestens 6 Zeichen haben!');return}
    setSaving(true)
    const cleanName=newUser.name.toLowerCase().replace(/\s+/g,'.').replace(/[^a-z.]/g,'')
    const autoEmail=cleanName+'@elektropees.de'
    // signUp meldet im Browser automatisch den NEUEN Nutzer an – die Admin-Sitzung merken und danach wiederherstellen,
    // sonst laufen alle weiteren Abfragen (z.B. Wärmepumpen) mit den Rechten des neuen Kontos und die Listen sind leer.
    const {data:{session:adminSession}}=await supabase.auth.getSession()
    const {data,error}=await supabase.auth.signUp({email:autoEmail,password:newUser.password})
    if(error){alert('Fehler: '+error.message);setSaving(false);return}
    if(data.user){
      await supabase.from('profiles').upsert({id:data.user.id,name:newUser.name,email:autoEmail,role:newUser.rolle||'mitarbeiter',regel_stunden:newUser.regel_stunden,urlaub_gesamt:newUser.urlaub_gesamt,urlaub_genommen:0})
    }
    if(adminSession){
      const {error:e2}=await supabase.auth.setSession({access_token:adminSession.access_token,refresh_token:adminSession.refresh_token})
      if(e2){alert('Konto wurde angelegt. Deine Sitzung ist aber abgelaufen – bitte einmal abmelden und neu anmelden.');setSaving(false);return}
    }
    setMsg('✓ Mitarbeiter "'+newUser.name+'" wurde angelegt!')
    setNewUser({name:'',email:'',password:'',rolle:'mitarbeiter',regel_stunden:38,urlaub_gesamt:24})
    setShowNewUser(false); setSaving(false)
  }

  // Gruppierte Admin-Navigation: ersetzt die frühere Reihe nebeneinanderstehender
  // Buttons durch ein strukturiertes Dropdown-Menü. Jede bestehende Admin-Funktion
  // bleibt erreichbar — nur anders gruppiert. "Urlaub" und "Ausbildungsheft" waren
  // vorher eigene Top-Level-Tabs der Haupt-App und sind hier neu eingegliedert.
  const ADMIN_MENU=[
    {
      label:'Mitarbeiter',
      items:[
        {key:'freigabe',label:ausstehend.length>0?`Freigaben (${ausstehend.length})`:'Freigaben ✓'},
        {key:'mitarbeiter',label:'Mitarbeiter'},
        {key:'urlaub',label:'Urlaub'},
        {key:'ausbildung',label:'Ausbildungsheft'},
        {key:'auswertung',label:'Auswertung'},
      ]
    },
    {
      label:'Formulare & Anmeldungen',
      items:[
        {key:'waermepumpen',label:'🌡️ Wärmepumpe'},
        {key:'zaehlerschrank',label:'⚡ Zählerschrank'},
      ]
    }
  ]
  const currentItem=ADMIN_MENU.flatMap(g=>g.items.map(i=>({...i,group:g.label}))).find(i=>i.key===tab)

  return (
    <div className="page-content">
      {msg&&<div className="alert alert-success">{msg}</div>}
      <div className="admin-nav-wrap">
        <button className="admin-nav-trigger" onClick={()=>setMenuOpen(o=>!o)}>
          <div className="admin-nav-trigger-icon">☰</div>
          <div className="admin-nav-trigger-label">
            <div className="admin-nav-trigger-group">{currentItem?.group||'Verwaltung'}</div>
            <div className="admin-nav-trigger-current">{currentItem?.label||'Menü'}</div>
          </div>
          <span className={`admin-nav-trigger-chevron ${menuOpen?'open':''}`}>▼</span>
        </button>
        {menuOpen&&<div className="admin-nav-backdrop" onClick={()=>setMenuOpen(false)}/>}
        {menuOpen&&(
          <div className="admin-nav-panel">
            {ADMIN_MENU.map((group,gi)=>(
              <div key={group.label}>
                <div className="admin-nav-group">
                  <div className="admin-nav-group-label">{group.label}</div>
                  {group.items.map(item=>(
                    <button key={item.key} className={`admin-nav-item ${tab===item.key?'active':''}`} onClick={()=>{setTab(item.key);setMenuOpen(false)}}>
                      <span className="admin-nav-item-dot"/>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
                {gi<ADMIN_MENU.length-1&&<div className="admin-nav-divider"/>}
              </div>
            ))}
          </div>
        )}
      </div>

      {tab==='freigabe'&&(
        <>
          {ausstehend.length===0&&(
            <div className="card" style={{borderLeft:'3px solid #38a169',background:'#f0fff4'}}>
              <p style={{color:'#276749',fontWeight:600}}>✓ Alle Stunden sind freigegeben!</p>
            </div>
          )}
          {ausstehend.length>0&&(
            <>
              <div style={{marginBottom:'0.75rem',display:'flex',justifyContent:'flex-end'}}>
                <button className="btn btn-success btn-sm" onClick={handleAlleFreigeben}>✓ Alle freigeben ({ausstehend.length})</button>
              </div>
              {ausstehend.sort((a,b)=>b.datum.localeCompare(a.datum)).map(s=>{
                const b=baustellen.find(b=>b.id===s.baustelle_id)
                const isFri=new Date(s.datum).getDay()===5
                return (
                  <div key={s.id} className="freigabe-card" style={{cursor:'pointer'}} onClick={()=>setStundenDetail(s)}>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
                      <div>
                        <div className="freigabe-name">
                          {s.profiles?.name||'—'}
                          {s.notiz==='🤒 Krank'&&<span style={{marginLeft:6,fontSize:'0.72rem',background:'#fed7d7',color:'#c53030',padding:'1px 8px',borderRadius:10,fontWeight:700}}>🤒 Krank</span>}
                          {isFri&&s.notiz!=='🤒 Krank'&&<span className="badge badge-pending" style={{marginLeft:6}}>Freitag</span>}
                        </div>
                        <div className="freigabe-meta">{getDayName(s.datum)}, {formatDate(s.datum)}</div>
                        <div className="freigabe-meta">🏗️ {b?.name||'—'} · {s.start_zeit}–{s.end_zeit}</div>
                        {s.erfasst_von&&s.erfasst_von!==s.user_id&&<div className="freigabe-meta" style={{color:'var(--blue)',fontWeight:600}}>✍️ eingetragen von {allUsers.find(u=>u.id===s.erfasst_von)?.name||'Kollege'}</div>}
                        {s.notiz&&s.notiz!=='🤒 Krank'&&<div className="freigabe-meta" style={{color:'var(--blue)',fontWeight:500}}>📋 {s.notiz.length>60?s.notiz.slice(0,60)+'…':s.notiz}</div>}
                        {dokuInfo&&istProjekt(b)&&(dokuInfo[s.id]
                          ?<div className="freigabe-meta" style={{color:'var(--green)',fontWeight:600}}>📷 {dokuInfo[s.id].n} Schritte · {PRJ.fmtMin(dokuInfo[s.id].min)} · {dokuInfo[s.id].fotos} Fotos</div>
                          :<div className="freigabe-meta" style={{color:'var(--red)',fontWeight:600}}>⚠ Keine Arbeitsschritte dokumentiert</div>)}
                      </div>
                      <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:4}}>
                        <div className="freigabe-hours">{s.dauer.toFixed(1)}h</div>
                        <span style={{fontSize:'0.65rem',color:'var(--blue)',fontWeight:600}}>📄 Details</span>
                      </div>
                    </div>
                    <div className="freigabe-actions" onClick={e=>e.stopPropagation()}>
                      <button className="btn-approve" onClick={()=>handleFreigabe(s.id,'freigegeben')}>✓ Freigeben</button>
                      <button className="btn-reject" onClick={()=>handleFreigabe(s.id,'abgelehnt')}>✗ Ablehnen</button>
                    </div>
                  </div>
                )
              })}
            </>
          )}
          {stunden.filter(s=>s.freigabe_status==='freigegeben'||s.freigabe_status==='abgelehnt').length>0&&(
            <div className="card" style={{marginTop:'0.75rem'}}>
              <div className="card-title" style={{fontSize:'0.85rem',color:'#4a5568'}}>✓ Erledigte Einträge</div>
              {stunden.filter(s=>s.freigabe_status!=='ausstehend').sort((a,b)=>b.datum.localeCompare(a.datum)).slice(0,20).map(s=>{
                const b=baustellen.find(b=>b.id===s.baustelle_id)
                const freigegeben=s.freigabe_status==='freigegeben'
                return (
                  <div key={s.id} style={{padding:'0.75rem 0',borderBottom:'1px solid var(--border)',opacity:0.8,cursor:'pointer'}} onClick={()=>setStundenDetail(s)}>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:8}}>
                      <div>
                        <div style={{fontWeight:500,fontSize:'0.87rem',color:'var(--dark)'}}>{s.profiles?.name||'—'}</div>
                        <div style={{fontSize:'0.72rem',color:'var(--text3)',marginTop:2}}>{getDayName(s.datum)}, {formatDate(s.datum)} · {b?.name||'—'}</div>
                        <div style={{fontSize:'0.72rem',color:'var(--text3)'}}>{s.start_zeit} – {s.end_zeit}</div>
                        {s.notiz&&s.notiz!=='🤒 Krank'&&<div style={{fontSize:'0.72rem',color:'var(--blue)',marginTop:2,fontWeight:500}}>📋 {s.notiz.length>50?s.notiz.slice(0,50)+'…':s.notiz}</div>}
                      </div>
                      <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:5,flexShrink:0}}>
                        <span style={{fontWeight:700,color:freigegeben?'var(--blue)':'var(--red)',fontFamily:"'DM Mono',monospace"}}>{s.dauer.toFixed(1)}h</span>
                        <span style={{fontSize:'0.65rem',background:freigegeben?'var(--green-pale)':'var(--red-pale)',color:freigegeben?'var(--green)':'var(--red)',padding:'2px 8px',borderRadius:20,fontWeight:600}}>
                          {freigegeben?'✓ Freigegeben':'✗ Abgelehnt'}
                        </span>
                        {(isAdmin||(currentUser?.profile?.role==='buero'&&allUsers.find(u=>u.id===s.user_id)?.role!=='buero'))&&(
                          <button onClick={()=>{ supabase.from('stunden').delete().eq('id',s.id).then(()=>onRefresh()) }} style={{fontSize:'0.75rem',color:'var(--red)',background:'var(--red-pale)',border:'1px solid rgba(214,62,62,0.2)',borderRadius:'var(--r-sm)',cursor:'pointer',padding:'5px 10px',fontFamily:'inherit',fontWeight:600,minHeight:32,minWidth:70}}>🗑️ Löschen</button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {tab==='mitarbeiter'&&(
        <>
          {isAdmin&&<div style={{marginBottom:'0.75rem',textAlign:'right'}}><button className="btn btn-outline btn-sm" onClick={()=>setShowNewUser(true)}>+ Mitarbeiter anlegen</button></div>}
          {mitarbeiter.map(u=>{
            const myH=stunden.filter(s=>s.user_id===u.id&&s.freigabe_status==='freigegeben').reduce((a,s)=>a+s.dauer,0)
            const now=new Date(); const ws=getWeekStart(now); const we=new Date(ws); we.setDate(we.getDate()+6)
            const woche=stunden.filter(s=>s.user_id===u.id&&s.freigabe_status==='freigegeben').filter(s=>{const d=new Date(s.datum);return d>=ws&&d<=we}).reduce((a,s)=>a+s.dauer,0)
            const diff=woche-(u.regel_stunden||38)
            const offene=stunden.filter(s=>s.user_id===u.id&&s.freigabe_status==='ausstehend').length
            const isOpen=selectedMitarbeiter===u.id
            const myStunden=[...stunden.filter(s=>s.user_id===u.id)].sort((a,b)=>b.datum.localeCompare(a.datum))
            // Stundenkonto für diesen Mitarbeiter
            const { saldo: maKonto, verlauf: maVerlauf } = berechneStundenkonto(myStunden, {
              regelStunden: u.regel_stunden||38,
              urlaub: urlaub.filter(a=>a.user_id===u.id && a.status==='genehmigt'),
              urlaubAnspruch: u.urlaub_gesamt||24,
              leereWochen: hatAutoMinus(u.role)
            })
            const maUrlaubGenommen = urlaubTageGenommen(urlaub,u.id)
            const maResturlaub = Math.max(0,(u.urlaub_gesamt||24) - maUrlaubGenommen)
            const maUrlaubUeber = Math.max(0,maUrlaubGenommen - (u.urlaub_gesamt||24))
            const maKontoPos = maKonto >= 0
            return (
              <div key={u.id} className="card" style={{padding:0,overflow:'hidden'}}>
                <div onClick={()=>setSelectedMitarbeiter(isOpen?null:u.id)} style={{display:'flex',alignItems:'center',gap:'0.75rem',padding:'1rem 1.25rem',cursor:'pointer',userSelect:'none'}}>
                  <div className="employee-avatar">{initials(u.name||u.email)}</div>
                  <div style={{flex:1}}>
                    <div className="font-bold" style={{color:'var(--dark)'}}>{u.name}</div>
                    <div className="text-xs text-muted">{u.email}</div>
                    {offene>0&&<span style={{fontSize:'0.68rem',background:'#fef3c7',color:'#92400e',padding:'1px 8px',borderRadius:10,marginTop:2,display:'inline-block'}}>⏳ {offene} ausstehend</span>}
                  </div>
                  <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:2}}>
                    <span style={{fontSize:'1.1rem',fontWeight:700,color:'var(--blue)',fontFamily:"'DM Mono',monospace"}}>{myH.toFixed(1)}h</span>
                    <span style={{fontSize:'0.7rem',color:diff>=0?'var(--green)':'var(--red)',fontWeight:600}}>{diff>=0?'+':''}{diff.toFixed(1)} Wo</span>
                  </div>
                  <span style={{color:'var(--text3)',fontSize:'0.85rem',marginLeft:4}}>{isOpen?'▲':'▼'}</span>
                </div>
                {isOpen&&(
                  <div style={{borderTop:'1px solid var(--border)',background:'var(--bg)'}}>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr 1fr',gap:0,borderBottom:'1px solid var(--border)'}}>
                      <div style={{padding:'0.75rem',textAlign:'center',borderRight:'1px solid var(--border)'}}>
                        <div style={{fontSize:'1.1rem',fontWeight:700,color:'var(--blue)',fontFamily:"'DM Mono',monospace"}}>{myH.toFixed(1)}</div>
                        <div style={{fontSize:'0.65rem',color:'var(--text3)'}}>Ges. Std.</div>
                      </div>
                      <div style={{padding:'0.75rem',textAlign:'center',borderRight:'1px solid var(--border)'}}>
                        <div style={{fontSize:'1.1rem',fontWeight:700,color:diff>=0?'var(--green)':'var(--red)',fontFamily:"'DM Mono',monospace"}}>{diff>=0?'+':''}{diff.toFixed(1)}</div>
                        <div style={{fontSize:'0.65rem',color:'var(--text3)'}}>{diff>=0?'Überstunden':'Fehlstunden'}</div>
                      </div>
                      <div style={{padding:'0.75rem',textAlign:'center',borderRight:'1px solid var(--border)'}}>
                        <div style={{fontSize:'1.1rem',fontWeight:700,color:'#d69e2e',fontFamily:"'DM Mono',monospace"}}>{maResturlaub}</div>
                        <div style={{fontSize:'0.65rem',color:'var(--text3)'}}>Resturlaub{maUrlaubUeber>0&&<span style={{display:'block',color:'#b7791f'}}>+{maUrlaubUeber} zu viel</span>}</div>
                      </div>
                      <div style={{padding:'0.75rem',textAlign:'center'}}>
                        <div style={{fontSize:'1.1rem',fontWeight:700,color:maKontoPos?'var(--green)':'var(--red)',fontFamily:"'DM Mono',monospace"}}>{maKontoPos?'+':''}{maKonto.toFixed(1)}</div>
                        <div style={{fontSize:'0.65rem',color:'var(--text3)'}}>⏱ Konto</div>
                      </div>
                    </div>
                    {isAdmin===true&&(u.role==='azubi'||u.role==='mitarbeiter')&&(
                      <div style={{padding:'0.6rem 1rem',borderBottom:'1px solid var(--border)'}}>
                        <button onClick={()=>setNachtragFuer(u.id)} style={{fontSize:'0.78rem',fontWeight:600,padding:'6px 14px',borderRadius:20,border:'1px solid var(--border2)',background:'white',color:'var(--dark)',cursor:'pointer',fontFamily:'inherit'}}>
                          ＋ {u.role==='azubi'?'Krank / Berufsschule':'Krank'} nachtragen
                        </button>
                      </div>
                    )}
                    {nachtragFuer===u.id&&<AbwesenheitModal user={currentUser} ziel={u} admin typen={u.role==='azubi'?['krank','berufsschule']:['krank']} baustellen={baustellen} onClose={()=>setNachtragFuer(null)} onSaved={onRefresh}/>}
                    <details style={{borderBottom:'1px solid var(--border)'}}>
                      <summary style={{padding:'0.7rem 1rem',cursor:'pointer',fontSize:'0.78rem',fontWeight:600,color:'var(--text2)'}}>⏱ Konto Woche für Woche ({maVerlauf.length} {maVerlauf.length===1?'Woche':'Wochen'} seit {formatDate(KONTO_START)})</summary>
                      <div style={{maxHeight:260,overflowY:'auto',padding:'0 1rem 0.5rem'}}>
                        {maVerlauf.length===0
                          ? <p style={{fontSize:'0.78rem',color:'var(--text3)',margin:'0.25rem 0'}}>Noch keine gewerteten Wochen.</p>
                          : maVerlauf.slice().reverse().map(w=>{
                              const pos=w.differenz>=0
                              return (
                                <div key={w.key} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'6px 0',borderBottom:'1px solid var(--border2)',fontSize:'0.78rem'}}>
                                  <span style={{color:'var(--text2)'}}>
                                    {w.label}
                                    {w.leer&&<span style={{display:'block',fontSize:'0.66rem',color:'var(--red)'}}>nicht ausgefüllt</span>}
                                    {w.urlaubTage>0&&<span style={{display:'block',fontSize:'0.66rem',color:'#b7791f'}}>🏖️ {w.urlaubTage} Urlaubstag(e) gutgeschrieben</span>}
                                    {w.urlaubUeberAnspruch>0&&<span style={{display:'block',fontSize:'0.66rem',color:'var(--red)'}}>⚠️ {w.urlaubUeberAnspruch} Urlaubstag(e) über Anspruch</span>}
                                    {w.leer&&u.role==='azubi'&&isAdmin===true&&w.offeneTage&&w.offeneTage.length>0&&(
                                      <button onClick={()=>berufsschuleNachtragen(u,w)} disabled={bsSaving===w.key} style={{marginTop:4,fontSize:'0.68rem',fontWeight:600,padding:'3px 10px',borderRadius:20,border:'1px solid #bee3f8',background:'#ebf8ff',color:'#2c5282',cursor:'pointer',fontFamily:'inherit'}}>
                                        {bsSaving===w.key?'Wird eingetragen…':`🎓 Als Berufsschule eintragen (${(w.offeneTage.length*9.5).toFixed(1).replace('.',',')} Std.)`}
                                      </button>
                                    )}
                                  </span>
                                  <span style={{display:'flex',gap:10,alignItems:'center',fontFamily:"'DM Mono',monospace"}}>
                                    <span style={{color:'var(--text3)'}}>{w.geleistet.toFixed(1)} / {w.regelstunden.toFixed(1)}h</span>
                                    <span style={{fontWeight:700,minWidth:52,textAlign:'right',color:pos?'var(--green)':'var(--red)'}}>{pos?'+':''}{w.differenz.toFixed(1)}h</span>
                                  </span>
                                </div>
                              )
                            })}
                      </div>
                    </details>
                    {(()=>{
                      const byWeek = {}
                      myStunden.forEach(s => {
                        const key = montagVonDatum(s.datum)
                        if(!byWeek[key]) byWeek[key] = {days:{}}
                        if(!byWeek[key].days[s.datum]) byWeek[key].days[s.datum] = []
                        byWeek[key].days[s.datum].push(s)
                      })
                      const weekKeys = Object.keys(byWeek).sort((a,b)=>b.localeCompare(a))
                      if(weekKeys.length===0) return <p style={{fontSize:'0.82rem',color:'var(--text3)',padding:'0.75rem 1rem'}}>Noch keine Einträge.</p>

                      const currentWkKey = montagVonDatum(today())
                      const defaultIdx = weekKeys.indexOf(currentWkKey) >= 0 ? weekKeys.indexOf(currentWkKey) : 0
                      const wkIdx = weekOffsets[u.id] ?? defaultIdx
                      const safeIdx = Math.min(Math.max(wkIdx,0), weekKeys.length-1)
                      const wk = weekKeys[safeIdx]
                      const week = byWeek[wk]
                      const weekTotal = Object.values(week.days).flat().reduce((a,s)=>a+s.dauer,0)
                      const weEnd = tagString(utcTag(wk) + 6 * TAG_MS)
                      const isCurrentWeek = wk===currentWkKey

                      return (
                        <div>
                          <div style={{display:'flex',alignItems:'center',gap:8,padding:'0.75rem 1rem',borderBottom:'1px solid var(--border)'}}>
                            <button onClick={e=>{e.stopPropagation();setWeekOffsets(o=>({...o,[u.id]:safeIdx+1}))}} disabled={safeIdx>=weekKeys.length-1} style={{width:32,height:32,borderRadius:'50%',border:'1.5px solid var(--border2)',background:'white',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1rem',color:safeIdx>=weekKeys.length-1?'var(--text3)':'var(--dark)',flexShrink:0}}>‹</button>
                            <div style={{flex:1,textAlign:'center'}}>
                              <div style={{fontSize:'0.72rem',fontWeight:700,color:isCurrentWeek?'var(--blue)':'var(--text2)',textTransform:'uppercase',letterSpacing:'0.05em'}}>
                                {isCurrentWeek?'📅 Aktuelle Woche':'KW '+isoKalenderwoche(wk)} · {formatDate(wk)} – {formatDate(weEnd)}
                              </div>
                              <div style={{fontSize:'1rem',fontWeight:700,color:'var(--dark)',fontFamily:"'DM Mono',monospace"}}>{weekTotal.toFixed(1)}h</div>
                            </div>
                            <button onClick={e=>{e.stopPropagation();setWeekOffsets(o=>({...o,[u.id]:safeIdx-1}))}} disabled={safeIdx<=0} style={{width:32,height:32,borderRadius:'50%',border:'1.5px solid var(--border2)',background:'white',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1rem',color:safeIdx<=0?'var(--text3)':'var(--dark)',flexShrink:0}}>›</button>
                          </div>
                          <div style={{padding:'0.75rem 1rem'}}>
                            {Object.keys(week.days).sort((a,b)=>b.localeCompare(a)).map(dayKey => {
                              const dayEntries = week.days[dayKey]
                              const dayTotal = dayEntries.reduce((a,s)=>a+s.dauer,0)
                              return (
                                <div key={dayKey} style={{marginBottom:'0.75rem'}}>
                                  <div style={{fontSize:'0.72rem',fontWeight:600,color:'var(--text2)',padding:'4px 0',borderBottom:'1px solid var(--border2)',marginBottom:'4px',display:'flex',justifyContent:'space-between'}}>
                                    <span>{getDayName(dayKey)}, {formatDate(dayKey)}</span>
                                    <span style={{color:'var(--dark)',fontFamily:"'DM Mono',monospace"}}>{dayTotal.toFixed(1)}h</span>
                                  </div>
                                  {dayEntries.map(s=>{
                                    const b=baustellen.find(b=>b.id===s.baustelle_id)
                                    const statusColor=s.freigabe_status==='freigegeben'?'var(--green)':s.freigabe_status==='abgelehnt'?'var(--red)':'#d69e2e'
                                    return (
                                      <div key={s.id} style={{display:'flex',alignItems:'center',gap:'0.5rem',padding:'4px 0 4px 8px'}}>
                                        <div style={{width:5,height:5,borderRadius:'50%',background:statusColor,flexShrink:0}}/>
                                        <div style={{flex:1,minWidth:0}}>
                                          <div style={{fontSize:'0.8rem',fontWeight:500,color:s.notiz==='🤒 Krank'?'#c53030':'var(--dark)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{s.notiz==='🤒 Krank'?'🤒 Kranktag':(b?.name||'—')}</div>
                                          <div style={{fontSize:'0.65rem',color:'var(--text3)'}}>{s.start_zeit}–{s.end_zeit}</div>
                                        </div>
                                        <span style={{fontSize:'0.8rem',fontWeight:600,color:'var(--dark)',fontFamily:"'DM Mono',monospace",flexShrink:0}}>{s.dauer.toFixed(1)}h</span>
                                      </div>
                                    )
                                  })}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                )}
              </div>
            )
          })}
        </>
      )}

      {tab==='auswertung'&&(
        <>
          <div className="card">
            <div className="card-title">📊 Stunden je Baustelle</div>
            {[...baustellen].sort((a,b)=>{
              const ha=stunden.filter(s=>s.baustelle_id===a.id&&s.freigabe_status==='freigegeben').reduce((x,s)=>x+s.dauer,0)
              const hb=stunden.filter(s=>s.baustelle_id===b.id&&s.freigabe_status==='freigegeben').reduce((x,s)=>x+s.dauer,0)
              return hb-ha
            }).map(b=>{
              const h=stunden.filter(s=>s.baustelle_id===b.id&&s.freigabe_status==='freigegeben').reduce((a,s)=>a+s.dauer,0)
              return (<div key={b.id} className="list-item"><div className="list-item-left"><span className="list-item-title text-sm">{b.name}</span><span className="list-item-sub">{b.kunde} · <span className={`badge ${b.status==='aktiv'?'badge-active':'badge-done'}`}>{b.status}</span></span></div><span className="font-bold text-blue">{h.toFixed(1)}h</span></div>)
            })}
          </div>
          <div className="card">
            <div className="card-title">👷 Stunden je Mitarbeiter</div>
            {mitarbeiter.map(u=>{
              const h=stunden.filter(s=>s.user_id===u.id&&s.freigabe_status==='freigegeben').reduce((a,s)=>a+s.dauer,0)
              return (<div key={u.id} className="list-item"><div style={{display:'flex',alignItems:'center',gap:'0.75rem'}}><div className="employee-avatar" style={{width:32,height:32,fontSize:'0.75rem'}}>{initials(u.name||'')}</div><span className="font-bold">{u.name}</span></div><span className="font-bold text-blue">{h.toFixed(1)}h</span></div>)
            })}
          </div>
        </>
      )}
      {tab==='urlaub'&&(
        <UrlaubPage user={currentUser} isAdmin={isAdmin} isBuero={currentUser?.profile?.role==='buero'} allUsers={allUsers} onChanged={onRefresh}/>
      )}
      {tab==='ausbildung'&&(
        <BerichtsheftPage user={currentUser} allUsers={allUsers} isAdmin={isAdmin} isBuero={currentUser?.profile?.role==='buero'}/>
      )}
 {tab==='waermepumpen'&&(
        <WaermepumpenPage user={currentUser} allUsers={allUsers} isAdmin={isAdmin} isBuero={currentUser?.profile?.role==='buero'} isExtern={false}/>
      )}
   {tab==='zaehlerschrank'&&(
    <ZaehlerschrankPage user={currentUser} isAdmin={isAdmin} isBuero={currentUser?.profile?.role==='buero'}/>
)}
      {stundenDetail&&(
        <div className="modal-overlay open"><div className="modal-sheet">
          <div className="modal-handle"/>
          <div className="modal-title">📋 Stunden-Detail</div>
          {(()=>{
            const s=stundenDetail
            const b=baustellen.find(b=>b.id===s.baustelle_id)
            const isFri=new Date(s.datum).getDay()===5
            const istKrank=s.notiz==='🤒 Krank'
            const freigegeben=s.freigabe_status==='freigegeben'
            const abgelehnt=s.freigabe_status==='abgelehnt'
            return (
              <div>
                <div style={{background:'var(--bg)',borderRadius:12,padding:'1rem',marginBottom:12}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
                    <div>
                      <div style={{fontWeight:700,fontSize:'1rem',color:'var(--dark)'}}>{s.profiles?.name||'—'}</div>
                      <div style={{fontSize:'0.82rem',color:'var(--text3)',marginTop:2}}>{getDayName(s.datum)}, {formatDate(s.datum)}{isFri&&<span style={{marginLeft:6,fontSize:'0.72rem',background:'#fef3c7',color:'#92400e',padding:'1px 6px',borderRadius:8}}>Freitag</span>}</div>
                    </div>
                    <div style={{textAlign:'right'}}>
                      <div style={{fontSize:'1.5rem',fontWeight:800,color:'var(--blue)',fontFamily:"'DM Mono',monospace"}}>{s.dauer.toFixed(1)}h</div>
                      <span style={{fontSize:'0.65rem',background:freigegeben?'var(--green-pale)':abgelehnt?'var(--red-pale)':'#fef3c7',color:freigegeben?'var(--green)':abgelehnt?'var(--red)':'#92400e',padding:'2px 8px',borderRadius:20,fontWeight:600}}>
                        {freigegeben?'✓ Freigegeben':abgelehnt?'✗ Abgelehnt':'⏳ Ausstehend'}
                      </span>
                    </div>
                  </div>
                  <div style={{fontSize:'0.82rem',color:'var(--text3)',lineHeight:1.9}}>
                    <div>🏗️ <strong>Baustelle:</strong> {b?.name||'—'}</div>
                    <div>⏰ <strong>Zeit:</strong> {s.start_zeit} – {s.end_zeit} · {s.pause_min||0} Min Pause</div>
                  </div>
                </div>
                {istKrank?(
                  <div style={{background:'#fff5f5',border:'1px solid #feb2b2',borderRadius:12,padding:'1rem',marginBottom:12,textAlign:'center'}}>
                    <div style={{fontSize:'2rem',marginBottom:4}}>🤒</div>
                    <div style={{fontWeight:700,color:'#c53030'}}>Krankmeldung</div>
                  </div>
                ):(
                  <div style={{background:'#ebf8ff',border:'1px solid #bee3f8',borderRadius:12,padding:'1rem',marginBottom:12}}>
                    <div style={{fontSize:'0.72rem',fontWeight:700,color:'#2b6cb0',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:6}}>📋 Ausgeführte Arbeiten</div>
                    <div style={{fontSize:'0.9rem',color:'var(--dark)',lineHeight:1.6,whiteSpace:'pre-wrap'}}>{s.notiz||'—'}</div>
                  </div>
                )}
                {s.freigabe_status==='ausstehend'&&(
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0.5rem',marginBottom:'0.5rem'}}>
                    <button className="btn btn-success" style={{marginBottom:0}} onClick={()=>{handleFreigabe(s.id,'freigegeben');setStundenDetail(null)}}>✓ Freigeben</button>
                    <button className="btn btn-danger" style={{marginBottom:0}} onClick={()=>{handleFreigabe(s.id,'abgelehnt');setStundenDetail(null)}}>✗ Ablehnen</button>
                  </div>
                )}
              </div>
            )
          })()}
          <button className="btn btn-secondary" onClick={()=>setStundenDetail(null)}>Schließen</button>
        </div></div>
      )}
      {showNewUser&&(
        <div className="modal-overlay open"><div className="modal-sheet">
          <div className="modal-handle"/><div className="modal-title">👤 Mitarbeiter anlegen</div>
          <div className="form-group"><label>Name *</label><input value={newUser.name} onChange={e=>setNewUser(u=>({...u,name:e.target.value}))} placeholder="Max Mustermann"/></div>
          <div className="form-group"><label>Passwort *</label><input type="password" value={newUser.password} onChange={e=>setNewUser(u=>({...u,password:e.target.value}))} placeholder="Mindestens 6 Zeichen"/></div>
          <div className="form-group">
            <label>Rolle</label>
            <select value={newUser.rolle} onChange={e=>setNewUser(u=>({...u,rolle:e.target.value}))}>
              <option value="mitarbeiter">Mitarbeiter (Elektriker)</option>
              <option value="azubi">Azubi</option>
              <option value="buero">Büro (Minijob / Flex)</option>
              <option value="admin">Admin</option>
              <option value="extern">Extern (z.B. Firma Deibel)</option>
              <option value="lager">Lager-Handy (nur Lager scannen)</option>
            </select>
          </div>
          <div style={{background:'#f7fafc',borderRadius:8,padding:'0.6rem 0.8rem',fontSize:'0.78rem',color:'#718096',marginBottom:'0.75rem'}}>
            💡 Der Mitarbeiter meldet sich mit seinem Namen und diesem Passwort an.
          </div>
          <div className="form-row">
            <div className="form-group"><label>Wochenstunden</label><input type="number" value={newUser.regel_stunden} onChange={e=>setNewUser(u=>({...u,regel_stunden:parseInt(e.target.value)}))}/></div>
            <div className="form-group"><label>Urlaubstage/Jahr</label><input type="number" value={newUser.urlaub_gesamt} onChange={e=>setNewUser(u=>({...u,urlaub_gesamt:parseInt(e.target.value)}))}/></div>
          </div>
          <button className="btn btn-primary" onClick={handleNewUser} disabled={saving}>{saving?'Wird gespeichert...':'✓ Speichern'}</button>
          <button className="btn btn-secondary" onClick={()=>setShowNewUser(false)}>Abbrechen</button>
        </div></div>
      )}
    </div>
  )
}


function KrankModal({user,baustellen,onClose,onSaved}) {
  const [datum,setDatum]=useState(today())
  const [saving,setSaving]=useState(false)
  const [confirm,setConfirm]=useState(false)
  const tagName=getDayName(datum)
  const dow=new Date(datum).getDay()
  const istWerktag=dow>=1&&dow<=4 // Mo=1 bis Do=4
  const krankBaustelle=baustellen.find(b=>b.name==='Büro')||baustellen.find(b=>b.status==='aktiv')

  async function handleSave() {
    if(!istWerktag){alert('Krank kann nur Mo–Do eingetragen werden!');return}
    // Prüfen ob schon ein Eintrag für diesen Tag existiert
    const {data:existing}=await supabase.from('stunden').select('id').eq('user_id',user.id).eq('datum',datum)
    if(existing&&existing.length>0){alert('Für diesen Tag gibt es bereits einen Eintrag!');return}
    setSaving(true)
    await supabase.from('stunden').insert([{
      user_id:user.id,
      baustelle_id:krankBaustelle?.id||null,
      datum,
      start_zeit:'07:30',
      end_zeit:'17:00',
      pause_min:45,
      dauer:9.5,
      notiz:'🤒 Krank',
      freigabe_status:'ausstehend'
    }])
    await onSaved(); onClose(); setSaving(false)
  }

  return (
    <div className="modal-overlay open"><div className="modal-sheet">
      <div className="modal-handle"/>
      <div className="modal-title">🤒 Krank melden</div>
      <div style={{background:'#fff5f5',border:'1px solid #feb2b2',borderRadius:10,padding:'0.75rem 1rem',marginBottom:'1rem',fontSize:'0.85rem',color:'#c53030'}}>
        Es werden automatisch <strong>9,5 Stunden</strong> als Kranktag eingetragen und müssen vom Admin freigegeben werden.
      </div>
      <div className="form-group">
        <label>Datum des Kranktages</label>
        <input type="date" value={datum} onChange={e=>{setDatum(e.target.value);setConfirm(false)}}/>
      </div>
      {datum&&(
        <div style={{background:istWerktag?'#f0fff4':'#fff5f5',border:`1px solid ${istWerktag?'#9ae6b4':'#feb2b2'}`,borderRadius:10,padding:'0.75rem 1rem',marginBottom:'1rem',fontSize:'0.85rem',color:istWerktag?'#276749':'#c53030',textAlign:'center',fontWeight:600}}>
          {istWerktag?`✓ ${tagName}, ${formatDate(datum)} — Werktag`:`✗ ${tagName} — nur Mo–Do möglich`}
        </div>
      )}
      {istWerktag&&!confirm&&(
        <button className="btn btn-primary" style={{background:'#c53030',marginBottom:'0.5rem'}} onClick={()=>setConfirm(true)}>
          🤒 Kranktag eintragen
        </button>
      )}
      {istWerktag&&confirm&&(
        <div style={{background:'#fff5f5',border:'1px solid #feb2b2',borderRadius:10,padding:'1rem',marginBottom:'0.75rem'}}>
          <div style={{fontWeight:600,color:'#742a2a',marginBottom:'0.5rem',fontSize:'0.9rem'}}>Wirklich für {formatDate(datum)} krank melden?</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0.5rem'}}>
            <button onClick={handleSave} disabled={saving} style={{padding:'0.6rem',background:'#c53030',color:'white',border:'none',borderRadius:'var(--r-sm)',fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>
              {saving?'Wird gespeichert...':'✓ Ja, bestätigen'}
            </button>
            <button onClick={()=>setConfirm(false)} style={{padding:'0.6rem',background:'white',border:'1px solid var(--border2)',borderRadius:'var(--r-sm)',cursor:'pointer',fontFamily:'inherit'}}>Abbrechen</button>
          </div>
        </div>
      )}
      <button className="btn btn-secondary" onClick={onClose}>Schließen</button>
    </div></div>
  )
}

// Abwesenheit nachtragen (Krank / Berufsschule): je Arbeitstag Mo–Do 9,5 Std., einzelner Tag oder Zeitraum.
//  - Azubi selbst (Berufsschule): landet als „ausstehend“ beim Admin zur Freigabe, wie bei Krank.
//  - Admin für einen Mitarbeiter/Azubi (admin=true): wird direkt „freigegeben“; so lassen sich vergessene
//    Krank-/Schultage korrigieren.
// Abgelehnte Einträge blockieren einen Tag nicht; alles andere (auch Ausstehendes) schon.
const ABWESENHEIT_TYPEN = {
  krank:        { notiz:'🤒 Krank',        label:'Krank',        icon:'🤒', farbe:'#c53030', bg:'#fff5f5', rand:'#feb2b2' },
  berufsschule: { notiz:'🎓 Berufsschule', label:'Berufsschule', icon:'🎓', farbe:'#2c5282', bg:'#ebf8ff', rand:'#bee3f8' },
}
function AbwesenheitModal({user,ziel,admin=false,typen=['berufsschule'],baustellen,onClose,onSaved}) {
  const zielUser=ziel||user
  const [typ,setTyp]=useState(typen[0])
  const [von,setVon]=useState(today())
  const [bis,setBis]=useState(today())
  const [saving,setSaving]=useState(false)
  const [ergebnis,setErgebnis]=useState(null)
  const T=ABWESENHEIT_TYPEN[typ]
  const schulBaustelle=baustellen.find(b=>b.name==='Büro')||baustellen.find(b=>b.status==='aktiv')
  const heute=today()

  const tage=[]
  if(von&&bis&&von<=bis){
    for(let t=utcTag(von); t<=utcTag(bis); t+=TAG_MS){
      const dow=new Date(t).getUTCDay()
      if(dow>=1&&dow<=4) tage.push(tagString(t))
    }
  }
  const fehler=!von||!bis?'Bitte Datum wählen'
    :bis<von?'„Bis“ liegt vor „Von“'
    :bis>heute?'Nur bis heute möglich – spätere Tage bitte erst nachträglich eintragen'
    :tage.length>62?'Zeitraum zu lang (max. 62 Arbeitstage)'
    :tage.length===0?'Im gewählten Zeitraum liegt kein Arbeitstag (Mo–Do)'
    :null

  async function handleSave() {
    if(fehler) return
    setSaving(true)
    const {data:existing,error:e1}=await supabase.from('stunden').select('datum,freigabe_status').eq('user_id',zielUser.id).gte('datum',von).lte('datum',bis)
    if(e1){alert('Fehler beim Prüfen: '+e1.message);setSaving(false);return}
    const belegt=new Set((existing||[]).filter(s=>s.freigabe_status!=='abgelehnt').map(s=>String(s.datum).slice(0,10)))
    const neu=tage.filter(t=>!belegt.has(t))
    if(neu.length>0){
      const {error:e2}=await supabase.from('stunden').insert(neu.map(datum=>({
        user_id:zielUser.id,
        baustelle_id:schulBaustelle?.id||null,
        datum,
        start_zeit:'07:30',
        end_zeit:'17:00',
        pause_min:45,
        dauer:9.5,
        notiz:T.notiz,
        freigabe_status:admin?'freigegeben':'ausstehend'
      })))
      if(e2){
        alert('Fehler beim Speichern: '+e2.message+(admin&&/row-level security/i.test(e2.message)?'\n\nIn Supabase fehlt die Berechtigung für Admins, Stunden für andere Mitarbeiter anzulegen (Policy „stunden_insert_admin“).':''))
        setSaving(false);return
      }
    }
    await onSaved()
    setSaving(false)
    setErgebnis({neu:neu.length,uebersprungen:tage.length-neu.length})
  }

  return (
    <div className="modal-overlay open"><div className="modal-sheet">
      <div className="modal-handle"/>
      <div className="modal-title">{T.icon} {admin?`${T.label} nachtragen`:`${T.label} eintragen`}</div>
      {admin&&<div style={{fontSize:'0.85rem',fontWeight:600,color:'var(--dark)',marginBottom:'0.75rem'}}>für {zielUser.name}</div>}
      {ergebnis?(
        <>
          <div style={{background:'#f0fff4',border:'1px solid #9ae6b4',borderRadius:10,padding:'0.75rem 1rem',marginBottom:'1rem',fontSize:'0.85rem',color:'#276749',fontWeight:600}}>
            ✓ {ergebnis.neu} {ergebnis.neu===1?'Tag':'Tage'} {T.label} eingetragen (je 9,5 Std.){admin?', direkt freigegeben.':', wartet auf Freigabe.'}
            {ergebnis.uebersprungen>0&&<div style={{fontWeight:400,marginTop:4}}>{ergebnis.uebersprungen} {ergebnis.uebersprungen===1?'Tag wurde':'Tage wurden'} übersprungen, weil dafür schon ein Eintrag existiert.</div>}
          </div>
          <button className="btn btn-primary" onClick={onClose}>Fertig</button>
        </>
      ):(
        <>
          {typen.length>1&&(
            <div style={{display:'grid',gridTemplateColumns:`repeat(${typen.length},1fr)`,gap:'0.5rem',marginBottom:'0.75rem'}}>
              {typen.map(k=>{const t=ABWESENHEIT_TYPEN[k];const aktiv=k===typ;return (
                <button key={k} onClick={()=>setTyp(k)} style={{padding:'0.55rem',borderRadius:'var(--r-sm)',border:`1.5px solid ${aktiv?t.farbe:'var(--border2)'}`,background:aktiv?t.bg:'white',color:aktiv?t.farbe:'var(--text2)',fontWeight:aktiv?700:500,cursor:'pointer',fontFamily:'inherit'}}>{t.icon} {t.label}</button>
              )})}
            </div>
          )}
          <div style={{background:T.bg,border:`1px solid ${T.rand}`,borderRadius:10,padding:'0.75rem 1rem',marginBottom:'1rem',fontSize:'0.85rem',color:T.farbe}}>
            Pro Tag werden automatisch <strong>9,5 Stunden</strong> eingetragen{admin?' und direkt freigegeben':' und müssen vom Admin freigegeben werden'}. Nur Mo–Do, bereits belegte Tage werden übersprungen.
          </div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0.5rem'}}>
            <div className="form-group"><label>Von</label><input type="date" value={von} max={heute} onChange={e=>{setVon(e.target.value);if(bis<e.target.value)setBis(e.target.value)}}/></div>
            <div className="form-group"><label>Bis</label><input type="date" value={bis} max={heute} min={von} onChange={e=>setBis(e.target.value)}/></div>
          </div>
          <div style={{background:fehler?'#fff5f5':'#f0fff4',border:`1px solid ${fehler?'#feb2b2':'#9ae6b4'}`,borderRadius:10,padding:'0.75rem 1rem',marginBottom:'1rem',fontSize:'0.85rem',color:fehler?'#c53030':'#276749',textAlign:'center',fontWeight:600}}>
            {fehler?`✗ ${fehler}`:`✓ ${tage.length} ${tage.length===1?'Tag':'Tage'} × 9,5 Std. = ${(tage.length*9.5).toFixed(1).replace('.',',')} Std.`}
          </div>
          <button className="btn btn-primary" disabled={!!fehler||saving} onClick={handleSave} style={{marginBottom:'0.5rem',background:typ==='krank'?'#c53030':undefined}}>
            {saving?'Wird gespeichert...':`${T.icon} ${T.label} ${admin?'nachtragen':'eintragen'}`}
          </button>
          <button className="btn btn-secondary" onClick={onClose}>Abbrechen</button>
        </>
      )}
    </div></div>
  )
}

function StundenModal({user,baustellen,onClose,onSaved,isBuero,presetBaustelleId}) {
  const bueroBaustelle=baustellen.find(b=>b.name==='Büro'&&b.status==='aktiv')
  const [form,setForm]=useState({datum:today(),start:'07:30',end:'17:00',baustelle_id:isBuero&&bueroBaustelle?bueroBaustelle.id:(presetBaustelleId||''),notiz:'',taetigkeit:'',arbeiten:''})
  const [saving,setSaving]=useState(false); const [showNewBs,setShowNewBs]=useState(false)
  const [newBs,setNewBs]=useState({name:'',kunde:'',adresse:'',beschreibung:''})
  const aktiveBaustellen=baustellen.filter(b=>b.status==='aktiv')
  const dauer=calcDauer(form.start,form.end)
  const isFriday=new Date(form.datum).getDay()===5
  // Projekt-Baustelle (Doku-Pflicht): statt Freitext „Ausgeführte Arbeiten“ gibt es Arbeitsschritte mit Foto + Dauer.
  const gewaehlteBs=baustellen.find(b=>b.id===form.baustelle_id)
  const dokuModus=!isBuero&&istProjekt(gewaehlteBs)
  const [schritte,setSchritte]=useState([])
  const [zeigeFehler,setZeigeFehler]=useState(false)
  const bruttoMin=Math.round(dauer*60)
  const nettoMin=bruttoMin // Projektmodus: Schritte decken die komplette Arbeitszeit (Pause ist bezahlt und zählt mit)
  const pruefung=dokuModus?PRJ.pruefeSchritte(schritte,nettoMin):null
  const fotosLaden=dokuModus&&schritte.some(s=>s.fotos.some(f=>f.status==='laedt'))
  const entwurf=useDokuEntwurf({
    aktiv:dokuModus,userId:user.id,baustelleId:form.baustelle_id,
    snapshot:dokuModus?{form:{datum:form.datum,start:form.start,end:form.end},zusatz:form.notiz,schritte}:null,
    onRestore:d=>{setForm(f=>({...f,...(d.form||{}),notiz:d.zusatz||''}));setSchritte(d.schritte)},
    onInit:()=>setSchritte([PRJ.neuerSchritt(PRJ.vorschlagMinuten(nettoMin,[]))])
  })
  async function entwurfVerwerfen() {
    await PRJD.loescheFotoDateien(schritte.flatMap(s=>s.fotos.filter(f=>f.status==='ok'&&f.neu)))
    entwurf.leeren(); setSchritte([PRJ.neuerSchritt(PRJ.vorschlagMinuten(nettoMin,[]))]); setForm(f=>({...f,notiz:''})); setZeigeFehler(false)
  }
  async function handleSave() {
    if(!form.baustelle_id){alert('Bitte eine Baustelle auswählen!');return}
    if(dauer<=0){alert('Endzeit muss nach der Startzeit liegen!');return}
    if(isBuero&&!form.taetigkeit.trim()){alert('Bitte Tätigkeit beschreiben!');return}
    if(!isBuero&&!dokuModus&&!form.arbeiten.trim()){alert('Bitte ausgeführte Arbeiten beschreiben!');return}
    if(dokuModus&&!pruefung.ok){
      setZeigeFehler(true)
      setTimeout(()=>{const el=document.getElementById('proj-fehlerbox');if(el&&el.scrollIntoView)el.scrollIntoView({behavior:'smooth',block:'center'})},50)
      return
    }
    setSaving(true)
    const {data:existing}=await supabase.from('stunden').select('start_zeit,end_zeit,baustellen(name)').eq('user_id',user.id).eq('datum',form.datum)
    if(existing&&existing.length>0) {
      const newStart=form.start.replace(':',''); const newEnd=form.end.replace(':','')
      const overlap=existing.find(e=>{
        const eStart=e.start_zeit.slice(0,5).replace(':','')
        const eEnd=e.end_zeit.slice(0,5).replace(':','')
        return !(newEnd<=eStart||newStart>=eEnd)
      })
      if(overlap){
        setSaving(false)
        alert(`Überschneidung! Du hast an diesem Tag bereits Stunden von ${overlap.start_zeit.slice(0,5)} bis ${overlap.end_zeit.slice(0,5)} eingetragen.`)
        return
      }
    }
    if(dokuModus){
      const r=await PRJD.speichereDoku(supabase,{userId:user.id,baustelleId:form.baustelle_id,datum:form.datum,start:form.start,end:form.end,dauer,pause:45,notizExtra:form.notiz,schritte,phase:gewaehlteBs.projekt_phase})
      if(!r.ok){
        setSaving(false)
        alert('Nicht gespeichert: '+r.fehler+(r.tabelleFehlt?'\n\nDie Projekt-Datenbank ist noch nicht eingerichtet – bitte den Chef informieren.':'\n\nDeine Eingaben und Fotos bleiben erhalten – bitte nochmal versuchen. Falls danach „Überschneidung“ erscheint, den leeren Eintrag unter Start → „Meine Einträge“ löschen.'))
        return
      }
      schritte.forEach(s=>PRJ.bereichMerken(form.baustelle_id,s.bereich))
      entwurf.loeschen()
      await onSaved(); onClose(); setSaving(false); return
    }
    const notizFinal=isBuero?form.taetigkeit:(form.arbeiten+(form.notiz?(' | '+form.notiz):''))
    const {error:insErr}=await supabase.from('stunden').insert([{user_id:user.id,baustelle_id:form.baustelle_id,datum:form.datum,start_zeit:form.start,end_zeit:form.end,pause_min:isBuero?0:45,dauer,notiz:notizFinal,freigabe_status:'ausstehend'}])
    if(insErr){setSaving(false);alert('Stunden konnten nicht gespeichert werden: '+insErr.message);return}
    await onSaved(); onClose(); setSaving(false)
  }
  async function handleNewBs() {
    if(!newBs.name||!newBs.kunde){alert('Name und Kunde angeben!');return}
    const {data}=await supabase.from('baustellen').insert([{...newBs,status:'aktiv'}]).select().single()
    await onSaved(); if(data)setForm(f=>({...f,baustelle_id:data.id})); setShowNewBs(false)
  }
  return (
    <div className="modal-overlay open"><div className="modal-sheet">
      <div className="modal-handle"/><div className="modal-title">{isBuero?'📋 Bürostunden erfassen':'⏱️ Stunden erfassen'}</div>
      {isBuero&&<div style={{background:'#ebf8ff',border:'1px solid #bee3f8',borderRadius:10,padding:'0.6rem 1rem',marginBottom:'1rem',fontSize:'0.82rem',color:'#2b6cb0'}}>📋 <strong>Büro-Modus</strong> — Tätigkeit wird als Pflichtfeld erfasst</div>}
      {!isBuero&&isFriday&&<div style={{background:'#fef3c7',border:'1px solid #f6e05e',borderRadius:10,padding:'0.6rem 1rem',marginBottom:'1rem',fontSize:'0.82rem',color:'#92400e'}}>🟡 <strong>Freitag</strong> — wird als Überstunden gewertet</div>}
      <div className="form-group"><label>Mitarbeiter</label><input value={user.profile?.name||user.email} readOnly style={{background:'#f7fafc',color:'#718096'}}/></div>
      <div className="form-group"><label>Datum</label><input type="date" value={form.datum} onChange={e=>setForm(f=>({...f,datum:e.target.value}))}/></div>
      <div className="form-row">
        <div className="form-group"><label>Startzeit</label><input type="time" value={form.start} onChange={e=>setForm(f=>({...f,start:e.target.value}))}/></div>
        <div className="form-group"><label>Endzeit</label><input type="time" value={form.end} onChange={e=>setForm(f=>({...f,end:e.target.value}))}/></div>
      </div>
      <div className="calc-box">
        <div>
          <div className="calc-label">Arbeitszeit{isBuero?' (ohne Pausenabzug)':dokuModus?'':' (inkl. 45 Min Pause)'}</div>
          <div className="calc-note">{isBuero?'📋 Büro-Zeiterfassung · Freigabe erforderlich':dokuModus?'Freigabe durch Chef erforderlich':'✓ Pause ist bezahlt · Freigabe durch Chef erforderlich'}</div>
        </div>
        <div className="calc-value">{dauer.toFixed(2)} Std</div>
      </div>
      {isBuero?(
        <div className="form-group">
          <label>Was wurde getan? *</label>
          <textarea value={form.taetigkeit} onChange={e=>setForm(f=>({...f,taetigkeit:e.target.value}))} placeholder="z.B. Rechnungen bearbeitet, Angebote geschrieben, Telefonate, Buchhaltung..." style={{minHeight:90,border:!form.taetigkeit.trim()?'1.5px solid #fc8181':'1.5px solid var(--green)'}}/>
          {!form.taetigkeit.trim()&&<div style={{fontSize:'0.72rem',color:'var(--red)',marginTop:3}}>Pflichtfeld — bitte ausfüllen</div>}
        </div>
      ):(
        <>
          <div className="form-group">
            <label>Baustelle</label>
            <select value={form.baustelle_id} onChange={e=>setForm(f=>({...f,baustelle_id:e.target.value}))}>
              <option value="">— Bitte auswählen —</option>
              {aktiveBaustellen.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div style={{marginBottom:'1rem'}}><button className="btn btn-outline btn-sm" onClick={()=>setShowNewBs(true)}>+ Neue Baustelle anlegen</button></div>
          {dokuModus?(
            <>
              {entwurf.wiederhergestellt&&<div className="proj-entwurf">📝 Entwurf wiederhergestellt — deine Schritte und Fotos sind noch da. <button onClick={entwurfVerwerfen}>Verwerfen</button></div>}
              <ProjektSchrittForm schritte={schritte} setSchritte={setSchritte} netto={nettoMin} brutto={bruttoMin} pause={45} phase={gewaehlteBs.projekt_phase} ctx={{baustelleId:form.baustelle_id,userId:user.id}} zeigeFehler={zeigeFehler}/>
              <div className="form-group"><label>Zusätzliche Notiz (optional)</label><textarea value={form.notiz} onChange={e=>setForm(f=>({...f,notiz:e.target.value}))} placeholder="z.B. Material fehlt, nächste Schritte..."/></div>
              {zeigeFehler&&pruefung&&!pruefung.ok&&<div id="proj-fehlerbox" className="proj-fehlerbox"><strong>Bitte vervollständigen:</strong><ul>{pruefung.fehler.map(f=><li key={f}>{f}</li>)}</ul></div>}
            </>
          ):(
            <>
              <div className="form-group">
                <label>Ausgeführte Arbeiten *</label>
                <textarea value={form.arbeiten} onChange={e=>setForm(f=>({...f,arbeiten:e.target.value}))} placeholder="Kurze Beschreibung reicht, z.B. Kabelverlegung EG, Steckdosen montiert, Verteilung verdrahtet..." style={{minHeight:80,border:!form.arbeiten.trim()?'1.5px solid #fc8181':'1.5px solid var(--green)'}}/>
                {!form.arbeiten.trim()&&<div style={{fontSize:'0.72rem',color:'var(--red)',marginTop:3}}>Pflichtfeld — eine kurze Beschreibung reicht</div>}
              </div>
              <div className="form-group"><label>Zusätzliche Notiz (optional)</label><textarea value={form.notiz} onChange={e=>setForm(f=>({...f,notiz:e.target.value}))} placeholder="z.B. Material fehlt, nächste Schritte..."/></div>
            </>
          )}
        </>
      )}
      <button className="btn btn-primary" onClick={handleSave} disabled={saving||fotosLaden}>{saving?'Wird gespeichert...':fotosLaden?'Fotos werden hochgeladen …':'✓ Stunden einreichen'}</button>
      <button className="btn btn-secondary" onClick={onClose}>Abbrechen</button>
      {showNewBs&&(
        <div className="modal-overlay open" style={{zIndex:300}}><div className="modal-sheet">
          <div className="modal-handle"/><div className="modal-title">🏗️ Neue Baustelle</div>
          <div className="form-group"><label>Baustellenname *</label><input value={newBs.name} onChange={e=>setNewBs(b=>({...b,name:e.target.value}))}/></div>
          <div className="form-group"><label>Kunde *</label><input value={newBs.kunde} onChange={e=>setNewBs(b=>({...b,kunde:e.target.value}))}/></div>
          <div className="form-group"><label>Adresse</label><input value={newBs.adresse} onChange={e=>setNewBs(b=>({...b,adresse:e.target.value}))}/></div>
          <div className="form-group"><label>Beschreibung</label><textarea value={newBs.beschreibung} onChange={e=>setNewBs(b=>({...b,beschreibung:e.target.value}))}/></div>
          <button className="btn btn-primary" onClick={handleNewBs}>✓ Baustelle speichern</button>
          <button className="btn btn-secondary" onClick={()=>setShowNewBs(false)}>Abbrechen</button>
        </div></div>
      )}
    </div></div>
  )
}

const EI = {
  steckdose: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><circle cx="20" cy="21" r="6" stroke="#1B52DD" strokeWidth="1.5"/><rect x="17" y="11" width="2.5" height="6" rx="1.2" fill="#1B52DD"/><rect x="21" y="11" width="2.5" height="6" rx="1.2" fill="#1B52DD"/></svg>,
  rahmen1: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="3" stroke="#1B52DD" strokeWidth="2"/><rect x="10" y="10" width="20" height="20" rx="2" stroke="#1B52DD" strokeWidth="1.5"/></svg>,
  rahmen2: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="3" y="7" width="34" height="26" rx="3" stroke="#1B52DD" strokeWidth="2"/><rect x="7" y="11" width="11" height="18" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="22" y="11" width="11" height="18" rx="2" stroke="#1B52DD" strokeWidth="1.5"/></svg>,
  rahmen3: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="2" y="4" width="36" height="32" rx="3" stroke="#1B52DD" strokeWidth="2"/><rect x="5" y="8" width="9" height="24" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="16" y="8" width="9" height="24" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="27" y="8" width="9" height="24" rx="2" stroke="#1B52DD" strokeWidth="1.5"/></svg>,
  rahmen4: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="1" y="4" width="38" height="32" rx="3" stroke="#1B52DD" strokeWidth="2"/><rect x="3" y="8" width="7" height="24" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><rect x="12" y="8" width="7" height="24" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><rect x="21" y="8" width="7" height="24" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><rect x="30" y="8" width="7" height="24" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/></svg>,
  rahmen5: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="1" y="5" width="38" height="30" rx="3" stroke="#1B52DD" strokeWidth="2"/><rect x="3" y="9" width="5.5" height="22" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><rect x="10" y="9" width="5.5" height="22" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><rect x="17" y="9" width="5.5" height="22" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><rect x="24" y="9" width="5.5" height="22" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><rect x="31" y="9" width="5.5" height="22" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/></svg>,
  schalter: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><rect x="10" y="10" width="20" height="20" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="13" y="13" width="14" height="8" rx="2" fill="#1B52DD" fillOpacity="0.15" stroke="#1B52DD" strokeWidth="1.5"/></svg>,
  kontroll: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><rect x="10" y="10" width="20" height="20" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><circle cx="20" cy="20" r="4" fill="#1B52DD"/><circle cx="20" cy="20" r="2" fill="white"/></svg>,
  serien: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="3" y="3" width="34" height="34" rx="3" stroke="#1B52DD" strokeWidth="2"/><rect x="7" y="7" width="26" height="26" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="10" y="11" width="8" height="18" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="12" y="13" width="4" height="7" rx="1.5" fill="#1B52DD" fillOpacity="0.25" stroke="#1B52DD" strokeWidth="1"/><rect x="22" y="11" width="8" height="18" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="24" y="13" width="4" height="7" rx="1.5" fill="#1B52DD" fillOpacity="0.25" stroke="#1B52DD" strokeWidth="1"/></svg>,
  kreuz: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><rect x="10" y="10" width="20" height="20" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><line x1="14" y1="14" x2="26" y2="26" stroke="#1B52DD" strokeWidth="2" strokeLinecap="round"/><line x1="26" y1="14" x2="14" y2="26" stroke="#1B52DD" strokeWidth="2" strokeLinecap="round"/></svg>,
  netzwerk: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="3" y="3" width="34" height="34" rx="3" stroke="#1B52DD" strokeWidth="2"/><rect x="7" y="7" width="26" height="26" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="10" y="12" width="8" height="12" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><line x1="12" y1="15" x2="12" y2="21" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/><line x1="14" y1="15" x2="14" y2="21" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/><line x1="16" y1="15" x2="16" y2="21" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/><rect x="22" y="12" width="8" height="12" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><line x1="24" y1="15" x2="24" y2="21" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/><line x1="26" y1="15" x2="26" y2="21" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/><line x1="28" y1="15" x2="28" y2="21" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/></svg>,
  sat: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><rect x="8" y="10" width="24" height="16" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="10" y="12" width="20" height="12" rx="1" stroke="#1B52DD" strokeWidth="1" fill="#1B52DD" fillOpacity="0.08"/><line x1="15" y1="26" x2="13" y2="31" stroke="#1B52DD" strokeWidth="1.5" strokeLinecap="round"/><line x1="25" y1="26" x2="27" y2="31" stroke="#1B52DD" strokeWidth="1.5" strokeLinecap="round"/><line x1="12" y1="31" x2="28" y2="31" stroke="#1B52DD" strokeWidth="1.5" strokeLinecap="round"/></svg>,
  rohr: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><ellipse cx="20" cy="20" rx="9" ry="9" stroke="#1B52DD" strokeWidth="1.5"/><ellipse cx="20" cy="20" rx="5" ry="5" stroke="#1B52DD" strokeWidth="1.5" fill="#1B52DD" fillOpacity="0.1"/><line x1="7" y1="20" x2="11" y2="20" stroke="#1B52DD" strokeWidth="2" strokeLinecap="round"/><line x1="29" y1="20" x2="33" y2="20" stroke="#1B52DD" strokeWidth="2" strokeLinecap="round"/></svg>,
  kabelkanal: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><rect x="7" y="14" width="26" height="12" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><rect x="7" y="14" width="26" height="4" rx="2" fill="#1B52DD" fillOpacity="0.15"/><line x1="12" y1="20" x2="12" y2="26" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/><line x1="17" y1="20" x2="17" y2="26" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/><line x1="22" y1="20" x2="22" y2="26" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/><line x1="27" y1="20" x2="27" y2="26" stroke="#1B52DD" strokeWidth="1" strokeLinecap="round"/></svg>,
  ap1: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="2" stroke="#1B52DD" strokeWidth="2"/><rect x="8" y="8" width="24" height="24" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><circle cx="20" cy="21" r="5" stroke="#1B52DD" strokeWidth="1.5"/><rect x="18" y="13" width="2" height="5" rx="1" fill="#1B52DD"/><rect x="21" y="13" width="2" height="5" rx="1" fill="#1B52DD"/></svg>,
  ap2: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="2" y="4" width="36" height="32" rx="2" stroke="#1B52DD" strokeWidth="2"/><rect x="5" y="8" width="13" height="24" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><circle cx="11.5" cy="22" r="4" stroke="#1B52DD" strokeWidth="1.5"/><rect x="10" y="13" width="1.8" height="4" rx="0.9" fill="#1B52DD"/><rect x="12.5" y="13" width="1.8" height="4" rx="0.9" fill="#1B52DD"/><rect x="22" y="8" width="13" height="24" rx="2" stroke="#1B52DD" strokeWidth="1.5"/><circle cx="28.5" cy="22" r="4" stroke="#1B52DD" strokeWidth="1.5"/><rect x="27" y="13" width="1.8" height="4" rx="0.9" fill="#1B52DD"/><rect x="29.5" y="13" width="1.8" height="4" rx="0.9" fill="#1B52DD"/></svg>,
  ap3: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="1" y="5" width="38" height="30" rx="2" stroke="#1B52DD" strokeWidth="2"/><rect x="3" y="9" width="10" height="22" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><circle cx="8" cy="22" r="3" stroke="#1B52DD" strokeWidth="1.2"/><rect x="6.5" y="13" width="1.5" height="3.5" rx="0.7" fill="#1B52DD"/><rect x="8.5" y="13" width="1.5" height="3.5" rx="0.7" fill="#1B52DD"/><rect x="15" y="9" width="10" height="22" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><circle cx="20" cy="22" r="3" stroke="#1B52DD" strokeWidth="1.2"/><rect x="18.5" y="13" width="1.5" height="3.5" rx="0.7" fill="#1B52DD"/><rect x="20.5" y="13" width="1.5" height="3.5" rx="0.7" fill="#1B52DD"/><rect x="27" y="9" width="10" height="22" rx="1.5" stroke="#1B52DD" strokeWidth="1.5"/><circle cx="32" cy="22" r="3" stroke="#1B52DD" strokeWidth="1.2"/><rect x="30.5" y="13" width="1.5" height="3.5" rx="0.7" fill="#1B52DD"/><rect x="32.5" y="13" width="1.5" height="3.5" rx="0.7" fill="#1B52DD"/></svg>,
  kabel: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><path d="M8 20 Q14 12 20 20 Q26 28 32 20" stroke="#1B52DD" strokeWidth="2" fill="none" strokeLinecap="round"/><circle cx="8" cy="20" r="2" fill="#1B52DD"/><circle cx="32" cy="20" r="2" fill="#1B52DD"/></svg>,
  kabel_nyy: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><path d="M8 18 Q14 10 20 18 Q26 26 32 18" stroke="#1B52DD" strokeWidth="2.5" fill="none" strokeLinecap="round"/><circle cx="8" cy="18" r="2" fill="#1B52DD"/><circle cx="32" cy="18" r="2" fill="#1B52DD"/><text x="20" y="32" textAnchor="middle" fontSize="7" fill="#1B52DD" fontWeight="bold" fontFamily="sans-serif">NYY</text></svg>,
  verteiler: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="5" y="4" width="30" height="32" rx="2" stroke="#1B52DD" strokeWidth="2"/><rect x="9" y="9" width="22" height="5" rx="1" stroke="#1B52DD" strokeWidth="1.5"/><rect x="9" y="17" width="22" height="5" rx="1" stroke="#1B52DD" strokeWidth="1.5"/><rect x="9" y="25" width="22" height="5" rx="1" stroke="#1B52DD" strokeWidth="1.5"/></svg>,
  kabel_bus: <svg viewBox="0 0 40 40" fill="none" width="22" height="22"><rect x="4" y="4" width="32" height="32" rx="4" stroke="#1B52DD" strokeWidth="2"/><path d="M8 16 L32 16" stroke="#1B52DD" strokeWidth="1.5" strokeLinecap="round"/><path d="M8 24 L32 24" stroke="#1B52DD" strokeWidth="1.5" strokeLinecap="round"/><circle cx="8" cy="16" r="2" fill="#1B52DD"/><circle cx="32" cy="16" r="2" fill="#1B52DD"/><circle cx="8" cy="24" r="2" fill="#1B52DD"/><circle cx="32" cy="24" r="2" fill="#1B52DD"/><line x1="14" y1="16" x2="14" y2="24" stroke="#1B52DD" strokeWidth="1" strokeDasharray="2,2"/><line x1="20" y1="16" x2="20" y2="24" stroke="#1B52DD" strokeWidth="1" strokeDasharray="2,2"/><line x1="26" y1="16" x2="26" y2="24" stroke="#1B52DD" strokeWidth="1" strokeDasharray="2,2"/></svg>,
}

const MATERIALS_BAUSTELLE = [
  { id: 'steckdose', label: 'Steckdose', icon: 'steckdose', unit: 'Stk' },
  { id: 'rahmen1', label: '1-Fach Rahmen', icon: 'rahmen1', unit: 'Stk' },
  { id: 'rahmen2', label: '2-Fach Rahmen', icon: 'rahmen2', unit: 'Stk' },
  { id: 'rahmen3', label: '3-Fach Rahmen', icon: 'rahmen3', unit: 'Stk' },
  { id: 'rahmen4', label: '4-Fach Rahmen', icon: 'rahmen4', unit: 'Stk' },
  { id: 'rahmen5', label: '5-Fach Rahmen', icon: 'rahmen5', unit: 'Stk' },
  { id: 'wechsel', label: 'Aus/Wechselschalter', icon: 'schalter', unit: 'Stk' },
  { id: 'kontroll', label: 'Kontrollschalter', icon: 'kontroll', unit: 'Stk' },
  { id: 'serien', label: 'Serienschalter', icon: 'serien', unit: 'Stk' },
  { id: 'kreuz', label: 'Kreuzschalter', icon: 'kreuz', unit: 'Stk' },
  { id: 'netzwerk', label: 'Netzwerkdose', icon: 'netzwerk', unit: 'Stk' },
  { id: 'sat', label: 'Sat-Dose', icon: 'sat', unit: 'Stk' },
]

const MATERIALS_WAERMEPUMPE = [
  { id: 'm16', label: 'M16 Rohr', icon: 'rohr', unit: 'm' },
  { id: 'm20', label: 'M20 Rohr', icon: 'rohr', unit: 'm' },
  { id: 'm25', label: 'M25 Rohr', icon: 'rohr', unit: 'm' },
  { id: 'm32', label: 'M32 Rohr', icon: 'rohr', unit: 'm' },
  { id: 'm40', label: 'M40 Rohr', icon: 'rohr', unit: 'm' },
  { id: 'm50', label: 'M50 Rohr', icon: 'rohr', unit: 'm' },
  { id: 'kk2030', label: 'Kabelkanal 20×30', icon: 'kabelkanal', unit: 'm' },
  { id: 'kk4040', label: 'Kabelkanal 40×40', icon: 'kabelkanal', unit: 'm' },
  { id: 'kk4060', label: 'Kabelkanal 40×60', icon: 'kabelkanal', unit: 'm' },
  { id: 'ap1', label: 'AP-Steckdose 1-fach', icon: 'ap1', unit: 'Stk' },
  { id: 'ap2', label: 'AP-Steckdose 2-fach', icon: 'ap2', unit: 'Stk' },
  { id: 'ap3', label: 'AP-Steckdose 3-fach', icon: 'ap3', unit: 'Stk' },
  { id: 'k315', label: 'Kabel 3×1,5 mm²', icon: 'kabel', unit: 'm' },
  { id: 'k515', label: 'Kabel 5×1,5 mm²', icon: 'kabel', unit: 'm' },
  { id: 'k54', label: 'Kabel 5×4 mm²', icon: 'kabel', unit: 'm' },
  { id: 'k54nyy', label: 'Kabel 5×4 NYY mm²', icon: 'kabel_nyy', unit: 'm' },
  { id: 'k2bus', label: '2×0,75 Busleitung mm²', icon: 'kabel_bus', unit: 'm' },
  { id: 'k510', label: 'Kabel 5×10 mm²', icon: 'kabel', unit: 'm' },
  { id: 'verteiler', label: 'AP-Verteiler 4-reihig', icon: 'verteiler', unit: 'Stk' },
  { id: 'vtuer', label: 'Tür für AP-Verteiler', icon: 'verteiler', unit: 'Stk' },
  { id: 'fi', label: 'FI-Schalter 4-pol 40A 30mA Typ B+', icon: 'verteiler', unit: 'Stk' },
  { id: 'phasen', label: 'Phasenschiene', icon: 'verteiler', unit: 'Stk' },
  { id: 'ls1', label: 'LS-Schalter C16 1-polig', icon: 'verteiler', unit: 'Stk' },
  { id: 'ls3', label: 'LS-Schalter C16 3-polig', icon: 'verteiler', unit: 'Stk' },
  { id: 'relais', label: 'Schaltrelais', icon: 'verteiler', unit: 'Stk' },
  { id: 'pauschal', label: 'Verdrahtung Kleinverteiler (pauschal)', icon: 'verteiler', unit: 'Stk' },
].sort((a, b) => REIHENFOLGE_W.indexOf(a.id) - REIHENFOLGE_W.indexOf(b.id)) // gleiche Reihenfolge wie im Angebotserfassungsbogen

function MaterialCounterEditor({ baustelleId, user }) {
  // Material-Counter einer Baustelle — früher eigene "Counter"-Seite, jetzt direkt
  // in die Baustellen-Detailansicht integriert (siehe UI/UX-Rework). Jeder Nutzer
  // führt pro Baustelle+Modus seine eigene Zählung (upsert-Key user_id+baustelle_id+mode);
  // die Summe aller Nutzer bleibt weiterhin über <BaustellenCounterOverview> sichtbar.
  const [collapsed, setCollapsed] = useState(true)
  const [mode, setMode] = useState('baustelle')
  const [counts, setCounts] = useState({})
  const [custom, setCustom] = useState([])
  const [newCustom, setNewCustom] = useState('')
  const [showAddCustom, setShowAddCustom] = useState(false)

  const [cloudStatus, setCloudStatus] = useState('') // 'saved' | 'error' | 'saving'
  const saveTimerRef = useRef(null)

  const materials = mode === 'baustelle' ? MATERIALS_BAUSTELLE : MATERIALS_WAERMEPUMPE
  const storageKey = 'counter_' + mode + '_' + baustelleId

  // Laden: gemeinsamer Eintrag pro Baustelle+Mode (neuester Stand, egal wer gespeichert hat)
  useEffect(() => {
    if (!baustelleId) return
    async function loadCounter() {
      setCloudStatus('')
      // Neuesten Eintrag fuer diese Baustelle laden (egal von welchem User)
      const { data: rows } = await supabase.from('counter_saves')
        .select('counts,custom,updated_at,user_id')
        .eq('baustelle_id', baustelleId)
        .eq('mode', mode)
        .order('updated_at', { ascending: false })
        .limit(1)
      if (rows && rows.length > 0) {
        setCounts(rows[0].counts||{}); setCustom(rows[0].custom||[]); return
      }
      // localStorage Fallback wenn gar nichts in Supabase
      if (typeof window !== 'undefined') {
        try {
          const saved = window.localStorage.getItem(storageKey)
          if (saved) { const d = JSON.parse(saved); setCounts(d.counts||{}); setCustom(d.custom||[]) }
          else { setCounts({}); setCustom([]) }
        } catch(e) { setCounts({}); setCustom([]) }
      }
    }
    loadCounter()
  }, [baustelleId, mode])

  function saveLocal(nc, ncu) {
    if (!baustelleId || typeof window === 'undefined') return
    try { window.localStorage.setItem(storageKey, JSON.stringify({counts:nc,custom:ncu})) } catch(e) {}
  }

  async function saveCloud(nc, ncu) {
    if (!user?.id || !baustelleId) return
    setCloudStatus('saving')
    const { error } = await supabase.from('counter_saves').upsert(
      { user_id: user.id, baustelle_id: baustelleId, mode, counts: nc, custom: ncu, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,baustelle_id,mode' }
    )
    if (error) { setCloudStatus('error') } else { setCloudStatus('saved') }
    setTimeout(() => setCloudStatus(''), 3000)
  }

  function autoSave(nc, ncu) {
    // localStorage sofort
    saveLocal(nc, ncu)
    // Supabase mit 800ms Debounce (wartet auf letzten Klick)
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => saveCloud(nc, ncu), 800)
  }

  function change(id, delta) {
    const nc={...counts,[id]:Math.max(0,(counts[id]||0)+delta)}
    setCounts(nc); autoSave(nc,custom)
  }
  function addCustom() {
    if (!newCustom.trim()) return
    const ncu=[...custom,{id:'c'+Date.now(),label:newCustom.trim()}]
    setCustom(ncu); setNewCustom(''); setShowAddCustom(false); autoSave(counts,ncu)
  }
  function removeCustom(id) {
    const ncu=custom.filter(c=>c.id!==id); const nc={...counts}; delete nc[id]
    setCustom(ncu); setCounts(nc); autoSave(nc,ncu)
  }

  const belegteFelder = Object.values(counts).filter(v=>v>0).length

  return (
    <div style={{marginBottom:'0.75rem'}}>
      <button onClick={()=>setCollapsed(c=>!c)} style={{width:'100%',display:'flex',alignItems:'center',gap:'0.75rem',background:'white',border:'1px solid var(--border2)',borderRadius:'var(--r-md)',padding:'0.75rem 1rem',cursor:'pointer',textAlign:'left',fontFamily:'inherit'}}>
        <div style={{width:34,height:34,borderRadius:'50%',background:'var(--blue-pale)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,color:'var(--blue)'}}><IconCounter/></div>
        <div style={{flex:1}}>
          <div style={{fontSize:'0.88rem',fontWeight:600,color:'var(--dark)'}}>📦 Material zählen</div>
          {belegteFelder>0&&<div style={{fontSize:'0.72rem',color:'var(--text3)',marginTop:1}}>{belegteFelder} Position{belegteFelder>1?'en':''} erfasst</div>}
        </div>
        <span style={{color:'var(--text3)',fontSize:'0.85rem'}}>{collapsed?'▼':'▲'}</span>
      </button>
      {!collapsed&&(
      <div style={{marginTop:'0.625rem'}}>
      <div style={{display:'flex',background:'white',borderRadius:'var(--r-xl)',padding:4,marginBottom:'1rem',boxShadow:'var(--shadow-sm)',border:'1px solid var(--border)'}}>
        <button onClick={()=>{setMode('baustelle');setCounts({});setCustom([])}} style={{flex:1,padding:'0.625rem',borderRadius:'var(--r-lg)',border:'none',cursor:'pointer',fontFamily:'inherit',fontSize:'0.85rem',fontWeight:600,transition:'all 0.2s',background:mode==='baustelle'?'var(--dark)':'transparent',color:mode==='baustelle'?'white':'var(--text2)'}}>🏗️ Baustelle</button>
        <button onClick={()=>{setMode('waermepumpe');setCounts({});setCustom([])}} style={{flex:1,padding:'0.625rem',borderRadius:'var(--r-lg)',border:'none',cursor:'pointer',fontFamily:'inherit',fontSize:'0.85rem',fontWeight:600,transition:'all 0.2s',background:mode==='waermepumpe'?'var(--dark)':'transparent',color:mode==='waermepumpe'?'white':'var(--text2)'}}>🌡️ Wärmepumpe</button>
      </div>
      {(
        <>
          <div className="section-header" style={{marginBottom:'0.75rem'}}>
            <span className="section-title">{mode==='baustelle'?'Elektro-Material':'Wärmepumpen-Material'}</span>
            <div style={{display:'flex',gap:6}}>
              <button className="btn btn-outline btn-sm" onClick={()=>{setCounts({});autoSave({},custom)}} style={{color:'var(--red)',borderColor:'var(--red)'}}>Reset</button>
              <span style={{fontSize:'0.72rem',fontWeight:600,padding:'4px 10px',borderRadius:20,transition:'all 0.3s',
                background:cloudStatus==='saved'?'#c6f6d5':cloudStatus==='error'?'#fed7d7':cloudStatus==='saving'?'#ebf8ff':'#f0f0f0',
                color:cloudStatus==='saved'?'#276749':cloudStatus==='error'?'#9b2c2c':cloudStatus==='saving'?'#2b6cb0':'#999'}}>
                {cloudStatus==='saved'?'☁️ Gespeichert':cloudStatus==='error'?'✗ Sync-Fehler':cloudStatus==='saving'?'⏳ Sync...':'☁️ Auto-Sync'}
              </span>
            </div>
          </div>
          <div className="card" style={{padding:'0.5rem 0.75rem'}}>
            {materials.map(m=>(
              <div key={m.id} style={{display:'flex',alignItems:'center',gap:'0.75rem',padding:'0.625rem 0.25rem',borderBottom:'1px solid var(--border)'}}>
                <div style={{width:38,height:38,borderRadius:'50%',background:'var(--blue-pale)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>{EI[m.icon]}</div>
                <span style={{flex:1,fontSize:'0.85rem',fontWeight:500,color:'var(--dark)',lineHeight:1.3}}>{m.label}</span>
                <div style={{display:'flex',alignItems:'center',flexShrink:0}}>
                  <button onClick={()=>change(m.id,-1)} style={{width:34,height:34,borderRadius:'50%',border:'1.5px solid var(--border2)',background:'white',fontSize:'1.3rem',fontWeight:700,cursor:'pointer',color:'var(--text2)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'inherit'}}>−</button>
                  <div style={{width:48,textAlign:'center'}}>
                    <div style={{fontSize:'1.1rem',fontWeight:700,color:'var(--dark)',fontFamily:"'DM Mono',monospace",lineHeight:1}}>{counts[m.id]||0}</div>
                    <div style={{fontSize:'0.6rem',color:'var(--text3)',marginTop:1}}>{m.unit}</div>
                  </div>
                  <button onClick={()=>change(m.id,1)} style={{width:34,height:34,borderRadius:'50%',border:'none',background:'var(--blue)',fontSize:'1.3rem',fontWeight:700,cursor:'pointer',color:'white',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'inherit'}}>+</button>
                </div>
              </div>
            ))}
          </div>
          <div className="card" style={{marginTop:'0.875rem'}}>
            <div className="card-title">🔧 Benutzerdefiniert</div>
            {custom.map(c=>(
              <div key={c.id} style={{display:'flex',alignItems:'center',gap:'0.75rem',padding:'0.625rem 0',borderBottom:'1px solid var(--border)'}}>
                <div style={{width:38,height:38,borderRadius:'50%',background:'var(--bg)',border:'1.5px solid var(--border2)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.8rem',color:'var(--text3)',flexShrink:0}}>▪</div>
                <span style={{flex:1,fontSize:'0.85rem',fontWeight:500,color:'var(--dark)'}}>{c.label}</span>
                <div style={{display:'flex',alignItems:'center',flexShrink:0}}>
                  <button onClick={()=>change(c.id,-1)} style={{width:34,height:34,borderRadius:'50%',border:'1.5px solid var(--border2)',background:'white',fontSize:'1.3rem',cursor:'pointer',color:'var(--text2)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'inherit'}}>−</button>
                  <span style={{width:48,textAlign:'center',fontSize:'1.1rem',fontWeight:700,color:'var(--dark)',fontFamily:"'DM Mono',monospace"}}>{counts[c.id]||0}</span>
                  <button onClick={()=>change(c.id,1)} style={{width:34,height:34,borderRadius:'50%',border:'none',background:'var(--blue)',fontSize:'1.3rem',cursor:'pointer',color:'white',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'inherit'}}>+</button>
                </div>
                <button onClick={()=>removeCustom(c.id)} style={{background:'none',border:'none',cursor:'pointer',color:'var(--text3)',fontSize:'1rem',padding:4}}>✕</button>
              </div>
            ))}
            {showAddCustom?(
              <div style={{paddingTop:'0.75rem',display:'flex',gap:'0.5rem'}}>
                <input value={newCustom} onChange={e=>setNewCustom(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addCustom()} placeholder="Position benennen..." style={{flex:1,padding:'0.6rem 0.875rem',border:'1.5px solid var(--blue)',borderRadius:'var(--r-sm)',fontSize:'0.85rem',fontFamily:'inherit'}} autoFocus/>
                <button onClick={addCustom} style={{padding:'0.6rem 1rem',background:'var(--blue)',color:'white',border:'none',borderRadius:'var(--r-sm)',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>+ Add</button>
              </div>
            ):(
              <button onClick={()=>setShowAddCustom(true)} className="btn btn-outline" style={{marginTop:'0.75rem',marginBottom:0}}>+ Eigene Position</button>
            )}
          </div>
        </>
      )}
      </div>
      )}
    </div>
  )
}


const TYP_CONFIG = {
  termin:   { label: 'Termin',   farbe: '#1B52DD', emoji: '📅' },
  deadline: { label: 'Deadline', farbe: '#D63E3E', emoji: '🔴' },
  baustelle:{ label: 'Baustelle',farbe: '#d69e2e', emoji: '🏗️' },
  outlook:  { label: 'Outlook',  farbe: '#0078d4', emoji: '📧' },
}

function KalenderMonat({termine,ankerDatum,setAnkerDatum,heute,setShowDetail}) {
  const jahr=ankerDatum.getFullYear(); const monat=ankerDatum.getMonth()
  const ersterTag=new Date(jahr,monat,1); const letzterTag=new Date(jahr,monat+1,0)
  const startDow=ersterTag.getDay()===0?6:ersterTag.getDay()-1
  const tage=[]
  for(let i=0;i<startDow;i++) tage.push(null)
  for(let d=1;d<=letzterTag.getDate();d++) tage.push(new Date(jahr,monat,d))
  const monatNamen=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']
  return (
    <div>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:12}}>
        <button onClick={()=>setAnkerDatum(new Date(ankerDatum.getFullYear(),ankerDatum.getMonth()-1,1))} style={{width:32,height:32,borderRadius:'50%',border:'1.5px solid var(--border2)',background:'white',cursor:'pointer',fontSize:'1rem',display:'flex',alignItems:'center',justifyContent:'center'}}>‹</button>
        <span style={{fontWeight:700,color:'var(--dark)',fontSize:'1rem'}}>{monatNamen[monat]} {jahr}</span>
        <button onClick={()=>setAnkerDatum(new Date(ankerDatum.getFullYear(),ankerDatum.getMonth()+1,1))} style={{width:32,height:32,borderRadius:'50%',border:'1.5px solid var(--border2)',background:'white',cursor:'pointer',fontSize:'1rem',display:'flex',alignItems:'center',justifyContent:'center'}}>›</button>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:2,marginBottom:4}}>
        {['Mo','Di','Mi','Do','Fr','Sa','So'].map(d=><div key={d} style={{textAlign:'center',fontSize:'0.65rem',fontWeight:700,color:'var(--text3)',padding:'4px 0'}}>{d}</div>)}
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:2}}>
        {tage.map((tag,i)=>{
          if(!tag) return <div key={i}/>
          const tagStr=tag.getFullYear()+'-'+String(tag.getMonth()+1).padStart(2,'0')+'-'+String(tag.getDate()).padStart(2,'0')
          const tagTermine=termine.filter(t=>t.datum===tagStr)
          const istHeute=tagStr===(heute.getFullYear()+'-'+String(heute.getMonth()+1).padStart(2,'0')+'-'+String(heute.getDate()).padStart(2,'0'))
          const istWE=tag.getDay()===0||tag.getDay()===6
          return (
            <div key={i} onClick={()=>{if(tagTermine.length>0)setShowDetail(tagTermine)}} style={{minHeight:56,padding:'2px 2px',borderRadius:6,background:istHeute?'var(--blue)':istWE?'#f7f7f7':'white',border:istHeute?'none':'1px solid #eee',cursor:tagTermine.length>0?'pointer':'default',overflow:'hidden'}}>
              <div style={{fontSize:'0.72rem',fontWeight:istHeute?700:400,color:istHeute?'white':istWE?'#aaa':'var(--dark)',textAlign:'center'}}>{tag.getDate()}</div>
              <div style={{display:'flex',flexDirection:'column',gap:1,marginTop:2}}>
                {tagTermine.slice(0,2).map(t=>(
                  <div key={t.id} style={{fontSize:'0.5rem',background:t.farbe||(TYP_CONFIG[t.typ]?.farbe||'var(--blue)'),color:'white',borderRadius:2,padding:'1px 3px',overflow:'hidden',whiteSpace:'nowrap',textOverflow:'ellipsis',fontWeight:600,lineHeight:1.4,maxWidth:'100%',display:'block'}}>
                    {t.titel.length>12?t.titel.slice(0,12)+'…':t.titel}
                  </div>
                ))}
                {tagTermine.length>2&&<div style={{fontSize:'0.55rem',color:'var(--text3)',textAlign:'center'}}>+{tagTermine.length-2}</div>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function KalenderWoche({termine,ankerDatum,setAnkerDatum,heute,setShowDetail}) {
  const wochenStart=getWeekStart(new Date(ankerDatum))
  const tage=[]
  for(let i=0;i<5;i++){const d=new Date(wochenStart);d.setDate(d.getDate()+i);tage.push(d)}
  const tagNamen=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag']
  const wochenEnd=new Date(wochenStart);wochenEnd.setDate(wochenStart.getDate()+4)
  const heuteStr=heute.getFullYear()+'-'+String(heute.getMonth()+1).padStart(2,'0')+'-'+String(heute.getDate()).padStart(2,'0')
  const wsSt=wochenStart.getFullYear()+'-'+String(wochenStart.getMonth()+1).padStart(2,'0')+'-'+String(wochenStart.getDate()).padStart(2,'0')
  const weEnd=wochenEnd.getFullYear()+'-'+String(wochenEnd.getMonth()+1).padStart(2,'0')+'-'+String(wochenEnd.getDate()).padStart(2,'0')
  return (
    <div>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:12}}>
        <button onClick={()=>{const d=new Date(ankerDatum);d.setDate(d.getDate()-7);setAnkerDatum(d)}} style={{width:30,height:30,borderRadius:'50%',border:'1.5px solid var(--border2)',background:'white',cursor:'pointer',fontSize:'1rem',display:'flex',alignItems:'center',justifyContent:'center'}}>&#8249;</button>
        <span style={{fontWeight:700,color:'var(--dark)',fontSize:'0.85rem'}}>{formatDate(wsSt)} – {formatDate(weEnd)}</span>
        <button onClick={()=>{const d=new Date(ankerDatum);d.setDate(d.getDate()+7);setAnkerDatum(d)}} style={{width:30,height:30,borderRadius:'50%',border:'1.5px solid var(--border2)',background:'white',cursor:'pointer',fontSize:'1rem',display:'flex',alignItems:'center',justifyContent:'center'}}>&#8250;</button>
      </div>
      <div style={{display:'flex',flexDirection:'column',gap:8}}>
        {tage.map((tag,i)=>{
          const tagStr=tag.getFullYear()+'-'+String(tag.getMonth()+1).padStart(2,'0')+'-'+String(tag.getDate()).padStart(2,'0')
          const istHeute=tagStr===heuteStr
          const tagTermine=termine.filter(t=>t.datum===tagStr||(t.bis_datum&&t.bis_datum!==t.datum&&tagStr>=t.datum&&tagStr<=t.bis_datum))
          return (
            <div key={i} style={{borderRadius:10,overflow:'hidden',border:'1px solid '+(istHeute?'#bee3f8':'#eee')}}>
              <div style={{display:'flex',alignItems:'center',gap:8,padding:'8px 12px',background:istHeute?'var(--blue)':'var(--bg)',borderBottom:'1px solid '+(istHeute?'rgba(255,255,255,0.15)':'#eee')}}>
                <div style={{width:28,height:28,borderRadius:'50%',background:istHeute?'white':'var(--border2)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  <span style={{fontSize:'0.75rem',fontWeight:700,color:istHeute?'var(--blue)':'var(--text3)'}}>{tag.getDate()}</span>
                </div>
                <span style={{fontWeight:700,fontSize:'0.85rem',color:istHeute?'white':'var(--dark)'}}>{tagNamen[i]}</span>
                {tagTermine.length>0&&<span style={{marginLeft:'auto',fontSize:'0.7rem',color:istHeute?'rgba(255,255,255,0.7)':'var(--text3)',fontWeight:600}}>{tagTermine.length} Termin{tagTermine.length>1?'e':''}</span>}
              </div>
              {tagTermine.length===0?(
                <div style={{padding:'10px 12px',color:'#ccc',fontSize:'0.8rem',fontStyle:'italic'}}>Kein Termin</div>
              ):(
                <div style={{display:'flex',flexDirection:'column',gap:0}}>
                  {tagTermine.map((t,ti)=>{
                    const farbe=t.farbe||(TYP_CONFIG[t.typ]?.farbe||'var(--blue)')
                    const uhrzeit=t.uhrzeit?t.uhrzeit.slice(0,5):''
                    return (
                      <div key={t.id} onClick={()=>setShowDetail([t])} style={{display:'flex',alignItems:'center',gap:10,padding:'9px 12px',borderBottom:ti<tagTermine.length-1?'1px solid #f5f5f5':'none',cursor:'pointer',background:'white'}}>
                        <div style={{width:4,alignSelf:'stretch',borderRadius:2,background:farbe,flexShrink:0}}/>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontWeight:600,fontSize:'0.85rem',color:'var(--dark)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{t.titel}</div>
                          {uhrzeit&&<div style={{fontSize:'0.72rem',color:'var(--text3)',marginTop:1}}>{uhrzeit} Uhr</div>}
                        </div>
                        <div style={{width:10,height:10,borderRadius:'50%',background:farbe,flexShrink:0}}/>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}



function KalenderListe({termine,heute,baustellen,allUsers,user,setShowDetail}) {
  const heuteStr=heute.getFullYear()+'-'+String(heute.getMonth()+1).padStart(2,'0')+'-'+String(heute.getDate()).padStart(2,'0')
  const kommend=termine.filter(t=>t.datum>=heuteStr).slice(0,50)
  const vergangen=termine.filter(t=>t.datum<heuteStr).sort((a,b)=>b.datum.localeCompare(a.datum)).slice(0,20)
  const TerminItem=({t})=>{
    const bs=baustellen.find(b=>b.id===t.baustelle_id)
    const zugewiesen=allUsers.filter(u=>t.zugewiesen_an?.includes(u.id))
    const cfg=TYP_CONFIG[t.typ]||TYP_CONFIG.termin
    const istMeiner=t.zugewiesen_an?.includes(user.id)||t.erstellt_von===user.id
    return (
      <div onClick={()=>setShowDetail([t])} style={{display:'flex',gap:12,padding:'10px 0',borderBottom:'1px solid var(--border)',cursor:'pointer',opacity:t.datum<heuteStr?0.6:1}}>
        <div style={{width:40,flexShrink:0,textAlign:'center'}}>
          <div style={{fontSize:'1.3rem'}}>{cfg.emoji}</div>
          <div style={{fontSize:'0.55rem',background:cfg.farbe,color:'white',borderRadius:4,padding:'1px 3px',fontWeight:700,marginTop:2}}>{cfg.label}</div>
        </div>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontWeight:700,fontSize:'0.9rem',color:'var(--dark)',display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
            {t.titel}
            {istMeiner&&<span style={{fontSize:'0.6rem',background:'var(--blue-pale)',color:'var(--blue)',padding:'1px 6px',borderRadius:10,fontWeight:600}}>Mein Termin</span>}
          </div>
          <div style={{fontSize:'0.75rem',color:'var(--text3)',marginTop:2}}>
            📅 {formatDate(t.datum)}{t.uhrzeit&&` · ${t.uhrzeit.slice(0,5)} Uhr`}
            {t.bis_datum&&t.bis_datum!==t.datum&&` – ${formatDate(t.bis_datum)}`}
          </div>
          {bs&&<div style={{fontSize:'0.72rem',color:'var(--blue)',marginTop:2}}>🏗️ {bs.name}</div>}
          {zugewiesen.length>0&&<div style={{fontSize:'0.7rem',color:'var(--text3)',marginTop:2}}>👷 {zugewiesen.map(u=>u.name).join(', ')}</div>}
          {t.beschreibung&&<div style={{fontSize:'0.72rem',color:'#666',marginTop:2,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{t.beschreibung}</div>}
        </div>
      </div>
    )
  }
  return (
    <div>
      {kommend.length===0&&vergangen.length===0&&<p className="text-muted text-sm">Noch keine Termine.</p>}
      {kommend.length>0&&(
        <div style={{marginBottom:12}}>
          <div className="card-title">📅 Kommende Termine ({kommend.length})</div>
          {kommend.map(t=><TerminItem key={t.id} t={t}/>)}
        </div>
      )}
      {vergangen.length>0&&(
        <div>
          <div className="card-title" style={{color:'var(--text3)'}}>✓ Vergangene Termine</div>
          {vergangen.map(t=><TerminItem key={t.id} t={t}/>)}
        </div>
      )}
    </div>
  )
}

function KalenderDetailModal({showDetail,setShowDetail,baustellen,allUsers,kannBearbeiten,handleDelete}) {
  if(!showDetail) return null
  const liste=Array.isArray(showDetail)?showDetail:[showDetail]
  const savedFarben = typeof window!=='undefined' ? JSON.parse(window.localStorage.getItem('ms_kategorien_farben')||'{}') : {}
  return (
    <div className="modal-overlay open"><div className="modal-sheet">
      <div className="modal-handle"/>
      <div className="modal-title">📅 {liste.length>1?`${liste.length} Termine`:'Termin'}</div>
      {liste.map(t=>{
        const cfg=TYP_CONFIG[t.typ]||TYP_CONFIG.termin
        const bs=baustellen.find(b=>b.id===t.baustelle_id)
        const ersteller=allUsers.find(u=>u.id===t.erstellt_von)
        const zugewiesen=allUsers.filter(u=>t.zugewiesen_an?.includes(u.id))
        return (
          <div key={t.id} style={{background:'var(--bg)',borderRadius:12,padding:'1rem',marginBottom:12,border:`2px solid ${cfg.farbe}22`}}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}>
              <span style={{fontSize:'1.5rem'}}>{cfg.emoji}</span>
              <div>
                <div style={{fontWeight:700,fontSize:'1rem',color:'var(--dark)'}}>{t.titel}</div>
                <span style={{fontSize:'0.68rem',background:cfg.farbe,color:'white',padding:'1px 8px',borderRadius:10,fontWeight:600}}>{cfg.label}</span>
              </div>
            </div>
            <div style={{fontSize:'0.82rem',color:'var(--text3)',lineHeight:1.9}}>
              <div>📅 {formatDate(t.datum)}{t.uhrzeit&&` · ${t.uhrzeit.slice(0,5)} Uhr`}{t.bis_datum&&t.bis_datum!==t.datum&&` bis ${formatDate(t.bis_datum)}`}{t.bis_uhrzeit&&` ${t.bis_uhrzeit.slice(0,5)} Uhr`}</div>
              {bs&&<div>🏗️ Baustelle: <strong>{bs.name}</strong></div>}
              {zugewiesen.length>0&&<div>👷 Zugewiesen: <strong>{zugewiesen.map(u=>u.name).join(', ')}</strong></div>}
              {ersteller&&<div>✍️ Erstellt von: {ersteller.name}</div>}
              {t.beschreibung&&<div style={{marginTop:4,color:'var(--text)',background:'white',borderRadius:8,padding:'6px 10px',fontSize:'0.82rem'}}>📝 {t.beschreibung}</div>}
            </div>
            {kannBearbeiten&&<button onClick={()=>handleDelete(t.id)} style={{marginTop:8,width:'100%',padding:'6px',background:'var(--red-pale)',color:'var(--red)',border:'1px solid rgba(214,62,62,0.2)',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontWeight:600,fontSize:'0.78rem'}}>🗑️ Termin löschen</button>}
          </div>
        )
      })}
      <button className="btn btn-secondary" onClick={()=>setShowDetail(null)}>Schließen</button>
    </div></div>
  )
}

function KalenderNeuModal({form,setForm,saving,handleSave,handleClose,baustellen,allUsers,toggleZuweisung}) {
  return (
    <div className="modal-overlay open"><div className="modal-sheet" style={{maxHeight:'90vh',overflowY:'auto'}}>
      <div className="modal-handle"/>
      <div className="modal-title">📅 Neuer Termin</div>
      {getMsToken()&&(
        <div style={{background:'#ebf8ff',border:'1px solid #bee3f8',borderRadius:8,padding:'8px 12px',marginBottom:12,fontSize:'0.78rem',color:'#2b6cb0'}}>
          📧 Outlook verbunden — Termin wird in Outlook + App gespeichert
        </div>
      )}
      <div className="form-group">
        <label>Typ</label>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:6,marginBottom:4}}>
          {Object.entries(TYP_CONFIG).map(([key,cfg])=>(
            <button key={key} onClick={()=>setForm(f=>({...f,typ:key,farbe:cfg.farbe}))} style={{padding:'8px 4px',borderRadius:8,border:`2px solid ${form.typ===key?cfg.farbe:'var(--border2)'}`,background:form.typ===key?cfg.farbe+'22':'white',cursor:'pointer',fontFamily:'inherit',fontSize:'0.78rem',fontWeight:600,color:form.typ===key?cfg.farbe:'var(--text2)',textAlign:'center'}}>
              {cfg.emoji}<br/>{cfg.label}
            </button>
          ))}
        </div>
      </div>
      <div className="form-group"><label>Titel *</label><input value={form.titel} onChange={e=>setForm(f=>({...f,titel:e.target.value}))} placeholder="z.B. Abnahme Heusenstamm"/></div>
      <div className="form-group"><label>Beschreibung</label><textarea value={form.beschreibung} onChange={e=>setForm(f=>({...f,beschreibung:e.target.value}))} placeholder="Details..."/></div>
      <div className="form-row">
        <div className="form-group"><label>Datum *</label><input type="date" value={form.datum} onChange={e=>setForm(f=>({...f,datum:e.target.value}))}/></div>
        <div className="form-group"><label>Uhrzeit</label><input type="time" value={form.uhrzeit} onChange={e=>setForm(f=>({...f,uhrzeit:e.target.value}))}/></div>
      </div>
      <div className="form-row">
        <div className="form-group"><label>Bis Datum</label><input type="date" value={form.bis_datum} onChange={e=>setForm(f=>({...f,bis_datum:e.target.value}))}/></div>
        <div className="form-group"><label>Bis Uhrzeit</label><input type="time" value={form.bis_uhrzeit} onChange={e=>setForm(f=>({...f,bis_uhrzeit:e.target.value}))}/></div>
      </div>
      <div className="form-group">
        <label>Baustelle (optional)</label>
        <select value={form.baustelle_id} onChange={e=>setForm(f=>({...f,baustelle_id:e.target.value}))}>
          <option value="">— Keine —</option>
          {baustellen.filter(b=>b.status==='aktiv'&&b.name!=='Büro').map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label>Mitarbeiter zuweisen</label>
        <div style={{display:'flex',flexDirection:'column',gap:6,marginTop:4}}>
          {allUsers.filter(u=>u.role!=='admin'&&u.role!=='extern'&&u.role!=='lager').map(u=>(
            <label key={u.id} style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',padding:'6px 10px',borderRadius:8,background:form.zugewiesen_an.includes(u.id)?'var(--blue-pale)':'var(--bg)',border:`1px solid ${form.zugewiesen_an.includes(u.id)?'var(--blue)':'var(--border2)'}`}}>
              <input type="checkbox" checked={form.zugewiesen_an.includes(u.id)} onChange={()=>toggleZuweisung(u.id)} style={{accentColor:'var(--blue)'}}/>
              <div className="employee-avatar" style={{width:24,height:24,fontSize:'0.6rem'}}>{initials(u.name)}</div>
              <span style={{fontSize:'0.85rem',fontWeight:500}}>{u.name}</span>
              <span style={{fontSize:'0.7rem',color:'var(--text3)',marginLeft:'auto'}}>{u.role==='buero'?'Büro':'Monteur'}</span>
            </label>
          ))}
        </div>
      </div>
      <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving?'Wird gespeichert...':'✓ Termin speichern'}</button>
      <button className="btn btn-secondary" onClick={handleClose}>Abbrechen</button>
    </div></div>
  )
}


// ─── MICROSOFT GRAPH / OUTLOOK KALENDER ──────────────────────────────────────
const MS_CLIENT_ID = '1e97973c-d452-4f3d-8aa7-681576a4648e'
const MS_TENANT_ID = '5054d4b9-5bb6-45af-bd57-73162a682c83'
const MS_SCOPES = 'User.Read Calendars.ReadWrite'
const MS_REDIRECT = typeof window !== 'undefined' ? window.location.origin : 'https://elektropees.vercel.app'

function getMsToken() {
  if(typeof window==='undefined') return null
  const exp = localStorage.getItem('ms_token_exp')
  if(exp && Date.now() > parseInt(exp)) { clearMsToken(); return null }
  return localStorage.getItem('ms_access_token')
}
function clearMsToken() {
  if(typeof window==='undefined') return
  localStorage.removeItem('ms_access_token')
  localStorage.removeItem('ms_token_exp')
  localStorage.removeItem('ms_user_name')
}
function saveMsToken(token, expiresIn) {
  if(typeof window==='undefined') return
  localStorage.setItem('ms_access_token', token)
  localStorage.setItem('ms_token_exp', String(Date.now() + expiresIn * 1000 - 60000))
}

function msLogin() {
  // Redirect-basiert: Supabase-Session bleibt erhalten da Supabase sie in localStorage speichert
  const params = new URLSearchParams({
    client_id: MS_CLIENT_ID,
    response_type: 'token',
    redirect_uri: MS_REDIRECT,
    scope: MS_SCOPES,
    response_mode: 'fragment',
    state: 'outlook_sync',
    nonce: Math.random().toString(36)
  })
  // Merken dass wir zum Kalender-Tab wollen nach dem Login
  if(typeof window !== 'undefined') {
    window.localStorage.setItem('ms_redirect_to', 'kalender')
  }
  window.location.href = `https://login.microsoftonline.com/${MS_TENANT_ID}/oauth2/v2.0/authorize?${params}`
}

function parseMsTokenFromUrl() {
  if(typeof window==='undefined') return false
  const hash = window.location.hash.substring(1)
  if(!hash) return false
  const params = new URLSearchParams(hash)
  const token = params.get('access_token')
  const expiresIn = params.get('expires_in')
  const state = params.get('state')
  if(token && state === 'outlook_sync') {
    saveMsToken(token, parseInt(expiresIn)||3600)
    window.history.replaceState({}, document.title, window.location.pathname)
    return true
  }
  return false
}

async function msGraphGet(url) {
  const token = getMsToken()
  if(!token) return null
  const res = await fetch(`https://graph.microsoft.com/v1.0${url}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  })
  if(!res.ok) { if(res.status===401) clearMsToken(); return null }
  return res.json()
}

async function msGraphPost(url, body) {
  const token = getMsToken()
  if(!token) return null
  const res = await fetch(`https://graph.microsoft.com/v1.0${url}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if(!res.ok) { if(res.status===401) clearMsToken(); return null }
  return res.json()
}

async function msGraphDelete(url) {
  const token = getMsToken()
  if(!token) return false
  const res = await fetch(`https://graph.microsoft.com/v1.0${url}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  })
  return res.ok
}


function parseDatumLokal(dateTimeStr) {
  if(!dateTimeStr) return ''
  // Format: "2026-08-05T07:30:00+02:00" oder "2026-08-05T05:30:00Z" oder "2026-08-05"
  if(dateTimeStr.length === 10) return dateTimeStr // schon YYYY-MM-DD
  // Timezone-Offset parsen
  const hasOffset = dateTimeStr.includes('+') || (dateTimeStr.includes('-') && dateTimeStr.lastIndexOf('-') > 7)
  const isUTC = dateTimeStr.endsWith('Z')
  if(hasOffset || isUTC) {
    // Mit Timezone: direkt als Date parsen, dann lokales Datum extrahieren
    const d = new Date(dateTimeStr)
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')
  }
  // Ohne Timezone-Info: ersten 10 Zeichen nehmen
  return dateTimeStr.slice(0,10)
}

function parseUhrzeitLokal(dateTimeStr) {
  if(!dateTimeStr) return ''
  if(dateTimeStr.length === 10) return ''
  const hasOffset = dateTimeStr.includes('+') || dateTimeStr.endsWith('Z')
  if(hasOffset) {
    const d = new Date(dateTimeStr)
    return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')
  }
  return dateTimeStr.slice(11,16)
}

async function ladeOutlookTermine(von, bis) {
  const token = getMsToken()
  if(!token) return []
  const params = new URLSearchParams({
    startDateTime: von + 'T00:00:00',
    endDateTime: bis + 'T23:59:59',
    $select: 'id,subject,start,end,bodyPreview,categories,isAllDay',
    $top: '200',
    $orderby: 'start/dateTime'
  })
  const res = await fetch(`https://graph.microsoft.com/v1.0/me/calendarView?${params}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Prefer': 'outlook.timezone="Europe/Berlin"'
    }
  })
  if(!res.ok) return []
  const data = await res.json()

  return data?.value || []
}

async function erstelleOutlookTermin(termin, zugewieseneNamen) {
  // Termin in Outlook anlegen mit Kategorien für Mitarbeiter-Zuweisung
  const body = {
    subject: termin.titel,
    body: { contentType: 'text', content: termin.beschreibung || '' },
    start: {
      dateTime: `${termin.datum}T${termin.uhrzeit||'08:00'}:00`,
      timeZone: 'Europe/Berlin'
    },
    end: {
      dateTime: `${termin.bis_datum||termin.datum}T${termin.bis_uhrzeit||termin.uhrzeit||'09:00'}:00`,
      timeZone: 'Europe/Berlin'
    },
    categories: zugewieseneNamen, // Mitarbeiternamen als Outlook-Kategorien
    showAs: 'busy'
  }
  return msGraphPost('/me/events', body)
}

function KalenderPage({user,baustellen,allUsers,isAdmin,isBuero}) {
  const [termine,setTermine]=useState([])
  const [outlookTermine,setOutlookTermine]=useState([])
  const [msVerbunden,setMsVerbunden]=useState(false)
  const [msSyncing,setMsSyncing]=useState(false)
  const [ansicht,setAnsicht]=useState('monat')
  const [heute]=useState(()=>{
    // Lokales Datum ohne Timezone-Shift
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  })
  const [ankerDatum,setAnkerDatum]=useState(()=>{
    const now = new Date()
    const local = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    return getWeekStart(local)
  })
  const [showNeu,setShowNeu]=useState(false)
  const [showDetail,setShowDetail]=useState(null)
  const [form,setForm]=useState({titel:'',beschreibung:'',datum:today(),uhrzeit:'',bis_datum:'',bis_uhrzeit:'',typ:'termin',baustelle_id:'',zugewiesen_an:[],farbe:'#1B52DD'})
  const [saving,setSaving]=useState(false)
  const kannBearbeiten=isAdmin||isBuero

  useEffect(()=>{
    const token = getMsToken()
    setMsVerbunden(!!token)
    loadTermine()
    // Nach Outlook-Login: automatisch syncen
    if(token) {
      syncOutlook()
    }
  },[])

  async function loadTermine() {
    const {data}=await supabase.from('termine').select('*').order('datum',{ascending:true}).limit(500)
    setTermine(data||[])
  }

  async function syncOutlook() {
    if(!getMsToken()) {
      msLogin()
      return
    }
    setMsSyncing(true)
    // Kategorien + Farben laden
    const katData = await msGraphGet('/me/outlook/masterCategories')
    const kategorienFarben = {}
    if(katData?.value) {
      katData.value.forEach(k => {
        // Outlook Farbnamen → HEX
        const farbMap = {
          'preset0':'#e74856','preset1':'#ff8c00','preset2':'#ffb900','preset3':'#fff100',
          'preset4':'#00b294','preset5':'#008272','preset6':'#00b7c3','preset7':'#0099bc',
          'preset8':'#0078d4','preset9':'#4b0082','preset10':'#881798','preset11':'#c239b3',
          'preset12':'#e3008c','preset13':'#ea005e','preset14':'#da3b01','preset15':'#ef6950',
          'preset16':'#d13438','preset17':'#ff4343','preset18':'#69797e','preset19':'#767676',
          'preset20':'#a0aeb2','preset21':'#69797e','preset22':'#4c4a48','preset23':'#767676',
          'none':'#888888'
        }
        kategorienFarben[k.displayName] = farbMap[k.color] || '#1B52DD'
      })
    }
    if(typeof window!=='undefined') {
      window.localStorage.setItem('ms_kategorien_farben', JSON.stringify(kategorienFarben))
    }
    // Aktuellen Monat + nächste 3 Monate laden
    const von = new Date(); von.setDate(1)
    const bis = new Date(); bis.setMonth(bis.getMonth()+3)
    const events = await ladeOutlookTermine(
      von.toISOString().split('T')[0],
      bis.toISOString().split('T')[0]
    )
    // Outlook-Events in App-Format umwandeln
    const savedFarben = typeof window!=='undefined' ? JSON.parse(window.localStorage.getItem('ms_kategorien_farben')||'{}') : {}
    // Kategorien → User-IDs mappen
    const kategorieZuUserId = {}
    allUsers.forEach(u => {
      const nameClean = u.name.trim().toLowerCase()
      kategorieZuUserId[nameClean] = u.id
      kategorieZuUserId[nameClean.split(' ')[0]] = u.id
    })
    const mapped = events.map(e => {
      const erstKat = e.categories?.[0]
      const farbe = erstKat ? (savedFarben[erstKat] || '#0078d4') : '#0078d4'
      // Zugewiesene User-IDs aus Kategorien ermitteln (case-insensitiv)
      const zugewiesen_an = (e.categories||[])
        .map(k => kategorieZuUserId[k.trim().toLowerCase()] || kategorieZuUserId[k.trim().toLowerCase().split(' ')[0]])
        .filter(Boolean)

      return {
        id: 'outlook_'+e.id,
        titel: e.subject,
        beschreibung: e.bodyPreview||'',
        datum: parseDatumLokal(e.start.dateTime || e.start.date),
        bis_datum: parseDatumLokal(e.end.dateTime || e.end.date),
        uhrzeit: parseUhrzeitLokal(e.start.dateTime || ''),
        bis_uhrzeit: parseUhrzeitLokal(e.end.dateTime || ''),
        typ: 'outlook',
        farbe,
        zugewiesen_an,
        erstellt_von: user.id,
        _outlookId: e.id,
        _kategorien: e.categories||[]
      }
    })
    setOutlookTermine(mapped)

    // ── Automatisch in Supabase importieren ──────────────────────────────────
    // Bestehende Outlook-Termine aus Supabase holen (die wir schon importiert haben)
    const {data: vorhandene} = await supabase
      .from('termine')
      .select('id, outlook_id')
      .not('outlook_id', 'is', null)

    const vorhandeneIds = new Set((vorhandene||[]).map(t => t.outlook_id))

    for(const e of mapped) {
      const outlookId = e._outlookId
      if(!outlookId || !e.datum || !e.titel) continue  // Termine ohne Titel überspringen

      const supabaseData = {
        titel: e.titel || '(Kein Betreff)',
        beschreibung: e.beschreibung||'',
        datum: e.datum,
        bis_datum: e.bis_datum||e.datum,
        uhrzeit: e.uhrzeit||'',
        bis_uhrzeit: e.bis_uhrzeit||'',
        typ: 'outlook',
        farbe: e.farbe,
        zugewiesen_an: e.zugewiesen_an,
        erstellt_von: user.id,
        outlook_id: outlookId
      }

      // Erst löschen falls vorhanden, dann neu einfügen
      if(vorhandeneIds.has(outlookId)) {
        const {error: updErr} = await supabase.from('termine').update({
          titel: supabaseData.titel,
          beschreibung: supabaseData.beschreibung,
          datum: supabaseData.datum,
          bis_datum: supabaseData.bis_datum,
          uhrzeit: supabaseData.uhrzeit,
          bis_uhrzeit: supabaseData.bis_uhrzeit,
          farbe: supabaseData.farbe,
          zugewiesen_an: supabaseData.zugewiesen_an,
        }).eq('outlook_id', outlookId)
        if(updErr) console.error('Update Fehler:', updErr.message)
      } else {
        const {error: insErr} = await supabase.from('termine').insert([supabaseData])
        if(insErr) console.error('Insert Fehler:', insErr.message, 'Data:', JSON.stringify(supabaseData).slice(0,300))
      }
    }

    // Gelöschte Outlook-Termine aus Supabase entfernen
    const aktuelleOutlookIds = new Set(mapped.map(e => e._outlookId).filter(Boolean))
    for(const v of (vorhandene||[])) {
      if(v.outlook_id && !aktuelleOutlookIds.has(v.outlook_id)) {
        await supabase.from('termine').delete().eq('id', v.id)
      }
    }

    // App-Termine neu laden (enthält jetzt auch die importierten Outlook-Termine)
    await loadTermine()
    setMsVerbunden(true)
    setMsSyncing(false)
  }

  // Alle Termine kombiniert (App + Outlook), gefiltert nach Rolle
  // Outlook-Termine nur für Admin/Büro als Ergänzung (Mitarbeiter sehen nur Supabase-Termine)
  const outlookNurFuerAdmin = (isAdmin||isBuero) ? outlookTermine.filter(ot=>!termine.some(t=>t.outlook_id===ot._outlookId)) : []
  const alleTermineRaw = [...termine, ...outlookNurFuerAdmin].sort((a,b)=>a.datum.localeCompare(b.datum))
const alleTermine = (isAdmin||isBuero) ? alleTermineRaw : alleTermineRaw.filter(t=>{
    // Mitarbeiter/Azubis sehen nur Termine, die ihnen explizit zugewiesen sind
    return t.zugewiesen_an && t.zugewiesen_an.includes(user.id)
  })

  async function handleSave() {
    if(!form.titel.trim()){alert('Bitte Titel eingeben!');return}
    if(!form.datum){alert('Bitte Datum angeben!');return}
    setSaving(true)
    // In Supabase speichern
    await supabase.from('termine').insert([{...form,erstellt_von:user.id,zugewiesen_an:form.zugewiesen_an}])
    // Auch in Outlook anlegen wenn verbunden
    if(getMsToken()) {
      const zugewieseneNamen = allUsers.filter(u=>form.zugewiesen_an.includes(u.id)).map(u=>u.name)
      await erstelleOutlookTermin(form, zugewieseneNamen)
    }
    await loadTermine()
    if(getMsToken()) await syncOutlook()
    setShowNeu(false)
    setForm({titel:'',beschreibung:'',datum:today(),uhrzeit:'',bis_datum:'',bis_uhrzeit:'',typ:'termin',baustelle_id:'',zugewiesen_an:[],farbe:'#1B52DD'})
    setSaving(false)
  }
  async function handleDelete(id) {
    if(id.startsWith('outlook_')) {
      // Outlook-Event löschen
      const outlookId = outlookTermine.find(t=>t.id===id)?._outlookId
      if(outlookId) await msGraphDelete(`/me/events/${outlookId}`)
      setOutlookTermine(o=>o.filter(t=>t.id!==id))
    } else {
      await supabase.from('termine').delete().eq('id',id)
      await loadTermine()
    }
    setShowDetail(null)
  }
  function toggleZuweisung(uid) {
    setForm(f=>({...f,zugewiesen_an:f.zugewiesen_an.includes(uid)?f.zugewiesen_an.filter(x=>x!==uid):[...f.zugewiesen_an,uid]}))
  }
  const baldFaellig=alleTermine.filter(t=>{
    const d=new Date(t.datum); const diff=(d-heute)/(1000*60*60*24)
    return diff>=0&&diff<=7&&(t.zugewiesen_an?.includes(user.id)||t.erstellt_von===user.id)
  }).length

  return (
    <div className="page-content">
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
        <span className="section-title">Kalender</span>
        <div style={{display:'flex',gap:6,alignItems:'center'}}>
          {kannBearbeiten&&<button className="btn btn-outline btn-sm" onClick={()=>setShowNeu(true)}>+ Termin</button>}
          {(isAdmin||isBuero)&&<button onClick={syncOutlook} disabled={msSyncing} style={{padding:'5px 10px',borderRadius:'var(--r-sm)',border:`1.5px solid ${msVerbunden?'#0078d4':'var(--border2)'}`,background:msVerbunden?'#0078d4':'white',color:msVerbunden?'white':'#666',fontSize:'0.72rem',fontWeight:600,cursor:'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',gap:4}}>
            📧 {msSyncing?'Sync...':msVerbunden?'Outlook ✓':'Outlook'}
          </button>}
          {(isAdmin||isBuero)&&msVerbunden&&<button onClick={()=>{clearMsToken();setMsVerbunden(false);setOutlookTermine([])}} style={{padding:'4px 8px',borderRadius:'var(--r-sm)',border:'1px solid var(--border2)',background:'white',color:'var(--text3)',fontSize:'0.7rem',cursor:'pointer',fontFamily:'inherit'}}>✕</button>}
        </div>
      </div>
      {baldFaellig>0&&(
        <div style={{background:'#fef3c7',border:'1px solid #f6e05e',borderRadius:10,padding:'8px 14px',marginBottom:12,fontSize:'0.82rem',color:'#92400e'}}>
          📅 {baldFaellig} Termin{baldFaellig>1?'e':''} in den nächsten 7 Tagen
        </div>
      )}
      {(()=>{
        const sf=typeof window!=='undefined'?JSON.parse(window.localStorage.getItem('ms_kategorien_farben')||'{}'):{}
        const le=Object.entries(sf).filter(([n])=>!n.includes('Kategorie'))
        if(!le.length) return null
        return (
          <div style={{display:'flex',flexWrap:'wrap',gap:8,marginBottom:10,padding:'8px 12px',background:'white',borderRadius:'var(--r-lg)',border:'1px solid var(--border)'}}>
            {le.map(([name,farbe])=>(
              <span key={name} style={{display:'flex',alignItems:'center',gap:5,fontSize:'0.72rem',fontWeight:600,color:'var(--dark)'}}>
                <span style={{width:10,height:10,borderRadius:'50%',background:farbe,flexShrink:0}}/>
                {name.split(' ')[0]}
              </span>
            ))}
          </div>
        )
      })()}
      <div style={{display:'flex',background:'white',borderRadius:'var(--r-xl)',padding:3,marginBottom:12,boxShadow:'var(--shadow-sm)',border:'1px solid var(--border)'}}>
        {[['monat','📆 Monat'],['woche','📅 Woche'],['liste','📋 Liste']].map(([key,label])=>(
          <button key={key} onClick={()=>setAnsicht(key)} style={{flex:1,padding:'0.5rem 4px',borderRadius:'var(--r-lg)',border:'none',cursor:'pointer',fontFamily:'inherit',fontSize:'0.75rem',fontWeight:600,background:ansicht===key?'var(--dark)':'transparent',color:ansicht===key?'white':'var(--text2)',transition:'all 0.2s'}}>{label}</button>
        ))}
      </div>
     <div className="card">
        {ansicht==='monat'&&<KalenderMonat termine={alleTermine} ankerDatum={ankerDatum} setAnkerDatum={setAnkerDatum} heute={heute} setShowDetail={setShowDetail}/>}
        {ansicht==='woche'&&<KalenderWoche termine={alleTermine} ankerDatum={ankerDatum} setAnkerDatum={setAnkerDatum} heute={heute} setShowDetail={setShowDetail}/>}
        {ansicht==='liste'&&<KalenderListe termine={alleTermine} heute={heute} baustellen={baustellen} allUsers={allUsers} user={user} setShowDetail={setShowDetail}/>}
      </div>
      {showDetail&&<KalenderDetailModal showDetail={showDetail} setShowDetail={setShowDetail} baustellen={baustellen} allUsers={allUsers} kannBearbeiten={kannBearbeiten} handleDelete={handleDelete}/>}
      {showNeu&&kannBearbeiten&&<KalenderNeuModal form={form} setForm={setForm} saving={saving} handleSave={handleSave} handleClose={()=>setShowNeu(false)} baustellen={baustellen} allUsers={allUsers} toggleZuweisung={toggleZuweisung}/>}
    </div>
  )
}

// ─── BERICHTSHEFT KOMPONENTE ──────────────────────────────────────────────────

function getWochenMontagVon(datum) {
  const d = new Date(datum)
  const dow = d.getDay()
  const diff = dow === 0 ? -6 : 1 - dow
  d.setDate(d.getDate() + diff)
  d.setHours(0,0,0,0)
  return d.toISOString().split('T')[0]
}

function SignaturCanvas({onSave, onCancel, title}) {
  const canvasRef = useRef(null)
  const [drawing, setDrawing] = useState(false)
  const [hasDrawn, setHasDrawn] = useState(false)

  function getPos(e, canvas) {
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    if (e.touches) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY
      }
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    }
  }

  function startDraw(e) {
    e.preventDefault()
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const pos = getPos(e, canvas)
    ctx.beginPath()
    ctx.moveTo(pos.x, pos.y)
    setDrawing(true)
    setHasDrawn(true)
  }

  function draw(e) {
    e.preventDefault()
    if (!drawing) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const pos = getPos(e, canvas)
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#0A0A44'
    ctx.lineTo(pos.x, pos.y)
    ctx.stroke()
  }

  function stopDraw(e) {
    e.preventDefault()
    setDrawing(false)
  }

  function clear() {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    setHasDrawn(false)
  }

  function save() {
    const canvas = canvasRef.current
    onSave(canvas.toDataURL('image/png'))
  }

  return (
    <div className="modal-overlay open" style={{zIndex:400}}>
      <div className="modal-sheet">
        <div className="modal-handle"/>
        <div className="modal-title">✍️ {title}</div>
        <div style={{fontSize:'0.82rem',color:'var(--text3)',marginBottom:12,textAlign:'center'}}>
          Bitte hier unterschreiben
        </div>
        <div style={{border:'2px solid var(--border2)',borderRadius:12,overflow:'hidden',background:'white',touchAction:'none',userSelect:'none'}}>
          <canvas
            ref={canvasRef}
            width={600}
            height={200}
            style={{width:'100%',height:160,display:'block',cursor:'crosshair'}}
            onMouseDown={startDraw}
            onMouseMove={draw}
            onMouseUp={stopDraw}
            onMouseLeave={stopDraw}
            onTouchStart={startDraw}
            onTouchMove={draw}
            onTouchEnd={stopDraw}
          />
        </div>
        <div style={{display:'flex',gap:8,marginTop:12}}>
          <button onClick={clear} className="btn btn-secondary" style={{flex:1,marginBottom:0,padding:'0.6rem'}}>🗑️ Löschen</button>
          <button onClick={save} disabled={!hasDrawn} className="btn btn-primary" style={{flex:2,marginBottom:0,padding:'0.6rem',opacity:hasDrawn?1:0.5}}>✓ Unterschrift speichern</button>
        </div>
        <button onClick={onCancel} className="btn btn-secondary" style={{marginTop:8}}>Abbrechen</button>
      </div>
    </div>
  )
}

function BerichtsheftPage({user, allUsers, isAdmin, isBuero}) {
  const isAzubi = user.profile?.role === 'azubi'
  const kannSignieren = isAdmin || isBuero
  const [hefte, setHefte] = useState([])
  const [ansicht, setAnsicht] = useState('liste') // 'liste'|'bearbeiten'|'detail'
  const [aktuellesHeft, setAktuellesHeft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [showSignatur, setShowSignatur] = useState(false) // 'azubi'|'ausbilder'|false
  const [filterUser, setFilterUser] = useState(isAzubi ? user.id : 'alle')
  const [showNachtrag, setShowNachtrag] = useState(false)
  const [nachtragDatum, setNachtragDatum] = useState('')
  const [form, setForm] = useState({
    montag:'', dienstag:'', mittwoch:'', donnerstag:'', freitag:'', schulung:'', bemerkungen:''
  })

  const heute = new Date()
  const aktuelleWoche = getWochenMontagVon(heute)

  useEffect(() => { loadHefte() }, [])

  async function loadHefte() {
    const {data, error} = await supabase.from('berichtshefte')
      .select('*')
      .order('woche_start', {ascending: false})
      .limit(500)
    if(error) console.error('Berichtshefte Fehler:', error.message)
    setHefte(data || [])
    // Aktives Heft auch aktualisieren damit Signatur nicht verloren geht
    if (aktuellesHeft) {
      const aktuell = (data||[]).find(h => h.id === aktuellesHeft.id)
      if (aktuell) setAktuellesHeft(aktuell)
    }
  }

  async function neuesHeft(wocheStart = aktuelleWoche) {
    // Prüfen ob Heft für diese Woche schon existiert
    const {data: exists} = await supabase.from('berichtshefte')
      .select('id').eq('user_id', user.id).eq('woche_start', wocheStart).single()
    if (exists) {
      // Existierendes öffnen - frisch aus Supabase laden
      const {data} = await supabase.from('berichtshefte').select('*').eq('id', exists.id).single()
      setAktuellesHeft(data)
      setForm({
        montag: data.montag||'', dienstag: data.dienstag||'', mittwoch: data.mittwoch||'',
        donnerstag: data.donnerstag||'', freitag: data.freitag||'',
        schulung: data.schulung||'', bemerkungen: data.bemerkungen||''
      })
      // Signiertes/Eingereichtes Heft -> Detailansicht, Entwurf -> Bearbeiten
      setAnsicht(data.status === 'entwurf' ? 'bearbeiten' : 'detail')
      return
    }
    // Neues anlegen
    const wocheEnd = new Date(wocheStart)
    wocheEnd.setDate(wocheEnd.getDate() + 4)
    const {data} = await supabase.from('berichtshefte').insert([{
      user_id: user.id,
      woche_start: wocheStart,
      woche_end: wocheEnd.toISOString().split('T')[0],
      status: 'entwurf'
    }]).select().single()
    setAktuellesHeft(data)
    setForm({montag:'', dienstag:'', mittwoch:'', donnerstag:'', freitag:'', schulung:'', bemerkungen:''})
    setAnsicht('bearbeiten')
  }

  async function heftOeffnen(heft) {
    // Immer frisch aus Supabase laden damit Signatur aktuell ist
    const {data} = await supabase.from('berichtshefte').select('*').eq('id', heft.id).single()
    const h = data || heft
    setAktuellesHeft(h)
    setForm({
      montag: h.montag||'', dienstag: h.dienstag||'', mittwoch: h.mittwoch||'',
      donnerstag: h.donnerstag||'', freitag: h.freitag||'',
      schulung: h.schulung||'', bemerkungen: h.bemerkungen||''
    })
    // Ansicht nach Status wählen
    if (h.status === 'entwurf' && !kannSignieren) {
      setAnsicht('bearbeiten')
    } else {
      setAnsicht('detail')
    }
  }

  async function handleSave(einreichen = false) {
    if (!aktuellesHeft) return
    setSaving(true)
    const update = {
      ...form,
      status: einreichen ? 'eingereicht' : 'entwurf',
      updated_at: new Date().toISOString()
    }
    await supabase.from('berichtshefte').update(update).eq('id', aktuellesHeft.id)
    await loadHefte()
    setSaving(false)
    if (einreichen) {
      setAnsicht('detail')
      const {data} = await supabase.from('berichtshefte').select('*').eq('id', aktuellesHeft.id).single()
      setAktuellesHeft(data)
    }
  }

  async function handleSignatur(dataUrl) {
    if (!aktuellesHeft) return
    setSaving(true)
    const update = showSignatur === 'azubi'
      ? { azubi_signatur: dataUrl, azubi_signiert_am: new Date().toISOString(), status: 'eingereicht' }
      : { ausbilder_signatur: dataUrl, ausbilder_signiert_am: new Date().toISOString(), ausbilder_id: user.id, status: 'signiert' }
    await supabase.from('berichtshefte').update(update).eq('id', aktuellesHeft.id)
    const {data} = await supabase.from('berichtshefte').select('*').eq('id', aktuellesHeft.id).single()
    setAktuellesHeft(data)
    await loadHefte()
    setShowSignatur(false)
    setSaving(false)
  }

  function exportPDF(heft) {
    const azubiName = allUsers.find(u => u.id === heft.user_id)?.name || 'Azubi'
    const ausbilderName = allUsers.find(u => u.id === heft.ausbilder_id)?.name || 'Marvin Pees'
    const wocheLabel = `${formatDate(heft.woche_start)} – ${formatDate(heft.woche_end)}`
    const jahr = new Date(heft.woche_start).getFullYear()
    const istSigniert = heft.status === 'signiert'

    const tage = [
      {tag: 'Montag', text: heft.montag, frei: false},
      {tag: 'Dienstag', text: heft.dienstag, frei: false},
      {tag: 'Mittwoch', text: heft.mittwoch, frei: false},
      {tag: 'Donnerstag', text: heft.donnerstag, frei: false},
      {tag: 'Freitag', text: heft.freitag, frei: true},
    ]

    function esc(t) { return (t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') }

    const tageHtml = tage.map(({tag, text, frei}) => `
<div class="tag-block">
  <div class="tag-header">
    <span class="tag-dot"></span>
    <span class="tag-name">${tag}</span>
  </div>
  <div class="tag-body">${text ? esc(text) : frei ? '<span class="kein-eintrag">Betriebsfrei &ndash; 4-Tage-Woche</span>' : '<span class="kein-eintrag">Kein Eintrag</span>'}</div>
</div>`).join('')

    const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<title>Ausbildungsnachweis – ${azubiName} – ${wocheLabel}</title>
<style>
  /* ── RESET & BROWSER-PRINT ── */
  @page {
    size: A4 portrait;
    margin: 14mm 16mm 18mm 16mm;
    /* Browser-Kopf/Fußzeilen unterdrücken */
  }
  @media print {
    html, body { margin: 0 !important; padding: 0 !important; }
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .no-print { display: none !important; }
    .page-footer { position: running(footer); }
    .tag-block { page-break-inside: avoid; break-inside: avoid; }
    .sig-section { page-break-inside: avoid; break-inside: avoid; }
  }

  /* ── BASE ── */
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: Arial, Helvetica, sans-serif;
    font-size: 10.5pt;
    color: #1a1a2e;
    background: #fff;
    max-width: 210mm;
    margin: 0 auto;
    padding: 0;
    line-height: 1.5;
  }

  /* ── HEADER ── */
  .doc-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding-bottom: 10px;
    border-bottom: 3px solid #1B52DD;
    margin-bottom: 14px;
  }
  .logo-block {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .logo-img {
    height: 52px;
    width: auto;
    object-fit: contain;
  }
  .logo-text {
    font-size: 9pt;
    font-weight: 700;
    color: #0A0A44;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    line-height: 1.2;
  }
  .logo-sub {
    font-size: 7.5pt;
    color: #6b7280;
    font-weight: 400;
    letter-spacing: 0.04em;
  }
  .header-title {
    text-align: right;
  }
  .header-title h1 {
    font-size: 15pt;
    font-weight: 700;
    color: #0A0A44;
    letter-spacing: 0.01em;
    line-height: 1.2;
  }
  .header-title .doc-sub {
    font-size: 9pt;
    color: #4b5563;
    margin-top: 3px;
  }
  .status-pill {
    display: inline-block;
    margin-top: 6px;
    padding: 2px 10px;
    border-radius: 20px;
    font-size: 8pt;
    font-weight: 700;
    background: ${istSigniert ? '#dcfce7' : '#fef9c3'};
    color: ${istSigniert ? '#166534' : '#854d0e'};
    border: 1px solid ${istSigniert ? '#86efac' : '#fde047'};
  }

  /* ── STAMMDATEN ── */
  .stammdaten {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0;
    border: 1px solid #d1d5db;
    border-radius: 5px;
    overflow: hidden;
    margin-bottom: 16px;
    font-size: 9.5pt;
  }
  .sd-row {
    display: contents;
  }
  .sd-label {
    background: #f3f4f6;
    color: #6b7280;
    font-size: 8pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 6px 10px;
    border-bottom: 1px solid #e5e7eb;
    border-right: 1px solid #e5e7eb;
  }
  .sd-val {
    background: #fff;
    color: #111827;
    font-weight: 600;
    padding: 6px 10px;
    border-bottom: 1px solid #e5e7eb;
  }
  .sd-label, .sd-val { border-bottom: 1px solid #bfdbfe; }
  .sd-label:nth-last-child(2), .sd-val:last-child { border-bottom: none; }

  /* ── WOCHEN-ABSCHNITT ── */
  .woche-titel {
    font-size: 9pt;
    font-weight: 700;
    color: #1B52DD;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    margin-bottom: 8px;
    padding-bottom: 4px;
    border-bottom: 1.5px solid #e5e7eb;
  }

  .tag-block {
    display: flex;
    margin-bottom: 8px;
    border: 1px solid #e5e7eb;
    border-radius: 4px;
    overflow: hidden;
  }
  .tag-header {
    width: 90px;
    min-width: 90px;
    background: #0A0A44;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    padding: 10px 6px 10px 8px;
    gap: 5px;
  }
  .tag-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #1B52DD;
    margin-top: 2px;
  }
  .tag-name {
    color: #fff;
    font-size: 8.5pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    white-space: nowrap;
  }
  .tag-body {
    flex: 1;
    padding: 9px 12px;
    font-size: 10pt;
    line-height: 1.6;
    white-space: pre-wrap;
    color: #1f2937;
    background: #fff;
  }
  .kein-eintrag {
    color: #9ca3af;
    font-style: italic;
    font-size: 9pt;
  }

  /* ── BEMERKUNGEN ── */
  .bemerkungen-block {
    border: 1px solid #e5e7eb;
    border-radius: 4px;
    overflow: hidden;
    margin-top: 8px;
    page-break-inside: avoid;
  }
  .bem-header {
    background: #374151;
    color: #fff;
    font-size: 8.5pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 6px 12px;
  }
  .bem-body {
    padding: 9px 12px;
    font-size: 10pt;
    line-height: 1.6;
    white-space: pre-wrap;
    color: #1f2937;
  }

  /* ── SIGNATUREN ── */
  .sig-section {
    margin-top: 20px;
    padding-top: 14px;
    border-top: 2px solid #1B52DD;
  }
  .sig-titel {
    font-size: 8pt;
    font-weight: 700;
    color: #1B52DD;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    margin-bottom: 12px;
  }
  .sig-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
  }
  .sig-box {
    text-align: center;
  }
  .sig-label {
    font-size: 8pt;
    font-weight: 700;
    color: #374151;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    margin-bottom: 8px;
  }
  .sig-img-wrap {
    height: 68px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    margin-bottom: 4px;
  }
  .sig-img {
    max-width: 200px;
    max-height: 64px;
    object-fit: contain;
  }
  .sig-line {
    border-bottom: 1.5px solid #374151;
    margin-bottom: 4px;
    height: 68px;
  }
  .sig-datum {
    font-size: 8pt;
    color: #6b7280;
    margin-top: 3px;
  }
  .sig-hinweis {
    font-size: 7.5pt;
    color: #9ca3af;
    margin-top: 2px;
  }
  .sig-leer {
    font-size: 8.5pt;
    color: #d1d5db;
    font-style: italic;
    height: 64px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1.5px dashed #e5e7eb;
    border-radius: 4px;
    margin-bottom: 4px;
  }

  /* ── FUSSZEILE ── */
  .doc-footer {
    margin-top: 18px;
    padding-top: 8px;
    border-top: 1px solid #e5e7eb;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 7.5pt;
    color: #9ca3af;
  }
</style>
</head>
<body>

<!-- HEADER -->
<div class="doc-header">
  <div class="logo-block">
    <img class="logo-img" src="https://elektropees.vercel.app/logo_dunkel.png" alt="Elektro Pees"/>
  </div>
  <div class="header-title">
    <h1>Ausbildungsnachweis</h1>
    <div class="doc-sub">Wöchentliches Berichtsheft</div>
    <div class="status-pill">${istSigniert ? '&#10003; Digital signiert' : '&#9998; Eingereicht'}</div>
  </div>
</div>

<!-- STAMMDATEN -->
<div class="stammdaten">
  <div class="sd-label">Auszubildender</div>
  <div class="sd-val">${esc(azubiName)}</div>
  <div class="sd-label">Ausbilder</div>
  <div class="sd-val">${esc(ausbilderName)}</div>
  <div class="sd-label">Ausbildungsjahr</div>
  <div class="sd-val">${jahr}</div>
  <div class="sd-label">Ausbildungsbetrieb</div>
  <div class="sd-val">Elektro Pees</div>
  <div class="sd-label">Ausbildungswoche</div>
  <div class="sd-val">${wocheLabel}</div>
  <div class="sd-label">Ausbildungsberuf</div>
  <div class="sd-val">Elektroniker/in für Energie- und Gebäudetechnik</div>
</div>

<!-- WOCHENUEBERSICHT -->
<div class="woche-titel">Wochenuebersicht – Taetigkeiten</div>
${tageHtml}

${heft.bemerkungen ? `<div class="bemerkungen-block"><div class="bem-header">Bemerkungen</div><div class="bem-body">${esc(heft.bemerkungen)}</div></div>` : ''}

<!-- SIGNATUREN -->
<div class="sig-section">
  <div class="sig-titel">Unterschriften</div>
  <div class="sig-grid">
    <div class="sig-box">
      <div class="sig-label">Auszubildender/e</div>
      ${heft.azubi_signatur
        ? `<div class="sig-img-wrap"><img class="sig-img" src="${heft.azubi_signatur}" alt="Unterschrift Azubi"/></div>
           <div style="border-bottom:1.5px solid #374151;margin-bottom:4px;"></div>
           <div class="sig-datum">${heft.azubi_signiert_am ? new Date(heft.azubi_signiert_am).toLocaleDateString('de-DE') : ''}</div>
           <div class="sig-hinweis">Digital unterzeichnet</div>`
        : `<div class="sig-leer">Nicht unterzeichnet</div>
           <div style="border-bottom:1.5px solid #d1d5db;margin-bottom:4px;"></div>`
      }
      <div style="margin-top:4px;font-size:8.5pt;color:#374151;">${esc(azubiName)}</div>
    </div>
    <div class="sig-box">
      <div class="sig-label">Ausbilder/in</div>
      ${heft.ausbilder_signatur
        ? `<div class="sig-img-wrap"><img class="sig-img" src="${heft.ausbilder_signatur}" alt="Unterschrift Ausbilder"/></div>
           <div style="border-bottom:1.5px solid #374151;margin-bottom:4px;"></div>
           <div class="sig-datum">${heft.ausbilder_signiert_am ? new Date(heft.ausbilder_signiert_am).toLocaleDateString('de-DE') : ''}</div>
           <div class="sig-hinweis">Digital unterzeichnet</div>`
        : `<div class="sig-leer">Nicht unterzeichnet</div>
           <div style="border-bottom:1.5px solid #d1d5db;margin-bottom:4px;"></div>`
      }
      <div style="margin-top:4px;font-size:8.5pt;color:#374151;">${esc(ausbilderName)}</div>
    </div>
  </div>
</div>

<!-- FUSSZEILE -->
<div class="doc-footer">
  <span>Elektro Pees &middot; Digitaler Ausbildungsnachweis</span>
  <span>${wocheLabel}</span>
</div>

</body>
</html>`

    const printWindow = window.open('', '_blank')
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => { printWindow.print() }, 600)
  }

  const statusConfig = {
    entwurf: { label: 'Entwurf', bg: '#e2e8f0', color: '#4a5568' },
    eingereicht: { label: '⏳ Eingereicht', bg: '#fef3c7', color: '#92400e' },
    signiert: { label: '✓ Signiert', bg: '#c6f6d5', color: '#276749' },
  }

  const azubis = allUsers.filter(u => u.role === 'azubi')

  // ── NACHTRAG MODAL ─────────────────────────────────────────────────────────
  if (showNachtrag) return (
    <div className="page-content">
      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:16}}>
        <button onClick={()=>setShowNachtrag(false)} style={{background:'none',border:'none',cursor:'pointer',color:'var(--blue)',fontSize:'1.2rem',padding:0}}>‹</button>
        <span className="section-title" style={{margin:0}}>📋 Nachtrag anlegen</span>
      </div>
      <div className="card">
        <div style={{fontSize:'0.82rem',color:'var(--text3)',marginBottom:12}}>
          Wähle ein beliebiges Datum aus der Woche für die du einen Nachtrag erstellen möchtest.
        </div>
        <div className="form-group">
          <label>Datum in der gewünschten Woche</label>
          <input type="date" value={nachtragDatum} onChange={e=>setNachtragDatum(e.target.value)} style={{width:'100%'}}/>
        </div>
        {nachtragDatum&&(
          <div style={{background:'var(--blue-pale)',borderRadius:8,padding:'8px 12px',fontSize:'0.82rem',color:'var(--blue)',marginBottom:12}}>
            📅 Woche: {formatDate(getWochenMontagVon(nachtragDatum))} – {(()=>{const d=new Date(getWochenMontagVon(nachtragDatum));d.setDate(d.getDate()+4);return formatDate(d.toISOString().split('T')[0])})()}
          </div>
        )}
        <button className="btn btn-primary" disabled={!nachtragDatum||saving} onClick={async()=>{const ws=getWochenMontagVon(nachtragDatum);setShowNachtrag(false);setNachtragDatum('');await neuesHeft(ws)}}>
          ✓ Nachtrag anlegen
        </button>
        <button className="btn btn-secondary" onClick={()=>setShowNachtrag(false)}>Abbrechen</button>
      </div>
    </div>
  )

  // ── LISTENANSICHT ───────────────────────────────────────────────────────────
  if (ansicht === 'liste') return (
    <div className="page-content">
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
        <span className="section-title">📋 Berichtshefte</span>
        {isAzubi && <div style={{display:'flex',gap:6}}>
          <button className="btn btn-outline btn-sm" onClick={()=>neuesHeft()}>+ Aktuelle Woche</button>
          <button className="btn btn-outline btn-sm" onClick={()=>setShowNachtrag(true)}>+ Nachtrag</button>
        </div>}
      </div>

      {(isAdmin || isBuero) && azubis.length > 1 && (
        <div style={{display:'flex',gap:6,marginBottom:12,flexWrap:'wrap'}}>
          <button onClick={()=>setFilterUser('alle')} style={{padding:'4px 12px',borderRadius:20,border:'1.5px solid var(--border2)',background:filterUser==='alle'?'var(--dark)':'white',color:filterUser==='alle'?'white':'var(--text2)',fontSize:'0.78rem',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>Alle</button>
          {azubis.map(a=>(
            <button key={a.id} onClick={()=>setFilterUser(a.id)} style={{padding:'4px 12px',borderRadius:20,border:'1.5px solid var(--border2)',background:filterUser===a.id?'var(--dark)':'white',color:filterUser===a.id?'white':'var(--text2)',fontSize:'0.78rem',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>{a.name}</button>
          ))}
        </div>
      )}

      {(()=>{
        const gefilterteHefte = filterUser==='alle' ? hefte : hefte.filter(h=>h.user_id===filterUser)
        if(gefilterteHefte.length === 0) return (
          <div className="empty-state">
            <div style={{fontSize:'3rem',marginBottom:12}}>📋</div>
            <div className="empty-title">Noch keine Berichtshefte</div>
            <div className="empty-sub">{isAzubi ? 'Klicke auf "+ Aktuelle Woche" um dein erstes Berichtsheft anzulegen.' : 'Noch keine Berichtshefte vorhanden.'}</div>
          </div>
        )
        return gefilterteHefte.map(h => {
          const cfg = statusConfig[h.status] || statusConfig.entwurf
          const azubiName = allUsers.find(u => u.id === h.user_id)?.name || '—'
          return (
            <div key={h.id} className="card" style={{cursor:'pointer'}} onClick={()=>heftOeffnen(h)}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
                <div>
                  {(isAdmin||isBuero) && <div style={{fontSize:'0.75rem',color:'var(--blue)',fontWeight:600,marginBottom:2}}>👤 {azubiName}</div>}
                  <div style={{fontWeight:700,color:'var(--dark)'}}>KW {formatDate(h.woche_start)} – {formatDate(h.woche_end)}</div>
                  <div style={{fontSize:'0.75rem',color:'var(--text3)',marginTop:2}}>
                    {h.azubi_signatur ? '✍️ Azubi signiert' : '○ Azubi nicht signiert'} · {h.ausbilder_signatur ? '✍️ Ausbilder signiert' : '○ Ausbilder nicht signiert'}
                  </div>
                </div>
                <span style={{fontSize:'0.72rem',fontWeight:700,padding:'3px 10px',borderRadius:20,background:cfg.bg,color:cfg.color}}>{cfg.label}</span>
              </div>
            </div>
          )
        })
      })()}
    </div>
  )

  // ── BEARBEITEN ──────────────────────────────────────────────────────────────
  if (ansicht === 'bearbeiten' && aktuellesHeft) return (
    <div className="page-content">
      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:16}}>
        <button onClick={()=>setAnsicht('liste')} style={{background:'none',border:'none',cursor:'pointer',color:'var(--blue)',fontSize:'1.2rem',padding:0}}>‹</button>
        <span className="section-title" style={{margin:0}}>Berichtsheft {formatDate(aktuellesHeft.woche_start)} – {formatDate(aktuellesHeft.woche_end)}</span>
      </div>

      <div style={{background:'#ebf8ff',border:'1px solid #bee3f8',borderRadius:10,padding:'8px 14px',marginBottom:16,fontSize:'0.78rem',color:'#2b6cb0'}}>
        💡 Beschreibe kurz was du an jedem Tag gemacht hast. Stichpunkte reichen.
      </div>

      {[
        {key:'montag', label:'Montag'},
        {key:'dienstag', label:'Dienstag'},
        {key:'mittwoch', label:'Mittwoch'},
        {key:'donnerstag', label:'Donnerstag'},
        {key:'freitag', label:'Freitag (optional)'},
      ].map(({key, label}) => (
        <div key={key} className="card" style={{padding:'0.75rem 1rem',marginBottom:8}}>
          <div style={{fontWeight:700,fontSize:'0.85rem',color:'var(--dark)',marginBottom:6}}>📅 {label}</div>
          <textarea
            value={form[key]}
            onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}
            placeholder={`Was hast du am ${label} gemacht?`}
            style={{width:'100%',minHeight:70,padding:'8px',border:'1.5px solid var(--border2)',borderRadius:8,fontSize:'0.85rem',fontFamily:'inherit',resize:'vertical',boxSizing:'border-box'}}
          />
        </div>
      ))}



      <div className="card" style={{padding:'0.75rem 1rem',marginBottom:16}}>
        <div style={{fontWeight:700,fontSize:'0.85rem',color:'var(--dark)',marginBottom:6}}>📝 Bemerkungen (optional)</div>
        <textarea value={form.bemerkungen} onChange={e=>setForm(f=>({...f,bemerkungen:e.target.value}))} placeholder="Sonstiges..." style={{width:'100%',minHeight:60,padding:'8px',border:'1.5px solid var(--border2)',borderRadius:8,fontSize:'0.85rem',fontFamily:'inherit',resize:'vertical',boxSizing:'border-box'}}/>
      </div>

      <button className="btn btn-secondary" onClick={()=>handleSave(false)} disabled={saving} style={{marginBottom:8}}>{saving?'Speichert...':'💾 Entwurf speichern'}</button>
      <button className="btn btn-primary" onClick={()=>setShowSignatur('azubi')} style={{marginBottom:8}}>✍️ Unterschreiben & Einreichen</button>
      <button className="btn btn-secondary" onClick={()=>setAnsicht('liste')}>Zurück</button>

      {showSignatur==='azubi' && (
        <SignaturCanvas
          title="Azubi-Unterschrift"
          onSave={async (dataUrl) => {
            // Erst Textinhalte speichern, dann Signatur in einem kombinierten Update
            setSaving(true)
            await supabase.from('berichtshefte').update({
              ...form,
              azubi_signatur: dataUrl,
              azubi_signiert_am: new Date().toISOString(),
              status: 'eingereicht',
              updated_at: new Date().toISOString()
            }).eq('id', aktuellesHeft.id)
            const {data} = await supabase.from('berichtshefte').select('*').eq('id', aktuellesHeft.id).single()
            setAktuellesHeft(data)
            await loadHefte()
            setShowSignatur(false)
            setSaving(false)
            setAnsicht('detail')
          }}
          onCancel={() => setShowSignatur(false)}
        />
      )}
    </div>
  )

  // ── DETAILANSICHT ───────────────────────────────────────────────────────────
  if (ansicht === 'detail' && aktuellesHeft) {
    const h = aktuellesHeft
    const azubiName = allUsers.find(u => u.id === h.user_id)?.name || '—'
    const ausbilderName = allUsers.find(u => u.id === h.ausbilder_id)?.name || '—'
    const cfg = statusConfig[h.status] || statusConfig.entwurf
    const tage = [
      {label:'Montag', text: h.montag},
      {label:'Dienstag', text: h.dienstag},
      {label:'Mittwoch', text: h.mittwoch},
      {label:'Donnerstag', text: h.donnerstag},
      {label:'Freitag', text: h.freitag},
    ]
    return (
      <div className="page-content">
        <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:16}}>
          <button onClick={()=>setAnsicht('liste')} style={{background:'none',border:'none',cursor:'pointer',color:'var(--blue)',fontSize:'1.2rem',padding:0}}>‹</button>
          <span className="section-title" style={{margin:0}}>Berichtsheft</span>
          <span style={{fontSize:'0.72rem',fontWeight:700,padding:'3px 10px',borderRadius:20,background:cfg.bg,color:cfg.color,marginLeft:'auto'}}>{cfg.label}</span>
        </div>

        <div className="card" style={{marginBottom:8}}>
          <div style={{fontSize:'0.78rem',color:'var(--text3)',lineHeight:2}}>
            <div>👤 <strong>Azubi:</strong> {azubiName}</div>
            <div>📅 <strong>Woche:</strong> {formatDate(h.woche_start)} – {formatDate(h.woche_end)}</div>
            <div>🏢 <strong>Betrieb:</strong> Elektro Pees</div>
          </div>
        </div>

        {tage.filter(t=>t.text).map(({label,text})=>(
          <div key={label} className="card" style={{marginBottom:8}}>
            <div style={{fontWeight:700,fontSize:'0.82rem',color:'var(--dark)',marginBottom:6}}>📅 {label}</div>
            <div style={{fontSize:'0.85rem',color:'var(--text)',lineHeight:1.7,whiteSpace:'pre-wrap'}}>{text}</div>
          </div>
        ))}

        {h.bemerkungen&&<div className="card" style={{marginBottom:8}}><div style={{fontWeight:700,fontSize:'0.82rem',color:'var(--dark)',marginBottom:6}}>📝 Bemerkungen</div><div style={{fontSize:'0.85rem',lineHeight:1.7,whiteSpace:'pre-wrap'}}>{h.bemerkungen}</div></div>}

        {/* Signaturen */}
        <div className="card" style={{marginBottom:8}}>
          <div style={{fontWeight:700,fontSize:'0.85rem',color:'var(--dark)',marginBottom:12}}>✍️ Signaturen</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
            <div style={{textAlign:'center'}}>
              <div style={{fontSize:'0.72rem',color:'var(--text3)',marginBottom:6,fontWeight:600}}>AZUBI</div>
              {h.azubi_signatur
                ? <><img src={h.azubi_signatur} alt="Azubi" style={{maxWidth:'100%',maxHeight:70,borderBottom:'1px solid #333',padding:'0 0 4px'}}/><div style={{fontSize:'0.65rem',color:'var(--text3)',marginTop:4}}>{new Date(h.azubi_signiert_am).toLocaleDateString('de-DE')}</div></>
                : <div style={{height:60,borderBottom:'1px solid #ccc',display:'flex',alignItems:'center',justifyContent:'center',color:'#ccc',fontSize:'0.72rem'}}>Nicht signiert</div>
              }
            </div>
            <div style={{textAlign:'center'}}>
              <div style={{fontSize:'0.72rem',color:'var(--text3)',marginBottom:6,fontWeight:600}}>AUSBILDER</div>
              {h.ausbilder_signatur
                ? <><img src={h.ausbilder_signatur} alt="Ausbilder" style={{maxWidth:'100%',maxHeight:70,borderBottom:'1px solid #333',padding:'0 0 4px'}}/><div style={{fontSize:'0.65rem',color:'var(--text3)',marginTop:4}}>{new Date(h.ausbilder_signiert_am).toLocaleDateString('de-DE')} · {ausbilderName}</div></>
                : <div style={{height:60,borderBottom:'1px solid #ccc',display:'flex',alignItems:'center',justifyContent:'center',color:'#ccc',fontSize:'0.72rem'}}>Nicht signiert</div>
              }
            </div>
          </div>
        </div>

        {/* Aktionen */}
        {isAzubi && h.status==='entwurf' && (
          <button className="btn btn-primary" onClick={()=>setAnsicht('bearbeiten')} style={{marginBottom:8}}>✏️ Bearbeiten</button>
        )}
        {isAzubi && !h.azubi_signatur && (
          <button className="btn btn-primary" style={{background:'#276749',marginBottom:8}} onClick={()=>setShowSignatur('azubi')}>✍️ Als Azubi unterschreiben</button>
        )}
        {kannSignieren && h.azubi_signatur && !h.ausbilder_signatur && (
          <button className="btn btn-primary" style={{marginBottom:8}} onClick={()=>setShowSignatur('ausbilder')}>✍️ Als Ausbilder signieren</button>
        )}
        <button className="btn btn-secondary" style={{marginBottom:8}} onClick={()=>exportPDF(h)}>📄 Als PDF exportieren</button>
        {kannSignieren&&(
          <button onClick={async()=>{
            if(!confirm('Berichtsheft wirklich löschen?')) return
            await supabase.from('berichtshefte').delete().eq('id',h.id)
            await loadHefte()
            setAnsicht('liste')
          }} style={{width:'100%',padding:'0.875rem',background:'var(--red-pale)',color:'var(--red)',border:'1px solid rgba(214,62,62,0.2)',borderRadius:'var(--r-sm)',cursor:'pointer',fontFamily:'inherit',fontWeight:600,fontSize:'0.95rem',marginBottom:8}}>🗑️ Berichtsheft löschen</button>
        )}
        <button className="btn btn-secondary" onClick={()=>setAnsicht('liste')}>Zurück zur Liste</button>

        {showSignatur && (
          <SignaturCanvas
            title={showSignatur==='azubi'?'Azubi-Unterschrift':'Ausbilder-Signatur'}
            onSave={handleSignatur}
            onCancel={()=>setShowSignatur(false)}
          />
        )}
      </div>
    )
  }

  return null
}
// ═══════════════════════════════════════════════════════════════════════════
// WÄRMEPUMPEN-ANMELDUNG MODUL
// Diesen kompletten Block VOR "export default function App()" in pages/index.js einfügen.
// ═══════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════
// Komponenten für das Modul "Zählerschrank-Prüfung"
// Einfügen in pages/index.js, VOR "export default function App()" —
// am besten direkt nach den bestehenden Wärmepumpen-Komponenten.
// ═══════════════════════════════════════════════════════════════════════════

const ZS_STATUS = {
  eingegangen:        { label: 'Eingegangen',        bg: '#edf2f7', color: '#4a5568' },
  in_pruefung:        { label: 'In Prüfung',          bg: '#feebc8', color: '#9c4221' },
  geeignet:           { label: 'Geeignet',            bg: '#c6f6d5', color: '#276749' },
  nicht_geeignet:     { label: 'Nicht geeignet',      bg: '#fed7d7', color: '#c53030' },
  umbau_erforderlich: { label: 'Umbau erforderlich',  bg: '#feebc8', color: '#9c4221' }
}

const ZS_BEWERTUNG = {
  A: { label: 'A – Erneuerung wahrscheinlich', bg: '#fed7d7', color: '#c53030' },
  B: { label: 'B – Prüfung erforderlich',      bg: '#feebc8', color: '#9c4221' },
  C: { label: 'C – Platz fehlt',               bg: '#fed7d7', color: '#c53030' },
  D: { label: 'D – Gut nachrüstbar',           bg: '#c6f6d5', color: '#276749' }
}

const ZS_FOTO_LABELS = {
  schrank_komplett: 'Zählerschrank komplett',
  zaehlerplaetze_frontal: 'Zählerplätze frontal',
  bereich_unterhalb: 'Bereich unterhalb der Zähler',
  bereich_oberhalb: 'Bereich oberhalb der Zähler'
}

function zsStatusBadge(status) {
  const s = ZS_STATUS[status] || ZS_STATUS.eingegangen
  return <span className="badge" style={{ background: s.bg, color: s.color }}>{s.label}</span>
}

function zsBewertungBadge(bewertung) {
  if (!bewertung) return null
  const b = ZS_BEWERTUNG[bewertung]
  if (!b) return null
  return <span className="badge" style={{ background: b.bg, color: b.color }}>{b.label}</span>
}

// ── Link erstellen/verwalten ───────────────────────────────────────────────
function ZaehlerschrankLinkModal({ user, onClose }) {
  const [form, setForm] = useState({ name: '' })
  const [saving, setSaving] = useState(false)
  const [links, setLinks] = useState([])
  const [loading, setLoading] = useState(true)
  const [kopiertToken, setKopiertToken] = useState('')

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const { data } = await supabase.from('zs_links').select('*').order('created_at', { ascending: false })
    setLinks(data || [])
    setLoading(false)
  }

  async function handleErstellen() {
    if (!form.name.trim()) { alert('Bitte Name angeben!'); return }
    setSaving(true)
    const { error } = await supabase.from('zs_links').insert([{ name: form.name.trim(), erstellt_von: user.id }])
    setSaving(false)
    if (error) { alert('Fehler: ' + error.message); return }
    setForm({ name: '' })
    load()
  }

  async function handleToggleAktiv(link) {
    await supabase.from('zs_links').update({ aktiv: !link.aktiv }).eq('token', link.token)
    load()
  }

  async function handleLoeschen(link) {
    if (!confirm(`Link "${link.name}" wirklich löschen?`)) return
    await supabase.from('zs_links').delete().eq('token', link.token)
    load()
  }

  function kopieren(token) {
    const url = `${window.location.origin}/zaehlerschrank-pruefung?token=${token}`
    navigator.clipboard.writeText(url)
    setKopiertToken(token)
    setTimeout(() => setKopiertToken(''), 2000)
  }

  return (
    <div className="modal-overlay open"><div className="modal-sheet">
      <div className="modal-handle"/>
      <div className="modal-title">🔗 Zählerschrank-Prüfung: Links verwalten</div>

      <div className="form-group"><label>Neuer Link für</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <input value={form.name} onChange={e=>setForm({ name: e.target.value })} placeholder="z.B. Heizungsbau Mustermann" style={{ flex: 1 }}/>
          <button className="btn btn-primary btn-sm" onClick={handleErstellen} disabled={saving}>{saving?'...':'+ Erstellen'}</button>
        </div>
      </div>

      <div style={{ background: '#ebf8ff', border: '1px solid #bee3f8', borderRadius: 8, padding: '0.6rem 0.9rem', fontSize: '0.78rem', color: '#2b6cb0', marginBottom: '0.75rem' }}>
        💡 Jeder Link kann beliebig oft benutzt werden — jedes Öffnen startet eine neue Zählerschrank-Prüfung. Kein Login nötig.
      </div>

      <div style={{ borderTop: '1px solid var(--border2)', paddingTop: '0.75rem', marginTop: '0.25rem' }}>
        {loading ? <div style={{ textAlign: 'center', padding: '1rem', color: '#a0aec0' }}>Lädt...</div> :
         links.length === 0 ? <div style={{ textAlign: 'center', padding: '1rem', color: '#a0aec0' }}>Noch keine Links erstellt.</div> :
         links.map(l => (
          <div key={l.token} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0', borderBottom: '1px solid var(--border2)' }}>
            <div>
              <div style={{ fontWeight: 600, color: '#0A0A44', fontSize: '0.85rem' }}>{l.name}</div>
              <div style={{ fontSize: '0.72rem', color: l.aktiv ? '#276749' : '#c53030' }}>{l.aktiv ? 'Aktiv' : 'Gesperrt'}</div>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn-outline btn-sm" onClick={()=>kopieren(l.token)}>{kopiertToken===l.token?'✓ Kopiert':'📋'}</button>
              <button className="btn btn-outline btn-sm" onClick={()=>handleToggleAktiv(l)}>{l.aktiv?'🔒':'🔓'}</button>
              <button className="btn btn-outline btn-sm" onClick={()=>handleLoeschen(l)}>🗑️</button>
            </div>
          </div>
        ))}
      </div>

      <button className="btn btn-secondary" onClick={onClose} style={{ marginTop: '0.75rem' }}>Schließen</button>
    </div></div>
  )
}

// ── Detailansicht einer Prüfung ──────────────────────────────────────────────
function ZaehlerschrankDetailModal({ pruefung, user, onClose, onRefresh }) {
  const [tab, setTab] = useState('daten')
  const [fotos, setFotos] = useState([])
  const [fotoUrls, setFotoUrls] = useState({})
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    status: pruefung.status || 'eingegangen',
    bewertung: pruefung.bewertung || '',
    pruef_freier_zaehlerplatz: pruefung.pruef_freier_zaehlerplatz || false,
    pruef_sls: pruefung.pruef_sls || false,
    pruef_ueberspannungsschutz: pruefung.pruef_ueberspannungsschutz || false,
    pruef_apz: pruefung.pruef_apz || false,
    pruef_platz_steuertechnik: pruefung.pruef_platz_steuertechnik || false,
    pruef_aar_ausreichend: pruefung.pruef_aar_ausreichend || false,
    pruef_erweiterung_zulaessig: pruefung.pruef_erweiterung_zulaessig || false,
    pruef_kommentar: pruefung.pruef_kommentar || ''
  })

  useEffect(() => { loadFotos() }, [])

  async function loadFotos() {
    const { data } = await supabase.from('zs_fotos').select('*').eq('pruefung_id', pruefung.id)
    setFotos(data || [])
    const urls = {}
    for (const f of (data || [])) {
      const { data: signed } = await supabase.storage.from('zs-fotos').createSignedUrl(f.storage_path, 3600)
      if (signed) urls[f.id] = signed.signedUrl
    }
    setFotoUrls(urls)
  }

  function update(feld, wert) { setForm(f => ({ ...f, [feld]: wert })) }

  async function handleSave() {
    setSaving(true)
    const { error } = await supabase.from('zs_pruefungen').update({
      ...form,
      bewertung: form.bewertung || null,
      geprueft_von: user.id,
      updated_at: new Date().toISOString()
    }).eq('id', pruefung.id)
    setSaving(false)
    if (error) { alert('Fehler: ' + error.message); return }
    onRefresh()
    onClose()
  }

  const checklistFelder = [
    ['pruef_freier_zaehlerplatz', 'Freier Zählerplatz'],
    ['pruef_sls', 'SLS vorhanden'],
    ['pruef_ueberspannungsschutz', 'Überspannungsschutz'],
    ['pruef_apz', 'APZ'],
    ['pruef_platz_steuertechnik', 'Platz für Steuer-/Kommunikationstechnik'],
    ['pruef_aar_ausreichend', 'AAR ausreichend'],
    ['pruef_erweiterung_zulaessig', 'Erweiterung nach TAB zulässig']
  ]

  return (
    <div className="modal-overlay open"><div className="modal-sheet">
      <div className="modal-handle"/>
      <div className="modal-title">⚡ {pruefung.vorname} {pruefung.nachname}</div>

      <div style={{ display: 'flex', gap: 6, marginBottom: '0.75rem' }}>
        <button className={`btn btn-sm ${tab==='daten'?'btn-primary':'btn-outline'}`} onClick={()=>setTab('daten')}>Daten</button>
        <button className={`btn btn-sm ${tab==='fotos'?'btn-primary':'btn-outline'}`} onClick={()=>setTab('fotos')}>Fotos ({fotos.length}/4)</button>
        <button className={`btn btn-sm ${tab==='pruefung'?'btn-primary':'btn-outline'}`} onClick={()=>setTab('pruefung')}>Prüfung</button>
      </div>

      {tab === 'daten' && (
        <div>
          <div style={{ fontWeight: 600, color: '#0A0A44', marginBottom: 6 }}>Kunde</div>
          <div style={{ fontSize: '0.85rem', color: '#4a5568', marginBottom: '0.75rem' }}>
            {pruefung.vorname} {pruefung.nachname}<br/>
            {pruefung.strasse} {pruefung.hausnummer}<br/>
            {pruefung.plz} {pruefung.ort}<br/>
            {pruefung.telefon && <>Tel: {pruefung.telefon}<br/></>}
            {pruefung.email && <>E-Mail: {pruefung.email}<br/></>}
            {pruefung.eingereicht_von_firma && <>Eingereicht von: {pruefung.eingereicht_von_firma}<br/></>}
          </div>

          <div style={{ fontWeight: 600, color: '#0A0A44', marginBottom: 6, marginTop: '1rem' }}>Wärmepumpe</div>
          <div style={{ fontSize: '0.85rem', color: '#4a5568' }}>
            {pruefung.wp_hersteller} {pruefung.wp_modell}<br/>
            {pruefung.wp_leistung_kw && <>Leistung: {pruefung.wp_leistung_kw} kW<br/></>}
            Heizstab: {pruefung.wp_heizstab ? 'Ja' : 'Nein'}<br/>
            {pruefung.wp_schnittstelle && <>Schnittstelle: {pruefung.wp_schnittstelle}<br/></>}
            {pruefung.notiz && <>Notiz: {pruefung.notiz}<br/></>}
          </div>

          <div style={{ marginTop: '1rem' }}>{zsStatusBadge(pruefung.status)} {zsBewertungBadge(pruefung.bewertung)}</div>
        </div>
      )}

      {tab === 'fotos' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {fotos.length === 0 && <div style={{ color: '#a0aec0', gridColumn: '1 / -1', textAlign: 'center', padding: '1rem' }}>Noch keine Fotos hochgeladen.</div>}
          {fotos.map(f => (
            <div key={f.id} style={{ border: '1px solid var(--border2)', borderRadius: 8, overflow: 'hidden' }}>
              {fotoUrls[f.id] ? <img src={fotoUrls[f.id]} alt={f.foto_typ} style={{ width: '100%', height: 140, objectFit: 'cover' }}/> : <div style={{ height: 140, background: '#f7fafc' }}/>}
              <div style={{ padding: '0.4rem 0.6rem', fontSize: '0.72rem', color: '#4a5568' }}>{ZS_FOTO_LABELS[f.foto_typ] || f.foto_typ}</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'pruefung' && (
        <div>
          <div className="form-group"><label>Status</label>
            <select value={form.status} onChange={e=>update('status', e.target.value)}>
              {Object.entries(ZS_STATUS).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div className="form-group"><label>Bewertung</label>
            <select value={form.bewertung} onChange={e=>update('bewertung', e.target.value)}>
              <option value="">— keine —</option>
              {Object.entries(ZS_BEWERTUNG).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>

          <div style={{ fontWeight: 600, color: '#0A0A44', margin: '0.75rem 0 0.4rem' }}>Checkliste</div>
          {checklistFelder.map(([feld, label]) => (
            <label key={feld} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: '#4a5568', marginBottom: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={form[feld]} onChange={e=>update(feld, e.target.checked)} />
              {label}
            </label>
          ))}

          <div className="form-group" style={{ marginTop: '0.5rem' }}><label>Kommentar</label>
            <textarea value={form.pruef_kommentar} onChange={e=>update('pruef_kommentar', e.target.value)} rows={3} />
          </div>

          <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ width: '100%' }}>
            {saving ? 'Speichert...' : '✓ Speichern'}
          </button>
        </div>
      )}

      <button className="btn btn-secondary" onClick={onClose} style={{ marginTop: '0.75rem' }}>Schließen</button>
    </div></div>
  )
}

// ── Übersichtsliste ──────────────────────────────────────────────────────────
function ZaehlerschrankPage({ user, isAdmin, isBuero }) {
  const [pruefungen, setPruefungen] = useState([])
  const [loading, setLoading] = useState(true)
  const [suche, setSuche] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [showLinks, setShowLinks] = useState(false)
  const [detail, setDetail] = useState(null)

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const { data } = await supabase.from('zs_pruefungen').select('*').order('created_at', { ascending: false })
    setPruefungen(data || [])
    setLoading(false)
  }

  const gefiltert = pruefungen.filter(p => {
    const name = `${p.vorname} ${p.nachname}`.toLowerCase()
    if (suche && !name.includes(suche.toLowerCase())) return false
    if (filterStatus && p.status !== filterStatus) return false
    return true
  })

  return (
    <div className="page-content">
      <div className="section-header">
        <h2>⚡ Zählerschrank-Prüfung</h2>
        {(isAdmin || isBuero) && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-outline btn-sm" onClick={()=>setShowLinks(true)}>🔗 Links verwalten</button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: '0.75rem', flexWrap: 'wrap' }}>
        <input placeholder="Kunde suchen..." value={suche} onChange={e=>setSuche(e.target.value)} style={{ flex: 1, minWidth: 160 }}/>
        <select value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}>
          <option value="">Alle Status</option>
          {Object.entries(ZS_STATUS).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {loading ? <div style={{ textAlign: 'center', padding: '2rem', color: '#a0aec0' }}>Lädt...</div> :
       gefiltert.length === 0 ? <div style={{ textAlign: 'center', padding: '2rem', color: '#a0aec0' }}>Keine Einträge gefunden.</div> :
       gefiltert.map(p => (
        <div key={p.id} className="card" onClick={()=>setDetail(p)} style={{ cursor: 'pointer', marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontWeight: 600, color: '#0A0A44' }}>{p.vorname} {p.nachname}</div>
              <div style={{ fontSize: '0.78rem', color: '#718096' }}>{p.plz} {p.ort}</div>
              {p.eingereicht_von_firma && <div style={{ fontSize: '0.72rem', color: '#a0aec0' }}>via {p.eingereicht_von_firma}</div>}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
              {zsStatusBadge(p.status)}
              {zsBewertungBadge(p.bewertung)}
            </div>
          </div>
        </div>
      ))}

      {showLinks && <ZaehlerschrankLinkModal user={user} onClose={()=>setShowLinks(false)}/>}
      {detail && <ZaehlerschrankDetailModal pruefung={detail} user={user} onClose={()=>setDetail(null)} onRefresh={load}/>}
    </div>
  )
}

const WP_STATUS = {
  offen:        { label: 'Offen',        bg: '#e2e8f0', color: '#4a5568' },
  eingereicht:  { label: 'Eingereicht',  bg: '#fef3c7', color: '#92400e' },
  angemeldet:   { label: 'Angemeldet',   bg: '#dbeafe', color: '#1e40af' },
  abgeschlossen:{ label: 'Abgeschlossen',bg: '#c6f6d5', color: '#276749' },
}

const WP_DOKUMENT_TYPEN = [
  { id: 'vollmacht', label: 'Vollmacht' },
  { id: 'datenblatt', label: 'Datenblatt Wärmepumpe' },
  { id: 'netzbetreiber_unterlagen', label: 'Netzbetreiber-Unterlagen' },
  { id: 'bestaetigung_netzbetreiber', label: 'Bestätigung Netzbetreiber' },
  { id: 'sonstiges', label: 'Sonstiges' },
]

// Feste Liste, damit der Filter in der Vorgangsliste nicht durch Tippvarianten
// (z.B. "ENO" vs. "Energienetze Offenbach") auseinanderfällt. Bei Bedarf hier erweitern.
const NETZBETREIBER_LISTE = [
  'ENO (Energienetze Offenbach)',
  'e-netz Südhessen (ENTEGA)',
  'Mainova (NRM Netzdienste Rhein-Main)',
  'Hanau Netz',
  'Maintal-Werke',
  'Stadtwerke Mühlheim am Main',
  'Stadtwerke Langen',
  'Stadtwerke Neu-Isenburg',
  'Stadtwerke Dreieich',
  'Süwag Netz',
  'EAM Netz',
  'Bayernwerk Netz',
  'Sonstige',
]

function wpStatusBadge(status) {
  const cfg = WP_STATUS[status] || WP_STATUS.offen
  return <span style={{background:cfg.bg,color:cfg.color,padding:'3px 10px',borderRadius:20,fontSize:'0.72rem',fontWeight:700}}>{cfg.label}</span>
}

async function wpLogHistorie(vorgangId, aktion, beschreibung, userId) {
  await supabase.from('wp_historie').insert([{ vorgang_id: vorgangId, aktion, beschreibung, user_id: userId }])
}

// ─── DROPDOWN: WÄRMEPUMPE AUSWÄHLEN (mit Suche) ─────────────────────────────
function WaermepumpenModellSelect({ modelle, value, onChange }) {
  const [open, setOpen] = useState(false)
  const [suche, setSuche] = useState('')
  const gefiltert = modelle.filter(m => {
    const text = (m.hersteller_name + ' ' + m.modell).toLowerCase()
    return text.includes(suche.toLowerCase())
  })
  const ausgewaehlt = modelle.find(m => m.id === value)
  return (
    <div style={{position:'relative'}}>
      <button type="button" onClick={()=>setOpen(o=>!o)} style={{width:'100%',textAlign:'left',padding:'0.6rem 0.875rem',border:'1.5px solid var(--border2)',borderRadius:'var(--r-sm)',background:'white',fontFamily:'inherit',fontSize:'0.85rem',cursor:'pointer',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <span style={{color:ausgewaehlt?'var(--dark)':'#a0aec0'}}>{ausgewaehlt ? `${ausgewaehlt.hersteller_name} · ${ausgewaehlt.modell}` : '— Wärmepumpe auswählen —'}</span>
        <span style={{color:'var(--text3)'}}>▾</span>
      </button>
      {open && (
        <div style={{position:'absolute',top:'100%',left:0,right:0,zIndex:50,background:'white',border:'1.5px solid var(--border2)',borderRadius:'var(--r-sm)',marginTop:4,maxHeight:260,overflowY:'auto',boxShadow:'var(--shadow-sm)'}}>
          <div style={{padding:8,borderBottom:'1px solid var(--border)'}}>
            <input autoFocus value={suche} onChange={e=>setSuche(e.target.value)} placeholder="Suchen..." style={{width:'100%',padding:'0.5rem 0.7rem',border:'1.5px solid var(--border2)',borderRadius:'var(--r-sm)',fontSize:'0.82rem',fontFamily:'inherit'}}/>
          </div>
          {gefiltert.length===0 && <div style={{padding:'0.75rem',fontSize:'0.8rem',color:'var(--text3)'}}>Keine Treffer.</div>}
          {gefiltert.map(m=>(
            <div key={m.id} onClick={()=>{onChange(m.id);setOpen(false);setSuche('')}} style={{padding:'0.6rem 0.875rem',cursor:'pointer',fontSize:'0.85rem',borderBottom:'1px solid var(--border)',background:value===m.id?'var(--blue-pale)':'white'}}>
              <div style={{fontWeight:600,color:'var(--dark)'}}>{m.hersteller_name}</div>
              <div style={{fontSize:'0.78rem',color:'var(--text3)'}}>{m.modell}{m.leistung_kw?` · ${m.leistung_kw} kW`:''}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── VERWALTUNG: HERSTELLER & MODELLE ───────────────────────────────────────
function WaermepumpenVerwaltungModal({ onClose, onChanged }) {
  const [hersteller, setHersteller] = useState([])
  const [modelle, setModelle] = useState([])
  const [neuerHersteller, setNeuerHersteller] = useState('')
  const [neuesModell, setNeuesModell] = useState({ hersteller_id:'', modell:'', leistung_kw:'' })
  const [saving, setSaving] = useState(false)

  useEffect(()=>{ load() },[])
  async function load() {
    const [{data:h},{data:m}] = await Promise.all([
      supabase.from('wp_hersteller').select('*').order('name'),
      supabase.from('wp_modelle').select('*').order('modell')
    ])
    setHersteller(h||[]); setModelle(m||[])
  }
  async function addHersteller() {
    if(!neuerHersteller.trim()) return
    setSaving(true)
    await supabase.from('wp_hersteller').insert([{ name: neuerHersteller.trim() }])
    setNeuerHersteller(''); await load(); setSaving(false); onChanged&&onChanged()
  }
  async function addModell() {
    if(!neuesModell.hersteller_id||!neuesModell.modell.trim()){ alert('Bitte Hersteller und Modellname angeben!'); return }
    setSaving(true)
    await supabase.from('wp_modelle').insert([{
      hersteller_id: neuesModell.hersteller_id,
      modell: neuesModell.modell.trim(),
      leistung_kw: neuesModell.leistung_kw ? parseFloat(neuesModell.leistung_kw) : null
    }])
    setNeuesModell({ hersteller_id:'', modell:'', leistung_kw:'' })
    await load(); setSaving(false); onChanged&&onChanged()
  }
  async function toggleModellAktiv(m) {
    await supabase.from('wp_modelle').update({ aktiv: !m.aktiv }).eq('id', m.id)
    await load(); onChanged&&onChanged()
  }
  async function toggleHerstellerAktiv(h) {
    await supabase.from('wp_hersteller').update({ aktiv: !h.aktiv }).eq('id', h.id)
    await load(); onChanged&&onChanged()
  }

  return (
    <div className="modal-overlay open" style={{zIndex:300}}><div className="modal-sheet" style={{maxHeight:'90vh',overflowY:'auto'}}>
      <div className="modal-handle"/>
      <div className="modal-title">🌡️ Wärmepumpen verwalten</div>

      <div className="card" style={{marginBottom:'0.75rem'}}>
        <div className="card-title">Hersteller</div>
        {hersteller.map(h=>(
          <div key={h.id} className="list-item">
            <span style={{opacity:h.aktiv?1:0.4}}>{h.name}</span>
            <button onClick={()=>toggleHerstellerAktiv(h)} className="btn btn-outline btn-sm" style={{marginBottom:0}}>{h.aktiv?'Deaktivieren':'Aktivieren'}</button>
          </div>
        ))}
        <div style={{display:'flex',gap:6,marginTop:8}}>
          <input value={neuerHersteller} onChange={e=>setNeuerHersteller(e.target.value)} placeholder="Neuer Hersteller..." style={{flex:1,padding:'0.55rem 0.75rem',border:'1.5px solid var(--border2)',borderRadius:'var(--r-sm)',fontSize:'0.85rem',fontFamily:'inherit'}}/>
          <button onClick={addHersteller} disabled={saving} className="btn btn-primary" style={{marginBottom:0,padding:'0.55rem 1rem'}}>+ Add</button>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Modelle</div>
        {modelle.map(m=>{
          const h = hersteller.find(h=>h.id===m.hersteller_id)
          return (
            <div key={m.id} className="list-item">
              <div className="list-item-left">
                <span className="list-item-title text-sm" style={{opacity:m.aktiv?1:0.4}}>{h?.name} · {m.modell}</span>
                {m.leistung_kw&&<span className="list-item-sub">{m.leistung_kw} kW</span>}
              </div>
              <button onClick={()=>toggleModellAktiv(m)} className="btn btn-outline btn-sm" style={{marginBottom:0}}>{m.aktiv?'Deaktivieren':'Aktivieren'}</button>
            </div>
          )
        })}
        <div style={{background:'var(--bg)',borderRadius:'var(--r-md)',padding:'0.875rem',marginTop:8}}>
          <div className="form-group" style={{marginBottom:'0.5rem'}}>
            <label>Hersteller</label>
            <select value={neuesModell.hersteller_id} onChange={e=>setNeuesModell(f=>({...f,hersteller_id:e.target.value}))}>
              <option value="">— Bitte auswählen —</option>
              {hersteller.filter(h=>h.aktiv).map(h=><option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Modellname</label><input value={neuesModell.modell} onChange={e=>setNeuesModell(f=>({...f,modell:e.target.value}))} placeholder="z.B. aroTHERM plus VWL 75/6"/></div>
            <div className="form-group"><label>Leistung (kW, optional)</label><input type="number" value={neuesModell.leistung_kw} onChange={e=>setNeuesModell(f=>({...f,leistung_kw:e.target.value}))}/></div>
          </div>
          <button onClick={addModell} disabled={saving} className="btn btn-primary" style={{marginBottom:0}}>+ Modell hinzufügen</button>
        </div>
      </div>

      <button className="btn btn-secondary" onClick={onClose} style={{marginTop:'0.75rem'}}>Schließen</button>
    </div></div>
  )
}

// ─── NEUEN VORGANG ANLEGEN ───────────────────────────────────────────────────
function WaermepumpenNeuModal({ user, allUsers, modelle, onClose, onSaved }) {
  const [form, setForm] = useState({
    projektnummer:'', vorname:'', nachname:'', strasse:'', hausnummer:'', plz:'', ort:'',
    geburtsdatum:'', telefon:'', email:'', modell_id:'', zustaendig_user_id: user.id,
    rechnungsadresse_abweichend: false, rechnung_name:'', rechnung_strasse:'', rechnung_hausnummer:'', rechnung_plz:'', rechnung_ort:'',
    kommentar: '', prioritaet: false, heizstab: true, netzbetreiber: ''
  })
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if(!form.projektnummer.trim()||!form.vorname.trim()||!form.nachname.trim()){
      alert('Bitte mindestens Projektnummer, Vor- und Nachname angeben!'); return
    }
    setSaving(true)
    const { data, error } = await supabase.from('wp_vorgaenge').insert([{
      ...form,
      geburtsdatum: form.geburtsdatum || null,
      modell_id: form.modell_id || null,
      netzbetreiber: form.netzbetreiber || null,
      status: 'offen',
      erstellt_von: user.id
    }]).select().single()
    if(error){ alert('Fehler: '+error.message); setSaving(false); return }
    await wpLogHistorie(data.id, 'erstellt', `Vorgang angelegt von ${user.profile?.name||user.email}`, user.id)
    await onSaved()
    onClose()
    setSaving(false)
  }

  return (
    <div className="modal-overlay open"><div className="modal-sheet" style={{maxHeight:'90vh',overflowY:'auto'}}>
      <div className="modal-handle"/>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'0.75rem'}}>
        <div className="modal-title" style={{marginBottom:0}}>🌡️ Neue Wärmepumpen-Anmeldung</div>
        <button type="button" onClick={()=>setForm(f=>({...f,prioritaet:!f.prioritaet}))} style={{background:'none',border:'none',cursor:'pointer',fontSize:'1.4rem',padding:0,lineHeight:1}} title={form.prioritaet?'Priorität entfernen':'Als Priorität markieren'}>
          {form.prioritaet?'⭐':'☆'}
        </button>
      </div>

      <div className="form-group"><label>Projektnummer *</label><input value={form.projektnummer} onChange={e=>setForm(f=>({...f,projektnummer:e.target.value}))}/></div>

      <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',margin:'0.75rem 0 0.4rem'}}>Kunde</div>
      <div className="form-row">
        <div className="form-group"><label>Vorname *</label><input value={form.vorname} onChange={e=>setForm(f=>({...f,vorname:e.target.value}))}/></div>
        <div className="form-group"><label>Nachname *</label><input value={form.nachname} onChange={e=>setForm(f=>({...f,nachname:e.target.value}))}/></div>
      </div>
      <div className="form-row">
        <div className="form-group"><label>Straße</label><input value={form.strasse} onChange={e=>setForm(f=>({...f,strasse:e.target.value}))}/></div>
        <div className="form-group"><label>Hausnummer</label><input value={form.hausnummer} onChange={e=>setForm(f=>({...f,hausnummer:e.target.value}))}/></div>
      </div>
      <div className="form-row">
        <div className="form-group"><label>PLZ</label><input value={form.plz} onChange={e=>setForm(f=>({...f,plz:e.target.value}))}/></div>
        <div className="form-group"><label>Ort</label><input value={form.ort} onChange={e=>setForm(f=>({...f,ort:e.target.value}))}/></div>
      </div>
      <div className="form-group"><label>Geburtsdatum</label><input type="date" value={form.geburtsdatum} onChange={e=>setForm(f=>({...f,geburtsdatum:e.target.value}))}/></div>
      <div className="form-row">
        <div className="form-group"><label>Telefon (optional)</label><input value={form.telefon} onChange={e=>setForm(f=>({...f,telefon:e.target.value}))}/></div>
        <div className="form-group"><label>E-Mail (optional)</label><input type="email" value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))}/></div>
      </div>

      <label style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',padding:'0.6rem 0.75rem',borderRadius:'var(--r-sm)',background:'var(--bg)',border:'1px solid var(--border2)',marginBottom:'0.75rem'}}>
        <input type="checkbox" checked={form.rechnungsadresse_abweichend} onChange={e=>setForm(f=>({...f,rechnungsadresse_abweichend:e.target.checked}))} style={{accentColor:'var(--blue)',width:16,height:16}}/>
        <span style={{fontSize:'0.85rem',fontWeight:500,color:'var(--dark)'}}>Rechnungsadresse weicht von der Lieferadresse ab</span>
      </label>

      {form.rechnungsadresse_abweichend&&(
        <div style={{background:'var(--bg)',borderRadius:'var(--r-md)',padding:'0.875rem',marginBottom:'0.75rem',border:'1px solid var(--border2)'}}>
          <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:'0.5rem'}}>Rechnungsadresse</div>
          <div className="form-group"><label>Name / Firma</label><input value={form.rechnung_name} onChange={e=>setForm(f=>({...f,rechnung_name:e.target.value}))} placeholder="z.B. Firma XY GmbH"/></div>
          <div className="form-row">
            <div className="form-group"><label>Straße</label><input value={form.rechnung_strasse} onChange={e=>setForm(f=>({...f,rechnung_strasse:e.target.value}))}/></div>
            <div className="form-group"><label>Hausnummer</label><input value={form.rechnung_hausnummer} onChange={e=>setForm(f=>({...f,rechnung_hausnummer:e.target.value}))}/></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>PLZ</label><input value={form.rechnung_plz} onChange={e=>setForm(f=>({...f,rechnung_plz:e.target.value}))}/></div>
            <div className="form-group"><label>Ort</label><input value={form.rechnung_ort} onChange={e=>setForm(f=>({...f,rechnung_ort:e.target.value}))}/></div>
          </div>
        </div>
      )}

      <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',margin:'0.75rem 0 0.4rem'}}>Wärmepumpe</div>
      <div className="form-group">
        <WaermepumpenModellSelect modelle={modelle} value={form.modell_id} onChange={id=>setForm(f=>({...f,modell_id:id}))}/>
      </div>
      <div className="form-group">
        <label>Heizstab?</label>
        <select value={form.heizstab?'ja':'nein'} onChange={e=>setForm(f=>({...f,heizstab:e.target.value==='ja'}))}>
          <option value="ja">Ja</option>
          <option value="nein">Nein</option>
        </select>
      </div>

      <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',margin:'0.75rem 0 0.4rem'}}>Projekt</div>
  <div className="form-group">
        <label>Zuständige Person</label>
        <select value={form.zustaendig_user_id} onChange={e=>setForm(f=>({...f,zustaendig_user_id:e.target.value}))}>
          {allUsers.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label>Netzbetreiber (optional)</label>
        <select value={form.netzbetreiber} onChange={e=>setForm(f=>({...f,netzbetreiber:e.target.value}))}>
          <option value="">— noch nicht zugeordnet —</option>
          {NETZBETREIBER_LISTE.map(n=><option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      <div className="form-group">
        <label>Kommentar / Sonstiges (optional)</label>
        <textarea value={form.kommentar} onChange={e=>setForm(f=>({...f,kommentar:e.target.value}))} placeholder="Besonderheiten, Notizen, Rückfragen..."/>
      </div>

      <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving?'Wird gespeichert...':'✓ Vorgang anlegen'}</button>
      <button className="btn btn-secondary" onClick={onClose}>Abbrechen</button>
    </div></div>
  )
}

// ─── DETAILANSICHT EINES VORGANGS ────────────────────────────────────────────
function WaermepumpenDetailModal({ vorgang, user, allUsers, modelle, onClose, onRefresh }) {
  const [tab, setTab] = useState('daten')
  const [editForm, setEditForm] = useState({ ...vorgang })
  const [saving, setSaving] = useState(false)
  const [dokumente, setDokumente] = useState([])
  const [historie, setHistorie] = useState([])
  const [uploading, setUploading] = useState(false)
  const [dokTyp, setDokTyp] = useState('vollmacht')
  const fileInputRef = useRef(null)

  useEffect(()=>{ loadDokumente(); loadHistorie() },[vorgang.id])

  async function loadDokumente() {
    const { data } = await supabase.from('wp_dokumente').select('*').eq('vorgang_id', vorgang.id).order('created_at',{ascending:false})
    setDokumente(data||[])
  }
  async function loadHistorie() {
    const { data } = await supabase.from('wp_historie').select('*').eq('vorgang_id', vorgang.id).order('created_at',{ascending:false})
    setHistorie(data||[])
  }

  async function handleSave() {
    setSaving(true)
    const changes = []
    if(editForm.status !== vorgang.status) {
      const alt = WP_STATUS[vorgang.status]?.label||vorgang.status
      const neu = WP_STATUS[editForm.status]?.label||editForm.status
      changes.push(`Status von "${alt}" auf "${neu}" geändert`)
    }
    if(editForm.modell_id !== vorgang.modell_id) changes.push('Wärmepumpe geändert')
    if(editForm.netzbetreiber !== vorgang.netzbetreiber) changes.push(`Netzbetreiber auf "${editForm.netzbetreiber||'—'}" gesetzt`)
    await supabase.from('wp_vorgaenge').update({
      ...editForm, updated_at: new Date().toISOString()
    }).eq('id', vorgang.id)
    for(const c of changes) {
      await wpLogHistorie(vorgang.id, 'aenderung', `${c} — durch ${user.profile?.name||user.email}`, user.id)
    }
    await onRefresh(); await loadHistorie()
    setSaving(false)
  }

  async function handleStatusChange(neuerStatus) {
    setEditForm(f=>({...f,status:neuerStatus}))
    await supabase.from('wp_vorgaenge').update({ status: neuerStatus, updated_at: new Date().toISOString() }).eq('id', vorgang.id)
    const alt = WP_STATUS[vorgang.status]?.label||vorgang.status
    const neu = WP_STATUS[neuerStatus]?.label||neuerStatus
    await wpLogHistorie(vorgang.id, 'status', `Status von "${alt}" auf "${neu}" geändert — durch ${user.profile?.name||user.email}`, user.id)
    await onRefresh(); await loadHistorie()
  }

  async function handleUpload(e) {
    const file = e.target.files[0]
    if(!file) return
    if(file.type !== 'application/pdf'){ alert('Bitte nur PDF-Dateien hochladen!'); return }
    setUploading(true)
    const path = `${vorgang.id}/${Date.now()}_${file.name}`
    const { error: upErr } = await supabase.storage.from('wp-dokumente').upload(path, file)
    if(upErr){ alert('Upload-Fehler: '+upErr.message); setUploading(false); return }
    await supabase.from('wp_dokumente').insert([{
      vorgang_id: vorgang.id, dateiname: file.name, storage_path: path,
      dokumenttyp: dokTyp, hochgeladen_von: user.id
    }])
    await wpLogHistorie(vorgang.id, 'dokument', `"${file.name}" hochgeladen (${WP_DOKUMENT_TYPEN.find(t=>t.id===dokTyp)?.label}) — durch ${user.profile?.name||user.email}`, user.id)
    await loadDokumente(); await loadHistorie()
    setUploading(false)
    if(fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleOpenDoc(doc) {
    const { data } = await supabase.storage.from('wp-dokumente').createSignedUrl(doc.storage_path, 300)
    if(data?.signedUrl) window.open(data.signedUrl, '_blank')
  }
  async function handleDeleteDoc(doc) {
    if(!confirm(`"${doc.dateiname}" wirklich löschen?`)) return
    await supabase.storage.from('wp-dokumente').remove([doc.storage_path])
    await supabase.from('wp_dokumente').delete().eq('id', doc.id)
    await wpLogHistorie(vorgang.id, 'dokument', `"${doc.dateiname}" gelöscht — durch ${user.profile?.name||user.email}`, user.id)
    await loadDokumente(); await loadHistorie()
  }

  const modell = modelle.find(m=>m.id===editForm.modell_id)

  return (
    <div className="modal-overlay open"><div className="modal-sheet" style={{maxHeight:'92vh',overflowY:'auto'}}>
      <div className="modal-handle"/>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:8}}>
        <div>
          <div className="modal-title" style={{marginBottom:2}}>{vorgang.vorname} {vorgang.nachname}</div>
          <div style={{fontSize:'0.78rem',color:'var(--text3)'}}>Projekt {vorgang.projektnummer}</div>
        </div>
        {wpStatusBadge(editForm.status)}
      </div>

      <div className="tab-row">
        {[['daten','Daten'],['dokumente',`Dokumente (${dokumente.length})`],['historie','Historie']].map(([k,l])=>(
          <button key={k} className={`tab-btn ${tab===k?'active':''}`} onClick={()=>setTab(k)}>{l}</button>
        ))}
      </div>
      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:'0.75rem',padding:'0.6rem 0.9rem',background:editForm.prioritaet?'#fffdf5':'var(--bg)',border:editForm.prioritaet?'1.5px solid #f6c343':'1px solid var(--border2)',borderRadius:'var(--r-sm)'}}>
            <button onClick={async()=>{
              const neu=!editForm.prioritaet
              setEditForm(f=>({...f,prioritaet:neu}))
              await supabase.from('wp_vorgaenge').update({prioritaet:neu,updated_at:new Date().toISOString()}).eq('id',vorgang.id)
              await wpLogHistorie(vorgang.id,'prioritaet',neu?'Als Priorität markiert':'Priorität entfernt — durch '+(user.profile?.name||user.email),user.id)
              await onRefresh()
            }} style={{background:'none',border:'none',cursor:'pointer',fontSize:'1.3rem',padding:0,lineHeight:1}}>
              {editForm.prioritaet?'⭐':'☆'}
            </button>
            <span style={{fontSize:'0.85rem',fontWeight:600,color:editForm.prioritaet?'#7a5c00':'var(--text2)'}}>
              {editForm.prioritaet?'Als Priorität markiert':'Nicht priorisiert'}
            </span>
          </div>
      {tab==='daten'&&(
        <div style={{marginTop:'0.75rem'}}>
          <div className="form-group">
            <label>Status</label>
            <select value={editForm.status} onChange={e=>handleStatusChange(e.target.value)}>
              {Object.entries(WP_STATUS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',margin:'0.5rem 0 0.4rem'}}>Kunde</div>
          <div className="form-row">
            <div className="form-group"><label>Vorname</label><input value={editForm.vorname||''} onChange={e=>setEditForm(f=>({...f,vorname:e.target.value}))}/></div>
            <div className="form-group"><label>Nachname</label><input value={editForm.nachname||''} onChange={e=>setEditForm(f=>({...f,nachname:e.target.value}))}/></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Straße</label><input value={editForm.strasse||''} onChange={e=>setEditForm(f=>({...f,strasse:e.target.value}))}/></div>
            <div className="form-group"><label>Hausnummer</label><input value={editForm.hausnummer||''} onChange={e=>setEditForm(f=>({...f,hausnummer:e.target.value}))}/></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>PLZ</label><input value={editForm.plz||''} onChange={e=>setEditForm(f=>({...f,plz:e.target.value}))}/></div>
            <div className="form-group"><label>Ort</label><input value={editForm.ort||''} onChange={e=>setEditForm(f=>({...f,ort:e.target.value}))}/></div>
          </div>
          <div className="form-group"><label>Geburtsdatum</label><input type="date" value={editForm.geburtsdatum||''} onChange={e=>setEditForm(f=>({...f,geburtsdatum:e.target.value}))}/></div>
         <div className="form-row">
            <div className="form-group"><label>Telefon</label><input value={editForm.telefon||''} onChange={e=>setEditForm(f=>({...f,telefon:e.target.value}))}/></div>
            <div className="form-group"><label>E-Mail</label><input value={editForm.email||''} onChange={e=>setEditForm(f=>({...f,email:e.target.value}))}/></div>
          </div>

          <label style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',padding:'0.6rem 0.75rem',borderRadius:'var(--r-sm)',background:'var(--bg)',border:'1px solid var(--border2)',marginBottom:'0.75rem'}}>
            <input type="checkbox" checked={editForm.rechnungsadresse_abweichend||false} onChange={e=>setEditForm(f=>({...f,rechnungsadresse_abweichend:e.target.checked}))} style={{accentColor:'var(--blue)',width:16,height:16}}/>
            <span style={{fontSize:'0.85rem',fontWeight:500,color:'var(--dark)'}}>Rechnungsadresse weicht von der Lieferadresse ab</span>
          </label>

          {editForm.rechnungsadresse_abweichend&&(
            <div style={{background:'var(--bg)',borderRadius:'var(--r-md)',padding:'0.875rem',marginBottom:'0.75rem',border:'1px solid var(--border2)'}}>
              <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:'0.5rem'}}>Rechnungsadresse</div>
              <div className="form-group"><label>Name / Firma</label><input value={editForm.rechnung_name||''} onChange={e=>setEditForm(f=>({...f,rechnung_name:e.target.value}))}/></div>
              <div className="form-row">
                <div className="form-group"><label>Straße</label><input value={editForm.rechnung_strasse||''} onChange={e=>setEditForm(f=>({...f,rechnung_strasse:e.target.value}))}/></div>
                <div className="form-group"><label>Hausnummer</label><input value={editForm.rechnung_hausnummer||''} onChange={e=>setEditForm(f=>({...f,rechnung_hausnummer:e.target.value}))}/></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label>PLZ</label><input value={editForm.rechnung_plz||''} onChange={e=>setEditForm(f=>({...f,rechnung_plz:e.target.value}))}/></div>
                <div className="form-group"><label>Ort</label><input value={editForm.rechnung_ort||''} onChange={e=>setEditForm(f=>({...f,rechnung_ort:e.target.value}))}/></div>
              </div>
            </div>
          )}

          <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',margin:'0.75rem 0 0.4rem'}}>Wärmepumpe</div>
          <div className="form-group">
            <WaermepumpenModellSelect modelle={modelle} value={editForm.modell_id} onChange={id=>setEditForm(f=>({...f,modell_id:id}))}/>
          </div>
          <div className="form-group">
            <label>Heizstab?</label>
            <select value={editForm.heizstab?'ja':'nein'} onChange={e=>setEditForm(f=>({...f,heizstab:e.target.value==='ja'}))}>
              <option value="ja">Ja</option>
              <option value="nein">Nein</option>
            </select>
          </div>

          <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',margin:'0.75rem 0 0.4rem'}}>Projekt</div>
          <div className="form-group"><label>Projektnummer</label><input value={editForm.projektnummer||''} onChange={e=>setEditForm(f=>({...f,projektnummer:e.target.value}))}/></div>
          <div className="form-group">
            <label>Zuständige Person</label>
            <select value={editForm.zustaendig_user_id||''} onChange={e=>setEditForm(f=>({...f,zustaendig_user_id:e.target.value}))}>
              <option value="">— Keine —</option>
              {allUsers.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Netzbetreiber</label>
            <select value={editForm.netzbetreiber||''} onChange={e=>setEditForm(f=>({...f,netzbetreiber:e.target.value}))}>
              <option value="">— noch nicht zugeordnet —</option>
              {NETZBETREIBER_LISTE.map(n=><option key={n} value={n}>{n}</option>)}
            </select>
          </div>

         <div className="form-group">
            <label>Kommentar / Sonstiges</label>
            <textarea value={editForm.kommentar||''} onChange={e=>setEditForm(f=>({...f,kommentar:e.target.value}))} placeholder="Besonderheiten, Notizen, Rückfragen..."/>
          </div>

          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving?'Wird gespeichert...':'✓ Änderungen speichern'}</button>
        </div>
      )}

      {tab==='dokumente'&&(
        <div style={{marginTop:'0.75rem'}}>
          <div className="card" style={{background:'var(--bg)',marginBottom:'0.75rem'}}>
            <div style={{fontWeight:700,fontSize:'0.85rem',marginBottom:8}}>📎 PDF hochladen</div>
            <div className="form-group" style={{marginBottom:8}}>
              <select value={dokTyp} onChange={e=>setDokTyp(e.target.value)}>
                {WP_DOKUMENT_TYPEN.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <input ref={fileInputRef} type="file" accept="application/pdf" onChange={handleUpload} disabled={uploading} style={{fontSize:'0.82rem'}}/>
            {uploading&&<div style={{fontSize:'0.78rem',color:'var(--blue)',marginTop:6}}>Wird hochgeladen...</div>}
          </div>
          {dokumente.length===0?<p className="text-muted text-sm">Noch keine Dokumente hochgeladen.</p>:dokumente.map(d=>(
            <div key={d.id} className="card" style={{padding:'0.75rem 1rem',marginBottom:6}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
                <div>
                  <div style={{fontWeight:600,fontSize:'0.85rem',color:'var(--dark)'}}>{d.dateiname}</div>
                  <div style={{fontSize:'0.72rem',color:'var(--text3)',marginTop:2}}>
                    {WP_DOKUMENT_TYPEN.find(t=>t.id===d.dokumenttyp)?.label||d.dokumenttyp} · {formatDate(d.created_at.slice(0,10))} · {allUsers.find(u=>u.id===d.hochgeladen_von)?.name||'—'}
                  </div>
                </div>
              </div>
              <div style={{display:'flex',gap:6,marginTop:8}}>
                <button className="btn btn-outline btn-sm" style={{marginBottom:0}} onClick={()=>handleOpenDoc(d)}>👁️ Ansehen</button>
                <button onClick={()=>handleDeleteDoc(d)} style={{fontSize:'0.75rem',color:'var(--red)',background:'var(--red-pale)',border:'1px solid rgba(214,62,62,0.2)',borderRadius:'var(--r-sm)',cursor:'pointer',padding:'6px 12px',fontFamily:'inherit',fontWeight:600}}>🗑️ Löschen</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab==='historie'&&(
        <div style={{marginTop:'0.75rem'}}>
          {historie.length===0?<p className="text-muted text-sm">Noch keine Einträge.</p>:historie.map(h=>(
            <div key={h.id} style={{padding:'0.6rem 0',borderBottom:'1px solid var(--border)'}}>
              <div style={{fontSize:'0.72rem',color:'var(--text3)',fontWeight:600}}>{new Date(h.created_at).toLocaleString('de-DE')}</div>
              <div style={{fontSize:'0.85rem',color:'var(--dark)',marginTop:2}}>{h.beschreibung}</div>
            </div>
          ))}
        </div>
      )}

      <button className="btn btn-secondary" onClick={onClose} style={{marginTop:'0.75rem'}}>Schließen</button>
    </div></div>
  )
}

// ─── HAUPTSEITE: LISTE / FILTER / SUCHE ─────────────────────────────────────
function WaermepumpenPage({ user, allUsers, isAdmin, isBuero, isExtern }) {
  const [vorgaenge, setVorgaenge] = useState([])
  const [modelleRaw, setModelleRaw] = useState([])
  const [hersteller, setHersteller] = useState([])
  const [suche, setSuche] = useState('')
  const [filterStatus, setFilterStatus] = useState('alle')
  const [filterModell, setFilterModell] = useState('alle')
  const [filterNetzbetreiber, setFilterNetzbetreiber] = useState('alle')
  const [showNeu, setShowNeu] = useState(false)
  const [showVerwaltung, setShowVerwaltung] = useState(false)
  const [showEinladen, setShowEinladen] = useState(false)
  const [detailVorgang, setDetailVorgang] = useState(null)
  const [loading, setLoading] = useState(true)
  const [nurPrioritaet, setNurPrioritaet] = useState(false)

  useEffect(()=>{ load() },[])
  async function load() {
    const [{data:v},{data:m},{data:h}] = await Promise.all([
      supabase.from('wp_vorgaenge').select('*').order('updated_at',{ascending:false}),
      supabase.from('wp_modelle').select('*').eq('aktiv',true),
      supabase.from('wp_hersteller').select('*')
    ])
    setHersteller(h||[])
    // Namen client-seitig auflösen (siehe bekannte Supabase-Join-Probleme)
    const modelleMitName = (m||[]).map(mo=>({ ...mo, hersteller_name: (h||[]).find(x=>x.id===mo.hersteller_id)?.name||'—' }))
    setModelleRaw(modelleMitName)
    setVorgaenge(v||[])
    setLoading(false)
  }

  const gefiltert = vorgaenge.filter(v=>{
    if(filterStatus!=='alle' && v.status!==filterStatus) return false
    if(nurPrioritaet && !v.prioritaet) return false
    if(filterModell!=='alle' && v.modell_id!==filterModell) return false
    if(filterNetzbetreiber==='_offen' && v.netzbetreiber) return false
    if(filterNetzbetreiber!=='alle' && filterNetzbetreiber!=='_offen' && v.netzbetreiber!==filterNetzbetreiber) return false
    if(suche.trim()){
      const s = suche.toLowerCase()
      const text = `${v.vorname} ${v.nachname} ${v.projektnummer}`.toLowerCase()
      if(!text.includes(s)) return false
    }
    return true
  })
  const sortiert = [...gefiltert].sort((a,b) => (b.prioritaet===true) - (a.prioritaet===true))
  const offenCount = vorgaenge.filter(v=>v.status==='offen').length

  return (
    <div className="page-content">
      <div className="section-header">
        <span className="section-title">🌡️ Wärmepumpen-Anmeldung</span>
        {(isAdmin||isBuero)&&<div style={{display:'flex',gap:6}}>
          <button className="btn btn-outline btn-sm" onClick={()=>setShowEinladen(true)}>🔗 Extern einladen</button>
          <button className="btn btn-outline btn-sm" onClick={()=>setShowVerwaltung(true)}>⚙️ Verwalten</button>
        </div>}
      </div>

      {offenCount>0&&(
        <div style={{background:'#fef3c7',border:'1px solid #f6e05e',borderRadius:12,padding:'0.75rem 1rem',marginBottom:'0.75rem'}}>
          <span style={{fontSize:'0.85rem',color:'#92400e'}}>⏳ {offenCount} Vorgang{offenCount>1?'ände sind':' ist'} noch offen</span>
        </div>
      )}

      <button className="hero-btn" onClick={()=>setShowNeu(true)} style={{marginBottom:'0.75rem'}}>
        <div className="hero-icon">🌡️</div>
        <div className="hero-text">
          <div className="hero-label">Neuer Vorgang</div>
          <div className="hero-title">Wärmepumpen-Anmeldung</div>
          <div className="hero-sub">Neuen Kunden / Vorgang anlegen</div>
        </div>
        <div className="hero-arrow"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg></div>
      </button>

      <div className="form-group" style={{marginBottom:'0.5rem'}}>
        <input value={suche} onChange={e=>setSuche(e.target.value)} placeholder="Suche nach Kundenname oder Projektnummer..." style={{width:'100%',padding:'0.6rem 0.875rem',border:'1.5px solid var(--border2)',borderRadius:'var(--r-sm)',fontSize:'0.85rem',fontFamily:'inherit'}}/>
      </div>
<div style={{marginBottom:'0.5rem'}}>
        <button onClick={()=>setNurPrioritaet(p=>!p)} style={{padding:'5px 12px',borderRadius:20,border:'1.5px solid #f6c343',background:nurPrioritaet?'#f6c343':'white',color:nurPrioritaet?'#7a5c00':'#7a5c00',fontSize:'0.76rem',fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>
          ⭐ Nur Priorität {nurPrioritaet?'✓':''}
        </button>
      </div>
      <div style={{display:'flex',gap:6,marginBottom:'0.5rem',flexWrap:'wrap'}}>
        {['alle',...Object.keys(WP_STATUS)].map(s=>(
          <button key={s} onClick={()=>setFilterStatus(s)} style={{padding:'5px 12px',borderRadius:20,border:'1.5px solid var(--border2)',background:filterStatus===s?'var(--dark)':'white',color:filterStatus===s?'white':'var(--text2)',fontSize:'0.76rem',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
            {s==='alle'?'Alle':WP_STATUS[s].label}
          </button>
        ))}
      </div>
      <div className="form-group" style={{marginBottom:'0.75rem'}}>
        <label>⚡ Netzbetreiber</label>
        <select value={filterNetzbetreiber} onChange={e=>setFilterNetzbetreiber(e.target.value)}>
          <option value="alle">Alle Netzbetreiber</option>
          <option value="_offen">— noch nicht zugeordnet —</option>
          {NETZBETREIBER_LISTE.map(n=><option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      {loading?<p className="text-muted text-sm">Lädt...</p>:gefiltert.length===0?(
        <div className="empty-state">
          <div style={{fontSize:'3rem',marginBottom:12}}>🌡️</div>
          <div className="empty-title">Keine Vorgänge gefunden</div>
          <div className="empty-sub">Lege einen neuen Vorgang an oder ändere die Filter.</div>
        </div>
      ):sortiert.map(v=>{
        const modell = modelleRaw.find(m=>m.id===v.modell_id)
        const zustaendig = allUsers.find(u=>u.id===v.zustaendig_user_id)
        return (
         <div key={v.id} className="card" style={{cursor:'pointer',border:v.prioritaet?'1.5px solid #f6c343':undefined,background:v.prioritaet?'#fffdf5':undefined}} onClick={()=>setDetailVorgang(v)}>
           <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
              <div style={{flex:1}}>
                <div style={{display:'flex',alignItems:'center',gap:6}}>
                  <button onClick={async e=>{
                    e.stopPropagation()
                    const neu=!v.prioritaet
                    await supabase.from('wp_vorgaenge').update({prioritaet:neu,updated_at:new Date().toISOString()}).eq('id',v.id)
                    await wpLogHistorie(v.id,'prioritaet',neu?'Als Priorität markiert':'Priorität entfernt — durch '+(user.profile?.name||user.email),user.id)
                    await load()
                  }} style={{background:'none',border:'none',cursor:'pointer',fontSize:'1.1rem',padding:0,lineHeight:1,flexShrink:0}} title={v.prioritaet?'Priorität entfernen':'Als Priorität markieren'}>
                    {v.prioritaet?'⭐':'☆'}
                  </button>
                  <div className="font-bold" style={{color:'#0A0A44'}}>{v.vorname} {v.nachname}</div>
                </div>
                <div className="text-xs text-muted" style={{marginTop:2}}>Projekt {v.projektnummer} · {v.plz} {v.ort}</div>
                {modell&&<div className="text-xs" style={{color:'var(--blue)',marginTop:2}}>🌡️ {modell.hersteller_name} · {modell.modell}</div>}
                {zustaendig&&<div className="text-xs text-muted" style={{marginTop:2}}>👤 {zustaendig.name}</div>}
                <div className="text-xs" style={{marginTop:2,color:v.netzbetreiber?'var(--text2)':'#c05621'}}>⚡ {v.netzbetreiber||'noch nicht zugeordnet'}</div>
              </div>
              {wpStatusBadge(v.status)}
            </div>
            <div style={{marginTop:'0.6rem',paddingTop:'0.6rem',borderTop:'1px solid #e2e8f0',display:'flex',justifyContent:'space-between',alignItems:'center'}} onClick={e=>e.stopPropagation()}>
              <span className="text-xs text-muted">Zuletzt geändert: {formatDate((v.updated_at||v.created_at).slice(0,10))}</span>
              <select value={v.status} onChange={async e=>{
                const neu = e.target.value
                await supabase.from('wp_vorgaenge').update({status:neu, updated_at:new Date().toISOString()}).eq('id',v.id)
                const alt = WP_STATUS[v.status]?.label||v.status
                await wpLogHistorie(v.id, 'status', `Status von "${alt}" auf "${WP_STATUS[neu]?.label||neu}" geändert — durch ${user.profile?.name||user.email}`, user.id)
                await load()
              }} style={{padding:'4px 8px',fontSize:'0.75rem',borderRadius:'var(--r-sm)',border:'1.5px solid var(--border2)',fontFamily:'inherit'}}>
                {Object.entries(WP_STATUS).map(([k,cfg])=><option key={k} value={k}>{cfg.label}</option>)}
              </select>
            </div>
          </div>
        )
      })}

      {showNeu&&<WaermepumpenNeuModal user={user} allUsers={allUsers} modelle={modelleRaw} onClose={()=>setShowNeu(false)} onSaved={load}/>}
      {showVerwaltung&&<WaermepumpenVerwaltungModal onClose={()=>setShowVerwaltung(false)} onChanged={load}/>}
      {showEinladen&&<ExternEinladenModal user={user} onClose={()=>setShowEinladen(false)}/>}
      {detailVorgang&&<WaermepumpenDetailModal vorgang={detailVorgang} user={user} allUsers={allUsers} modelle={modelleRaw} onClose={()=>setDetailVorgang(null)} onRefresh={load}/>}
    </div>
  )
}
function ExternEinladenModal({ user, onClose }) {
  const [form, setForm] = useState({ name: '', firma: '' })
  const [saving, setSaving] = useState(false)
  const [link, setLink] = useState('')
  const [kopiert, setKopiert] = useState(false)
  const [einladungen, setEinladungen] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(()=>{ loadEinladungen() },[])

  async function loadEinladungen() {
    const { data } = await supabase.from('einladungen').select('*').order('created_at',{ascending:false})
    setEinladungen(data||[])
    setLoading(false)
  }

  async function handleErstellen() {
    if (!form.name.trim()) { alert('Bitte Name angeben!'); return }
    setSaving(true)
    const cleanName = form.name.toLowerCase().replace(/\s+/g, '.').replace(/[^a-z.]/g, '')
    const autoEmail = cleanName + '.extern@elektropees.de'
    const autoPasswort = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
    const { data, error } = await supabase.from('einladungen').insert([{
      name: form.name.trim(), firma: form.firma.trim() || null,
      rolle: 'extern', email: autoEmail, passwort: autoPasswort, erstellt_von: user.id
    }]).select().single()
    if (error) { alert('Fehler: ' + error.message); setSaving(false); return }
    setLink(`${window.location.origin}/einladen?token=${data.token}`)
    setSaving(false)
    await loadEinladungen()
  }

  async function toggleAktiv(e) {
    await supabase.from('einladungen').update({ aktiv: !e.aktiv }).eq('token', e.token)
    await loadEinladungen()
  }

  async function loeschen(e) {
    if(!confirm(`Zugang für "${e.name}" wirklich endgültig löschen?`)) return
    await supabase.from('einladungen').delete().eq('token', e.token)
    await loadEinladungen()
  }

  function kopieren(tok) {
    navigator.clipboard.writeText(`${window.location.origin}/einladen?token=${tok}`)
    setKopiert(tok)
    setTimeout(() => setKopiert(false), 2000)
  }

  return (
    <div className="modal-overlay open"><div className="modal-sheet" style={{maxHeight:'90vh',overflowY:'auto'}}>
      <div className="modal-handle"/>
      <div className="modal-title">🔗 Externe Firma einladen</div>

      {!link ? (
        <>
          <div className="form-group"><label>Name *</label><input value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="z.B. Max Deibel"/></div>
          <div className="form-group"><label>Firma (optional)</label><input value={form.firma} onChange={e=>setForm(f=>({...f,firma:e.target.value}))} placeholder="z.B. Deibel GmbH"/></div>
          <div style={{background:'#ebf8ff',border:'1px solid #bee3f8',borderRadius:8,padding:'0.6rem 0.9rem',fontSize:'0.78rem',color:'#2b6cb0',marginBottom:'0.75rem'}}>
            💡 Die Person bekommt einen Link, öffnet ihn und sieht danach ausschließlich den Wärmepumpen-Bereich — ganz ohne Eingabe von Zugangsdaten.
          </div>
          <button className="btn btn-primary" onClick={handleErstellen} disabled={saving}>{saving?'Wird erstellt...':'✓ Neuen Einladungslink erstellen'}</button>
        </>
      ) : (
        <>
          <div style={{background:'#f0fff4',border:'1px solid #9ae6b4',borderRadius:10,padding:'1rem',marginBottom:'0.75rem'}}>
            <div style={{fontSize:'0.78rem',color:'#276749',fontWeight:600,marginBottom:6}}>✓ Link erstellt — jetzt teilen:</div>
            <div style={{background:'white',border:'1px solid var(--border2)',borderRadius:8,padding:'0.6rem 0.75rem',fontSize:'0.78rem',wordBreak:'break-all',color:'var(--dark)'}}>{link}</div>
          </div>
          <button className="btn btn-primary" onClick={()=>kopieren(link.split('token=')[1])}>{kopiert?'✓ Kopiert!':'📋 Link kopieren'}</button>
          <button className="btn btn-secondary" onClick={()=>{setLink('');setForm({name:'',firma:''})}}>+ Weiteren Link erstellen</button>
        </>
      )}

      <div style={{fontSize:'0.72rem',fontWeight:700,color:'var(--text3)',textTransform:'uppercase',letterSpacing:'0.06em',margin:'1rem 0 0.5rem'}}>
        Bestehende Zugänge ({einladungen.length})
      </div>

      {loading?<p className="text-muted text-sm">Lädt...</p>:einladungen.length===0?(
        <p className="text-muted text-sm">Noch keine Einladungen erstellt.</p>
      ):einladungen.map(e=>(
        <div key={e.token} className="card" style={{padding:'0.75rem 1rem',marginBottom:6,opacity:e.aktiv?1:0.55}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
            <div>
              <div style={{fontWeight:700,fontSize:'0.88rem',color:'var(--dark)'}}>{e.name}</div>
              {e.firma&&<div style={{fontSize:'0.75rem',color:'var(--text3)'}}>{e.firma}</div>}
              <div style={{fontSize:'0.7rem',color:'var(--text3)',marginTop:2}}>
                {e.aktiv?'✓ Aktiv':'✗ Gesperrt'} · {e.benutzt?'schon geöffnet':'noch nicht geöffnet'}
              </div>
            </div>
          </div>
          <div style={{display:'flex',gap:6,marginTop:8,flexWrap:'wrap'}}>
            <button className="btn btn-outline btn-sm" style={{marginBottom:0}} onClick={()=>kopieren(e.token)}>{kopiert===e.token?'✓ Kopiert':'📋 Link kopieren'}</button>
            <button onClick={()=>toggleAktiv(e)} style={{fontSize:'0.75rem',padding:'6px 12px',borderRadius:'var(--r-sm)',border:'1px solid var(--border2)',background:'white',cursor:'pointer',fontFamily:'inherit',fontWeight:600,color:e.aktiv?'#92400e':'#276749'}}>
              {e.aktiv?'🔒 Sperren':'🔓 Entsperren'}
            </button>
            <button onClick={()=>loeschen(e)} style={{fontSize:'0.75rem',color:'var(--red)',background:'var(--red-pale)',border:'1px solid rgba(214,62,62,0.2)',borderRadius:'var(--r-sm)',cursor:'pointer',padding:'6px 12px',fontFamily:'inherit',fontWeight:600}}>
              🗑️ Löschen
            </button>
          </div>
        </div>
      ))}

      <button className="btn btn-secondary" onClick={onClose} style={{marginTop:'0.75rem'}}>Schließen</button>
    </div></div>
  )
}
export default function App() {
  const [user,setUser]=useState(null); const [loading,setLoading]=useState(true); const [page,setPage]=useState('home')
  useEffect(()=>{ if(user?.profile?.role==='extern' && page==='home') setPage('waermepumpen') }, [user, page])
  // Lager-Handy: gleich ins Lager (kein Zugriff auf Stunden, Projekte usw.)
  useEffect(()=>{ if(user?.profile?.role==='lager' && typeof window!=='undefined') window.location.replace('/lager') }, [user])
  const [baustellen,setBaustellen]=useState([]); const [stunden,setStunden]=useState([]); const [allUsers,setAllUsers]=useState([])
  const [termine,setTermine]=useState([])
  const [urlaub,setUrlaub]=useState([])
  const [showStunden,setShowStunden]=useState(false)
  const [showKrank,setShowKrank]=useState(false)
  const [showBerufsschule,setShowBerufsschule]=useState(false)
  const [projektId,setProjektId]=useState(null)
  const [stundenPreset,setStundenPreset]=useState(null)
  const [teamBs,setTeamBs]=useState(null)
  const [installPrompt,setInstallPrompt]=useState(null)
  const [showInstallBanner,setShowInstallBanner]=useState(false)

  useEffect(()=>{
    if(typeof window!=='undefined'&&window.localStorage.getItem('pwa_banner_dismissed')) return
    const handler = e => { e.preventDefault(); setInstallPrompt(e); setShowInstallBanner(true) }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  },[])

  useEffect(()=>{
    // Microsoft OAuth Token aus URL-Hash parsen (nach Redirect)
    if(typeof window !== 'undefined') {
      const hash = window.location.hash
      if(hash && hash.includes('access_token')) {
        const p = new URLSearchParams(hash.substring(1))
        const token = p.get('access_token')
        const exp = p.get('expires_in')
        const state = p.get('state')
        if(token && state === 'outlook_sync') {
          saveMsToken(token, parseInt(exp)||3600)
          window.history.replaceState({}, document.title, window.location.pathname)
          const redirectTo = window.localStorage.getItem('ms_redirect_to')
          window.localStorage.removeItem('ms_redirect_to')
          if(redirectTo) setPage(redirectTo)
        }
      }
    }
    supabase.auth.getSession().then(async({data:{session}})=>{
      if(session?.user){const {data:profile}=await supabase.from('profiles').select('*').eq('id',session.user.id).single(); setUser({...session.user,profile})}
      setLoading(false)
    })
  },[])
  useEffect(()=>{if(user)loadData()},[user])
  useEffect(()=>{
    if(!user)return
    const interval=setInterval(()=>loadData(),30000)
    return ()=>clearInterval(interval)
  },[user])

  async function loadData() {
    const [{data:bs},{data:st},{data:users},{data:term},{data:ua}]=await Promise.all([
      supabase.from('baustellen').select('*').order('created_at',{ascending:false}).limit(1000),
      supabase.from('stunden').select('*, profiles(name), baustellen(name)').order('datum',{ascending:false}).limit(2000),
      supabase.from('profiles').select('*'),
      supabase.from('termine').select('*').order('datum',{ascending:true}).limit(500),
      supabase.from('urlaubsantraege').select('id,user_id,von_datum,bis_datum,status').limit(2000)
    ])
    setBaustellen(bs||[]); setStunden(st||[]); setAllUsers(users||[]); setTermine(term||[])
    // Nur überschreiben, wenn die Abfrage geklappt hat — sonst bliebe bei einem Fehler Urlaub fälschlich "ungenommen"
    if(ua) setUrlaub(ua)
  }
  async function handleLogout(){await supabase.auth.signOut(); setUser(null); setPage('home')}
  async function handleDelete(id) {
    const fotoDateien=await PRJD.fotoPfadeEinesEintrags(id) // Projekt-Fotos des Eintrags (leer, wenn es keine gibt)
    const {error:delErr}=await supabase.from('stunden').delete().eq('id',id)
    if(!delErr&&fotoDateien.length) PRJD.loescheFotoDateien(fotoDateien)
    await loadData()
  }
  async function handleInstall() {
    if(!installPrompt)return
    installPrompt.prompt()
    const result = await installPrompt.userChoice
    if(result.outcome==='accepted') setShowInstallBanner(false)
  }

  if(loading)return <div className="loading">App wird geladen...</div>
  if(!user)return <LoginPage onLogin={u=>{setUser(u)}}/>
  const isAdmin=user.profile?.role==='admin'
  const isBuero=user.profile?.role==='buero'
  const isAzubi=user.profile?.role==='azubi'
  const isExtern=user.profile?.role==='extern'
  const kannTeam=isAdmin||user.profile?.role==='mitarbeiter' // Stunden für mehrere erfassen: Chef und Monteure (Büro/Azubi/Extern nicht)
  const ausstehendCount=stunden.filter(s=>s.freigabe_status==='ausstehend').length
  const projektBs=baustellen.find(b=>b.id===projektId)
  const oeffneProjekt=id=>{setProjektId(id);setPage('projekt')}
  const erfasseFuer=id=>{setStundenPreset(id);setShowStunden(true)}
  const kalenderBadge=termine.filter(t=>{const d=new Date(t.datum);const diff=(d-new Date())/(1000*60*60*24);return diff>=0&&diff<=2&&(t.zugewiesen_an?.includes(user.id)||t.erstellt_von===user.id)}).length
  return (
    <div className="app-container">
      {showInstallBanner&&(
        <div className="pwa-banner">
          <span>📱 App auf Homescreen installieren</span>
          <div style={{display:'flex',gap:'0.5rem',alignItems:'center'}}>
            <button className="pwa-btn" onClick={handleInstall}>Installieren</button>
            <button className="pwa-close" onClick={()=>{setShowInstallBanner(false);if(typeof window!=='undefined')window.localStorage.setItem('pwa_banner_dismissed','1')}}>✕</button>
          </div>
        </div>
      )}
      <div style={{background:'var(--dark)',padding:'6px 14px',display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
        <img src="/logo.png" alt="Elektro Pees" style={{height:'36px',width:'auto',maxWidth:'140px',objectFit:'contain'}} onError={e=>{e.target.outerHTML='<div style="color:white;font-size:0.9rem;font-weight:700">Elektro Pees</div>'}}/>
        <div style={{display:'flex',alignItems:'center',gap:6,flex:1,justifyContent:'flex-end'}}>
          <div style={{width:28,height:28,borderRadius:'50%',background:'linear-gradient(135deg,var(--blue),var(--blue-light))',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.7rem',fontWeight:700,color:'white',flexShrink:0}}>
            {(user.profile?.name||user.email).split(' ').map(n=>n[0]).join('').toUpperCase().slice(0,2)}
          </div>
          <div style={{display:'flex',flexDirection:'column',lineHeight:1.2}}>
            <span style={{color:'rgba(255,255,255,0.9)',fontSize:'0.8rem',fontWeight:600}}>{(user.profile?.name||user.email).split(' ')[0]}</span>
            <span style={{color:'rgba(255,255,255,0.4)',fontSize:'0.6rem'}}>{user.profile?.role==='admin'?'Admin':user.profile?.role==='buero'?'Büro':user.profile?.role==='azubi'?'Azubi':'Monteur'}</span>
          </div>
          <button onClick={loadData} style={{width:30,height:30,background:'rgba(255,255,255,0.08)',border:'1px solid rgba(255,255,255,0.12)',color:'rgba(255,255,255,0.6)',borderRadius:6,cursor:'pointer',fontSize:'0.9rem',display:'flex',alignItems:'center',justifyContent:'center',marginLeft:4}}>↻</button>
          <button onClick={handleLogout} style={{height:30,padding:'0 10px',fontSize:'0.72rem',background:'rgba(255,255,255,0.1)',border:'1px solid rgba(255,255,255,0.15)',color:'rgba(255,255,255,0.7)',borderRadius:6,cursor:'pointer',fontFamily:'inherit',fontWeight:500}}>Abmelden</button>
        </div>
      </div>
      {/* ── UI/UX-Rework: max. 4 Haupt-Tabs (+ Admin für Admin/Büro) ──────────
          "Counter" (Material-Zähler) lebt jetzt in Baustellen → Detail.
          "Urlaub" und "Ausbildungsheft/Heft" leben jetzt in Profil (Selbstbedienung)
          bzw. im Admin-Menü (Freigabe/Signatur) — keine eigenen Top-Level-Tabs mehr.
          Das Ausblenden der Navigation ersetzt keine Server-Rechte: alle Supabase-
          RLS-Policies und Rollen-Prüfungen in den Unterseiten bleiben unverändert. */}
      {page==='home'&&<HomePage user={user} allUsers={allUsers} stunden={stunden} baustellen={baustellen} termine={termine} onStunden={()=>{setStundenPreset(null);setShowStunden(true)}} onDelete={handleDelete} isAdmin={isAdmin} isBuero={isBuero} onKrank={()=>setShowKrank(true)} onBerufsschule={()=>setShowBerufsschule(true)} onProjekt={oeffneProjekt} onErfassenProjekt={erfasseFuer} onTeamProjekt={kannTeam?setTeamBs:null}/>}
      {page==='baustellen'&&<BaustellenPage baustellen={baustellen} stunden={stunden} isAdmin={isAdmin} isBuero={isBuero} onRefresh={loadData} user={user} allUsers={allUsers} onProjekt={oeffneProjekt}/>}
      {page==='projekt'&&!isExtern&&(projektBs
        ?<ProjektPage baustelle={projektBs} user={user} allUsers={allUsers} stunden={stunden} isAdmin={isAdmin} isBuero={isBuero} onBack={()=>setPage('baustellen')} onErfassen={()=>erfasseFuer(projektBs.id)} onTeam={kannTeam?setTeamBs:null} onRefresh={loadData}/>
        :<div className="page-content"><p className="text-muted text-sm">Projekt nicht gefunden.</p><button className="btn btn-secondary" onClick={()=>setPage('baustellen')}>‹ Zu den Baustellen</button></div>)}
      {page==='profil'&&<ProfilPage user={user} stunden={stunden} baustellen={baustellen} allUsers={allUsers} urlaub={urlaub} isAdmin={isAdmin} isBuero={isBuero} setPage={setPage} onLogout={handleLogout} installAvailable={!!installPrompt} onInstall={handleInstall}/>}
      {page==='kalender'&&<KalenderPage user={user} baustellen={baustellen} allUsers={allUsers} isAdmin={isAdmin} isBuero={isBuero}/>}
      {page==='admin'&&(isAdmin||isBuero)&&<AdminPage stunden={stunden} baustellen={baustellen} allUsers={allUsers} urlaub={urlaub} onRefresh={loadData} currentUser={user} isAdmin={isAdmin}/>}
      {page==='waermepumpen'&&(isAdmin||isBuero||isExtern)&&<WaermepumpenPage user={user} allUsers={allUsers} isAdmin={isAdmin} isBuero={isBuero} isExtern={isExtern}/>}
      {teamBs&&kannTeam&&<TeamErfassung baustelle={teamBs} user={user} allUsers={allUsers} isAdmin={isAdmin} onClose={()=>setTeamBs(null)} onSaved={loadData}/>}
      {showStunden&&<StundenModal user={user} baustellen={baustellen} onClose={()=>{setShowStunden(false);setStundenPreset(null)}} onSaved={loadData} isBuero={isBuero} presetBaustelleId={stundenPreset}/>}
      {showKrank&&<KrankModal user={user} baustellen={baustellen} onClose={()=>setShowKrank(false)} onSaved={loadData}/>}
      {showBerufsschule&&<AbwesenheitModal user={user} typen={['berufsschule']} baustellen={baustellen} onClose={()=>setShowBerufsschule(false)} onSaved={loadData}/>}
      <nav className="bottom-nav">
        {!isExtern&&<button className={`nav-item ${page==='home'?'active':''}`} onClick={()=>setPage('home')}><IconHome/><span>Start</span></button>}
        {!isExtern&&<button className={`nav-item ${page==='baustellen'||page==='projekt'?'active':''}`} onClick={()=>setPage('baustellen')}><IconHardHat/><span>Baustellen</span></button>}
        {!isExtern&&<button className={`nav-item ${page==='kalender'?'active':''}`} onClick={()=>setPage('kalender')} style={{position:'relative'}}>
          <IconKalender/>
          {kalenderBadge>0&&<span style={{position:'absolute',top:4,right:'50%',transform:'translateX(8px)',background:'#d69e2e',color:'white',borderRadius:'50%',width:16,height:16,fontSize:'0.6rem',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700}}>{kalenderBadge}</span>}
          <span>Kalender</span>
        </button>}
        {!isExtern&&<button className={`nav-item ${page==='profil'?'active':''}`} onClick={()=>setPage('profil')}><IconUser/><span>Profil</span></button>}
        {isExtern&&(
          <button className={`nav-item ${page==='waermepumpen'?'active':''}`} onClick={()=>setPage('waermepumpen')}>
            <span style={{fontSize:'1.2rem',lineHeight:1}}>🌡️</span><span>Wärmepumpe</span>
          </button>
        )}
        {!isExtern&&(isAdmin||isBuero)&&(
          <button className={`nav-item ${page==='admin'?'active':''}`} onClick={()=>setPage('admin')} style={{position:'relative'}}>
            <IconStar/>
            {ausstehendCount>0&&<span style={{position:'absolute',top:4,right:'50%',transform:'translateX(8px)',background:'#e53e3e',color:'white',borderRadius:'50%',width:16,height:16,fontSize:'0.6rem',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700}}>{ausstehendCount}</span>}
            <span>Admin</span>
          </button>
        )}
      </nav>
    </div>
  )
}
