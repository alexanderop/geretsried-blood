// Every file the page loads. The bundle embeds exactly these and the pictures of the centre.
export const SHADERS=['names.glsl','light.glsl','city.vert','city.frag','model.vert','model.frag','figure.vert','sky.vert','sky.frag','grass.vert','grass.frag','smoke.vert','smoke.frag','post.vert','contact.frag','post.frag']
// Sampler name in the shaders, file, media type.
export const PICTURES=[
  ['tower','tower.svg','image/svg+xml'],
  ['signs','signs.svg','image/svg+xml'],
  ['verkehr','verkehr.svg','image/svg+xml'],
  ['boards','boards.svg','image/svg+xml'],
  ['sky','sky.jpg','image/jpeg'],
  ['materials','materials.jpg','image/jpeg'],
  ['leaves','leaves.webp','image/webp']
]
// HEIGHTS covers the whole map, also in the single file.
export const ENGINE='city.wasm', TILES='tiles.json', CENTRE='district.bin', FIGURES='people.bin', HEIGHTS='heights.bin', SEARCH='places.json', SIGHTS='sights.json'
