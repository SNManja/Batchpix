#include "io/image_io.hpp"
#include "pipeline/batch.hpp"
#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <fstream>

namespace {
namespace fs = std::filesystem;

void checkIdentity(const std::string& name, const fs::path& inputs = TEST_IMAGES) {
    const auto pipeline = fs::path(TEST_FIXTURES) / (name + ".json");
    const auto output = fs::path(TEST_OUTPUT) / name;
    std::ifstream file(pipeline);
    REQUIRE(file.is_open());
    const auto suffix = nlohmann::json::parse(file).at("output_suffix").get<std::string>();

    fs::create_directories(output);
    batchPipelineViaJson(inputs.string(), output.string(), pipeline.string());

    // JPEG re-encoding is lossy. Only lossless formats support exact comparison.
    size_t compared = 0;
    for (const auto& entry : fs::directory_iterator(inputs)) {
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
    // Transparent Flip is explicitly rejected until it can transform the alpha plane.
    const auto opaque = fs::path(TEST_OUTPUT) / "mirror_inputs";
    fs::create_directories(opaque);
    for (const auto& entry : fs::directory_iterator(TEST_IMAGES)) {
        if (!entry.is_regular_file()) continue;
        const auto target = opaque / entry.path().filename();
        if (target.extension() == ".png")
            write_image(read_image(entry.path().string()).rgbCopy(), target.string());
        else
            fs::copy_file(entry.path(), target, fs::copy_options::overwrite_existing);
    }
    checkIdentity("mirror", opaque);
}

TEST_CASE("Blur size 1 keeps identity (batch)", "[identity][batch]") {
    checkIdentity("blur");
}

TEST_CASE("Sharpen with zero amount keeps identity (batch)", "[identity][batch]") {
    checkIdentity("sharpen");
}
