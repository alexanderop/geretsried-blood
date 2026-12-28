// Opening hours as OpenStreetMap writes them, such as Mo-Fr 08:00-12:00,13:00-18:00; Sa off, as rows for people.
const DAYS={Mo:'Mon',Tu:'Tue',We:'Wed',Th:'Thu',Fr:'Fri',Sa:'Sat',Su:'Sun',PH:'Holidays'}

// Pairs of days and times. Free text comes without days.
export function readHours(text){
  if(text==='24/7') return [['Every day','Open 24 hours']]
  const rows=[]
  // A comma may also stand between two days or two times. A new rule begins with a day or a remark.
  for(const rule of text.replace(/^Jan-Dec: */,'').split(/ *; *|(?<=\d) *, *(?=[A-Z"])/)){
    const [,days,rest]=rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)[-, ]*)*)(.*)$/)
    const when=!days?(/^\d/.test(rest)?'Every day':''):days.trim()==='Mo-Su'?'Every day':days.trim().replace(/[A-Z][a-zH]/g,day=>DAYS[day]).replaceAll('-','–').replace(/, */g,', ')
    const times=rest==='off'?'Closed':rest.replaceAll('"','').replace(/(\d)-(\d)/g,'$1–$2').replace(/ *, */g,', ')
    const same=rows.find(row=>row[0]===when)
    if(!same) rows.push([when,times])
    else if(!same[1].split(', ').includes(times)) same[1]+=', '+times
  }
  return rows
}
