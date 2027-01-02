#include "pipeline/batch.hpp"
#include "profiling/profile.hpp"
#include "io/image_io.hpp"
#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <fstream>

namespace {
namespace fs = std::filesystem;

std::string contents(const fs::path& path) {
    std::ifstream file(path, std::ios::binary);
    REQUIRE(file.good());
    return std::string(std::istreambuf_iterator<char>(file), {});
}

void checkTimings(const json& report) {
    const auto& stages = report.at("stagesMs");
    double sum = 0;
    for (const auto& ms : stages) {
        REQUIRE(ms.get<double>() >= 0);
        sum += ms.get<double>();
    }
    REQUIRE(std::abs(sum - report.at("totalMs").get<double>()) < 1e-5);
    double filters = 0;
    for (const auto& step : report.at("filters")) filters += step.at("ms").get<double>();
    REQUIRE(filters <= stages.at("filters").get<double>() + 1e-5);
}
}

TEST_CASE("Profiles keep encoded bytes and ordered filter timings across codecs", "[profile]") {
    const auto root = fs::path(TEST_OUTPUT) / "profile-codecs";
    const auto normal = root / "normal", measured = root / "measured";
    fs::create_directories(normal);
    fs::create_directories(measured);
    // Cross the 4096-pixel boundary and exercise transparent RGB and compositing.
    image<float> input(101, 43);
    input.allocateAlpha();
    for (size_t i = 0; i < input.data.size(); ++i) {
        input.data[i] = {float(i % 17) / 16, float(i % 19) / 18, float(i % 23) / 22};
        input.setAlpha(i, float(i % 7) / 6);
    }
    const Pipeline pipeline(json::parse(R"({"pipeline":[
        {"filter":"invert"},{"filter":"bnw","enabled":false},{"filter":"invert"}
    ],"statistics":{}})"));
    for (const auto* ext : {"png", "jpeg", "webp", "ppm", "pgm", "bmp", "tga"}) {
        const auto name = std::string("sample.") + ext;
        CAPTURE(name);
        write_image(input, (root / name).string());
        processSingleImage(name, root.string(), normal.string(), pipeline);
        const auto report = profileSingleImage(name, root.string(), measured.string(), pipeline);
        REQUIRE(profiling::current == nullptr);
        REQUIRE(report.at("input") == name);
        REQUIRE(report.at("output") == name);
        REQUIRE(report.at("width") == input.width);
        REQUIRE(report.at("height") == input.height);
        const auto& steps = report.at("filters");
        REQUIRE(steps.size() == 2);
        REQUIRE(steps.at(0).at("index") == 0);
        REQUIRE(steps.at(1).at("index") == 2);
        REQUIRE(steps.at(1).at("filter") == "invert");
        checkTimings(report);
        const auto& stages = report.at("stagesMs");
        if (name == "sample.jpeg" || name == "sample.bmp" || name == "sample.tga") {
            CHECK(stages.at("read") == 0);
            CHECK(stages.at("decode") == 0);
        } else {
            CHECK(stages.at("readDecode") == 0);
            CHECK(stages.at("encodeWrite") == 0);
        }
        REQUIRE(contents(normal / name) == contents(measured / name));
        const auto stats = fs::path("stats") / (name + "_stats.json");
        REQUIRE(contents(normal / stats) == contents(measured / stats));
    }
}

TEST_CASE("Image profiling resets after errors and isolates batch records", "[profile]") {
    const auto root = fs::path(TEST_OUTPUT) / "profile-batch";
    const auto input = root / "pics", output = root / "output";
    fs::create_directories(input);
    fs::create_directories(output);
    const auto config = json::parse(R"({"pipeline":[],"output_extension":"png"})");
    const Pipeline pipeline(config);
    REQUIRE_THROWS(profileSingleImage("missing.ppm", input.string(), output.string(), pipeline));
    REQUIRE(profiling::current == nullptr);
    for (const auto* name : {"one.ppm", "two.ppm"})
        std::ofstream(input / name, std::ios::binary) << "P6\n1 1\n255\nabc";
    const auto path = root / "pipeline.json";
    std::ofstream(path) << config;
    json report;
    batchPipelineViaJson(input.string(), output.string(), path.string(), {}, &report);
    REQUIRE(report.at("images").size() == 2);
    double elapsed = report.at("setupMs");
    for (const auto& image : report.at("images")) {
        checkTimings(image);
        REQUIRE(image.at("filters").empty());
        REQUIRE(image.at("stagesMs").at("analysis") == 0);
        REQUIRE(image.at("stagesMs").at("exportAnalysis") == 0);
        elapsed += image.at("totalMs").get<double>();
    }
    REQUIRE(elapsed <= report.at("totalMs").get<double>() + 1e-5);
}
