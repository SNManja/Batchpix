"""Validate the two measurement series and generate the paper's tables and charts."""
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path
from statistics import median

HERE = Path(__file__).resolve().parent
FIXTURES = {"mountain.jpg": "JPEG", "miles.ppm": "PPM"}
COUNTS = (20, 100, 200)
METHODS = ("blob", "stream")


def summarize(source):
    groups = defaultdict(list)
    versions = set()
    for line in source.read_text().splitlines():
        row = json.loads(line)
        versions.add(row["chromium"])
        assert row["deltaKiB"] == row["peakKiB"] - row["baselineKiB"] > 0
        assert row["samples"] > 0 and row["zipBytes"] > 0 and row["ms"] > 0
        assert row["inputBytes"] == row["count"] * (
            HERE.parent.parent / "assets/exportedPics" / row["fixture"]).stat().st_size
        groups[row["fixture"], row["count"], row["method"]].append(row)
    assert len(versions) == 1
    results = {}
    for fixture, label in FIXTURES.items():
        for count in COUNTS:
            for method in METHODS:
                trials = groups.pop((fixture, count, method))
                assert sorted(r["repeat"] for r in trials) == [1, 2, 3]
                assert len({r["zipBytes"] for r in trials}) == 1
                extra = [r["deltaKiB"] / 1024 for r in trials]
                times = [r["ms"] / 1000 for r in trials]
                results[label, count, method] = dict(
                    fixture=fixture, count=count, method=method,
                    inputMiB=trials[0]["inputBytes"] / 2**20,
                    zipMiB=trials[0]["zipBytes"] / 2**20,
                    idleMiB=median(r["baselineKiB"] for r in trials) / 1024,
                    peakMiB=median(r["peakKiB"] for r in trials) / 1024,
                    extraMiB=median(extra), minExtra=min(extra), maxExtra=max(extra),
                    seconds=median(times), minSeconds=min(times), maxSeconds=max(times),
                    maxGapMs=max(r["maxGapMs"] for r in trials))
    assert not groups
    return results


def change(a, b, key="extraMiB"):
    return 100 * (1 - b[key] / a[key])


def exhibits(results):
    memory, costs, peaks = [], [], []
    for label in FIXTURES.values():
        bars = []
        for i, n in enumerate(COUNTS):
            a, b = (results[label, n, m] for m in METHODS)
            reduction = change(a, b)
            print(f"{label} {n:3} | {a['extraMiB']:.1f} | {b['extraMiB']:.1f} | {reduction:.1f}%")
            key = f"{label} & {n}"
            memory.append(f"{key} & {a['extraMiB']:.1f} & {b['extraMiB']:.1f} & "
                          f"{reduction:.1f}\\%")
            costs.append(f"{key} & {a['zipMiB']:.2f} & {b['zipMiB']:.2f} & "
                         f"{a['seconds']:.2f} & {b['seconds']:.2f}")
            peaks.append(f"{key} & {a['inputMiB']:.1f} & {a['peakMiB']:.1f} & {b['peakMiB']:.1f} & "
                         f"{change(a,b,'peakMiB'):.1f}\\%")
            for j, r in enumerate((a, b)):
                color = ("rust", "teal")[j]
                bars.append(r"\barrow{%s}{%d}{%s}{%.2f}{%.2f}{%.2f}" % (
                    color, 7 - i * 3 - j, n if j == 0 else "",
                    r["extraMiB"], r["minExtra"], r["maxExtra"]))
        yield label + "bars", "\n".join(bars)
    for name, rows in [("memoryRows", memory), ("costRows", costs), ("peakRows", peaks)]:
        yield name, " \\\\\n".join(rows) + r" \\"
    for label in FIXTURES.values():
        a, b = (results[label, 200, m] for m in METHODS)
        yield label + "saving", f"{change(a,b):.1f}\\%"
        yield label + "peakSaving", f"{change(a,b,'peakMiB'):.1f}\\%"
        yield label + "blob", f"{a['extraMiB']:.1f}"
        yield label + "stream", f"{b['extraMiB']:.1f}"
        yield label + "sizeChange", f"{-change(a,b,'zipMiB'):.2f}\\%"
    yield "largestGap", str(max(r["maxGapMs"] for r in results.values()))


if __name__ == "__main__":
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "results.jsonl"
    results = summarize(source)
    with (source.parent / "summary.csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=next(iter(results.values())).keys(), lineterminator="\n")
        writer.writeheader()
        for row in results.values():
            writer.writerow({k: round(v, 4) if isinstance(v, float) else v for k, v in row.items()})
    (source.parent / "results.tex").write_text("".join(
        "\\newcommand{\\" + name + "}{%\n" + value + "}\n" for name, value in exhibits(results)))
