#include "filters/operations/gaussian.hpp"
#include <cmath>

Kernel gaussianKernel(int size, double sigma) {
    std::vector<float> weights(size);
    double sum = 0;
    for (int i = 0; i < size; ++i) {
        const double distance = (i - size / 2) / sigma;
        weights[i] = std::exp(-0.5 * distance * distance);
        sum += weights[i];
    }
    for (auto& weight : weights) weight /= sum;
    return Kernel::outerProduct(weights);
}
