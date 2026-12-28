"""Remembers what crop.py read and wrote, so that it need not run again for the same. The inputs are its code, names.json and the town snapshot.
Whatever else it opens stops it: then it would have to be named here."""
import hashlib, json, os, sys
from survey.files import root

STAMP = root/".cache/crop.txt"
CODE = ("crop.py", "land.py", "names.py", "places.py", "survey/*.py")
INPUTS = (*CODE, "names.json", "src/data/towns/*")
# tiles.json is written again from itself, see write_manifest().
FIXED = ("heights.bin", "tiles.json", "places.json", "places.centre.json")

def matching(patterns):
    return sorted(path for pattern in patterns for path in root.glob(pattern) if path.is_file())
def digest(paths):
    sums = hashlib.sha256(sys.version.encode())
    for path in paths: sums.update(f"\n{path.relative_to(root)} ".encode()+(path.read_bytes() if path.exists() else b"missing"))
    return sums.hexdigest()
def taken():
    return digest(matching(INPUTS))
def made():
    tiles = root/"tiles.json"
    files = [root/t[kind] for t in json.loads(tiles.read_text()) for kind in ("data", "signs") if kind in t] if tiles.exists() else []
    return digest([*(root/name for name in FIXED), *files])

def unchanged():
    return STAMP.exists() and STAMP.read_text() == taken()+" "+made()

class Watch:
    """While it lasts nothing may be read that is not among the inputs."""
    def __enter__(self):
        self.known, self.on, self.taken = {os.path.realpath(path) for path in [*matching(INPUTS), root/"tiles.json"]}, True, taken()
        sys.addaudithook(self.look)
    def look(self, event, details):
        if not self.on or event != "open" or not isinstance(details[0], (str, os.PathLike)) or details[2] & (os.O_WRONLY|os.O_RDWR): return
        path = os.path.realpath(details[0])
        if path.startswith(str(root.resolve())+os.sep) and path not in self.known: raise RuntimeError(f"crop.py reads {path}, which survey/stamp.py does not watch")
    def __exit__(self, failed, *_):
        self.on = False
        if failed: return
        STAMP.parent.mkdir(exist_ok=True)
        STAMP.write_text(self.taken+" "+made())
