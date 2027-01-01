#include "codecs.hpp"
#include "oriented_image.hpp"
#include <memory>
#include <stdexcept>
#define STB_IMAGE_IMPLEMENTATION
#include "stb_image.h"

#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb_image_write.h"

namespace image_io {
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

bool encodeJpeg(FILE* file, const Raster& src, EncodeOptions options) {
    Output out{file};
    return stbi_write_jpg_to_func(Output::write, &out, src.width, src.height, src.channels,
                                  src.pixels.data(), options.quality.value()) && out.ok;
}

bool encodePng(FILE* file, const Raster& src, EncodeOptions) {
    Output out{file};
    return stbi_write_png_to_func(Output::write, &out, src.width, src.height, src.channels,
                                  src.pixels.data(), 0) && out.ok;
}

bool encodeBmp(FILE* file, const Raster& src, EncodeOptions) {
    Output out{file};
    return stbi_write_bmp_to_func(Output::write, &out, src.width, src.height, src.channels,
                                  src.pixels.data()) && out.ok;
}

bool encodeTga(FILE* file, const Raster& src, EncodeOptions) {
    Output out{file};
    return stbi_write_tga_to_func(Output::write, &out, src.width, src.height, src.channels,
                                  src.pixels.data()) && out.ok;
}

image<float> decodeStb(const std::string& input_path) {
    int w, h, c;
    std::unique_ptr<float, decltype(&stbi_image_free)> data(
        stbi_loadf(input_path.c_str(), &w, &h, &c, 0), stbi_image_free);
    if (!data) {
        const char* reason = stbi_failure_reason();
        throw std::runtime_error("Could not read image: " + input_path + (reason ? std::string(" - ") + reason : ""));
    }

    return orientedImage(input_path, w, h, [&](image<float>& img, size_t index) {
        const float* p = data.get() + c * index;
        if (c <= 2) img.data.emplace_back(p[0], p[0], p[0]);
        else img.data.emplace_back(p[0], p[1], p[2]);
        if ((c == 2 || c == 4) && p[c - 1] < 1.f) {
            img.allocateAlpha();
            img.setAlpha(img.data.size() - 1, p[c - 1]);
        }
    });
}
}
