#!/bin/sh
# Apple Look Around at a place in the model, all the way round: lookaround.sh FOLDER X,Z [number of pictures, 6]
# Writes 0.png, 1.png ... Each is turned about 50 degrees to the right of the one before. The compass is at the upper right.
set -eu
[ $# -ge 2 ] || { sed -n 2,3p "$0"; exit 1; }
view() { agent-browser --session lookaround --headed "$@"; }
mkdir -p "$1"
at=$(python3 "$(dirname "$0")/place.py" where "${2%,*}" "${2#*,}")
view set viewport 1500 950 >/dev/null
view open "https://maps.apple.com/look-around?coordinate=$at" >/dev/null
view wait 9000 >/dev/null
# The page begins with a map. A small picture at the lower left opens the full view. Without it there is no coverage.
view mouse move 742 866 >/dev/null; view mouse down >/dev/null; view mouse up >/dev/null
view wait 8000 >/dev/null
case $(view get url) in */look-around*) ;; *) echo "No Look Around at $2"; exit 1;; esac
view get url | cut -c1-160
k=0
while [ $k -lt "${3:-6}" ]; do
  view screenshot "$1/$k.png" >/dev/null
  view mouse move 1250 480 >/dev/null; view mouse down >/dev/null
  for x in 1050 850 650 450 250; do view mouse move $x 480 >/dev/null; done
  view mouse up >/dev/null; view wait 3500 >/dev/null
  k=$((k+1))
done
view close >/dev/null
# Give the browser time to go, or the next call finds it half closed.
sleep 4
