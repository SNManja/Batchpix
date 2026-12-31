#include "analysis/analysis.hpp"
#include <algorithm>
#include <cmath>
#include <stdexcept>

namespace analysis {
DescriptiveMetrics describe(const Histogram& bins, const std::vector<int>& percentiles, bool weighted) {
    DescriptiveMetrics out{};
    Histogram cumulative{};
    double count = 0;
    double sum = 0;
    for (int i = 0; i < 256; ++i) {
        if (bins[i]) {
            if (!count) out.min = i;
            out.max = i;
            if (bins[i] > bins[out.mode]) out.mode = i;
            sum += static_cast<double>(bins[i]) * i;
        }
        cumulative[i] = count += bins[i];
    }
    if (!count) throw std::invalid_argument("Cannot describe an empty histogram.");
    out.range = out.max - out.min;
    out.mean = sum / count;

    double third = 0, fourth = 0;
    for (int i = out.min; i <= out.max; ++i) {
        if (!bins[i]) continue;
        const double p = static_cast<double>(bins[i]) / count;
        const double delta = i - out.mean;
        const double square = delta * delta;
        out.variance += p * square;
        third += p * square * delta;
        fourth += p * square * square;
        out.entropy -= p * std::log2(p);
    }
    out.stdDeviation = std::sqrt(out.variance);
    if (out.variance > 0) {
        out.skewness = third / (out.variance * out.stdDeviation);
        out.kurtosis = fourth / (out.variance * out.variance) - 3;
    }

    // Interpolate between adjacent ranks without materializing sorted pixels.
    const auto at = [&](std::uint64_t rank) {
        return std::upper_bound(cumulative.begin(), cumulative.end(), rank) - cumulative.begin();
    };
    const auto percentile = [&](int percent) {
        if (percent < 0 || percent > 100) throw std::invalid_argument("Percentile outside 0 to 100.");
        if (weighted) {
            // Inverse weighted CDF. At an exact boundary use the midpoint
            // between the adjacent occupied bins, regardless of total mass.
            if (percent == 0) return double(out.min);
            if (percent == 100) return double(out.max);
            const double target = count * (percent / 100.0);
            const auto it = std::lower_bound(cumulative.begin(), cumulative.end(), target);
            const double low = it - cumulative.begin();
            if (*it != target) return low;
            const auto next = std::upper_bound(it, cumulative.end(), target);
            return next == cumulative.end() ? low : (low + (next - cumulative.begin())) / 2;
        }
        const auto last = static_cast<std::uint64_t>(count) - 1;
        const auto remainder = (last % 100) * percent;
        const auto rank = (last / 100) * percent + remainder / 100;
        const double fraction = (remainder % 100) / 100.0;
        const double low = at(rank);
        return fraction == 0 ? low : low + fraction * (at(rank + 1) - low);
    };
    out.median = percentile(50);
    out.iqr = percentile(75) - percentile(25);
    for (int percent : percentiles) out.percentiles.emplace(percent, percentile(percent));
    return out;
}
}
