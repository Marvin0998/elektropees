// Bezeichnungen/Einheiten der Material-Counter (Anzeige in der App und im Arbeitsnachweis-PDF)
export const LABELS_B = {steckdose:'Steckdose',rahmen1:'1-Fach Rahmen',rahmen2:'2-Fach Rahmen',rahmen3:'3-Fach Rahmen',rahmen4:'4-Fach Rahmen',rahmen5:'5-Fach Rahmen',wechsel:'Aus/Wechselschalter',kontroll:'Kontrollschalter',serien:'Serienschalter',kreuz:'Kreuzschalter',netzwerk:'Netzwerkdose',sat:'Sat-Dose'}
export const LABELS_W = {m16:'M16 Rohr',m20:'M20 Rohr',m25:'M25 Rohr',m32:'M32 Rohr',m40:'M40 Rohr',m50:'M50 Rohr',kk2030:'Kabelkanal 20×30',kk4040:'Kabelkanal 40×40',kk4060:'Kabelkanal 40×60',ap1:'AP-Steckdose 1-fach',ap2:'AP-Steckdose 2-fach',ap3:'AP-Steckdose 3-fach',k315:'Kabel 3×1,5mm²',k515:'Kabel 5×1,5mm²',k54:'Kabel 5×4mm²',k54nyy:'Kabel 5×4 NYY',k2bus:'2×0,75 Bus',k510:'Kabel 5×10mm²',verteiler:'AP-Verteiler 4-reihig',vtuer:'Tür für AP-Verteiler',fi:'FI-Schalter 4-pol 40A 30mA Typ B+',phasen:'Phasenschiene',ls1:'LS-Schalter C16 1-polig',ls3:'LS-Schalter C16 3-polig',relais:'Schaltrelais',pauschal:'Verdrahtung Kleinverteiler (pauschal)'}
export const UNITS_W = {m16:'m',m20:'m',m25:'m',m32:'m',m40:'m',m50:'m',kk2030:'m',kk4040:'m',kk4060:'m',ap1:'Stk',ap2:'Stk',ap3:'Stk',k315:'m',k515:'m',k54:'m',k54nyy:'m',k2bus:'m',k510:'m',verteiler:'Stk',vtuer:'Stk',fi:'Stk',phasen:'Stk',ls1:'Stk',ls3:'Stk',relais:'Stk',pauschal:'Stk'}

// Anzeige-Reihenfolge wie im Angebotserfassungsbogen (Kabelwege → Kabel → Verteilung → Andere Materialien).
// Nicht aufgeführte Schlüssel kommen danach in ihrer bisherigen Reihenfolge, eigene Posten ganz am Ende.
export const REIHENFOLGE_W = ['m16','m20','m25','m32','m40','m50','kk4040','kk2030','kk4060','k315','k515','k54','k510','k54nyy','k2bus','verteiler','vtuer','fi','phasen','ls1','ls3','relais','pauschal','ap3','ap1','ap2']
export function sortiereCounter(eintraege, mode) {
  const reihe = mode === 'waermepumpe' ? REIHENFOLGE_W : []
  const pos = k => { const i = reihe.indexOf(k); return i < 0 ? reihe.length : i }
  return eintraege.map((e, n) => [e, n]).sort((a, b) => pos(a[0][0]) - pos(b[0][0]) || a[1] - b[1]).map(x => x[0])
}
