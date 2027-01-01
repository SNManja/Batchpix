#include "io/image_io.hpp"
#include "pipeline/pipeline.hpp"
#include "stb_image_write.h"
#include <catch2/matchers/catch_matchers.hpp>
#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <fstream>

namespace {
namespace fs = std::filesystem;
std::string bytes(const fs::path& path) {
    std::ifstream file(path, std::ios::binary);
    return std::string(std::istreambuf_iterator<char>(file), {});
}
}

TEST_CASE("WebP preserves all byte values and hidden colors in lossless mode", "[webp]") {
    const auto dir = fs::path(TEST_OUTPUT) / "webp";
    fs::create_directories(dir);
    std::vector<unsigned char> samples;
    for (int i = 0; i < 256; ++i) {
        samples.push_back(i);
        samples.push_back(255 - i);
        samples.push_back((37 * i) % 256);
        samples.push_back(i);
    }
    const auto src = (dir / "ramp.png").string();
    REQUIRE(stbi_write_png(src.c_str(), 16, 16, 4, samples.data(), 0));
    const auto original = read_image(src);
    const auto path = dir / "ramp.webp";
    json config{{"pipeline", json::array()}, {"output_extension", "webp"}};
    const auto run = [&]() {
        processSingleImage("ramp.png", dir.string(), dir.string(), Pipeline(config));
        const auto data = bytes(path);
        REQUIRE(data.substr(0, 4) == "RIFF");
        CHECK(data.substr(8, 4) == "WEBP");
        CHECK(read_image(path.string()).alpha() == original.alpha());
        return data;
    };
    const auto defaultBytes = run();
    config["webp_quality"] = 80;
    config["jpeg_quality"] = 1;
    CHECK(run() == defaultBytes);
    config["webp_quality"] = 0;
    CHECK(run() != defaultBytes);
    config["webp_mode"] = "lossless";
    const auto exact = run();
    CHECK(exact.substr(12, 4) == "VP8L");
    CHECK(read_image(path.string()).data == original.data);
    config["webp_quality"] = 100;
    CHECK(run() == exact);
    config["output_extension"] = "auto";
    config["pipeline"] = json::array({{{"filter", "invert"}}});
    const Pipeline autoPipeline(config);
    REQUIRE(autoPipeline.encoding("ramp.WEBP").lossless);
    REQUIRE_FALSE(autoPipeline.encoding("ramp.jpg").lossless);
    CHECK(autoPipeline.encoding("ramp.jpg").quality.value() == 1);
    config["output_extension"] = "png";
    config["output_suffix"] = "_filtered";
    processSingleImage("ramp.webp", dir.string(), dir.string(), Pipeline(config));
    const auto filtered = read_image((dir / "ramp_filtered.png").string());
    CHECK(filtered.alpha() == original.alpha());
    CHECK(filtered.data != original.data);
}

TEST_CASE("WebP validates modes, quality, dimensions and invalid input", "[webp]") {
    json config{{"pipeline", json::array()}, {"output_extension", "webp"}};
    for (const auto& value : json::array({-1, 101, 4.5, "80", nullptr, true})) {
        config["webp_quality"] = value;
        CHECK_THROWS_AS(Pipeline{config}, std::invalid_argument);
    }
    config.erase("webp_quality");
    for (const auto& value : json::array({"other", 1, false, nullptr})) {
        config["webp_mode"] = value;
        CHECK_THROWS_AS(Pipeline{config}, std::invalid_argument);
    }
    const auto path = (fs::path(TEST_OUTPUT) / "bad.webp").string();
    fs::create_directories(TEST_OUTPUT);
    std::ofstream(path) << "invalid";
    REQUIRE_THROWS_AS(read_image(path), std::runtime_error);
    REQUIRE_THROWS_AS(write_image(image<float>(16384, 1), path), std::runtime_error);
    CHECK(bytes(path) == "invalid");
}

TEST_CASE("Extended WebP respects EXIF and rejects animation", "[webp]") {
    const auto dir = fs::path(TEST_OUTPUT) / "webp_metadata";
    fs::create_directories(dir);
    const auto path = (dir / "orient.webp").string();
    image<float> img(2, 1);
    img.data = {{1, 0, 0}, {0, 1, 0}};
    write_image(img, path, {1,1,1}, {{}, true});
    const auto payload = bytes(path).substr(12);
    const auto le32 = [](size_t n) {
        std::string result;
        for (int i = 0; i < 4; ++i) result += static_cast<char>(n >> (i * 8));
        return result;
    };
    const auto writeExtended = [&](char flags, const std::string& chunks) {
        const std::string header = "WEBPVP8X" + le32(10) + flags + std::string(3, 0) +
            std::string(1, 1) + std::string(5, 0);
        std::ofstream(path, std::ios::binary) << "RIFF" << le32(header.size() + chunks.size()) << header << chunks;
    };
    const unsigned char exif[] = {
        'M', 'M', 0, 42, 0, 0, 0, 8, 0, 1,
        1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0
    };
    writeExtended(8, payload + "EXIF" + le32(sizeof exif) +
        std::string(reinterpret_cast<const char*>(exif), sizeof exif));
    const auto result = read_image(path);
    CHECK(result.width == 1);
    CHECK(result.height == 2);
    CHECK(result.data == img.data);
    writeExtended(2, "ANIM" + le32(6) + std::string(6, 0));
    CHECK_THROWS_WITH(read_image(path), "Animated WebP is not supported: " + path);
}
