"""Ground heights. The survey has one every 20 m, stored as the step from the western neighbour. tools/rim.py adds a strip
around it, because some tiles reach beyond."""
from itertools import accumulate
import json, math, struct
from land import meta, read
from names import names

STEP = meta["step"]

class Ground:
    """The heights of the map as numbers above the Rathaus square, from the north-west corner."""
    def __init__(self, source):
        rim = json.loads((source/"geretsried-rim.json").read_text())
        wide, deep = meta["columns"]+rim["west"]+rim["east"], meta["rows"]+rim["north"]+rim["south"]
        first = -(meta["columns"]-1)*STEP/2-54-rim["west"]*STEP, 253-(meta["rows"]-1)*STEP/2-rim["north"]*STEP
        left, top, right, bottom = around(first)
        if left < 0 or top < 0 or right >= wide or bottom >= deep: raise ValueError("A tile lies beyond the known ground, see tools/rim.py")
        # The survey counts from south to north.
        rows = filled(rim, wide)
        self.west, self.north = first[0]+left*STEP, first[1]+top*STEP
        self.heights = [[rows[deep-1-j][i]/10 for i in range(left, right+1)] for j in range(top, bottom+1)]
        self.level()
        square = self.at(18.6, 10.3)
        self.heights = [[h-square for h in row] for row in self.heights]
    def at(self, x, z):
        """Height of the ground, on the same two triangles per cell as height() in engine/relief.blood."""
        heights = self.heights
        right, bottom = len(heights[0])-1, len(heights)-1
        s, t = min(max((x-self.west)/STEP, 0), right), min(max((z-self.north)/STEP, 0), bottom)
        i, j = min(int(s), right-1), min(int(t), bottom-1)
        s, t = s-i, t-j
        a, b, c, d = heights[j][i], heights[j][i+1], heights[j+1][i], heights[j+1][i+1]
        return a+s*(b-a)+t*(d-b) if s > t else a+t*(c-a)+s*(d-c)
    def level(self):
        """The survey flight saw the new centre as a building site, with a pit 3 m deep and a heap of soil.
        There, and under the Rathaus, the ground runs evenly between the heights around it."""
        heights = self.heights
        inside = lambda x, z: any(a <= x <= c and b <= z <= d for a, b, c, d in names["levelled"])
        levelled = [(i, j) for j in range(len(heights)) for i in range(len(heights[0])) if inside(self.west+i*STEP, self.north+j*STEP)]
        for _ in range(400):
            for i, j in levelled: heights[j][i] = (heights[j][i-1]+heights[j][i+1]+heights[j-1][i]+heights[j+1][i])/4
    def write(self, path):
        flat = [h for row in self.heights for h in row]
        path.write_bytes(struct.pack(f"<{6+len(flat)}f", self.west, self.north, STEP, len(self.heights[0]), min(flat), max(flat), *flat))

def around(first):
    """The part of the known heights that the map needs, with one more on every side."""
    size = names["tile"]
    axes = [[at[k] for at in names["tiles"]] for k in (0,1)]
    low, high = [[edge(k)*size+side*(size/2+STEP) for k in axes] for edge, side in ((min,-1), (max,1))]
    return *(math.floor((low[k]-first[k])/STEP) for k in (0,1)), *(math.ceil((high[k]-first[k])/STEP) for k in (0,1))

def filled(rim, wide):
    """The rows of the rim, with the survey in the middle of those that it reaches."""
    columns = meta["columns"]
    steps = [v for v, in read("heights", 1)]
    for j, row in enumerate(rim["rows"]):
        if len(row) < wide: row[rim["west"]:rim["west"]] = accumulate(steps[(j-rim["south"])*columns:(j-rim["south"]+1)*columns])
    return rim["rows"]
