// Offline fixture preparation. Do not regenerate reference images during tests.
#include "io/image_io.hpp"
#include <filesystem>
#include <iostream>
#include <stdexcept>

namespace fs = std::filesystem;

image<float> prepare(const image<float>& src, bool crop) {
    constexpr int side = 512;
    const int longest = std::max(src.width, src.height);
    if (std::min(src.width, src.height) < side) throw std::runtime_error("Source too small");
    auto scale = [=](int n) { return (n * side + longest / 2) / longest; };
    image<float> out(crop ? side : scale(src.width), crop ? side : scale(src.height));
    // Average source pixels in linear light, except for the 1:1 grain sample.
    auto edge = [crop](int pos, int input, int output) {
        return crop ? (input - output) / 2 + pos : (pos * input + output / 2) / output;
    };
    for (int y = 0; y < out.height; ++y) {
        const int top = edge(y, src.height, out.height);
        const int bottom = edge(y + 1, src.height, out.height);
        for (int x = 0; x < out.width; ++x) {
            const int left = edge(x, src.width, out.width);
            const int right = edge(x + 1, src.width, out.width);
            pixel<float> sum{};
            for (int j = top; j < bottom; ++j)
                for (int i = left; i < right; ++i)
                    sum += src.data[j * src.width + i];
            out.data[y * out.width + x] = (1.f / ((bottom - top) * (right - left))) * sum;
        }
    }
    return out;
}

int main(int argc, char** argv) {
    if (argc != 3) return 1;
    const fs::path target(argv[2]);
    for (auto ext : {"png", "webp"}) fs::create_directories(target / ext);
    for (const auto& entry : fs::directory_iterator(argv[1])) {
        if (entry.path().extension() != ".jpg") continue;
        const auto name = entry.path().stem().string();
        const auto img = prepare(read_image(entry.path().string()), name == "grainy-black-and-white-leaf");
        const auto png = target / "png" / (name + ".png");
        const auto webp = target / "webp" / (name + ".webp");
        write_image(img, png.string());
        write_image(img, webp.string(), {1,1,1}, {{}, true});
        if (read_image(png.string()) != read_image(webp.string()))
            throw std::runtime_error("Decoded pixels differ for " + name);
        std::cout << name << " " << img.width << "x" << img.height << " "
                  << fs::file_size(png) << " " << fs::file_size(webp) << std::endl;
    }
}
