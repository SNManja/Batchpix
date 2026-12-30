"""Check the paired measurements and print the comparison table."""
import json
from pathlib import Path
from statistics import median

rows = [json.loads(line) for line in Path(__file__).with_name("results.jsonl").read_text().splitlines()]
assert len(rows) == 54
print("| Formato | Imágenes | Archivos abiertos extra | Pico adicional (MiB) | PSS adicional al terminar (MiB) | Tiempo (ms) |")
print("|---|---:|---:|---:|---:|---:|")
for src in ("jpg", "ppm", "png"):
    for n in (1, 10, 100):
        case = [r for r in rows if r["src"] == src and r["n"] == n]
        assert len(case) == 6
        assert len({(r["input"], r["output"], r["chrome"]) for r in case}) == 1
        values = []
        for rev, expected in (("b0ac5aa", n), ("7e2b298", 0)):
            group = [r for r in case if r["rev"] == rev]
            assert sorted(r["rep"] for r in group) == [1, 2, 3]
            opened = [r["after"] - r["before"] for r in group]
            assert all(x == expected for x in opened)
            peak, end = [median((r[key] - r["base"]) / 1024 for r in group) for key in ("peak", "end")]
            elapsed = median(r["ms"] for r in group)
            values.append([str(median(opened)), f"{peak:.1f}", f"{end:.1f}", f"{elapsed:.0f}"])
        print("|", src.upper(), "|", n, "|", " | ".join(" → ".join(pair) for pair in zip(*values)), "|")
