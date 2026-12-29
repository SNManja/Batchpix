#include "io/image_io.hpp"
#include <catch2/catch_test_macros.hpp>
#include <filesystem>
#include <fstream>
#include <iterator>

TEST_CASE("JPEG EXIF controls only the primary image and is applied once", "[io]") {
    namespace fs = std::filesystem;
    const fs::path dir = fs::path(TEST_OUTPUT) / "orientation";
    fs::create_directories(dir);
    const auto source = dir / "input.jpg";
    const auto result = dir / "output.png";
    const auto original = read_image(std::string(TEST_IMAGES) + "/china_street.jpeg");
    REQUIRE(original.width != original.height);
    std::ifstream file(std::string(TEST_IMAGES) + "/china_street.jpeg", std::ios::binary);
    std::string bytes(std::istreambuf_iterator<char>(file), {});
    REQUIRE(bytes.size() > 2);

    // APP1 with big-endian TIFF and one SHORT field in IFD0.
    std::vector<unsigned char> app = {
        0xff, 0xe1, 0, 34, 'E', 'x', 'i', 'f', 0, 0,
        'M', 'M', 0, 42, 0, 0, 0, 8, 0, 1,
        1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0
    };
    auto decode = [&] {
        std::ofstream out(source, std::ios::binary);
        out.write(bytes.data(), 2);
        out.write(reinterpret_cast<const char*>(app.data()), app.size());
        out.write(bytes.data() + 2, bytes.size() - 2);
        out.close();
        return read_image(source.string());
    };
    SECTION("quarter turn followed by PNG export") {
        auto rotated = decode();
        REQUIRE(rotated.width == original.height);
        REQUIRE(rotated.height == original.width);
        REQUIRE(rotated.data[rotated.width - 1] == original.data.front());
        write_image(rotated, result.string());
        const auto png = read_image(result.string());
        REQUIRE(png.width == rotated.width);
        REQUIRE(png.height == rotated.height);
    }
    SECTION("invalid orientation") {
        app[29] = 9;
        REQUIRE(decode() == original);
    }
    SECTION("directory offset outside APP1") {
        app[14] = 0xff;
        REQUIRE(decode() == original);
    }
    SECTION("truncated directory") {
        app[19] = 2;
        REQUIRE(decode() == original);
    }
}
