#include "codecs.hpp"
#include "oriented_image.hpp"
#include "io/format_registry.hpp"
#include <array>
#include <memory>
#include <stdexcept>
#define STB_IMAGE_IMPLEMENTATION
#include "stb_image.h"

#define STB_IMAGE_WRITE_IMPLEMENTATION
#include "stb_image_write.h"

namespace image_io {
namespace {
// Keep the same float division and pow overload as STB's stbi__ldr_to_hdr.
// The decoded bytes have already been reduced to 8 bits by STB.
float* linearizeBytes(stbi_uc* bytes, int width, int height, int channels) {
    if (stbi__l2h_gamma != kLinearGamma || stbi__l2h_scale != 1.f)
        return stbi__ldr_to_hdr(bytes, width, height, channels);

    static const auto linear = [] {
        std::array<float, 256> table{};
        for (size_t i = 0; i < table.size(); ++i)
            table[i] = static_cast<float>(pow(i / 255.f, stbi__l2h_gamma));
        return table;
    }();

    std::unique_ptr<stbi_uc, decltype(&stbi_image_free)> input(bytes, stbi_image_free);
    auto* output = static_cast<float*>(stbi__malloc_mad4(width, height, channels, sizeof(float), 0));
    if (!output) return stbi__errpf("outofmem", "Out of memory");

    const size_t count = static_cast<size_t>(width) * height * channels;
    if (channels == 1 || channels == 3) {
        for (size_t i = 0; i < count; ++i) output[i] = linear[bytes[i]];
    } else {
        // Gray + alpha and RGBA store linear coverage in the last channel.
        for (size_t i = 0; i < count; i += channels) {
            for (int c = 0; c < channels - 1; ++c) output[i + c] = linear[bytes[i + c]];
            output[i + channels - 1] = bytes[i + channels - 1] / 255.f;
        }
    }
    return output;
}

// Follow stbi__loadf_main up to the LDR conversion, with optional I/O timing.
float* loadLinear(const char* path, int* w, int* h, int* c) {
    // JPEG, BMP and TGA use tiny callbacks. Timing each one dominates real I/O.
    const auto* format = ImageFormatRegistry::instance().find(imageExtension(path));
    const bool grouped = format && (format->encode == encodeJpeg || format->encode == encodeBmp ||
                                    format->encode == encodeTga);
    profiling::Stage read(grouped ? &profiling::Record::readDecode : &profiling::Record::read);
    std::unique_ptr<FILE, int (*)(FILE*)> file(stbi__fopen(path, "rb"), fclose);
    if (!file) return stbi__errpf("can't fopen", "Unable to open file");
    stbi_io_callbacks callbacks{
        [](void* f, char* data, int n) {
            profiling::Stage io(&profiling::Record::read);
            return stbi__stdio_read(f, data, n);
        },
        [](void* f, int n) {
            profiling::Stage io(&profiling::Record::read);
            stbi__stdio_skip(f, n);
        },
        stbi__stdio_eof
    };
    stbi__context context;
    if (!profiling::current || grouped) stbi__start_file(&context, file.get());
    else stbi__start_callbacks(&context, &callbacks, file.get());
    profiling::Stage decode(grouped ? &profiling::Record::readDecode : &profiling::Record::decode);
#ifndef STBI_NO_HDR
    if (stbi__hdr_test(&context)) return stbi__loadf_main(&context, w, h, c, 0);
#endif
    auto* bytes = stbi__load_and_postprocess_8bit(&context, w, h, c, 0);
    if (!bytes) return nullptr;
    profiling::Stage linearize(&profiling::Record::linearize);
    return linearizeBytes(bytes, *w, *h, *c);
}

// STB's filename writers ignore short writes and errors while closing the file.
struct Output {
    FILE* file;
    bool ok = true;

    static void write(void* context, void* data, int size) {
        auto& output = *static_cast<Output*>(context);
        if (output.ok && size > 0)
            output.ok = fwrite(data, 1, size, output.file) == static_cast<size_t>(size);
    }

    static void writeBlock(void* context, void* data, int size) {
        profiling::Stage stage(&profiling::Record::write);
        write(context, data, size);
    }
};
}

bool encodeJpeg(FILE* file, const Raster& src, EncodeOptions options) {
    Output out{file};
    profiling::Stage codec(&profiling::Record::encodeWrite);
    return stbi_write_jpg_to_func(Output::write, &out, src.width, src.height, src.channels,
                                  src.pixels.data(), options.quality.value()) && out.ok;
}

bool encodePng(FILE* file, const Raster& src, EncodeOptions) {
    Output out{file};
    return stbi_write_png_to_func(Output::writeBlock, &out, src.width, src.height, src.channels,
                                  src.pixels.data(), 0) && out.ok;
}

bool encodeBmp(FILE* file, const Raster& src, EncodeOptions) {
    Output out{file};
    profiling::Stage codec(&profiling::Record::encodeWrite);
    return stbi_write_bmp_to_func(Output::write, &out, src.width, src.height, src.channels,
                                  src.pixels.data()) && out.ok;
}

bool encodeTga(FILE* file, const Raster& src, EncodeOptions) {
    Output out{file};
    profiling::Stage codec(&profiling::Record::encodeWrite);
    return stbi_write_tga_to_func(Output::write, &out, src.width, src.height, src.channels,
                                  src.pixels.data()) && out.ok;
}

image<float> decodeStb(const std::string& input_path) {
    int w, h, c;
    std::unique_ptr<float, decltype(&stbi_image_free)> data(
        loadLinear(input_path.c_str(), &w, &h, &c), stbi_image_free);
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
