"""Print a Markdown table from the recorded export trials."""
import json
import sys
from pathlib import Path
from statistics import median

source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("results.jsonl")
rows = [json.loads(line) for line in source.read_text().splitlines()]
assert len(rows) == 32
print("| Fixture | Files | Blob (ms) | Stream (ms) | Time saved | ZIP size change |")
print("|---|---:|---:|---:|---:|---:|")
for fixture, count in dict.fromkeys((r["fixture"], r["count"]) for r in rows):
    timings, sizes = [], []
    for method in ("blob", "stream"):
        group = [r for r in rows if (r["fixture"], r["count"], r["method"]) == (fixture, count, method)]
        assert sorted(r["repeat"] for r in group) == [1, 2, 3, 4]
        timings.append(median(r["ms"] for r in group))
        sizes.append(median(r["zipBytes"] for r in group))
    old, new = timings
    print(f"| {fixture} | {count} | {old:,.1f} | {new:,.1f} | {1-new/old:.1%} | {sizes[1]/sizes[0]-1:+.2%} |")
