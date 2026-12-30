#include "io/analysis_export.hpp"
#include "io/image_io.hpp"
#include "pipeline/pipeline.hpp"
#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <fstream>

namespace fs = std::filesystem;

TEST_CASE("Unreadable images fail before processing", "[io]") {
    const auto dir = fs::path(TEST_OUTPUT) / "read_errors";
    fs::create_directories(dir);
    REQUIRE_THROWS_AS(read_image((dir / "missing.png").string()), std::runtime_error);
    std::ofstream(dir / "bad.jpg") << "invalid";
    REQUIRE_THROWS_AS(read_image((dir / "bad.jpg").string()), std::runtime_error);
}

TEST_CASE("Image output reports invalid paths, formats and full devices", "[io]") {
    const auto dir = fs::path(TEST_OUTPUT) / "write_errors";
    fs::create_directories(dir);
    image<float> img(4, 4);
    for (const auto name : {"no_extension", "unsupported.webp"}) {
        const auto path = dir / name;
        std::ofstream(path) << "keep";
        REQUIRE_THROWS_AS(write_image(img, path.string()), std::runtime_error);
        CHECK(fs::file_size(path) == 4);
    }
    for (const auto name : {"out.ppm", "out.png", "out.jpg", "out.jpeg"}) {
        CAPTURE(name);
        REQUIRE_THROWS_AS(write_image(img, (dir / "missing" / name).string()), std::runtime_error);
#ifdef __linux__
        if (fs::exists("/dev/full")) {
            const auto path = dir / name;
            fs::remove(path);
            fs::create_symlink("/dev/full", path);
            CHECK_THROWS_AS(write_image(img, path.string()), std::runtime_error);
            fs::remove(path);
        }
#endif
    }
}

TEST_CASE("Histogram and statistics use the requested output directory", "[io]") {
    const auto dir = fs::path(TEST_OUTPUT) / "histogram_destination";
    fs::create_directories(dir);
    std::ofstream(dir / "sample.ppm", std::ios::binary) << "P6\n1 1\n255\nabc";
    const Pipeline pipeline(json::parse(R"({"pipeline":[{"filter":"invert"}],"statistics":{"histograms":{"greyscale":true}}})"));
    const auto output = dir / "out";
    const auto graph = output / "stats/sample.ppm_greyscale.png";
    fs::remove(graph);
    processSingleImage("sample.ppm", dir.string(), output.string(), pipeline);
    CHECK(read_image(graph.string()).width > 0);
    CHECK(fs::file_size(output / "stats/sample.ppm_stats.json") > 0);
}

TEST_CASE("Histogram plots keep their shape for concentrated multi-megapixel images", "[io]") {
    const auto dir = fs::path(TEST_OUTPUT) / "histogram_scale";
    fs::create_directories(dir);
    analysis::Histogram bins{};
    bins[20] = 2;
    bins[180] = 1;
    const auto path = (dir / "scaled.png").string();
    graphicHistogram(bins, path);
    const auto reference = read_image(path);
    bins[20] = 16000000;
    bins[180] = 8000000;
    graphicHistogram(bins, path);
    REQUIRE(read_image(path) == reference);
}
