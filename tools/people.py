"""Bake walking people from the CC0 MakeHuman body.

blender -b --factory-startup -P tools/people.py -- <makehuman-data-dir> people.bin

Each figure becomes a small mesh plus animated and stationary poses. Layout, little endian:
u32 figures, then per figure u32 vertices, u32 indices, i16 rest[4*v] (mm, part in w),
u16 index[], i16 frames[poses][v][4] (mm, packed octahedral normal in w): 24 poses of
walking, 12 of cycling, then the actions in names.json.
"""
import bpy, json, math, struct, sys
from pathlib import Path
import numpy as np

source, target = map(Path, sys.argv[sys.argv.index("--")+1:])
actions = json.loads((Path(__file__).resolve().parents[1]/"names.json").read_text())["poses"]
FRAMES, STROKES = 24, 12
groups, verts, faces, group = {}, [], [], None
for line in (source/"base.obj").read_text().splitlines():
    t = line.split()
    if not t: continue
    if t[0] == "v": verts.append([float(x)*.1 for x in t[1:4]])
    if t[0] == "g": group = t[1]
    if t[0] == "f": groups.setdefault(group, []).append([int(x.split("/")[0])-1 for x in t[1:]])
base = np.array(verts)
rig = json.loads((source/"default.mhskel").read_text())
weights = json.loads((source/"default_weights.mhw").read_text())["weights"]
bones = rig["bones"]

def shaped(names):
    v = base.copy()
    for name, amount in names:
        for line in (source/(name+".target")).read_text().splitlines():
            t = line.split()
            if len(t) == 4 and t[0] != "#": v[int(t[0])] += amount*.1*np.array([float(x) for x in t[1:]])
    return v

def normals(v, tris):
    n = np.zeros_like(v)
    c = np.cross(v[tris[:,1]]-v[tris[:,0]], v[tris[:,2]]-v[tris[:,0]])
    for k in range(3): np.add.at(n, tris[:,k], c)
    return n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

def submesh(quads):
    used = sorted({i for q in quads for i in q})
    index = {v:i for i,v in enumerate(used)}
    return np.array(used), [[index[i] for i in q] for q in quads]

def relax(v, quads, rounds, keep=None):
    links = [set() for _ in v]
    for q in quads:
        for a, b in zip(q, q[1:]+q[:1]): links[a].add(b); links[b].add(a)
    links = [list(l) or [i] for i, l in enumerate(links)]
    for _ in range(rounds):
        m = np.array([v[l].mean(axis=0) for l in links])
        blend = .5 if keep is None else .5*keep[:,None]
        v = v+(m-v)*blend
    return v

def decimated(v, quads, count):
    mesh = bpy.data.meshes.new("part")
    mesh.from_pydata(v.tolist(), [], quads)
    ob = bpy.data.objects.new("part", mesh)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.modifiers.new("t", "TRIANGULATE")
    total = sum(len(q)-2 for q in quads)
    if total > count:
        d = ob.modifiers.new("d", "DECIMATE"); d.ratio = count/total
    out = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    p = np.array([x.co[:] for x in out.vertices])
    f = np.array([x.vertices[:] for x in out.polygons])
    return p, f

def turn(axis, degrees):
    a = math.radians(degrees); c, s = math.cos(a), math.sin(a)
    return np.array({"x":[[1,0,0],[0,c,-s],[0,s,c]], "y":[[c,0,s],[0,1,0],[-s,0,c]], "z":[[c,-s,0],[s,c,0],[0,0,1]]}[axis])

def gait(phase, side):
    """Sagittal joint angles of level walking, in degrees, from heel strike."""
    p = phase % 1
    bump = lambda centre, width: math.exp(-min(abs(p-centre), 1-abs(p-centre))**2/width**2)
    hip = 9+20*math.cos(2*math.pi*(p+.03))
    knee = 5+14*bump(.14,.08)+56*bump(.73,.105)
    ankle = 9*bump(.44,.13)-19*bump(.63,.07)-5*bump(.07,.05)
    return hip, knee, ankle

def figure(shape, top_length, long_hair, budget):
    v = shaped(shape)
    v[:,1] -= v[:13380,1].min()
    joint = {k: v[i].mean(axis=0) for k, i in rig["joints"].items()}
    head = lambda b: joint[bones[b]["head"]]
    order = []
    def visit(b):
        if b in order: return
        if bones[b]["parent"]: visit(bones[b]["parent"])
        order.append(b)
    for b in bones: visit(b)
    skin = np.zeros((len(v), len(order)))
    for k, b in enumerate(order):
        for i, w in weights.get(b, []): skin[i,k] = w
    # Helper geometry has no weights of its own: borrow them from the closest skin.
    body = np.arange(13380)
    loose = np.where(skin.sum(axis=1) < 1e-6)[0]
    for i in loose: skin[i] = skin[body[np.argmin(((v[body]-v[i])**2).sum(axis=1))]]
    skin /= skin.sum(axis=1, keepdims=True)
    amount = lambda words: skin[:,[k for k, b in enumerate(order) if b.startswith(words)]].sum(axis=1)
    hand = amount(("wrist","finger","metacarpal")); foot = amount(("foot","toe"))
    face = v[:,1] > head("neck02")[1]-.015
    parts = []
    def add(quads, part, count, grow=0, rounds=0, move=None):
        used, local = submesh(quads)
        p = v[used]
        if rounds: p = relax(p, local, rounds, 1-hand[used])
        tris = np.array([[q[0],q[k],q[k+1]] for q in local for k in range(1,len(q)-1)])
        if grow: p = p+normals(p, tris)*(grow(used) if callable(grow) else grow)[..., None] if callable(grow) else p+normals(p, tris)*grow
        q, f = decimated(p, local, count)
        near = np.array([used[np.argmin(((p-x)**2).sum(axis=1))] for x in q])
        parts.append((q, f, skin[near], np.full(len(q), part)))
    whole = lambda test: lambda q: all(test[i] for i in q)
    add([q for q in groups["body"] if whole(face)(q)], 0, budget[0])
    add([q for q in groups["body"] if whole(hand > .4)(q)], 0, budget[1])
    waist = head("upperleg01.L")[1]+top_length
    tights = [q for q in groups["helper-tights"] if not any(hand[i] > .75 for i in q)]
    shoe = lambda q: np.mean([foot[i] for i in q]) > .45
    trousers = lambda q: np.mean([v[i][1] for i in q]) < waist+.10 and np.mean([amounts[i] for i in q]) < .3
    amounts = amount(("upperarm","lowerarm","wrist","shoulder"))
    add([q for q in tights if shoe(q)], 4, budget[4], .012, 3)
    add([q for q in tights if trousers(q) and np.mean([foot[i] for i in q]) < .8], 3, budget[3], .013, 5)
    add([q for q in tights if not shoe(q) and np.mean([v[i][1] for i in q]) > waist or np.mean([amounts[i] for i in q]) >= .3], 2, budget[2], .029, 5)
    # Hair is the scalp itself, pushed outwards and smoothed.
    crown = v[:13380,1].max()
    ear = head("head")[2]+.015
    def scalp(q):
        x, y, z = np.mean([v[i] for i in q], axis=0)
        front = crown-.062-.02*min(1, abs(x)/.06)
        if z > ear+.05: return y > front+.012
        if z > ear: return y > crown-.105
        return y > crown-(.255 if long_hair else .185)
    add([q for q in groups["body"] if whole(face)(q) and scalp(q)], 1, budget[5], .034 if long_hair else .013, 6 if long_hair else 3)
    for eye in ("helper-l-eye","helper-r-eye"): add(groups[eye], 5, 60)
    rest = np.concatenate([p[0] for p in parts]); w = np.concatenate([p[2] for p in parts]); part = np.concatenate([p[3] for p in parts])
    offset = np.cumsum([0]+[len(p[0]) for p in parts])
    tris = np.concatenate([p[1]+o for p, o in zip(parts, offset)])
    stature = head("upperleg01.L")[1]/.93
    def pose(local):
        world = {}
        for b in order:
            h = head(b); m = np.eye(4); m[:3,:3] = local[b]; m[:3,3] = h-local[b]@h
            world[b] = world[bones[b]["parent"]]@m if bones[b]["parent"] else m
        stack = np.array([world[b] for b in order])
        blend = np.einsum("vb,bij->vij", w, stack)
        return np.einsum("vij,vj->vi", blend, np.c_[rest, np.ones(len(rest))])[:,:3], world
    frames = []
    for frame in range(FRAMES):
        phase = frame/FRAMES
        local = {b: np.eye(3) for b in order}
        for side, shift in (("L",0),("R",.5)):
            hip, knee, ankle = gait(phase+shift, side)
            s = 1 if side == "L" else -1
            local["upperleg01."+side] = turn("x", -hip)
            local["lowerleg01."+side] = turn("x", knee)
            local["foot."+side] = turn("x", -ankle)
            swing = 17*math.cos(2*math.pi*(phase+shift+.5))
            local["upperarm01."+side] = turn("x", -swing-2) @ turn("z", -s*38)
            local["lowerarm01."+side] = turn("x", -3-max(0, swing)*.9) @ turn("z", -s*3)
            local["wrist."+side] = turn("x", -5)
            for f in range(2,6):
                for k in (1,2,3): local[f"finger{f}-{k}.{side}"] = turn("z", -s*(12+3*k))
        twist = 5*math.cos(2*math.pi*phase)
        local["root"] = turn("y", -twist)
        local["spine03"] = turn("y", twist*1.7)
        local["neck01"] = turn("y", -twist*.7)
        posed, moved = pose(local)
        posed[:,1] -= posed[:,1].min()
        posed[:,2] -= moved["root"][2,3]
        frames.append((posed, normals(posed, tris)))
    # Cycling: feet follow the pedals and hands rest on the bars, by two-bone reach.
    def bend(a, b, c, target, fold):
        """World angles about x for the upper and lower limb a-b-c to end at target."""
        up, low = np.linalg.norm((b-a)[1:]), np.linalg.norm((c-b)[1:])
        d = target-a[1:]
        reach = min(np.linalg.norm(d), (up+low)*.998)
        angle = math.atan2(-d[1], -d[0])
        inner = math.acos((up*up+reach*reach-low*low)/(2*up*reach))
        first = angle-fold*inner
        knee = a[1:]+up*np.array([-math.cos(first), -math.sin(first)])
        e = target-knee
        rest_up, rest_low = (math.atan2(-(q-p)[2], -(q-p)[1]) for p, q in ((a,b),(b,c)))
        return math.degrees(first-rest_up), math.degrees(math.atan2(-e[1], -e[0])-rest_low)
    lean, stoop = 14, 16
    hips = (head("upperleg01.L")+head("upperleg01.R"))/2
    seat = np.array([0, 1.03*stature, -.20])
    for frame in range(STROKES):
        turned = 2*math.pi*frame/STROKES
        local = {b: np.eye(3) for b in order}
        local["root"] = turn("x", lean); local["spine03"] = turn("x", stoop)
        local["neck01"] = turn("x", -(lean+stoop)*.75)
        for side, shift in (("L",0),("R",math.pi)):
            s = 1 if side == "L" else -1
            hip = seat+turn("x", lean)@(head("upperleg01."+side)-hips)
            pedal = np.array([.28+.17*math.cos(turned+shift)+.085, -.06+.17*math.sin(turned+shift)-.075])
            thigh, shin = bend(hip, hip+head("lowerleg01."+side)-head("upperleg01."+side), hip+head("foot."+side)-head("upperleg01."+side), pedal, 1)
            local["upperleg01."+side] = turn("x", thigh-lean)
            local["lowerleg01."+side] = turn("x", shin-thigh)
            local["foot."+side] = turn("x", 6+7*math.sin(turned+shift)-shin)
            chest = head("spine03")
            joint_now = lambda q: seat+turn("x", lean)@(chest-hips+turn("x", stoop)@(q-chest))
            shoulder = joint_now(head("upperarm01."+side))
            down = lambda q: turn("z", -s*36)@(q-head("upperarm01."+side))
            elbow, wrist = shoulder+down(head("lowerarm01."+side)), shoulder+down(head("wrist."+side))
            upper, fore = bend(shoulder, elbow, wrist, np.array([1.10, .27]), -1)
            local["upperarm01."+side] = turn("x", upper-lean-stoop)@turn("z", -s*36)
            local["lowerarm01."+side] = turn("z", s*36)@turn("x", fore-upper)@turn("z", -s*36)
            for f in range(2,6):
                for k in (1,2,3): local[f"finger{f}-{k}.{side}"] = turn("z", -s*28)
        posed, moved = pose(local)
        centre = (moved["root"]@np.append(hips,1))[:3]
        posed += seat-centre
        frames.append((posed, normals(posed, tris)))
    # Rotate the upper arm to the elbow, then the forearm to the prop.
    # An outward elbow pole picks the natural one of the possible bends.
    def align(source, target):
        a, b = source/np.linalg.norm(source), target/np.linalg.norm(target)
        x, y, z = np.cross(a, b)
        k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
        return np.eye(3)+k+k@k/max(1e-6, 1+a@b)

    def hands(action, local, moved, lift):
        for side, s in (("L", 1), ("R", -1)):
            target = {
                "stand": (.25*s, .81, .08), "sit": (.21*s, .66, .32),
                "read": (.15*s, .94, .39), "push": (.225*s, 1.0, .46),
                "carry": (.205*s, 1.065, .38), "bend": (.23*s, .31, .34),
                "phone": (.16, 1.29, .34), "eat": (.13, 1.08, .22),
                "play": (.48, 1.18, .27) if s == 1 else (-.09, 1.04, .35),
            }.get(action)
            if target is None or s < 0 and action in ("phone", "eat"): continue
            upper, lower = "upperarm01."+side, "lowerarm01."+side
            parent = moved[bones[upper]["parent"]]
            goal = parent[:3,:3].T@(np.array(target)-[0, lift, 0]-parent[:3,3])
            a, b = head(upper), head(lower)
            palm = rest[(part == 0) & (rest[:,0]*s > .36)].mean(axis=0)
            far, near = np.linalg.norm(palm-b), np.linalg.norm(b-a)
            direction = (goal-a)/np.linalg.norm(goal-a)
            reach = np.clip(np.linalg.norm(goal-a), abs(near-far)+.001, near+far-.001)
            length = (near**2-far**2+reach**2)/(2*reach)
            pole = np.array([s*.45, -1., -.34])
            pole -= direction*(direction@pole)
            elbow = a+length*direction+math.sqrt(max(0, near**2-length**2))*pole/np.linalg.norm(pole)
            local[upper] = align(b-a, elbow-a)
            local[lower] = align(palm-b, local[upper].T@(a+direction*reach-elbow))

    # Poses after the stride and pedal cycles. Keep both feet planted unless seated.
    for action in actions:
        local = {b: np.eye(3) for b in order}
        seated = action in ("sit", "read", "eat")
        if action in ("read", "phone", "eat", "bend"):
            local["neck01"] = turn("x", 22)
        if action == "bend":
            local["spine03"] = turn("x", 52)
        for side, sign in (("L", 1), ("R", -1)):
            upper, fore, spread = -4, -5, 38
            if seated:
                local["upperleg01."+side] = turn("x", -89)
                local["lowerleg01."+side] = turn("x", 88)
                upper, fore = -25, -36
            if action == "bend":
                local["upperleg01."+side] = turn("x", -53)
                local["lowerleg01."+side] = turn("x", 78)
                local["foot."+side] = turn("x", -25)
                upper, fore = 44, -3
            if action == "wave" and sign == 1: upper, fore, spread = -75, -75, 22
            if action == "talk" and sign == 1: upper, fore = -22, -68
            local["upperarm01."+side] = turn("x", upper) @ turn("z", -sign*spread)
            local["lowerarm01."+side] = turn("x", fore)
        posed, moved = pose(local)
        lift = .49-posed[(part == 3) & (posed[:,2]<.1),1].min() if seated else -posed[part == 4,1].min()
        hands(action, local, moved, lift)
        posed, moved = pose(local)
        posed[:,1] += lift
        frames.append((posed, normals(posed, tris)))
    print("FIGURE", len(rest), len(tris), "height", round(rest[:,1].max(),2))
    return rest, part, tris, frames

def octahedral(n):
    n = n/np.maximum(np.abs(n).sum(axis=1, keepdims=True), 1e-9)
    x, y = n[:,0].copy(), n[:,2].copy()
    low = n[:,1] < 0
    x[low], y[low] = ((1-np.abs(n[:,2]))*np.where(n[:,0] >= 0, 1, -1))[low], ((1-np.abs(n[:,0]))*np.where(n[:,2] >= 0, 1, -1))[low]
    a, b = (np.clip(np.round((c*.5+.5)*255), 0, 255).astype(int) for c in (x, y))
    return (a*256+b-32768).astype("<i2")

budget = (1450, 475, 1250, 950, 380, 420)
people = [
    figure([("caucasian-female-young",1),("universal-female-young-averagemuscle-averageweight",1)], .07, True, budget),
    figure([("caucasian-male-young",1),("universal-male-young-averagemuscle-averageweight",1)], -.02, False, budget),
    figure([("caucasian-male-old",1),("universal-male-old-averagemuscle-averageweight",1)], -.05, False, budget),
]
out = bytearray(struct.pack("<I", len(people)))
for rest, part, tris, frames in people:
    out += struct.pack("<II", len(rest), tris.size)
    out += np.c_[np.round(rest*1000), part].astype("<i2").tobytes()
    out += tris.astype("<u2").tobytes()+(b"\0\0" if tris.size % 2 else b"")
    for p, n in frames: out += np.c_[np.round(p*1000).astype("<i2"), octahedral(n)].astype("<i2").tobytes()
target.write_bytes(out)
print("WROTE", len(out))
