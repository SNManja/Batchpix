#include "codecs.hpp"
#include "oriented_image.hpp"
#include <webp/decode.h>
#include <webp/encode.h>
#include <array>
#include <fstream>
#include <memory>
#include <stdexcept>

namespace image_io {
image<float> decodeWebp(const std::string& path) {
    profiling::Stage read(&profiling::Record::read);
    std::ifstream input(path, std::ios::binary | std::ios::ate);
    const auto size = input.tellg();
    if (size <= 0 || size > std::streamoff(0x7fffffff))
        throw std::runtime_error("Cannot read WebP file: " + path);
    std::vector<uint8_t> bytes(static_cast<size_t>(size));
    WebPBitstreamFeatures features{};
    if (!input.seekg(0).read(reinterpret_cast<char*>(bytes.data()), size))
        throw std::runtime_error("Invalid WebP file: " + path);
    profiling::Stage decode(&profiling::Record::decode);
    if (WebPGetFeatures(bytes.data(), bytes.size(), &features) != VP8_STATUS_OK)
        throw std::runtime_error("Invalid WebP file: " + path);
    if (features.has_animation)
        throw std::runtime_error("Animated WebP is not supported: " + path);
    int w, h;
    std::unique_ptr<uint8_t, decltype(&WebPFree)> rgba(
        WebPDecodeRGBA(bytes.data(), bytes.size(), &w, &h), WebPFree);
    if (!rgba) throw std::runtime_error("Cannot decode WebP: " + path);
    std::vector<uint8_t>().swap(bytes);

    // Match stb's conversion from encoded bytes to linear RGB. Alpha is linear.
    static const auto linear = [] {
        std::array<float, 256> table{};
        for (size_t i = 0; i < table.size(); ++i)
            table[i] = static_cast<float>(std::pow(double(i / 255.f), double(kLinearGamma)));
        return table;
    }();
    return orientedImage(path, w, h, [&](image<float>& img, size_t index) {
        const auto* p = rgba.get() + index * 4;
        img.data.emplace_back(linear[p[0]], linear[p[1]], linear[p[2]]);
        if (p[3] != 255) {
            img.allocateAlpha();
            img.setAlpha(img.data.size() - 1, p[3] / 255.f);
        }
    });
}

bool encodeWebp(FILE* file, const Raster& src, EncodeOptions options) {
    WebPConfig config;
    WebPPicture picture;
    if (!WebPConfigInit(&config) || !WebPPictureInit(&picture)) return false;
    config.lossless = options.lossless;
    config.exact = options.lossless; // Preserve RGB even under zero alpha.
    if (!options.lossless) config.quality = options.quality.value();
    if (!WebPValidateConfig(&config)) return false;

    picture.width = src.width;
    picture.height = src.height;
    picture.use_argb = options.lossless;
    picture.custom_ptr = file;
    picture.writer = [](const uint8_t* bytes, size_t size, const WebPPicture* pic) -> int {
        profiling::Stage write(&profiling::Record::write);
        return fwrite(bytes, 1, size, static_cast<FILE*>(pic->custom_ptr)) == size;
    };
    const auto import = src.channels == 4 ? WebPPictureImportRGBA : WebPPictureImportRGB;
    const bool ok = import(&picture, src.pixels.data(), src.width * src.channels) &&
                    WebPEncode(&config, &picture);
    WebPPictureFree(&picture);
    return ok;
}
}
