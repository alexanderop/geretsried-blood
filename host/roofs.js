// Keeps the roofs around the camera in the engine, so that it does not fly into a house.
import {TILE,HALF} from './names.js'

// Nine places for the tile below the camera and those around it. A tile always has the same place.
export function createRoofs({engine,crew,tileAt,request}){
  const {camera}=engine, places=Array.from({length:9},()=>({name:null,waiting:false})), third=v=>(v%3+3)%3
  function shelter(){
    const column=Math.floor((camera.eyeX+HALF)/TILE), row=Math.floor((camera.eyeZ+HALF)/TILE)
    camera.column=column
    camera.row=row
    for(let i=-1;i<2;i++) for(let j=-1;j<2;j++){
      const name=(column+i)+','+(row+j), tile=tileAt(column+i,row+j), k=third(row+j)*3+third(column+i), place=places[k]
      if(place.name!==name && place.filled){engine.roofs(k);place.filled=false}
      if(place.name!==name) place.name=name
      if(place.filled || place.waiting || !tile?.file) continue
      place.waiting=true
      crew.roofs(tile.file,tile.at).then(list=>{
        place.waiting=false
        if(place.name===name){engine.roofs(k,list);place.filled=true}
        request()
      },()=>{})
    }
  }
  return shelter
}
