#!/usr/bin/env bash
# Run from any directory with Python 3 and pdfLaTeX on PATH.
set -euo pipefail
cd "$(dirname "$0")"
python3 summary.py
out=$(mktemp -d)
for pass in 1 2; do
    pdflatex -halt-on-error -interaction=nonstopmode -output-directory="$out" main.tex > "$out/pass-$pass.log" || {
        tail -30 "$out/pass-$pass.log" >&2
        exit 1
    }
done
cp "$out/main.pdf" batchpix-export-memory.pdf
python3 - <<'PY'
from zipfile import ZIP_DEFLATED, ZipFile

with ZipFile("batchpix-export-memory-overleaf.zip", "w", compression=ZIP_DEFLATED) as archive:
    for source in ("main.tex", "results.tex"):
        archive.write(source)
PY
echo "TeX logs in $out"
