#include "pipeline/pipeline.hpp"
#include "profiling/profile.hpp"
#include <utility>

namespace {
struct Session {
    profiling::Record data;
    profiling::Record* previous = std::exchange(profiling::current, &data);
    ~Session() { profiling::current = previous; }
};

double ms(profiling::Duration d) {
    return std::chrono::duration<double, std::milli>(d).count();
}
}

json profileSingleImage(const std::string& filename, const std::string& inputDir,
                        const std::string& outputDir, const Pipeline& pipeline) {
    Session session;
    auto& p = session.data;
    const auto start = p.last;
    processSingleImage(filename, inputDir, outputDir, pipeline);
    p.enter(&p.other);
    const auto total = p.last - start;
    auto steps = json::array();
    for (const auto& step : p.steps)
        steps.push_back({{"index", step.index}, {"filter", step.filter}, {"ms", ms(step.elapsed)}});
    return {
        {"input", filename}, {"output", pipeline.outputName(filename)},
        {"width", p.width}, {"height", p.height}, {"totalMs", ms(total)},
        {"stagesMs", {
            {"read", ms(p.read)}, {"decode", ms(p.decode)}, {"readDecode", ms(p.readDecode)},
            {"linearize", ms(p.linearize)},
            {"orientation", ms(p.orientation)}, {"unpack", ms(p.unpack)}, {"filters", ms(p.filters)},
            {"analysis", ms(p.analysis)}, {"exportAnalysis", ms(p.exportAnalysis)},
            {"raster", ms(p.raster)}, {"gamma", ms(p.gamma)}, {"quantize", ms(p.quantize)},
            {"encode", ms(p.encode)}, {"write", ms(p.write)},
            {"encodeWrite", ms(p.encodeWrite)}, {"other", ms(p.other)}
        }},
        {"filters", std::move(steps)}
    };
}
