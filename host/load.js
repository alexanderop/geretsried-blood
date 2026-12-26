// bundle.mjs swaps this file for one that reads the embedded copies.
export async function load(path,binary=false){
  const response=await fetch(path)
  if(!response.ok) throw Error(path+' '+response.status)
  return binary?response.arrayBuffer():response.text()
}
