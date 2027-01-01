#pragma once
#include "core/image.hpp"
#include <string>
#include "io/format_descriptor.hpp"
void write_image(const image<float>& img, std::string output_path, pixel<float> background = {1.f, 1.f, 1.f},
                 image_io::EncodeOptions options = {});
image<float> read_image(std::string input_path);
