#include "profiling/profile.hpp"
#include "io/format_registry.hpp"
#include "io/image_io.hpp"
#include "core/compositing.hpp"
#include <memory>
#include <stdexcept>

using namespace image_io;

image<float> read_image(std::string input_path) {
    const auto* format = ImageFormatRegistry::instance().find(imageExtension(input_path));
    if (!format || !format->decode)
        throw std::runtime_error("Unsupported input format: " + input_path);
    return format->decode(input_path);
}

void write_image(const image<float>& img, std::string output_path, pixel<float> background,
                 EncodeOptions options) {
    const auto* format = ImageFormatRegistry::instance().find(imageExtension(output_path));
    if (!format || !format->encode)
        throw std::runtime_error("Unsupported output format: " + output_path);

    const int width = img.width, height = img.height;
    if (width <= 0 || height <= 0 || img.data.size() != static_cast<size_t>(width) * height)
        throw std::runtime_error("Invalid image dimensions: " + output_path);

    if (img.hasAlpha() && img.alpha().size() != img.data.size())
        throw std::runtime_error("Invalid alpha dimensions: " + output_path);

    profiling::Stage rasterStage(&profiling::Record::raster);
    const bool rgba = img.hasAlpha() && format->layout == Layout::RGBA;
    const int limit = format->maxDimension;
    if (limit && (width > limit || height > limit))
        throw std::runtime_error(format->name + " dimensions exceed " + std::to_string(limit) + " pixels");
    const int channels = format->layout == Layout::Gray ? 1 : (rgba ? 4 : 3);
    Raster raster{width, height, channels, {}};
    raster.pixels.resize(img.data.size() * channels);
    auto prepare = [&](size_t i) {
        auto rgb = img.data[i];
        if (!rgba && img.hasAlpha()) {
            const float a = img.alphaAt(i);
            rgb = compositing::overBackground(rgb, a, background);
        }
        return rgb;
    };
    auto pack = [&](size_t i, pixel<float> rgb) {
        const pixel<unsigned char> encoded = rgb;
        auto* out = raster.pixels.data() + i * channels;
        if (channels == 1) {
            out[0] = (299 * encoded.r + 587 * encoded.g + 114 * encoded.b + 500) / 1000;
            return;
        }
        out[0] = encoded.r;
        out[1] = encoded.g;
        out[2] = encoded.b;
        if (rgba) out[3] = static_cast<unsigned char>(std::lround(img.alphaAt(i) * 255.f));
    };
    if (!profiling::current) {
        for (size_t i = 0; i < img.data.size(); ++i) {
            auto rgb = prepare(i);
            applyGamma(rgb, kPerceptualGamma);
            pack(i, rgb);
        }
    } else {
        // Separate the fused output pass in bounded blocks, avoiding per-pixel clocks.
        constexpr size_t block = 4096;
        std::vector<pixel<float>> pixels(std::min(block, img.data.size()));
        for (size_t base = 0; base < img.data.size(); base += block) {
            const size_t count = std::min(block, img.data.size() - base);
            for (size_t i = 0; i < count; ++i) pixels[i] = prepare(base + i);
            {
                profiling::Stage gamma(&profiling::Record::gamma);
                for (size_t i = 0; i < count; ++i) applyGamma(pixels[i], kPerceptualGamma);
            }
            profiling::Stage quantize(&profiling::Record::quantize);
            for (size_t i = 0; i < count; ++i) pack(base + i, pixels[i]);
        }
    }
    profiling::Stage write(&profiling::Record::write);
    std::unique_ptr<FILE, int (*)(FILE*)> file(fopen(output_path.c_str(), "wb"), fclose);
    if (!file) throw std::runtime_error("Could not open output file: " + output_path);

    if (format->quality && !options.quality) options.quality = format->quality->defaultValue;
    {
        profiling::Stage encode(&profiling::Record::encode);
        if (!format->encode(file.get(), raster, options) || ferror(file.get()))
            throw std::runtime_error("Could not write image: " + output_path);
    }
    if (fclose(file.release()) != 0)
        throw std::runtime_error("Could not close output file: " + output_path);
}
