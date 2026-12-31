#include "io/image_io.hpp"
#include "pipeline/pipeline.hpp"
#include "stb_image.h"
#include "stb_image_write.h"
#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <fstream>

namespace {
std::string pathFor(const char* name) {
    const auto dir = std::filesystem::path(TEST_OUTPUT) / "alpha";
    std::filesystem::create_directories(dir);
    return (dir / name).string();
}
}

TEST_CASE("PNG alpha survives filters and re-encoding without gamma or a plane copy", "[alpha]") {
    const auto input = pathFor("gray.png");
    const auto output = pathFor("rgba.png");
    const unsigned char gray[] = {12, 0, 32, 1, 64, 127, 100, 128, 120, 254, 255, 255};
    REQUIRE(stbi_write_png(input.c_str(), 6, 1, 2, gray, 0));
    auto img = read_image(input);
    REQUIRE(img.alpha().size() == 6);
    for (size_t i = 0; i < 6; ++i) {
        CHECK(img.data[i].r == img.data[i].b);
        CHECK(img.alphaAt(i) == gray[2*i + 1] / 255.f);
    }
    const auto before = img;
    const auto* plane = img.alpha().data();
    Pipeline(json::parse(R"({"pipeline":[{"filter":"invert"},{"filter":"bnw"}]})")).apply(img);
    CHECK(img.alpha().data() == plane);
    CHECK(img.data != before.data);
    CHECK(img.alpha() == before.alpha());
    write_image(img, output);
    CHECK(read_image(output).alpha() == before.alpha());
    CHECK(image<unsigned char>(img).alpha() == before.alpha());
}

TEST_CASE("Opaque RGBA stays RGB and late transparency initializes preceding samples", "[alpha]") {
    const auto file = pathFor("late.png");
    unsigned char rgba[] = {255, 0, 0, 255, 0, 0, 255, 255};
    REQUIRE(stbi_write_png(file.c_str(), 2, 1, 4, rgba, 0));
    auto img = read_image(file);
    CHECK_FALSE(img.hasAlpha());
    write_image(img, file);
    int w, h, c;
    REQUIRE(stbi_info(file.c_str(), &w, &h, &c));
    CHECK(c == 3);
    rgba[7] = 128;
    REQUIRE(stbi_write_png(file.c_str(), 2, 1, 4, rgba, 0));
    const auto transparent = read_image(file);
    CHECK(transparent != img);
    CHECK(transparent.alphaAt(0) == 1.f);
    CHECK(transparent.alphaAt(1) == 128.f / 255.f);
}

TEST_CASE("Opaque exports composite in linear light and keep the source intact", "[alpha]") {
    image<float> img(8, 8);
    img.allocateAlpha();
    for (size_t i = 0; i < img.data.size(); ++i) img.setAlpha(i, 0.f);
    const auto jpg = pathFor("white.jpg");
    write_image(img, jpg);
    CHECK(read_image(jpg).data[0].r > .98f);
    img.setAlpha(1, .5f);
    const auto original = img;
    const auto ppm = pathFor("green.ppm");
    const Pipeline convert(json::parse(R"({"pipeline":[],"output_extension":"ppm","background_color":[0,1,0]})"));
    write_image(img, ppm, convert.backgroundColor());
    CHECK(img == original);
    const auto flat = read_image(ppm);
    CHECK_FALSE(flat.hasAlpha());
    CHECK(flat.data[0] == pixel<float>(0, 1, 0));
    CHECK(std::abs(flat.data[1].g - .5f) < .01f);
    for (const auto& color : json::parse(R"([[],[0,1,2],null,[0,"0",1],[-1,0,0]])")) {
        json config = {{"pipeline", json::array()}, {"output_extension", "png"}, {"background_color", color}};
        CHECK_THROWS_AS(Pipeline{config}, std::invalid_argument);
    }
}

TEST_CASE("Unsupported geometry cannot silently misalign transparency", "[alpha]") {
    for (const auto& step : json::parse(R"([{"filter":"mirror"},{"filter":"blur","params":{"stride":2}}])")) {
        const Pipeline pipeline(json{{"pipeline", json::array({step})}});
        image<float> img(8, 8);
        img.allocateAlpha();
        img.setAlpha(0, 0.f);
        CHECK_THROWS_AS(pipeline.apply(img), std::invalid_argument);
        auto opaque = img.rgbCopy();
        CHECK_NOTHROW(pipeline.apply(opaque));
    }
}

TEST_CASE("Palette transparency follows EXIF orientation and survives a PNG conversion", "[alpha]") {
    // 3x1 indexed PNG. Red (transparent), green (127), blue (implicit opaque).
    // EXIF orientation 2 reverses the row.
    const unsigned char png[] = {
        137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
        0, 0, 0, 3, 0, 0, 0, 1, 8, 3, 0, 0, 0, 44, 62, 228,
        134, 0, 0, 0, 9, 80, 76, 84, 69, 255, 0, 0, 0, 255, 0, 0,
        0, 255, 45, 74, 205, 138, 0, 0, 0, 2, 116, 82, 78, 83, 0, 127,
        182, 41, 161, 149, 0, 0, 0, 26, 101, 88, 73, 102, 73, 73, 42, 0,
        8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 2, 0,
        0, 0, 0, 0, 0, 0, 51, 2, 31, 211, 0, 0, 0, 12, 73, 68,
        65, 84, 120, 156, 99, 96, 96, 100, 2, 0, 0, 8, 0, 4, 54, 224,
        176, 166, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
    };
    const auto path = pathFor("palette.png");
    std::ofstream(path, std::ios::binary).write(reinterpret_cast<const char*>(png), sizeof(png));
    const auto img = read_image(path);
    REQUIRE(img.hasAlpha());
    CHECK(img.data[0].b == 1.f);
    CHECK(img.alphaAt(0) == 1.f);
    CHECK(img.alphaAt(1) == 127.f / 255.f);
    CHECK(img.alphaAt(2) == 0.f);
    write_image(img, path);
    CHECK(read_image(path) == img);
}
