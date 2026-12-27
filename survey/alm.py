"""Königsdorfer Alm, beyond the building survey. Roofs traced on DOP20, heights estimated."""
import math
from names import names, R
from survey.houses import roof_edges, tag
from survey.shops import cell
from survey.planting import beside_ways
from survey.tile import tile_of

site = names["alm"]
x, z = site["x"], site["z"]
u, v = math.cos(site["angle"]), math.sin(site["angle"])
garden = ["Königsdorfer Alm", "Beer garden · Königsdorf", "koenigsdorfer-alm", round(x+3.6, 1), z-1, 1.3, 1.37, .31, 25]

def cabin(tile, front, side, length, half, eave, ridge):
    def point(d, s, h):
        return [x+u*(front+d)-v*(side+s), h, z+v*(front+d)+u*(side+s)]
    faces = []
    for end in (0, -length):
        a, b = point(end, -half, eave), point(end, half, eave)
        faces.append(a+b+point(end, 0, ridge))
    for edge in (-half, half):
        a, b = point(0, edge, eave), point(-length, edge, eave)
        c, d = point(-length, 0, ridge), point(0, 0, ridge)
        faces += [a+b+c, c+d+a]
    corners = [(0,-half),(0,half),(-length,half),(-length,-half)]
    for left, right in zip(corners, corners[1:]+corners[:1]):
        a, b = point(*left,-1), point(*right,-1)
        c, d = point(*right,eave), point(*left,eave)
        faces += [a+b+c, c+d+a]
    for kind, face in tag(faces, .885): tile.emit(kind, *face)
    roof_edges(tile, faces)

def build(tile):
    if tile.at != tile_of(x, z): return
    woodland(tile)
    tile.stand(tile.town.ground.at(x, z))
    cabin(tile, 0, 0, 16, 5, 2.85, 5.1)
    cabin(tile, 7, -10.5, 14, 3.25, 2.5, 4)
    tile.emit(R.shop, x, z, u, v, len(tile.cells), 4.8)
    tile.sign_source = "local references"
    tile.cells.append(cell(len(tile.cells), {"name":garden[0], "kind":"Beer garden"}, 4.8))

def woodland(tile):
    """The clearing is outside the tree survey. Follow the DOP20 forest edge."""
    for j in range(3):
        for i in range(11):
            a, b = 1351+i*4.4+j%2*2, 3654+j*4+math.sin(i*9+j)*1.5
            tile.emit(R.tree, a, b, 11+(7*i+j)%9, int((i+j)%3 != 1))
    for j in range(2):
        # Keep the approach to the west gate open.
        for i in range(7):
            tile.emit(R.tree, *beside_ways(tile, 1358-j*5+math.cos(i*2), 3611+i*4.2), 10+(i*3+j)%8, i%2)
    for i in range(9):
        tile.emit(R.tree, 1363+i*3.5, 3622+math.sin(i*3.6)*2, 11+i%5, i%2)
    tile.emit(R.tree, 1363, 3629, 8, 0)
