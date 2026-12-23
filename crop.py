"""Offline crop of Geretsried's survey into fixed-size records for Wasm."""
from pathlib import Path
import gzip, json, struct, math

root = Path(__file__).parent
source = root / "src/data/towns"
atlas = json.loads((source / "geretsried.json").read_text())
hall = next(p for p in atlas["places"] if p["id"] == "rathaus-geretsried")
blocks = {p["building"] for p in atlas["places"] if p["id"] in {"edeka", "karl-13"} and "building" in p}
raw = gzip.decompress((source / "geretsried.bin").read_bytes())
end = 4 + int.from_bytes(raw[:4], "little")
meta = json.loads(raw[4:end])
unit = meta["unit"]
def read(name, planes):
    start, n, typ = meta["sections"][name]
    vals = struct.unpack_from("<" + str(n) + {"u1":"B","i2":"h","u2":"H"}[typ], raw, end+start)
    return iter(zip(*(vals[i:i+n//planes] for i in range(0,n,n//planes))))

data = bytearray()
def emit(*values):
    data.extend(struct.pack("<10f", *values, *([0]*(10-len(values)))))

def local(x,y):
    return x-54, 253-y

corners = read("buildingVertices",3)
indices = read("buildingIndices",1)
houses = trees = roads = 0
hall_found = False
for i, ((nv,nt),(x,y,z)) in enumerate(zip(read("buildingCounts",2),read("buildingOrigins",3))):
    pts = [(*local((x+a)*unit,(y+b)*unit),c*unit) for a,b,c in (next(corners) for _ in range(nv))]
    use = all(max(abs(a),abs(b)) < 220 for a,b,_ in pts)
    low = min(p[2] for p in pts) + 2
    idx = 0
    houses += use
    if i == hall["building"]:
        # The clock shader is fitted to this surveyed tower face in district coordinates.
        hall_found = use and any(math.hypot(a-19.6, b-8.6) < 0.6 for a,b,_ in pts)
    for _ in range(nt):
        face = []
        for j in range(3):
            idx += next(indices)[0]
            a,b,c = pts[idx]
            face.extend((a,c-low,b))
        if use: emit(1.99999 if i==hall["building"] else 1.985 if i in blocks else 1+0.98*((i*0.618034)%1),*face)
points = read("roadPoints",2)
for i,(kind,width,n) in enumerate(read("roads",3)):
    path = [local(a*unit,b*unit) for a,b in (next(points) for _ in range(n))]
    total = sum(map(math.dist,path,path[1:]))
    start = 0
    for a,b in zip(path,path[1:]):
        length = math.dist(a,b)
        if length > .1 and min(max(map(abs,p)) for p in (a,b)) < 240:
            emit(2,*a,*b,width/20,kind&7,start,total,i)
            roads += 1
        start += length
forest = read("trees",4)
for col,row,n in read("treeChunks",3):
    for _ in range(n):
        a,b,h,_ = next(forest)
        x,z = local(col*meta["chunk"]+a-(meta["columns"]-1)*meta["step"]/2,
                    row*meta["chunk"]+b-(meta["rows"]-1)*meta["step"]/2)
        if max(abs(x),abs(z)) < 217:
            emit(3,x,z,h&63,h>>6)
            trees += 1
if not hall_found:
    raise ValueError("Check Rathaus identity and tower alignment before rebuilding the map")
(root/"district.bin").write_bytes(data)
print(houses,trees,roads,len(data)//40)
