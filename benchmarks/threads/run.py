"""Run from any directory. Print the summary and save raw samples as JSON."""
import argparse
import hashlib
import json
import platform
import random
import re
import shutil
import statistics
import subprocess
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASES = {
    "invert": {"filter": "invert", "params": {}},
    "gaussianBlur": {"filter": "gaussianBlur", "params": {"size": 7, "sigma": 1.0}},
}


EXTENDED = {
    "gaussian31": [{"filter": "gaussianBlur", "params": {"size": 31, "sigma": 5.0}}],
    "edges": [CASES["gaussianBlur"], {"filter": "sobel", "params": {"scale": 0.25}}],
    "median3": [{"filter": "median", "params": {"size": 3}}],
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def measure(binary, folder, mode, name):
    output = folder / "output" / name
    output.unlink(missing_ok=True)
    start = time.perf_counter()
    log = subprocess.check_output([binary, "--threads", str(mode)], cwd=folder, text=True)
    total = (time.perf_counter() - start) * 1000
    limit = int(re.search(r"Row thread limit: (\d+)", log)[1])
    elapsed = float(re.search(r"Filter seconds: ([\d.]+)", log)[1])
    return limit, elapsed * 1000, total, digest(output)


def benchmark(binary, source, label, steps, rounds):
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "pics").mkdir()
        (folder / "output").mkdir()
        shutil.copyfile(source, folder / "pics" / source.name)
        (folder / "pipeline.json").write_text(json.dumps({"pipeline": steps}))

        def run(mode):
            return measure(binary, folder, mode, source.name)

        _, _, _, reference = run(1)
        maximum, _, _, auto_hash = run("auto")
        if maximum < 2 or auto_hash != reference:
            raise RuntimeError("Need multiple threads and identical serial/auto outputs")
        modes = [1, *(n for n in (2, 4) if n < maximum), "auto"]
        for mode in modes[1:-1]:
            if run(mode)[3] != reference:
                raise RuntimeError(f"Warmup mismatch for {mode} threads")
        samples = []
        rng = random.Random(42)
        for i in range(rounds):
            for mode in rng.sample(modes, len(modes)):
                limit, filters, total, checksum = run(mode)
                if checksum != reference or filters <= 0:
                    raise RuntimeError(f"Invalid result for {mode} threads")
                samples.append(dict(round=i+1, threads=limit, filter_ms=filters, total_ms=total))

        print(source.name, label)
        print("threads  filter ms   speedup   total ms   speedup   time saved   wins   total p25–p75 (ms)")
        for n in sorted({row["threads"] for row in samples}):
            rows = [row for row in samples if row["threads"] == n]
            f, t = (statistics.median(row[key] for row in rows)
                    for key in ("filter_ms", "total_ms"))
            if n == 1:
                base_f, base_t = f, t
                serial = rows
            wins = sum(row["total_ms"] < baseline["total_ms"]
                       for row, baseline in zip(rows, serial))
            low, _, high = statistics.quantiles(
                [row["total_ms"] for row in rows], method="inclusive")
            print(f"{n:7} {f:10.3f} {base_f/f:8.2f}x {t:10.3f} {base_t/t:8.2f}x {1-t/base_t:11.1%}  {wins:2}/{rounds}  {low:.2f}–{high:.2f}")
        return dict(image=source.name, input_sha256=digest(source), case=label, pipeline=steps,
                    output_sha256=reference, samples=samples)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", type=Path, default=ROOT / "build/imgengine")
    parser.add_argument("--rounds", type=int, default=11)
    parser.add_argument("--out", type=Path, default=Path("threads-results.json"))
    parser.add_argument("--extended", action="store_true",
                        help="Run a wider Gaussian, Gaussian plus Sobel, and median")
    args = parser.parse_args()
    if args.rounds < 2:
        parser.error("--rounds must be at least 2")
    binary = args.binary.resolve()
    cases = EXTENDED if args.extended else {k: [v] for k, v in CASES.items()}
    results = dict(system=platform.platform(), binary_sha256=digest(binary), rounds=args.rounds,
                   cases=[benchmark(binary, ROOT / "pics" / name, label, steps, args.rounds)
                          for name in ("miles.ppm", "gato.ppm") for label, steps in cases.items()])
    args.out.write_text(json.dumps(results, indent=2) + "\n")
