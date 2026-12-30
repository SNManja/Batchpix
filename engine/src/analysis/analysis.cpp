#include "analysis/analysis.hpp"

namespace analysis {
Result analyze(const image<float>& input, const Config& config) {
    Result result;
    result.computed = config;
    const auto enabled = config.histograms | config.descriptive;
    if (enabled.none()) return result;

    auto& bins = result.histograms;
    for (const auto& source : input.data) {
        // Match the existing 8-bit export conversion without copying the image.
        const pixel<unsigned char> p(source);
        if (enabled[redChannel]) ++bins[redChannel][p.r];
        if (enabled[greenChannel]) ++bins[greenChannel][p.g];
        if (enabled[blueChannel]) ++bins[blueChannel][p.b];
        if (enabled[greyscale]) {
            const auto level = std::lround(0.2126*p.r + 0.7152*p.g + 0.0722*p.b);
            ++bins[greyscale][level];
        }
        if (enabled[intensity]) ++bins[intensity][(p.r + p.g + p.b) / 3];
        if (enabled[value] || enabled[chroma]) {
            const auto high = std::max({p.r, p.g, p.b});
            if (enabled[value]) ++bins[value][high];
            if (enabled[chroma]) ++bins[chroma][high - std::min({p.r, p.g, p.b})];
        }
    }
    for (std::size_t i = 0; i < channelCount; ++i) {
        if (config.descriptive[i]) result.descriptive[i] = describe(bins[i], config.percentiles);
    }
    return result;
}
}
