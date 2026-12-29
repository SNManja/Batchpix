#pragma once

#include <string>

namespace image_io {
// Primary image orientation, 1 (identity) for absent or invalid metadata.
int orientation(const std::string& path);
}
