"""Compile the closed histogram switch schema for native and WASM builds."""
import json
from pathlib import Path
import re
import sys

schema = json.loads((Path(__file__).resolve().parents[1] / "schemas/analysis.schema.json").read_text())
group = schema["properties"]["histograms"]
if set(schema["properties"]) != {"histograms", "descriptive", "alpha_mode"} or any(
    node["type"] != "object" or node["additionalProperties"] or node.get("required")
    for node in (schema, group)
):
    raise ValueError("Update the statistics parser for the new schema structure")

modes = schema["properties"]["alpha_mode"]
if modes["enum"] != ["weighted", "visible", "raw", "composite"] or modes["default"] != "weighted":
    raise ValueError("Update the alpha modes in analysis.hpp")

channels = group["properties"]
metrics = schema["properties"]["descriptive"]["properties"]
if set(metrics["channels"]["items"]["enum"]) != set(channels):
    raise ValueError("Descriptive metrics and histograms must use the same channels")
defaults = metrics["percentiles"]["default"]
entries = []
for name, spec in channels.items():
    if not re.fullmatch("[a-z][a-zA-Z0-9]*", name) or spec["type"] != "boolean" or spec["default"] is not False:
        raise ValueError(f"Unsupported histogram switch: {name}")
    entries.append(f'    {{"{name}", {json.dumps(spec["description"])}}},')

header = """// Generated from analysis.schema.json. Do not edit.
#pragma once
#include <cstddef>

namespace analysis {
inline constexpr int defaultPercentiles[] = {%s};
enum Channel : std::size_t { %s, channelCount };
struct ChannelInfo { const char* name; const char* description; };
inline constexpr ChannelInfo channels[channelCount] = {
%s
};
}
""" % (", ".join(map(str, defaults)), ", ".join(channels), "\n".join(entries))

target = Path(sys.argv[1])
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(header)
