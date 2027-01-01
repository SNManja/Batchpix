#include "io/format_registry.hpp"
#include "pipeline/pipeline.hpp"
#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <fstream>
#include <set>

TEST_CASE("Image registry resolves unique aliases and dispatches by capability", "[io]") {
    const auto& registry = image_io::ImageFormatRegistry::instance();
    std::set<std::string> extensions;
    for (const auto& format : registry.formats()) {
        REQUIRE_FALSE(format.extensions.empty());
        CHECK_FALSE(format.mime.empty());
        for (const auto& ext : format.extensions) {
            CHECK(extensions.insert(ext).second);
            CHECK(registry.find(ext) == &format);
        }
    }
    CHECK(registry.outputExtensions().size() == 10);
    CHECK(registry.find("jfif") == registry.find("jpg"));
    CHECK(registry.find("jpe") == registry.find("jpeg"));
    CHECK(registry.find("pgm")->encode == registry.find("ppm")->encode);
    CHECK(registry.find("unknown") == nullptr);
}

TEST_CASE("JPEG quality validates before processing and affects only JPEG", "[io]") {
    namespace fs = std::filesystem;
    const auto dir = fs::path(TEST_OUTPUT) / "jpeg_quality";
    fs::create_directories(dir);
    std::ofstream(dir / "input.ppm", std::ios::binary) << "P6\n2 1\n255\nabcdef";
    json config{{"pipeline", json::array()}, {"output_extension", "jpg"}};
    const auto run = [&]() {
        const Pipeline pipeline(config);
        processSingleImage("input.ppm", dir.string(), dir.string(), pipeline);
        std::ifstream file(dir / pipeline.outputName("input.ppm"), std::ios::binary);
        REQUIRE(file.good());
        return std::string(std::istreambuf_iterator<char>(file), {});
    };
    const auto original = run();
    config["jpeg_quality"] = 90;
    CHECK(run() == original);
    config["jpeg_quality"] = 1;
    const auto low = run();
    CHECK(low != original);
    config["output_extension"] = "jfif";
    CHECK(run() == low);
    config["output_extension"] = "png";
    const auto png = run();
    config["jpeg_quality"] = 100;
    CHECK(run() == png);
    for (const auto& value : json::array({0, 101, 4.5, "90", nullptr, true})) {
        config["jpeg_quality"] = value;
        CHECK_THROWS_AS(Pipeline{config}, std::invalid_argument);
    }
}
