#pragma once
#include "core/image.hpp"
#include <string>
void write_image(const image<float>& img, std::string output_path, pixel<float> background = {1.f, 1.f, 1.f});
image<float> read_image(std::string input_path);
