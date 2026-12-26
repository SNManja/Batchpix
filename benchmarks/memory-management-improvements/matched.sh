#!/usr/bin/env bash
# Run from the repository root. Pillow converts the fixture once, outside timing.
set -euo pipefail
builds=${1:?Pass the output directory of benchmarks/memory-management-improvements/build.sh}
out=${2:?Pass a new output directory}
mkdir -p "$out"
work=$(mktemp -d)
python3 - "$work/miles.png" <<'PY'
import sys
from PIL import Image
with Image.open("assets/exportedPics/miles.ppm") as image:
    image.save(sys.argv[1], compress_level=6)
    with Image.open(sys.argv[1]) as png:
        assert image.size == png.size and image.tobytes() == png.tobytes()
PY
for format in ppm png; do
  fixture=assets/exportedPics/miles.ppm
  if [[ $format == png ]]; then fixture="$work/miles.png"; fi
  for filter in invert blur; do
    dest="$out/$format-$filter.jsonl"
    if [[ -e $dest ]]; then echo "File exists: $dest" >&2; exit 1; fi
    SIZES=20 REPEATS=3 HASH_OUTPUT=1 SKIP_ZIP=0 FILTER="$filter" FIXTURE="$fixture" \
      node benchmarks/memory-management-improvements/run.cjs "$builds" "$dest"
  done
done
