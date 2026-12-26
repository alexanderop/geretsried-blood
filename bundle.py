"""Pack the demo for file:// without requiring a local HTTP server."""
from pathlib import Path
import base64, json

root = Path(__file__).parent
html = (root/'index.html').read_text()
css = (root/'style.css').read_text()
js = (root/'host.js').read_text()
assets = {name:base64.b64encode((root/name).read_bytes()).decode()
          for name in ['city.wasm','district.bin','people.bin','aerial.jpg','sky.jpg','materials.jpg','leaves.webp','tower.svg','signs.svg','verkehr.svg','laeden.svg',
                      'names.glsl','light.glsl','city.vert','city.frag','model.vert','model.frag','figure.vert','sky.vert','sky.frag','post.vert','contact.frag','post.frag']}
# One file holds the centre only. The website loads the other tiles.
centre = json.loads((root/'tiles.json').read_text())[:1]
assets['tiles.json'] = base64.b64encode(json.dumps(centre).encode()).decode()
inline = 'const assets='+json.dumps(assets)+'''
async function load(path,binary=false) {
  const bytes=Uint8Array.from(atob(assets[path]),c=>c.charCodeAt(0))
  return binary ? bytes.buffer : new TextDecoder().decode(bytes)
}
'''
js = js[:js.index('async function load')] + inline + js[js.index('async function start'):]
html = html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
html = html.replace('<script type="module" src="host.js"></script>','<script type="module">'+js+'</script>')
(root/'Geretsried.html').write_text(html)
