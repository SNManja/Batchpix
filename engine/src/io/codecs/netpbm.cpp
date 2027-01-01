#include "codecs.hpp"

namespace image_io {
bool encodeNetpbm(FILE* file, const Raster& src, EncodeOptions) {
    return fprintf(file, "P%d\n%d %d\n255\n", src.channels == 1 ? 5 : 6, src.width, src.height) > 0 &&
        fwrite(src.pixels.data(), 1, src.pixels.size(), file) == src.pixels.size();
}
}
