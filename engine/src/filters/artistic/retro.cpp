#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/point_transform.hpp"
#include "execution/parallel_for_rows.hpp"
#include "registry/parameters.hpp"

namespace {
// Original display-space palettes. Four-entry ramps run from dark to light.
std::vector<int> paletteFor(const std::string& name) {
    if (name == "Pocket Green") return {0x102d24, 0x356348, 0x91b749, 0xd8e980};
    if (name == "Pocket Silver") return {0x171b25, 0x545963, 0xa2a9a4, 0xe5eadb};
    if (name == "Virtual Red") return {0x070004, 0x5e0009, 0xbc0815, 0xff3828};
    if (name == "Pocket Color") return {
        0x232342, 0x57517b, 0xac7ab1, 0xe34763, 0xff9568, 0xffdf71,
        0xfff8df, 0x9bd667, 0x26866b, 0x3957bc, 0x48b8da, 0xbbece0};
    if (name == "Cartridge 8") return {
        0x101120, 0x45445c, 0x9698ac, 0xfff8e4, 0x322799, 0x2260de, 0x53c6ff, 0x0a8991,
        0x146249, 0x53b52f, 0xe5dc46, 0xe77b25, 0x89401e, 0xd82639, 0xf86ab1, 0x8f34a6};
    if (name == "Arcade 16") return {
        0x0c0922, 0x211749, 0x47337e, 0x8452b6, 0xc285ed, 0xf0c7ff, 0xfffdec, 0xb9c5dc,
        0x263456, 0x425879, 0x71889a, 0x192281, 0x304dcc, 0x3688f4, 0x53dafa, 0xacfffc,
        0x104154, 0x12756d, 0x19b28c, 0x68e192, 0xbced53, 0xffea7b, 0xffb338, 0xf26b32,
        0x773330, 0xb7583b, 0xe39465, 0xffc9a3, 0x771d55, 0xcb205e, 0xf74582, 0xff96c1};
    throw std::invalid_argument("Unknown console palette");
}

struct Swatch {
    pixel<float> display, linear;
    explicit Swatch(int hex) {
        display = {float(hex >> 16) / 255, float((hex >> 8) & 255) / 255, float(hex & 255) / 255};
        linear = display;
        applyGamma(linear, kLinearGamma);
    }
};

pixel<float> mapColor(pixel<float> p, const std::vector<Swatch>& colors, float contrast, float dither) {
    clampPixel(p);
    applyGamma(p, kPerceptualGamma);
    auto adjust = [&](float v) { return clamp((v - .5f) * contrast + .5f + dither); };
    if (colors.size() == 4)
        return colors[std::lround(3 * adjust(weightedGrey(p)))].linear;

    p = {adjust(p.r), adjust(p.g), adjust(p.b)};
    float best = 2.f;
    pixel<float> result;
    for (const auto& color : colors) {
        const auto delta = color.display - p;
        const float distance = .30f * delta.r * delta.r + .55f * delta.g * delta.g + .15f * delta.b * delta.b;
        if (distance < best) {
            best = distance;
            result = color.linear;
        }
    }
    return result;
}
}

void retroConsoleFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int size = ctx.read(parameters::pixelateSize);
    const float contrast = ctx.read(parameters::consoleContrast);
    std::vector<Swatch> colors;
    for (int hex : paletteFor(ctx.read(parameters::consolePalette))) colors.emplace_back(hex);
    const float strength = ctx.read(parameters::consoleDither) / (colors.size() == 4 ? 3.f : 4.f);
    // Pixelate already handles partial blocks, alpha-weighted averages and optional block opacity.
    pixelateFilter(src, dst, ctx);
    const int rows = (src.height - 1) / size + 1;
    parallelForRows(rows, 0, [&](int first, int last) {
        constexpr int bayer[4][4] = {{0,8,2,10}, {12,4,14,6}, {3,11,1,9}, {15,7,13,5}};
        for (int row = first; row < last; ++row) {
            const int top = row * size, bottom = std::min(src.height, top + size);
            for (int left = 0; left < src.width; left += size) {
                const float threshold = (bayer[row % 4][(left / size) % 4] - 7.5f) / 16;
                const auto color = mapColor(dst.data[top * src.width + left], colors, contrast, strength * threshold);
                for (int y = top; y < bottom; ++y)
                    std::fill_n(dst.data.begin() + y * src.width + left, std::min(size, src.width - left), color);
            }
        }
    });
}

void crtFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int pitch = ctx.read(parameters::crtPitch);
    const float lines = ctx.read(parameters::crtLines);
    const float dim = 1.f - ctx.read(parameters::crtMask);
    resizeToMatchSrc(src, dst);
    parallelForRows(src.height, 0, [&](int first, int last) {
        for (int y = first; y < last; ++y) {
            const float beam = 1.f - lines * .5f * (1.f - std::cos(6.28318530718f * (y % pitch) / pitch));
            for (int x = 0; x < src.width; ++x) {
                const int i = y * src.width + x;
                const auto p = src.data[i] * beam;
                dst.data[i] = {x % 3 == 0 ? p.r : p.r * dim, x % 3 == 1 ? p.g : p.g * dim,
                               x % 3 == 2 ? p.b : p.b * dim};
            }
        }
    });
}
