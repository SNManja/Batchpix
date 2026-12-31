#include "io/analysis_export.hpp"
#include "json.hpp"
#include <filesystem>
#include <fstream>
#include <stdexcept>

namespace {
nlohmann::json metricsJson(const analysis::DescriptiveMetrics& m) {
    auto percentiles = nlohmann::json::object();
    for (const auto& [key, value] : m.percentiles) percentiles[std::to_string(key)] = value;
    return {
        {"min", m.min}, {"max", m.max}, {"range", m.range}, {"mode", m.mode},
        {"mean", m.mean}, {"median", m.median}, {"variance", m.variance},
        {"stdDeviation", m.stdDeviation}, {"entropy", m.entropy}, {"iqr", m.iqr},
        {"skewness", m.skewness ? nlohmann::json(*m.skewness) : nlohmann::json(nullptr)},
        {"kurtosis", m.kurtosis ? nlohmann::json(*m.kurtosis) : nlohmann::json(nullptr)},
        {"percentiles", percentiles}
    };
}

void saveJson(const nlohmann::json& j, const std::string& path) {
    std::ofstream out(path);
    if (!out.is_open()) {
        throw std::runtime_error("Could not open file: " + path);
    }
    out << j.dump(4);
    out.close();
    if (!out) throw std::runtime_error("Could not write statistics: " + path);
}

}

void exportAnalysis(const analysis::Result& result, const std::string& outputDir, const std::string& outputName) {
    const auto dir = std::filesystem::path(outputDir) / "stats";
    std::filesystem::create_directories(dir);
    auto document = nlohmann::json::object();
    for (std::size_t i = 0; i < analysis::channelCount; ++i) {
        const auto name = analysis::channels[i].name;
        if (result.computed.descriptive[i]) {
            auto& summary = document["descriptive"][name];
            if (result.descriptive[i]) summary = metricsJson(*result.descriptive[i]);
            if (i == analysis::alpha && result.descriptive[i]) {
                summary["transparent"] = result.transparent;
                summary["semitransparent"] = result.partial;
                summary["opaque"] = result.opaque;
                summary["coverage"] = result.coverage;
            }
        }
        if (!result.computed.histograms[i]) continue;
        const auto& bins = result.histograms[i];
#ifndef __EMSCRIPTEN__
        // The browser draws only the selected result from the JSON counts.
        graphicHistogram(bins, (dir / (outputName + "_" + name + ".png")).string());
#endif
        auto& counts = document[name] = nlohmann::json::array();
        for (double n : bins) {
            if (n == std::floor(n)) counts.push_back(static_cast<std::uint64_t>(n));
            else counts.push_back(n);
        }
    }
    if (!document.empty())
        document["alpha_mode"] = analysis::modeNames[static_cast<size_t>(result.computed.mode)];
    saveJson(document, (dir / (outputName + "_stats.json")).string());
}
