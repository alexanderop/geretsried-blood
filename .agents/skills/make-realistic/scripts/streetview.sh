#!/bin/sh
# Street View at a place in the model: streetview.sh out.png X,Z [heading in degrees from north] [pitch] [field of view]
# Instead of X,Z the id of a panorama can be given. The window is visible, because a headless browser shows nothing.
set -eu
[ $# -ge 2 ] || { sed -n 2,3p "$0"; exit 1; }
view() { agent-browser --session streetview --headed "$@"; }
case $2 in
  *,*) at="viewpoint=$(python3 "$(dirname "$0")/place.py" where "${2%,*}" "${2#*,}")";;
  *) at="pano=$2";;
esac
view set viewport 1500 950 >/dev/null
view open "https://www.google.com/maps/@?api=1&map_action=pano&$at&heading=${3:-0}&pitch=${4:-3}&fov=${5:-75}" >/dev/null
view wait 3000 >/dev/null
# Only the first visit asks about cookies.
case $(view get url) in *consent.google*) view find role button click --name "Alle ablehnen" >/dev/null; view wait 4000 >/dev/null;; esac
view wait 6000 >/dev/null
view screenshot "$1" >/dev/null
view get url | cut -c1-240
