// Finds districts, streets and places by name. places.py writes the list, search.js shows the results.

// What people here call the kinds of places. Their labels in the list are English.
const GERMAN={'Beer garden':'Biergarten Gasthaus','Bakery':'Bäckerei','Bank':'Geldautomat','ATM':'Geldautomat Bankomat','Beauty salon':'Kosmetik Nagelstudio','Bike shop':'Fahrrad','Bookshop':'Buchhandlung','Bus stop':'Bushaltestelle Haltestelle',
  'Butcher':'Metzgerei Metzger','Car repair':'Autowerkstatt','Church':'Kirche','Clothes shop':'Kleidung Mode','Convenience store':'Laden','Dentist':'Zahnarzt','Department store':'Kaufhaus','Doctor':'Arzt Ärztin Praxis',
  'Drinks market':'Getränkemarkt','Driving school':'Fahrschule','Drugstore':'Drogerie','EV charging':'Ladesäule Ladestation','Fire station':'Feuerwehr','Florist':'Blumen','Football pitch':'Fußballplatz Bolzplatz',
  'Funeral director':'Bestattung','Gym':'Fitnessstudio','Hairdresser':'Friseur','Horse riding':'Reitplatz','Ice cream':'Eisdiele Eis','Ice rink':'Eisstadion','Kindergarten':'Kita','Library':'Bücherei Bibliothek','Market':'Wochenmarkt',
  'Optician':'Optiker Brillen','Petrol station':'Tankstelle','Pharmacy':'Apotheke','Physiotherapist':'Physiotherapie Krankengymnastik','Playground':'Spielplatz','Police':'Polizei','Post office':'Post Paket','Pub':'Kneipe',
  'Public toilet':'Toilette WC','Restaurant':'Gaststätte','School':'Schule','Sports hall':'Turnhalle','Supermarket':'Supermarkt Lebensmittel','Swimming pool':'Hallenbad Schwimmbad','Takeaway':'Imbiss','Tennis court':'Tennisplatz',
  'Chapel':'Kapelle Kirche','Former church':'Kirche','Ruin':'Ruine','Monument':'Denkmal','Village centre':'Dorfplatz Ortsmitte Kirche','Estate':'Gutshof Gut','Fire service school':'Feuerwehr Schule','Power station':'Kraftwerk Erdwärme',
  'New quarter':'Neubau Wohnungen','Square':'Platz','Cemetery':'Friedhof','Events venue':'Veranstaltung Konzert Theater','Adult education':'VHS Volkshochschule','Animal shelter':'Tierheim','Bridge':'Brücke','Factory':'Fabrik Firma',
  'Public utility':'Stadtwerke','Recycling centre':'Wertstoffhof Müll','Civil protection':'Technisches Hilfswerk','Depot':'Bauhof',
  'Town hall':'Rathaus Stadtverwaltung','Travel agency':'Reisebüro','Vet':'Tierarzt'}
// Shown before anyone types, at most two of a kind.
const LANDMARKS=['Town hall','Market','Museum','Library','Church','Swimming pool','Ice rink'], SHOWN=6
// Minor kinds come last among equals: whoever types Rathaus does not mean the bus stop.
const MINOR=['Bus stop','EV charging','ATM','Public toilet']
const KINDS=['districts','streets','places'], WORTH={EXACT:0,BEGINS:1,WORD:2,WORDS:3,WITHIN:4,ABOUT:5,NEARLY:6}

// One spelling for all ways to type a name: ä, ae and a, ß and ss, Straße, strasse and str. become the same.
export function fold(text){
  return text.toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/[̀-ͯ'’‘´`]/g,'').replace(/([aou])e/g,'$1')
    .replace(/[^a-z0-9]+/g,' ').trim().replace(/str(as{0,2}e?)?(?= |$)/g,'str')
}
// The name without spaces, and where its words begin in there.
function pack(text){
  const words=fold(text).split(' '), starts=[]
  let whole=''
  for(const word of words){starts.push(whole.length);whole+=word}
  return {words,starts,whole}
}
export function readPlaces(data){
  return KINDS.flatMap(group=>data[group].map(([name,note,id,...rest])=>{
    const kind=note.split(' · ')[0]
    return {name,note,group,kind,view:rest.slice(0,6),more:rest[6] ?? {},link:`#${group.slice(0,-1)}=${id}`,...pack(name),about:pack([name,note,GERMAN[kind] ?? GERMAN[name] ?? ''].join(' ')).words}
  }))
}
// Is a the beginning of b, apart from a few slips? Counts wrong, missing, extra and swapped letters.
function slips(a,b,most){
  let before=[], row=Array.from({length:Math.min(b.length,a.length+most)+1},(_,j)=>j)
  for(let i=1;i<=a.length;i++){
    const next=[i]
    for(let j=1;j<row.length;j++){
      next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1))
      if(i>1 && j>1 && a[i-1]===b[j-2] && a[i-2]===b[j-1]) next[j]=Math.min(next[j],before[j-2]+1)
    }
    if(Math.min(...next)>most) return most+1
    before=row
    row=next
  }
  return Math.min(...row)
}
const leads=(asked,words)=>asked.every(word=>words.some(other=>other.startsWith(word)))
function rate(entry,{words,whole}){
  if(entry.whole===whole) return WORTH.EXACT
  if(entry.whole.startsWith(whole)) return WORTH.BEGINS
  if(entry.starts.some(at=>entry.whole.startsWith(whole,at))) return WORTH.WORD
  if(leads(words,entry.words)) return WORTH.WORDS
  if(whole.length>2 && entry.whole.includes(whole)) return WORTH.WITHIN
  if(leads(words,entry.about)) return WORTH.ABOUT
  const most=whole.length<4?0:whole.length<8?1:2
  return most && entry.starts.some(at=>slips(whole,entry.whole.slice(at),most)<=most)?WORTH.NEARLY:null
}
// The best results first. Streets and places that fit equally well take turns, so that neither hides the other.
export function find(entries,text){
  const asked=pack(text)
  if(!asked.whole) return []
  // The list knows no single houses. With a number the street is meant, or a place at that address.
  const bare=/ \d+ ?[a-z]?$/.test(fold(text))?pack(fold(text).replace(/ \d+ ?[a-z]?$/,'')):asked
  const hits=entries.map(entry=>({entry,worth:rate(entry,entry.group==='streets'?bare:asked)})).filter(hit=>hit.worth!==null)
  // Similar spellings only help when the one typed does not exist.
  const sure=hits.filter(hit=>hit.worth<WORTH.ABOUT), kept=sure.length?hits.filter(hit=>hit.worth<WORTH.NEARLY):hits
  const minor=hit=>MINOR.includes(hit.entry.kind)?1:0
  kept.sort((a,b)=>a.worth-b.worth || minor(a)-minor(b) || a.entry.whole.length-b.entry.whole.length || a.entry.name.localeCompare(b.entry.name,'de') || a.entry.note.localeCompare(b.entry.note,'de'))
  const turn=new Map
  for(const hit of kept){
    const key=hit.worth+hit.entry.group, n=turn.get(key) ?? 0
    turn.set(key,n+1)
    hit.turn=hit.entry.group==='districts'?-1:n*2+(hit.entry.group==='places'?1:0)
  }
  return kept.sort((a,b)=>a.worth-b.worth || a.turn-b.turn).map(hit=>hit.entry)
}
// What the list offers before anyone types, as titles with entries.
export function browse(entries){
  const districts=entries.filter(e=>e.group==='districts'), places=entries.filter(e=>e.group==='places'), water=e=>e.kind.startsWith('River')
  return [['Districts',districts.filter(e=>!water(e))],['Rivers',districts.filter(water)],
    ['Landmarks',LANDMARKS.flatMap(kind=>places.filter(e=>e.kind===kind).slice(0,2)).slice(0,SHOWN)]].filter(([,list])=>list.length)
}
