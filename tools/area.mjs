// Which tiles belong to a district, and where its own files are kept.
const cache=new URL('../.cache/district/',import.meta.url)
export const places=name=>({crop:new URL(name+'/crop/',cache),plan:new URL(name+'/plan/',cache)})
// The tile itself and those around it, in the order of the map.
export function around(tiles,name){
  const [column,row]=name.split(',').map(Number)
  return tiles.filter(({at})=>Math.abs(at[0]-column)<=1 && Math.abs(at[1]-row)<=1)
}
