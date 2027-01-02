#include "io/image_io.hpp"
#include "stb_image.h"
#include "stb_image_write.h"
#include <catch2/catch_test_macros.hpp>
#include <cstring>
#include <filesystem>
#include <memory>

TEST_CASE("STB input LUT matches each original float bit for all channel layouts", "[io][lut]") {
    const auto dir = std::filesystem::path(TEST_OUTPUT) / "linearization";
    std::filesystem::create_directories(dir);
    for (int channels : {1, 2, 3, 4}) {
        CAPTURE(channels);
        std::vector<unsigned char> ramp;
        for (int i = 0; i < 256; ++i)
            for (int c = 0; c < channels; ++c)
                ramp.push_back(static_cast<unsigned char>((i + 67 * c) % 256));
        const auto file = (dir / ("ramp-" + std::to_string(channels) + ".png")).string();
        REQUIRE(stbi_write_png(file.c_str(), 256, 1, channels, ramp.data(), 0));

        int w, h, count;
        std::unique_ptr<float, decltype(&stbi_image_free)> reference(
            stbi_loadf(file.c_str(), &w, &h, &count, 0), stbi_image_free);
        REQUIRE(reference != nullptr);
        REQUIRE(count == channels);
        const auto image = read_image(file);
        REQUIRE(image.width == 256);
        REQUIRE(image.height == 1);
        REQUIRE(image.hasAlpha() == (channels % 2 == 0));
        for (int i = 0; i < 256; ++i) {
            CAPTURE(i);
            const float* src = reference.get() + i * channels;
            const auto& p = image.data[i];
            const float actual[] = {p.r, p.g, p.b, image.alphaAt(i)};
            const float expected[] = {src[0], src[channels > 2 ? 1 : 0], src[channels > 2 ? 2 : 0],
                                      channels % 2 ? 1.f : src[channels - 1]};
            REQUIRE(std::memcmp(actual, expected, sizeof(actual)) == 0);
        }
    }
}
