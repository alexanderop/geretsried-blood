// Matching and ranking of the search, on a small list of its own, and what places.py has written for the map.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fold,readPlaces,find,browse} from './host/find.js'
import {TILE} from './host/names.js'
const read=async name=>JSON.parse(await readFile(new URL('./'+name,import.meta.url)))
const view=[0,0,0,0,.5,60]
const entries=readPlaces({
  districts:[['Gartenberg','District','gartenberg',...view],['Isar','River or canal','isar',...view]],
  streets:[['Böhmerwaldstraße','Street'],['Egerlandstraße','Street'],['Elbestraße','Street'],['Fasanenweg','Street'],['Am Forst','Street'],['Karl-Lederer-Platz','Street'],['Prießnitzweg','Street'],['Rübezahlstraße','Street'],
    ['Sudetenstraße','Street in Geretsried'],['Sudetenstraße','Street in Gelting']].map(([name,note],k)=>[name,note,'s'+k,...view]),
  places:[['Rathaus B11','Bus stop · Karl-Lederer-Platz'],['Rathaus Geretsried','Town hall · Karl-Lederer-Platz 1'],['Geretsrieder Grüner Markt','Market · Karl-Lederer-Platz'],['Playground','Johannisplatz'],['Playground','Kirchplatz'],
    ["Schmid-Bäck'",'Café · Egerlandstraße 47b'],["Schmid-Bäck'",'Bakery · Schlesische Straße 11'],['C&A','Clothes shop · Karl-Lederer-Platz'],['Rossmann','Drugstore · BGZ 2 Passage'],['Fasanenweg','Bus stop · Egerlandstraße'],
    ['Elektro Meier','Electronics shop · Elbestraße 4'],['Eis Elena','Ice cream · Elbestraße 5'],['Iris Apotheke','Pharmacy · Egerlandstraße 76']].map(([name,note],k)=>[name,note,'p'+k,...view])
})
const names=text=>find(entries,text).map(e=>e.name), first=text=>names(text)[0], notes=text=>find(entries,text).map(e=>e.note)

// Case, umlauts, ß, short forms, hyphens and spaces make no difference, and every beginning of a word counts.
for(const text of ['Böhmerwaldstraße','böhmerwaldstrasse','BOEHMERWALDSTR.','bohmerwaldstr','Böhmerwald Straße','boehmer-wald-str','Böhmerwaldstras','bohm']) assert.equal(first(text),'Böhmerwaldstraße',text)
for(const text of ['karl lederer platz','karlledererplatz','Karl-Lederer','lederer']) assert.equal(first(text),'Karl-Lederer-Platz',text)
for(const text of ['priessnitz','prießnitz','PRIESSNITZWEG']) assert.equal(first(text),'Prießnitzweg',text)
for(const text of ['rubezahl','ruebezahl','Rübezahl']) assert.equal(first(text),'Rübezahlstraße',text)
assert.equal(first('gruner markt'),'Geretsrieder Grüner Markt')
assert.equal(first('amforst'),'Am Forst')
assert.equal(first('c&a'),'C&A')
assert.equal(first('schmid bäck'),"Schmid-Bäck'")
assert.equal(fold('Straße')===fold('Strasse') && fold('Str.')===fold('straße'),true)
// Small slips, but only when nothing fits exactly.
for(const [text,name] of [['fasnenweg','Fasanenweg'],['egerlnadstrasse','Egerlandstraße'],['rosman','Rossmann'],['böhmerwladstrase','Böhmerwaldstraße']]) assert.equal(first(text),name,text)
assert.deepEqual(names('elbestraße').filter(n=>n==='Egerlandstraße'),[])
assert.deepEqual(names('xyzzy'),[])
assert.deepEqual(names(' - '),[])
// Exact before beginning before middle. The town hall comes before its bus stop.
assert.equal(first('rathaus'),'Rathaus Geretsried')
assert.ok(names('forst').includes('Am Forst') && names('platz')[0]==='Karl-Lederer-Platz')
assert.ok(names('wald').includes('Böhmerwaldstraße'))
// Streets and places are both among the first.
assert.deepEqual(find(entries,'el').slice(0,3).map(e=>e.group),['streets','places','places'])
assert.deepEqual(find(entries,'fasanenweg').map(e=>e.group),['streets','places'])
// Entries of the same name can be told apart.
assert.deepEqual(notes('sudetenstr'),['Street in Gelting','Street in Geretsried'])
assert.deepEqual(notes('spielplatz kirch'),['Kirchplatz'])
// Kinds in both languages, and addresses.
assert.equal(first('apotheke'),'Iris Apotheke')
assert.equal(first('drogerie'),'Rossmann')
assert.equal(first('bakery'),"Schmid-Bäck'")
assert.deepEqual(names('Egerlandstr. 76'),['Egerlandstraße','Iris Apotheke'])
assert.deepEqual(names('Elbestraße 12a'),['Elbestraße'])
assert.deepEqual(browse(entries).map(([title,list])=>[title,list.length]),[['Districts',1],['Rivers',1],['Landmarks',2]])

// The files for the website and for the single page.
const {places:landmarks}=await read('src/data/towns/geretsried-landmarks.json'), names2=(list,text)=>find(list,text).map(e=>e.name)
const tiles=(await read('tiles.json')).map(t=>t.at), town=await read('src/data/towns/geretsried.json')
for(const [file,allowed] of [['places.json',tiles],['places.centre.json',tiles.slice(0,1)]]){
  const data=await read(file), list=readPlaces(data), on=new Set(allowed.map(String)), at=(x,z)=>[Math.round(x/TILE),Math.round(z/TILE)].join()
  assert.ok(data.districts.length && data.streets.length && data.places.length,file+' has a list of every kind')
  assert.equal(new Set(list.map(e=>e.link)).size,list.length,file+' has a link twice')
  assert.equal(new Set(list.map(e=>e.name+'/'+e.note)).size,list.length,file+' has two entries that look the same')
  for(const {name,view} of list){
    const [x,z,h,heading,pitch,distance]=view
    assert.ok(view.length===6 && view.every(Number.isFinite),name)
    // Fronts and middles of houses may lie a little beyond the border.
    assert.ok([-40,0,40].some(dx=>[-40,0,40].some(dz=>on.has(at(x+dx,z+dz)))),`${name} is not on the map of ${file}`)
    assert.ok(h>=0 && h<20 && Math.abs(heading)<=Math.PI+.01 && pitch>.3 && pitch<1.3 && (name==='Königsdorfer Alm'?distance===25:distance>=50 && distance<=800),name)
  }
  // What the labels need, see survey/labels.py.
  for(const {name,group,more} of list){
    if(group!=='districts') assert.ok(Number.isInteger(more.rank) && more.rank>0 && more.rank<=100,name+' has no rank')
    if(group==='places') assert.ok(more.kind,name+' has no category')
    if(group==='streets') assert.ok(more.lines.length,name+' has no course')
    for(const line of more.lines ?? []){
      assert.ok(line.length>3 && line.length%2===0 && line.every(Number.isInteger),name)
      for(let i=0;i<line.length;i+=2) assert.ok([-1,0,1].some(dx=>[-1,0,1].some(dz=>on.has(at(line[i]+dx,line[i+1]+dz)))),`${name} leaves the map of ${file}`)
    }
  }
  // Every district whose middle has a tile is offered, and no other.
  assert.deepEqual(data.districts.map(d=>d[0]),town.districts.filter(d=>on.has(at(d.x-54,253-d.y))).map(d=>d.name))
  for(const query of ['Königsdorfer Alm','koenigsdorfer alm','biergarten']){
    const alm=find(list,query).find(entry=>entry.link==='#place=koenigsdorfer-alm')
    assert.equal(alm?.name,file==='places.json'?'Königsdorfer Alm':undefined)
  }
  // Every sight is a place with a picture. In the single file some of them are left.
  const sights=(await read('sights.json')).flatMap(([,list])=>list), there=sights.filter(([id])=>list.some(e=>e.link==='#place='+id))
  assert.ok(file==='places.json'?there.length===sights.length:there.length>2,file+' lacks sights')
  await Promise.all(sights.map(([id])=>readFile(new URL(`./sights/${id}.webp`,import.meta.url))))
  // Whatever survey/landmarks.py adds can be found by its name, and by what people call its kind.
  if(file==='places.json'){
    for(const {id,name} of landmarks) assert.ok(find(list,name).some(e=>e.link==='#place='+id),name+' cannot be found')
    for(const [text,name] of [['kapelle','Nikolauskapelle'],['friedhof','Waldfriedhof Geretsried'],['vhs','Volkshochschule Geretsried'],['tierheim','Josefa-Burger-Tierheim'],['kraftwerk','Geothermie Geretsried (Eavor)']]) assert.ok(names2(list,text).includes(name),text)
  }
  const start=performance.now()
  for(let i=0;i<20;i++) find(list,'egerlandstrase')
  assert.ok((performance.now()-start)/20<20,'A key press must not hold up a frame')
  console.log(file,data.districts.length,'districts',data.streets.length,'streets',data.places.length,'places')
}
