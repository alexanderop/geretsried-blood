"""Render branch clusters of CC0 Poly Haven trees into one foliage atlas.

blender -b --factory-startup -P tools/leaves.py -- <folder-with-models> leaves.png
Cells of 512 px, 4 x 2: broadleaf twigs above, fir branches below.
"""
import bpy, math, random, sys
from pathlib import Path
from mathutils import Vector, Matrix
import numpy as np
source, target = map(Path, sys.argv[sys.argv.index("--")+1:])
scene = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
engines = [e.identifier for e in type(scene.render).bl_rna.properties["engine"].enum_items]
scene.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in engines else "BLENDER_EEVEE_NEXT"
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 512
scene.view_settings.view_transform = "Standard"
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (1,1,1,1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
camera = bpy.data.objects.new("c", bpy.data.cameras.new("c")); scene.collection.objects.link(camera); scene.camera = camera
camera.data.type = "ORTHO"
def cluster(name, pick, axis):
    bpy.ops.import_scene.gltf(filepath=str(source/name/(name+".gltf")))
    ob = [o for o in bpy.context.selected_objects if o.type == "MESH"][0]
    for o in bpy.context.selected_objects:
        if o is not ob: bpy.data.objects.remove(o)
    return ob
def shoot(ob, centre, radius, direction, out):
    """Copy the geometry within a sphere and photograph it from one side."""
    me = ob.data
    n = len(me.vertices); co = np.empty(n*3, "f"); me.vertices.foreach_get("co", co); co = co.reshape(-1,3)
    keep = ((co-np.array(centre))**2).sum(axis=1) < radius**2
    import bmesh
    copy = ob.copy(); copy.data = me.copy(); scene.collection.objects.link(copy); ob.hide_render = True; copy.hide_render = False
    bm = bmesh.new(); bm.from_mesh(copy.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep[v.index]], context="VERTS")
    bm.to_mesh(copy.data); bm.free()
    d = Vector(direction).normalized()
    camera.location = copy.matrix_world@Vector(centre)+d*radius*4
    camera.rotation_euler = d.to_track_quat("Z","Y").to_euler()
    camera.data.ortho_scale = radius*2.05
    scene.render.filepath = str(out); bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(copy)
shots = []
random.seed(4)
for name, radius, cells in (("tree_small_02",.5,4),("fir_tree_01",.75,4)):
    ob = cluster(name, None, None)
    me = ob.data
    leaf = [k for k, m in enumerate(me.materials) if "leaves" in m.name or "twig" in m.name][0]
    n = len(me.polygons); mat = np.empty(n, "i"); me.polygons.foreach_get("material_index", mat)
    cen = np.empty(n*3, "f"); me.polygons.foreach_get("center", cen); cen = cen.reshape(-1,3)[mat == leaf]
    lo, hi = cen.min(axis=0), cen.max(axis=0)
    picks = []
    axis = cen.mean(axis=0)
    # Dense spots, well apart from one another and away from the trunk.
    sample = cen[np.random.default_rng(3).choice(len(cen), 240)]
    density = np.array([(((cen[::17]-p)**2).sum(axis=1) < (radius*.8)**2).sum() for p in sample])
    away = np.hypot(*(sample-axis)[:,:2].T)
    for i in np.argsort(-density*np.clip(away/radius,.2,1.4)):
        if all(((sample[i]-p)**2).sum() > (radius*1.2)**2 for p in picks): picks.append(sample[i])
        if len(picks) == cells: break
    for k, p in enumerate(picks):
        out = target.with_name(f"_{name}_{k}.png")
        side = Vector((p[0]-axis[0], p[1]-axis[1], .0)).normalized()
        direction = (side.y, -side.x, .5) if name.startswith("fir") else (side.x, side.y, .35)
        shoot(ob, p, radius, direction, out); shots.append(out)
    bpy.data.objects.remove(ob)
sheet = np.zeros((1024, 2048, 4), "f")
for i, f in enumerate(shots):
    im = bpy.data.images.load(str(f)); px = np.array(im.pixels[:], "f").reshape(512,512,4)
    r, c = divmod(i, 4); sheet[(1-r)*512:(2-r)*512, c*512:(c+1)*512] = px; f.unlink()
im = bpy.data.images.new("s", 2048, 1024, alpha=True); im.pixels = sheet.ravel(); im.filepath_raw = str(target); im.file_format = "PNG"; im.save()
print("WROTE", target)
