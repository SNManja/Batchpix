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
using Histogram = std::array<std::uint64_t, 256>;
struct DescriptiveMetrics {
    int min, max, mode, range;
    double mean, median, variance, stdDeviation, entropy, iqr;
    std::optional<double> skewness, kurtosis;
    std::map<int, double> percentiles;
};

DescriptiveMetrics describe(const Histogram& bins, const std::vector<int>& percentiles);

struct Config {
    std::bitset<channelCount> histograms;
    std::bitset<channelCount> descriptive;
    std::vector<int> percentiles{std::begin(defaultPercentiles), std::end(defaultPercentiles)};
};
struct Result {
    std::array<Histogram, channelCount> histograms{};
    std::array<std::optional<DescriptiveMetrics>, channelCount> descriptive;
    Config computed;
};

Result analyze(const image<float>& input, const Config& config);
}
