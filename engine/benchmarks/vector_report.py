"""Replay GCC compilation for the benchmark filters without replacing build objects."""
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys


def report_loops(entry, report):
    args = shlex.split(entry["command"])
    args[args.index("-o") + 1] = os.devnull
    result = subprocess.run(
        args + ["-fopt-info-vec-optimized-missed"],
        cwd=entry["directory"], env=dict(os.environ, LC_ALL="C"),
        stderr=subprocess.PIPE, text=True,
    )
    report.write_text(result.stderr)
    if result.returncode:
        sys.exit(f"GCC vectorization diagnostics failed. See {report}\n{result.stderr[-500:]}")
    print(report)
    for line in dict.fromkeys(result.stderr.splitlines()):
        if ("point_transform.hpp:" in line or "dithering.hpp:" in line) and any(message in line for message in (
            "loop vectorized", "couldn't vectorize loop", "unsupported control flow in loop",
        )):
            print(" ", line)


def main(build):
    out = build / "vector-report"
    out.mkdir(exist_ok=True)
    entries = json.loads((build / "compile_commands.json").read_text())
    sources = {
        "basic_adjustments.cpp", "grayscale.cpp", "saturation.cpp", "gamma.cpp",
        "white_balance.cpp", "sepia.cpp", "duotone.cpp", "threshold.cpp",
    }
    for entry in entries:
        source = Path(entry["file"])
        if source.name in sources and "imgengine_core.dir" in entry["command"]:
            report_loops(entry, out / (source.stem + ".txt"))
            sources.remove(source.name)
    if sources:
        sys.exit(f"Missing compile commands for {sorted(sources)}")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
