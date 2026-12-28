// A set of numbers in memory that all workers of traffic.test.mjs read without a copy of their own.
// A number has its place by this, or in the next free one. Empty places are NaN.
function slot(table,number){
  let k=(Math.imul(number|0,2654435761)>>>0)%table.length
  while(!Number.isNaN(table[k]) && table[k]!==number) k=(k+1)%table.length
  return k
}
export const taken=(table,number)=>!Number.isNaN(table[slot(table,number)])
// Puts lists together. size counts what they have in common only once.
export function shelve(lists){
  const table=new Float64Array(new SharedArrayBuffer(8*(1<<Math.ceil(Math.log2(3*lists.reduce((sum,l)=>sum+l.length,1)))))).fill(NaN)
  let size=0
  for(const list of lists) for(const number of list){
    const k=slot(table,number)
    if(Number.isNaN(table[k])){table[k]=number;size++}
  }
  return {table,size}
}
