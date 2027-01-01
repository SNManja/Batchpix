#pragma once
#include "core/image.hpp"
#include <cstdio>
#include <optional>
#include <string>
#include <vector>

namespace image_io {
struct QualityRange {
    std::string field;
    int min, max, defaultValue;
};

struct EncodeOptions {
    std::optional<int> quality;
    bool lossless = false;
};

struct Raster {
    int width, height, channels;
    std::vector<unsigned char> pixels;
};

using Decoder = image<float> (*)(const std::string&);
using Encoder = bool (*)(FILE*, const Raster&, EncodeOptions);

enum class Layout { Gray, RGB, RGBA };
enum class Preview { Browser, Wasm, Ppm };

struct ImageFormatDescriptor {
    std::string name, category, mime;
    std::vector<std::string> extensions;
    Layout layout;
    Preview preview;
    std::vector<std::string> compression;
    Decoder decode;
    Encoder encode;
    std::optional<QualityRange> quality = {};
    int maxDimension = 0;
    std::string modeField = {};
};
}
