#include "filters/operations/kernel.hpp"
#include <limits>
#include <stdexcept>
#include <utility>

Kernel::Kernel(Matrix values) : values_(std::move(values)) {
    if (size() == 0 || size() % 2 == 0)
        throw std::invalid_argument("Kernel size must be positive and odd");
    if (size() > std::numeric_limits<int>::max())
        throw std::invalid_argument("Kernel size exceeds the coordinate range");
    for (const auto& row : values_) {
        if (row.size() != size())
            throw std::invalid_argument("Kernel must be square");
    }
}

Kernel Kernel::outerProduct(const std::vector<float>& weights) {
    Matrix matrix(weights.size(), std::vector<float>(weights.size()));
    for (std::size_t y = 0; y < weights.size(); ++y)
        for (std::size_t x = 0; x < weights.size(); ++x)
            matrix[y][x] = weights[y] * weights[x];

    Kernel kernel(std::move(matrix));
    kernel.outerProduct_ = true;
    return kernel;
}
