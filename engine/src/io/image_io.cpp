#include "io/formats.hpp"
#include "io/image_io.hpp"
#include "core/compositing.hpp"
#include "orientation.hpp"
#include <stdio.h>
#include <vector>
#include <string.h>
#include <memory>
#include <stdexcept>
#include <string>
#define STB_IMAGE_IMPLEMENTATION
#include "stb_image.h"

#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb_image_write.h"

namespace {
// STB's filename writers ignore short writes and errors while closing the file.
struct Output {
    FILE* file;
    bool ok = true;

    static void write(void* context, void* data, int size) {
        auto& output = *static_cast<Output*>(context);
        if (output.ok && size > 0)
            output.ok = fwrite(data, 1, size, output.file) == static_cast<size_t>(size);
    }
};
}

void write_image(const image<float>& img, std::string output_path, pixel<float> background) {
    const auto ext = imageExtension(output_path);
    if (!supportedImageExtension(ext))
        throw std::runtime_error("Unsupported output format: " + output_path);

    const int width = img.width, height = img.height;
    if (width <= 0 || height <= 0 || img.data.size() != static_cast<size_t>(width) * height)
        throw std::runtime_error("Invalid image dimensions: " + output_path);

    if (img.hasAlpha() && img.alpha().size() != img.data.size())
        throw std::runtime_error("Invalid alpha dimensions: " + output_path);

    const bool rgba = img.hasAlpha() && (ext == "png" || ext == "tga");
    if (ext == "tga" && (width > 65535 || height > 65535))
        throw std::runtime_error("TGA dimensions exceed 65535 pixels");
    const int channels = ext == "pgm" ? 1 : (rgba ? 4 : 3);
    std::vector<unsigned char> pixels(img.data.size() * channels);
    for (size_t i = 0; i < img.data.size(); ++i) {
        auto rgb = img.data[i];
        if (!rgba && img.hasAlpha()) {
            const float a = img.alphaAt(i);
            rgb = compositing::overBackground(rgb, a, background);
        }
        applyGamma(rgb, kPerceptualGamma);
        const pixel<unsigned char> encoded = rgb;
        auto* out = pixels.data() + i * channels;
        if (channels == 1) {
            out[0] = (299 * encoded.r + 587 * encoded.g + 114 * encoded.b + 500) / 1000;
            continue;
        }
        out[0] = encoded.r;
        out[1] = encoded.g;
        out[2] = encoded.b;
        if (rgba) out[3] = static_cast<unsigned char>(std::lround(img.alphaAt(i) * 255.f));
    }
    std::unique_ptr<FILE, int (*)(FILE*)> file(fopen(output_path.c_str(), "wb"), fclose);
    if (!file) throw std::runtime_error("Could not open output file: " + output_path);

    Output output{file.get()};
    bool encoded = true;
    if (ext == "ppm" || ext == "pgm") {
        output.ok = fprintf(file.get(), "P%d\n%d %d\n255\n", channels == 1 ? 5 : 6, width, height) > 0 &&
            fwrite(pixels.data(), 1, pixels.size(), file.get()) == pixels.size();
    } else if (ext == "bmp") {
        encoded = stbi_write_bmp_to_func(Output::write, &output, width, height, channels, pixels.data());
    } else if (ext == "tga") {
        encoded = stbi_write_tga_to_func(Output::write, &output, width, height, channels, pixels.data());
    } else if (ext == "png") {
        encoded = stbi_write_png_to_func(Output::write, &output, width, height, channels, pixels.data(), 0);
    } else {
        encoded = stbi_write_jpg_to_func(Output::write, &output, width, height, 3, pixels.data(), 90);
    }
    if (!encoded || !output.ok || ferror(file.get()))
        throw std::runtime_error("Could not write image: " + output_path);
    if (fclose(file.release()) != 0)
        throw std::runtime_error("Could not close output file: " + output_path);
}

image<float> read_image(std::string input_path) {
    int w, h, c;
    std::unique_ptr<float, decltype(&stbi_image_free)> data(
        stbi_loadf(input_path.c_str(), &w, &h, &c, 0), stbi_image_free);
    if (!data) {
        const char* reason = stbi_failure_reason();
        throw std::runtime_error("Could not read image: " + input_path + (reason ? std::string(" - ") + reason : ""));
    }

    // Normalize while copying STB's RGB data, before filters see the dimensions.
    const int orientation = image_io::orientation(input_path);
    const bool transpose = orientation >= 5;
    const bool flipX = orientation == 2 || orientation == 3 || orientation == 6 || orientation == 7;
    const bool flipY = orientation == 3 || orientation == 4 || orientation == 7 || orientation == 8;
    image<float> img;
    img.width = transpose ? h : w;
    img.height = transpose ? w : h;
    img.data.reserve(static_cast<size_t>(w) * h);
    for (int y = 0; y < img.height; ++y) {
        const int v = flipY ? img.height - 1 - y : y;
        for (int x = 0; x < img.width; ++x) {
            const int u = flipX ? img.width - 1 - x : x;
            const size_t row = transpose ? u : v;
            const size_t col = transpose ? v : u;
            const float* p = data.get() + c * (row * w + col);
            if (c <= 2) img.data.emplace_back(p[0], p[0], p[0]);
            else img.data.emplace_back(p[0], p[1], p[2]);
            if ((c == 2 || c == 4) && p[c - 1] < 1.f) {
                img.allocateAlpha();
                img.setAlpha(img.data.size() - 1, p[c - 1]);
            }
        }
    }

    return img;
}
