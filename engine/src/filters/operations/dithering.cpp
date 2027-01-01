#include "filters/operations/dithering.hpp"
#include "registry/parameters.hpp"

namespace dithering {
Plan prepare(const SelectedOption& choice) {
    Plan plan;
    if (choice.type == "none") return plan;
    const auto& fields = choice.params;
    if (choice.type == "halftone") {
        plan.amount = fields.read(parameters::bayerAmount);
        if (plan.amount > 0) {
            plan.size = fields.read(parameters::dotSize);
            plan.screen = Plan::ScreenSettings{fields.read(parameters::dotAngle), fields.read(parameters::dotShape)};
        }
        return plan;
    }
    if (choice.type == "bayer") {
        plan.amount = fields.read(parameters::bayerAmount);
        if (!plan.amount) return plan;
        plan.size = fields.read(parameters::ditherSize);
        const int side = 1 << fields.read(parameters::bayerLevels);
        auto& matrix = plan.matrix;
        matrix.assign(side, std::vector<float>(side));
        for (int n = 1; n < side; n *= 2) {
            for (int y = 0; y < n; ++y) {
                for (int x = 0; x < n; ++x) {
                    const float base = 4 * matrix[y][x];
                    matrix[y][x] = base;
                    matrix[y][x+n] = base + 2;
                    matrix[y+n][x] = base + 3;
                    matrix[y+n][x+n] = base + 1;
                }
            }
        }
        for (auto& row : matrix)
            for (float& v : row) v = ((v + .5f) / (side * side) - .5f) * plan.amount;
        return plan;
    }
    plan.amount = fields.read(parameters::diffusionAmount);
    if (!plan.amount) return plan;
    plan.serpentine = fields.read(parameters::serpentine);
    const auto noise = fields.read(parameters::noiseSettings);
    plan.noise = noise.read(parameters::noise);
    plan.seed = noise.read(parameters::noiseSeed);
    if (choice.type == "floydSteinberg") {
        plan.taps = {{1,0,7.f/16}, {-1,1,3.f/16}, {0,1,5.f/16}, {1,1,1.f/16}};
    } else if (choice.type == "atkinson") {
        constexpr float w = 1.f / 8;
        plan.taps = {{1,0,w}, {2,0,w}, {-1,1,w}, {0,1,w}, {1,1,w}, {0,2,w}};
    } else throw std::invalid_argument("Unknown dithering strategy");
    return plan;
}
} // namespace dithering
