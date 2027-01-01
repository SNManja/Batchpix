#include "io/format_registry.hpp"
#include "codecs/codecs.hpp"
#include <algorithm>

namespace image_io {
ImageFormatRegistry::ImageFormatRegistry() : entries{
    {"JPEG", "JPEG", "image/jpeg", {"jpg", "jpeg", "jpe", "jfif"}, Layout::RGB,
        Preview::Browser, {"lossy"}, decodeStb, encodeJpeg, QualityRange{"jpeg_quality", 1, 100, 90}},
    {"WebP", "WebP", "image/webp", {"webp"}, Layout::RGBA,
        Preview::Browser, {"lossy", "lossless"}, decodeWebp, encodeWebp,
        QualityRange{"webp_quality", 0, 100, 80}, 16383, "webp_mode"},
    {"PNG", "PNG", "image/png", {"png"}, Layout::RGBA,
        Preview::Browser, {"lossless"}, decodeStb, encodePng},
    {"BMP", "Bitmap", "image/bmp", {"bmp"}, Layout::RGB,
        Preview::Browser, {"uncompressed"}, decodeStb, encodeBmp},
    {"TGA", "Bitmap", "image/x-tga", {"tga"}, Layout::RGBA,
        Preview::Wasm, {"rle"}, decodeStb, encodeTga, {}, 65535},
    {"PPM", "Netpbm", "image/x-portable-pixmap", {"ppm"}, Layout::RGB,
        Preview::Ppm, {"uncompressed"}, decodeStb, encodeNetpbm},
    {"PGM", "Netpbm", "image/x-portable-graymap", {"pgm"}, Layout::Gray,
        Preview::Wasm, {"uncompressed"}, decodeStb, encodeNetpbm},
} {}

const ImageFormatRegistry& ImageFormatRegistry::instance() {
    static const ImageFormatRegistry registry;
    return registry;
}

const ImageFormatDescriptor* ImageFormatRegistry::find(const std::string& extension) const {
    for (const auto& entry : entries)
        if (std::find(entry.extensions.begin(), entry.extensions.end(), extension) != entry.extensions.end())
            return &entry;
    return nullptr;
}

std::vector<std::string> ImageFormatRegistry::outputExtensions() const {
    std::vector<std::string> result;
    for (const auto& entry : entries)
        if (entry.encode) result.insert(result.end(), entry.extensions.begin(), entry.extensions.end());
    return result;
}

std::string imageExtension(const std::string& path) {
    const auto dot = path.find_last_of('.');
    if (dot == std::string::npos) return {};
    auto ext = path.substr(dot + 1);
    for (char& c : ext)
        if (c >= 'A' && c <= 'Z') c += 'a' - 'A';
    return ext;
}
}
