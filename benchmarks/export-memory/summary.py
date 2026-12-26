"""Validate the three measurement series and generate the paper's tables and charts."""
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path
from statistics import median

HERE = Path(__file__).resolve().parent
FIXTURES = {"mountain.jpg": "JPEG", "miles.ppm": "PPM"}
COUNTS = (20, 100, 200)
METHODS = ("blob", "stream", "folder")


def summarize(source):
    groups = defaultdict(list)
    versions = set()
    for line in source.read_text().splitlines():
        row = json.loads(line)
        # Preserve the original 36 ZIP records unchanged.
        if "zipBytes" in row:
            row["outputBytes"] = row.pop("zipBytes")
        if row["method"] == "folder":
            assert row["inputBytes"] == row["outputBytes"]
            assert min(row[k] for k in ("inspectionMs", "copyMs", "conflictMs")) > 0
            assert row["inspectionMs"] + row["copyMs"] <= row["ms"] + 1
        versions.add(row["chromium"])
        assert row["deltaKiB"] == row["peakKiB"] - row["baselineKiB"] > 0
        assert row["samples"] > 0 and row["outputBytes"] > 0 and row["ms"] > 0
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
                assert len({r["outputBytes"] for r in trials}) == 1
                extra = [r["deltaKiB"] / 1024 for r in trials]
                times = [r["ms"] / 1000 for r in trials]
                results[label, count, method] = dict(
                    fixture=fixture, count=count, method=method,
                    inputMiB=trials[0]["inputBytes"] / 2**20,
                    outputMiB=trials[0]["outputBytes"] / 2**20,
                    idleMiB=median(r["baselineKiB"] for r in trials) / 1024,
                    peakMiB=median(r["peakKiB"] for r in trials) / 1024,
                    extraMiB=median(extra), minExtra=min(extra), maxExtra=max(extra),
                    seconds=median(times), minSeconds=min(times), maxSeconds=max(times),
                    inspectionMs=median(r["inspectionMs"] for r in trials) if method == "folder" else "",
                    copyMs=median(r["copyMs"] for r in trials) if method == "folder" else "",
                    conflictMs=median(r["conflictMs"] for r in trials) if method == "folder" else "",
                    maxGapMs=max(r["maxGapMs"] for r in trials))
    assert not groups
    return results


def change(a, b, key="extraMiB"):
    return 100 * (1 - b[key] / a[key])


def exhibits(results):
    tables = {name: [] for name in ("memory", "peak", "time", "size", "inspection")}
    for label in FIXTURES.values():
        bars = []
        for i, n in enumerate(COUNTS):
            group = [results[label, n, method] for method in METHODS]
            blob, stream, folder = group
            prefix = f"{label} & {n} & "
            for table, metric, digits in (("memory", "extraMiB", 1), ("peak", "peakMiB", 1),
                                          ("time", "seconds", 2), ("size", "outputMiB", 2)):
                cells = [f"{r[metric]:.{digits}f}" for r in group]
                if table == "memory":
                    print(f"{label} {n} | " + " | ".join(cells))
                if table == "peak":
                    cells.insert(0, f"{blob['inputMiB']:.1f}")
                tables[table].append(prefix + " & ".join(cells))
            tables["inspection"].append(prefix + " & ".join(
                f"{folder[k]:.1f}" for k in ("inspectionMs", "copyMs", "conflictMs")))
            for j, r in enumerate(group):
                bars.append(r"\barrow{%s}{%d}{%s}{%.2f}{%.2f}{%.2f}" % (
                    ("rust", "teal", "blueink")[j], 10 - i * 4 - j, n if j == 1 else "",
                    r["extraMiB"], r["minExtra"], r["maxExtra"]))
        yield label + "bars", "\n".join(bars)
        yield label + "saving", f"{change(blob, stream):.1f}\\%"
        yield label + "peakSaving", f"{change(blob, stream, 'peakMiB'):.1f}\\%"
        for method, row in zip(METHODS, group):
            yield label + method, f"{row['extraMiB']:.1f}"
    for name, rows in tables.items():
        yield name + "Rows", (" " + r"\\" + "\n").join(rows) + r" \\"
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
