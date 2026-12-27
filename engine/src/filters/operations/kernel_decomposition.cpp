#include "filters/operations/kernel_decomposition.hpp"
#include <stdexcept>
#include <algorithm>
#include "core/linear_algebra_operations.hpp"

SplitKernel splitKernel(const Kernel& k) {
    const auto n = k.size();
    const auto& values = k.values();
    SplitKernel sk;
    sk.rowValues.assign(1, std::vector<float>(n));
    sk.colValues.assign(n, std::vector<float>(1));

    float pivot = values[0][0];
    std::size_t pivotRow = 0;
    std::size_t pivotCol = 0;
    for (std::size_t i = 0; i < n; i++){
        for (std::size_t j = 0; j < n; j++) {
            if (std::abs(values[i][j]) > std::abs(pivot)) {
                pivot = values[i][j];
                pivotRow = i;
                pivotCol = j;
            }
        }
    }
    if (floatCmp(pivot, 0) == 0) {
        throw std::runtime_error("Max kernel absolute value is 0");
    }

    for (std::size_t j = 0; j < n; j++) sk.rowValues[0][j] = values[pivotRow][j] / pivot;

    for (std::size_t i = 0; i < n; i++) sk.colValues[i][0] = values[i][pivotCol];

    // sanity check
    const std::pair<std::size_t, std::size_t> probes[] = {
        {0, 0},
        {0, n-1},
        {n-1, 0},
        {n-1, n-1},
        {n/2, n/2}
    };

    for (auto [i, j] : probes) {
        float reconstructed = sk.colValues[i][0] * sk.rowValues[0][j];
        float original = values[i][j];
        if (!(floatCmp(reconstructed, original) == 0)) {
            throw std::runtime_error("Sanity check failed: kernel is not truly rank-1");
        }
    }
    return sk;
}
