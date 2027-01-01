#pragma once
#include <algorithm>
#include <vector>
#include <string>

inline const std::vector<std::string> outputFormats{"png", "jpg", "jpeg", "jpe", "jfif", "ppm", "pgm", "bmp", "tga"};

inline std::string imageExtension(const std::string& path) {
    const auto dot = path.find_last_of('.');
    if (dot == std::string::npos) return {};
    auto ext = path.substr(dot + 1);
    for (char& c : ext)
        if (c >= 'A' && c <= 'Z') c += 'a' - 'A';
    return ext;
}

inline bool supportedImageExtension(const std::string& ext) {
    return std::find(outputFormats.begin(), outputFormats.end(), ext) != outputFormats.end();
}
