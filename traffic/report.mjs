// What plan.mjs says about its progress, with the seconds since it began.
const began=performance.now(), say=(...words)=>console.log(...words,`(${((performance.now()-began)/1000).toFixed(1)} s)`)
const middles=lines=>lines.map(l=>l.at(l.length/2).map(Math.round).join()).join(' ')

export const report={
  wave:(post,shift)=>say('Green wave at',Math.round(post.x)+','+Math.round(post.z)+':',shift+' s later'),
  stops:({all,called,lost})=>say('Bus stops:',all,'on the map,',called,'with a bus,',lost.length,'without a street for it:',lost.map(s=>s.name+' '+s.at.map(Math.round).join()).join('; ')),
  noBus:({ref,to},why)=>say('Bus',ref,'to',to,'cannot run:',why),
  fault:({ref,to},[[at,what]])=>say('Bus',ref,'to',to,'finds',what,'at',at.map(Math.round).join()),
  bus:({ref,to,stops},{halts,lost,seconds})=>say('Bus',ref,'to',to+':',halts,'of',stops.length,'mapped stops, those beyond the map included,',Math.round(seconds/60),'minutes.',lost.length?'Not matched: '+lost.map(s=>s.name).join(', '):''),
  jam:(places,cars)=>say('Main roads: not settled with',cars,'on the way. Left out:',places.map(p=>p.map(Math.round).join()).join(' ')),
  settled:(rounds,hardest)=>say('Main roads: every ten minutes are the same after',rounds,'rounds. Hardest braking',hardest.toFixed(2),'m/s²'),
  passengers:(people,calls)=>say('Passengers:',people,'walks to and from a bus. Waiting per stop:',calls.map(c=>c.name+' '+c.count).join(', ')),
  // count holds the number of cars per lane.
  junction:(lanes,count)=>say('Junction:',lanes.map(l=>`${l.name} ${count.get(l)}/${l.share}`).join(', ')),
  mainRoads:(lanes,count)=>say('Main roads:',lanes.map(l=>count.get(l)).join(' ')),
  through:(junction,main,town,count)=>say('Junction:',junction.map(l=>count.get(l)).join(' '),'Main roads:',main.map(l=>count.get(l)).join(' '),'Through the town:',town.map(l=>count.get(l)).join(' ')),
  residents:(drives,houses,perTile)=>say('Residents:',drives,'of',houses,'drives, per tile',[...perTile].map(([k,n])=>k+': '+n).join('; ')),
  customers:(name,cars,bays)=>say('Customers at',name+':',cars,'cars for',bays,'free bays'),
  shopping:(done,lost)=>say('Shopping:',done,'customers,',lost,'stay in their car'),
  sideStreets:(drives,empty)=>say('Other streets:',drives,'drives. Without traffic:',middles(empty.map(l=>l.line))),
  paths:(users,paths,lonely)=>say('Paths:',users.filter(p=>p.kind===1).length,'riders,',users.filter(p=>p.kind===2).length,'walkers.',lonely.length,'of',paths,'path sections without anyone:',middles(lonely.map(e=>e.line)))
}
