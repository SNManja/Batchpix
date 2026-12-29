#include "io/image_io.hpp"
#include "orientation.hpp"
#include <stdio.h>
#include <vector>
#include <string.h>
#include <dirent.h>
#include <string>
#define STB_IMAGE_IMPLEMENTATION
#include "stb_image.h"

#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb_image_write.h"

void write_image(image<float>& img, std::string output_path) {
    FILE* f = fopen(output_path.c_str(), "wb");
    if (!f) {
        perror("Error opening output file");
        return;
    }

    size_t dotPos = output_path.find_last_of(".");
    if (dotPos == std::string::npos) return;
    std::string ext = output_path.substr(dotPos + 1);

    int width = img.width;
    int height = img.height;
    int channels = 3;
    perceptualGamma(img);
    clampImage(img);
    image<unsigned char> ucharImg = img;
    if (ext == "ppm") {
        FILE* f = fopen(output_path.c_str(), "wb");
        if (f) {
            image<unsigned char> ucharImg = img;
            fprintf(f, "P6\n%d %d\n255\n", width, height);
            fwrite(ucharImg.data.data(), sizeof(pixel<unsigned char>), width * height, f);
            fclose(f);
        }
    }

    else if (ext == "jpg" || ext == "jpeg") {
        stbi_write_jpg(output_path.c_str(), width, height, channels, ucharImg.data.data(), 90);
    }
    else if (ext == "png") {
        stbi_write_png(output_path.c_str(), width, height, channels, ucharImg.data.data(), width * channels);
    }
    else {
        fprintf(stderr, "Formato no soportado: %s\n", ext.c_str());
    }

}


image<float> read_image(std::string input_path) {
    int w, h, c;
    float* raw = stbi_loadf(input_path.c_str(), &w, &h, &c, 3);

    if (!raw) {
        fprintf(stderr, "Error STB: %s\n", stbi_failure_reason());
        return {};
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
            const float* rgb = raw + 3 * (row * w + col);
            img.data.emplace_back(rgb[0], rgb[1], rgb[2]);
        }
    }

    stbi_image_free(raw);
    return img;
}
