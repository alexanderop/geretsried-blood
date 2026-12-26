import {TILE} from './names.js'

// West, north, east and south edge of a set of tiles, in metres.
export function extent(tiles){
  const x=tiles.map(t=>t.at[0]*TILE), z=tiles.map(t=>t.at[1]*TILE), half=TILE/2
  return [Math.min(...x)-half,Math.min(...z)-half,Math.max(...x)+half,Math.max(...z)+half]
}
