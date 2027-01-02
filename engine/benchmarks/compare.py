"""Compare native builds with and without automatic vectorization."""
import argparse
import csv
import io
import json
from pathlib import Path
import statistics
import subprocess
import sys


def measure(binary, args):
    output = subprocess.check_output([binary, *args], text=True)
    rows = list(csv.DictReader(io.StringIO(output)))
    if not rows or len({row["filter"] for row in rows}) != len(rows):
        raise ValueError(f"Missing or duplicate benchmark results from {binary}")
    return rows


def compare_rgb(left, right, names, width, height):
    """Read in bounded blocks, recording the first different float per filter."""
    differences = {}
    size = width * height * 12
    for name in names:
        for offset in range(0, size, 1 << 20):
            count = min(size - offset, 1 << 20)
            a, b = left.read(count), right.read(count)
            if len(a) != count or len(b) != count:
                raise ValueError(f"Truncated RGB stream during {name}")
            if a != b and name not in differences:
                first = next(i for i, pair in enumerate(zip(a, b)) if pair[0] != pair[1])
                pixel, channel = divmod((offset + first) // 4, 3)
                differences[name] = f"({pixel % width}, {pixel // width}) {'RGB'[channel]}"
    if left.read(1) or right.read(1):
        raise ValueError("Unexpected extra RGB data")
    return differences


def compare(root, args):
    scalar = root / "native-scalar" / "imgengine_benchmark"
    simd = root / "native-simd" / "imgengine_benchmark"
    # Reverse the order on the second pass to balance warmup effects.
    passes = [measure(binary, args) for binary in (scalar, simd, simd, scalar)]
    names = [row["filter"] for row in passes[0]]
    if any([row["filter"] for row in rows] != names for rows in passes):
        raise ValueError("Benchmark filters or order differ between builds")

    raw = [*args[:3], "--rgb"]
    with subprocess.Popen([scalar, *raw], stdout=subprocess.PIPE) as a, \
            subprocess.Popen([simd, *raw], stdout=subprocess.PIPE) as b:
        differences = compare_rgb(a.stdout, b.stdout, names, int(args[0]), int(args[1]))
    if a.returncode or b.returncode:
        raise ValueError("RGB verification process failed")

    results = []
    for name, rows in zip(names, zip(*passes)):
        off, on, on2, off2 = rows
        ms_off = statistics.median(float(r["median_ms"]) for r in (off, off2))
        ms_on = statistics.median(float(r["median_ms"]) for r in (on, on2))
        same_hash = len({r["rgb_hash"] for r in rows}) == 1
        results.append({
            "filter": name, "width": int(args[0]), "height": int(args[1]),
            "threads": int(args[2]), "runs_per_pass": int(args[3]),
            "off_ms": round(ms_off, 6), "on_ms": round(ms_on, 6),
            "speedup": round(ms_off / ms_on, 4) if ms_on else None,
            "rgb_equal": name not in differences and same_hash,
            "first_difference": differences.get(name, "" if same_hash else "timed hash mismatch"),
        })

    out = root / "benchmarks"
    out.mkdir(exist_ok=True)
    (out / "comparison.json").write_text(json.dumps(results, indent=2) + "\n")
    with (out / "comparison.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=results[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(results)
    print((out / "comparison.csv").read_text(), end="")
    if not all(row["rgb_equal"] for row in results):
        sys.exit("Float32 output differs between builds")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("args", nargs=4, metavar="N", help="width height threads runs")
    options = parser.parse_args()
    try:
        compare(options.root.resolve(), [str(int(n)) for n in options.args])
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
