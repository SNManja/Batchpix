"""Isolate GCC's loop and SLP passes in grayscale.cpp with the native benchmark."""
import csv
import io
import json
from pathlib import Path
import shlex
import statistics
import subprocess
import sys

root = Path("build/native-simd").resolve()
out = Path("build/simd-study").resolve()
out.mkdir(parents=True, exist_ok=True)
commands = json.loads((root / "compile_commands.json").read_text())
entry = next(c for c in commands if c["file"].endswith("/color/grayscale.cpp"))
flags = shlex.split(entry["command"])
if "-ftree-vectorize" not in flags or "-ffp-contract=off" not in flags:
    sys.exit("Build the GCC benchmark with SIMD=ON first")

modes = {
    "both": [],
    "no_loop": ["-fno-tree-loop-vectorize"],
    "no_slp": ["-fno-tree-slp-vectorize"],
    "neither": ["-fno-tree-vectorize"],
}
for mode, extra in modes.items():
    obj = out / (mode + ".o")
    cmd = flags.copy()
    cmd[cmd.index("-o") + 1] = str(obj)
    subprocess.run(cmd + extra, cwd=entry["directory"], check=True)
    with (out / (mode + ".asm")).open("w") as asm:
        subprocess.run(["objdump", "-d", "-Mintel", obj], stdout=asm, check=True)
    # Resolve the filter from this object before consulting the unchanged archive.
    subprocess.run([cmd[0], "engine/CMakeFiles/imgengine_benchmark.dir/benchmarks/filters.cpp.o",
                    obj, "libimgengine_core.a", "libwebp.a", "libsharpyuv.a", "-pthread",
                    "-o", out / mode], cwd=root, check=True)

names = list(modes)
samples = {name: [] for name in names}
reference = None
with (out / "grayscale.csv").open("w", newline="") as stream:
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(["round", "mode", "median_ms", "rgb_hash"])
    for i in range(len(names)):
        for name in names[i:] + names[:i]:
            result = subprocess.check_output([out / name, "1920", "1080", "1", "9"], text=True)
            row = next(r for r in csv.DictReader(io.StringIO(result)) if r["filter"] == "grayscale")
            reference = reference or row["rgb_hash"]
            if reference != row["rgb_hash"]:
                sys.exit("Grayscale float fingerprint mismatch")
            samples[name].append(float(row["median_ms"]))
            writer.writerow([i+1, name, row["median_ms"], reference])
for name, values in samples.items():
    print(name, statistics.median(values))
