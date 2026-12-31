#pragma once
#include "analysis/channels.hpp"
#include "core/image.hpp"
#include <array>
#include <bitset>
#include <cstdint>
#include <map>
#include <optional>
#include <vector>

namespace analysis {
using Histogram = std::array<double, 256>;
struct DescriptiveMetrics {
    int min, max, mode, range;
    double mean, median, variance, stdDeviation, entropy, iqr;
    std::optional<double> skewness, kurtosis;
    std::map<int, double> percentiles;
};

DescriptiveMetrics describe(const Histogram& bins, const std::vector<int>& percentiles,
                            bool weighted = false);

enum class AlphaMode { weighted, visible, raw, composite };
inline constexpr const char* modeNames[] = {"weighted", "visible", "raw", "composite"};

struct Config {
    AlphaMode mode = AlphaMode::weighted;
    pixel<float> background{1, 1, 1};
    std::bitset<channelCount> histograms;
    std::bitset<channelCount> descriptive;
    std::vector<int> percentiles{std::begin(defaultPercentiles), std::end(defaultPercentiles)};
};
struct Result {
    std::array<Histogram, channelCount> histograms{};
    std::array<std::optional<DescriptiveMetrics>, channelCount> descriptive;
    Config computed;
    std::uint64_t transparent = 0, partial = 0, opaque = 0;
    double coverage = 0;
};

Result analyze(const image<float>& input, const Config& config);
}
