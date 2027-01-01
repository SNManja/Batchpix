#pragma once
#include "io/format_descriptor.hpp"

namespace image_io {
image<float> decodeWebp(const std::string& path);
bool encodeWebp(FILE*, const Raster&, EncodeOptions);
image<float> decodeStb(const std::string& path);
bool encodeJpeg(FILE*, const Raster&, EncodeOptions);
bool encodePng(FILE*, const Raster&, EncodeOptions);
bool encodeBmp(FILE*, const Raster&, EncodeOptions);
bool encodeTga(FILE*, const Raster&, EncodeOptions);
bool encodeNetpbm(FILE*, const Raster&, EncodeOptions);
}
