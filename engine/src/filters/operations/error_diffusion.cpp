#include "filters/operations/error_diffusion.hpp"
#include "registry/parameters.hpp"
#include <optional>
#include <random>

void diffuseError(const image<float>& src, image<float>& dst, const filterContext& ctx,
                  std::initializer_list<DiffusionTap> taps) {
    const bool perceptual = ctx.read(parameters::perceptual);
    const float amount = ctx.read(parameters::diffusionAmount);
    const int steps = ctx.read(parameters::depth) - 1;
    const float noise = ctx.read(parameters::noise);
    const int seed = ctx.read(parameters::noiseSeed);
    const bool serpentine = ctx.read(parameters::serpentine);
    const bool limited = ctx.read(parameters::domain) == "clamp";

    std::optional<std::mt19937> generator;
    if (noise > 0.f && amount > 0.f)
        generator.emplace(seed == 0 ? std::random_device{}() : static_cast<unsigned>(seed));

    dst = src.rgbCopy();
    if (limited) clampImage(dst);
    if (perceptual) perceptualGamma(dst);

    // Keep rounding in double precision as in the original Floyd-Steinberg path.
    const auto quantize = [steps](float v) {
        return static_cast<float>(std::round(double(v * steps)) / steps);
    };
    for (int y = 0; y < dst.height; ++y) {
        const int direction = serpentine && y % 2 ? -1 : 1;
        for (int i = 0; i < dst.width; ++i) {
            const int x = direction == 1 ? i : dst.width - 1 - i;
            auto& p = dst.data[y * dst.width + x];
            const pixel<float> next{quantize(p.r), quantize(p.g), quantize(p.b)};
            const pixel<float> error{p.r - next.r, p.g - next.g, p.b - next.b};
            p = next;

            float factor = 1.f;
            if (generator) {
                const float unit = ((*generator)() >> 8) * 0x1p-24f;
                factor += (2.f * unit - 1.f) * noise;
            }
            const float coverage = src.alphaAt(y * src.width + x);
            if (coverage == 0) continue;
            for (const auto& tap : taps) {
                const int tx = x + direction * tap.dx, ty = y + tap.dy;
                if (auto* target = pixel_ptr(dst, tx, ty)) {
                    const float visible = coverage * src.alphaAt(ty * src.width + tx);
                    *target += error * (amount * (factor * tap.weight) * visible);
                }
            }
        }
    }
    if (perceptual) linearizeGamma(dst);
    if (limited) clampImage(dst);
}
