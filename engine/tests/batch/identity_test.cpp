#include "io/image_io.hpp"
#include "pipeline/batch.hpp"
#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <fstream>

namespace {
namespace fs = std::filesystem;

void checkIdentity(const std::string& name) {
    const auto pipeline = fs::path(TEST_FIXTURES) / (name + ".json");
    const auto output = fs::path(TEST_OUTPUT) / name;
    std::ifstream file(pipeline);
    REQUIRE(file.is_open());
    const auto suffix = nlohmann::json::parse(file).at("output_suffix").get<std::string>();

    fs::create_directories(output);
    batchPipelineViaJson(TEST_IMAGES, output.string(), pipeline.string());

    // JPEG re-encoding is lossy. Only lossless formats support exact comparison.
    size_t compared = 0;
    for (const auto& entry : fs::directory_iterator(TEST_IMAGES)) {
        const auto& input = entry.path();
        const auto ext = input.extension();
        if (!entry.is_regular_file() || (ext != ".ppm" && ext != ".png")) continue;
        const auto result = output / (input.stem().string() + suffix + ext.string());
        CAPTURE(input, result);
        REQUIRE(fs::is_regular_file(result));
        CHECK(read_image(input.string()) == read_image(result.string()));
        ++compared;
    }
    REQUIRE(compared > 0);
}
}

TEST_CASE("Identity filter keeps image unchanged (batch)", "[identity][batch]") {
    checkIdentity("identity");
}

TEST_CASE("Double mirror keeps identity (batch)", "[identity][batch]") {
    checkIdentity("mirror");
}

TEST_CASE("Blur size 1 keeps identity (batch)", "[identity][batch]") {
    checkIdentity("blur");
}

TEST_CASE("Sharpen with zero amount keeps identity (batch)", "[identity][batch]") {
    checkIdentity("sharpen");
}
