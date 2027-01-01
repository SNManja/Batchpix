#include "io/analysis_export.hpp"
#include "io/image_io.hpp"
#include "pipeline/batch.hpp"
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
    for (const auto name : {"no_extension", "unsupported.xyz"}) {
        const auto path = dir / name;
        std::ofstream(path) << "keep";
        REQUIRE_THROWS_AS(write_image(img, path.string()), std::runtime_error);
        CHECK(fs::file_size(path) == 4);
    }
    for (const auto name : {"out.ppm", "out.png", "out.jpg", "out.jpeg", "out.jpe", "out.jfif", "out.bmp", "out.tga", "out.pgm", "out.webp"}) {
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

TEST_CASE("Mixed batch decodes JPEG aliases, BMP, TGA and binary PGM", "[io]") {
    const auto dir = fs::path(TEST_OUTPUT) / "mixed_formats";
    const auto input = dir / "in";
    const auto output = dir / "out";
    fs::create_directories(input);
    fs::create_directories(output);
    image<float> img(3, 1);
    img.data = {{1,0,0}, {0,1,0}, {0,0,1}};
    write_image(img, (input / "gray.PGM").string());
    std::ifstream pgm(input / "gray.PGM", std::ios::binary);
    const std::string bytes((std::istreambuf_iterator<char>(pgm)), {});
    CHECK(bytes == "P5\n3 1\n255\n\x4c\x96\x1d");
    write_image(img, (input / "color.bmp").string());
    CHECK(read_image((input / "color.bmp").string()) == img);
    img.allocateAlpha();
    img.setAlpha(1, 0.f);
    write_image(img, (input / "alpha.tga").string());
    CHECK(read_image((input / "alpha.tga").string()).alphaAt(1) == 0.f);
    write_image(img, (input / "photo.JFIF").string());
    write_image(img, (input / "photo.jpe").string());
    std::ofstream(dir / "recipe.json") << R"({"pipeline":[{"filter":"invert"}]})";
    batchPipelineViaJson(input.string(), output.string(), (dir / "recipe.json").string());
    for (const auto name : {"gray.PGM", "color.bmp", "alpha.tga", "photo.JFIF", "photo.jpe"}) {
        CAPTURE(name);
        CHECK(read_image((output / name).string()).width == 3);
    }
}

TEST_CASE("All explicit JPEG extensions produce identical encoded bytes", "[io]") {
    const auto dir = fs::path(TEST_OUTPUT) / "jpeg_extensions";
    fs::create_directories(dir);
    std::ofstream(dir / "sample.ppm", std::ios::binary) << "P6\n2 1\n255\nabcdef";
    std::string reference;
    for (const std::string ext : {"jpg", "jpeg", "jpe", "jfif"}) {
        CAPTURE(ext);
        const Pipeline pipeline(json{{"pipeline", json::array()}, {"output_extension", ext}});
        REQUIRE(pipeline.outputName("sample.ppm") == "sample." + ext);
        processSingleImage("sample.ppm", dir.string(), dir.string(), pipeline);
        std::ifstream file(dir / ("sample." + ext), std::ios::binary);
        const std::string bytes((std::istreambuf_iterator<char>(file)), {});
        REQUIRE(bytes.substr(6, 4) == "JFIF");
        if (ext == "jpg") reference = bytes;
        CHECK(bytes == reference);
    }
}
