#include "analysis/analysis.hpp"
#include "core/compositing.hpp"

namespace analysis {
Result analyze(const image<float>& input, const Config& config) {
    Result result;
    result.computed = config;
    const auto enabled = config.histograms | config.descriptive;
    if (enabled.none()) return result;

    auto& bins = result.histograms;
    const bool colors = enabled.count() > size_t(enabled[alpha]);
    for (size_t i = 0; i < input.data.size(); ++i) {
        const float a = input.alphaAt(i);
        if (a == 0) ++result.transparent;
        else if (a == 1) ++result.opaque;
        else ++result.partial;
        result.coverage += a;
        if (enabled[alpha]) ++bins[alpha][std::lround(a * 255.f)];
        if (!colors) continue;

        const double weight = config.mode == AlphaMode::weighted ? a
            : config.mode == AlphaMode::visible ? double(a > 0) : 1.;
        if (weight == 0) continue;
        // Keep the existing linear RGB levels. Only the composite mode
        // changes the color being measured, before output gamma.
        const auto& source = input.data[i];
        const pixel<unsigned char> p(config.mode == AlphaMode::composite
            ? compositing::overBackground(source, a, config.background) : source);
        if (enabled[redChannel]) bins[redChannel][p.r] += weight;
        if (enabled[greenChannel]) bins[greenChannel][p.g] += weight;
        if (enabled[blueChannel]) bins[blueChannel][p.b] += weight;
        if (enabled[greyscale]) {
            const auto level = std::lround(0.2126*p.r + 0.7152*p.g + 0.0722*p.b);
            bins[greyscale][level] += weight;
        }
        if (enabled[intensity]) bins[intensity][(p.r + p.g + p.b) / 3] += weight;
        if (enabled[value] || enabled[chroma]) {
            const auto high = std::max({p.r, p.g, p.b});
            if (enabled[value]) bins[value][high] += weight;
            if (enabled[chroma]) bins[chroma][high - std::min({p.r, p.g, p.b})] += weight;
        }
    }
    if (!input.data.empty()) result.coverage /= input.data.size();
    for (std::size_t i = 0; i < channelCount; ++i) {
        if (!config.descriptive[i] || std::none_of(bins[i].begin(), bins[i].end(), [](double n) { return n > 0; }))
            continue;
        const bool weighted = i != alpha && config.mode == AlphaMode::weighted && result.partial > 0;
        result.descriptive[i] = describe(bins[i], config.percentiles, weighted);
    }
    return result;
}
}
