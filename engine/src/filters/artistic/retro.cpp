#include "filters/artistic.hpp"
#include "filters/operations/color_math.hpp"
#include "filters/operations/dithering.hpp"
#include "execution/parallel_for_rows.hpp"
#include "registry/parameters.hpp"

namespace {
pixel<float> rgb(const parameters::RGB& c) { return {c[0], c[1], c[2]}; }

struct Swatch {
    pixel<float> display, linear;
    explicit Swatch(const parameters::RGB& color) : display(rgb(color)), linear(display) {
        applyGamma(display, kPerceptualGamma);
    }
};

struct Mapping {
    float contrast;
    float adjust(float v) const { return (v - .5f) * contrast + .5f; }
    pixel<float> display(pixel<float> p) const {
        clampPixel(p);
        perceptualGamma(p);
        return p;
    }
};

struct Palette : Mapping {
    std::vector<Swatch> colors;
    pixel<float> encode(pixel<float> p) const {
        p = display(p);
        return {adjust(p.r), adjust(p.g), adjust(p.b)};
    }
    pixel<float> limit(pixel<float> p) const {
        clampPixel(p);
        return p;
    }
    pixel<float> screen(pixel<float> value, double distance, float amount) const {
        const float limit = .5f - std::numeric_limits<float>::epsilon();
        return quantize(value, std::clamp(float(distance - .5) * amount, -limit, limit)).color;
    }
    dithering::Sample<pixel<float>> quantize(pixel<float> p, float bias) const {
        p = {clamp(p.r + bias), clamp(p.g + bias), clamp(p.b + bias)};
        const Swatch* result = &colors.front();
        float best = 2.f;
        for (const auto& color : colors) {
            const auto delta = color.display - p;
            const float distance = .30f * delta.r * delta.r + .55f * delta.g * delta.g + .15f * delta.b * delta.b;
            if (distance < best) {
                best = distance;
                result = &color;
            }
        }
        return {result->linear, result->display};
    }
};

struct Gradient : Mapping {
    parameters::Gradient stops;
    bool smooth;
    std::vector<std::size_t> index;

    float encode(pixel<float> p) const { return clamp(adjust(weightedGrey(display(p)))); }
    float limit(float v) const { return clamp(v); }
    pixel<float> screen(float value, double distance, float amount) const {
        const float limit = .5f - std::numeric_limits<float>::epsilon();
        return quantize(value, std::clamp(float(distance - .5) * amount, -limit, limit)).color;
    }
    dithering::Sample<float> quantize(float pos, float bias) const {
        auto sample = [](const auto& stop) -> dithering::Sample<float> {
            return {rgb(stop.color), stop.position};
        };
        if (pos <= stops.front().position) return sample(stops.front());
        if (pos >= stops.back().position) return sample(stops.back());
        const auto bin = static_cast<std::size_t>(pos * 4096);
        const auto first = index.empty() ? 1 : index[bin];
        const auto last = index.empty() ? stops.size() - 1 : index[bin+1];
        const auto right = std::upper_bound(stops.begin() + first, stops.begin() + last, pos,
            [](float x, const auto& stop) { return x < stop.position; });
        const auto& left = *(right - 1);
        const float t = (pos - left.position) / (right->position - left.position);
        if (!smooth) return sample(t + bias < .5f ? left : *right);
        return {mixPixels(rgb(left.color), rgb(right->color), t), pos};
    }
};
}

BasicFilter prepareGradientMap(const filterContext& ctx) {
    auto stops = ctx.read(parameters::gradientStops);
    const auto mode = ctx.read(parameters::interpolation);
    const bool smooth = mode.type == "linear";
    // Index intervals, not colors. Even stops closer than one bin remain exact.
    std::vector<std::size_t> index;
    if (stops.size() > 8) {
        index.resize(4097);
        std::size_t right = 0;
        for (std::size_t i = 0; i < index.size(); ++i) {
            while (right < stops.size() && stops[right].position <= float(i) / 4096) ++right;
            index[i] = right;
        }
    }
    Gradient q{{ctx.read(parameters::mappingContrast)}, std::move(stops), smooth, std::move(index)};
    auto plan = smooth ? dithering::Plan{} : dithering::prepare(mode.params.read(parameters::dithering));
    return dithering::compose(std::move(q), std::move(plan));
}

BasicFilter preparePaletteMapping(const filterContext& ctx) {
    Palette q{{ctx.read(parameters::mappingContrast)}, {}};
    const auto palette = ctx.read(parameters::mappingPalette);
    q.colors.reserve(palette.size());
    for (const auto& color : palette) q.colors.emplace_back(color);
    return dithering::compose(std::move(q), dithering::prepare(ctx.read(parameters::dithering)));
}

void gradientMapFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    prepareGradientMap(ctx)(src, dst, ctx);
}

void paletteMappingFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    preparePaletteMapping(ctx)(src, dst, ctx);
}

void crtFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
    const int pitch = ctx.resolve(parameters::crtPitch, src);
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
