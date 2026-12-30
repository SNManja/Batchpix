#include "io/image_io.hpp"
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

void write_image(image<float>& img, std::string output_path) {
    const auto dot = output_path.find_last_of('.');
    const auto ext = dot == std::string::npos ? "" : output_path.substr(dot + 1);
    if (ext != "ppm" && ext != "jpg" && ext != "jpeg" && ext != "png")
        throw std::runtime_error("Unsupported output format: " + output_path);

    const int width = img.width, height = img.height;
    if (width <= 0 || height <= 0 || img.data.size() != static_cast<size_t>(width) * height)
        throw std::runtime_error("Invalid image dimensions: " + output_path);

    perceptualGamma(img);
    clampImage(img);
    image<unsigned char> pixels = img;
    std::unique_ptr<FILE, int (*)(FILE*)> file(fopen(output_path.c_str(), "wb"), fclose);
    if (!file) throw std::runtime_error("Could not open output file: " + output_path);

    Output output{file.get()};
    bool encoded = true;
    if (ext == "ppm") {
        output.ok = fprintf(file.get(), "P6\n%d %d\n255\n", width, height) > 0 &&
            fwrite(pixels.data.data(), sizeof(pixel<unsigned char>), pixels.data.size(), file.get()) == pixels.data.size();
    } else if (ext == "png") {
        encoded = stbi_write_png_to_func(Output::write, &output, width, height, 3, pixels.data.data(), 0);
    } else {
        encoded = stbi_write_jpg_to_func(Output::write, &output, width, height, 3, pixels.data.data(), 90);
    }
    if (!encoded || !output.ok || ferror(file.get()))
        throw std::runtime_error("Could not write image: " + output_path);
    if (fclose(file.release()) != 0)
        throw std::runtime_error("Could not close output file: " + output_path);
}

image<float> read_image(std::string input_path) {
    int w, h, c;
    std::unique_ptr<float, decltype(&stbi_image_free)> data(
        stbi_loadf(input_path.c_str(), &w, &h, &c, 3), stbi_image_free);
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
            const float* rgb = data.get() + 3 * (row * w + col);
            img.data.emplace_back(rgb[0], rgb[1], rgb[2]);
        }
    }

    return img;
}
