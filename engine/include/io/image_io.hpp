#pragma once
#include "core/image.hpp"
#include <string>
void write_image(image<float>& img, std::string output_path);
image<float> read_image(std::string input_path);
