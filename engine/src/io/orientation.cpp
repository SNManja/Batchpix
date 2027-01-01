#include "orientation.hpp"

#include <cstdint>
#include <cstring>
#include <fstream>

namespace {
using Byte = unsigned char;

uint16_t u16(const Byte* p, bool little = false) {
    return little ? p[0] | (p[1] << 8) : (p[0] << 8) | p[1];
}

uint32_t u32(const Byte* p, bool little = false) {
    const uint32_t a = u16(p, little);
    const uint32_t b = u16(p + 2, little);
    return little ? a | (b << 16) : (a << 16) | b;
}

template <size_t N>
bool read(std::istream& input, Byte (&bytes)[N]) {
    return static_cast<bool>(input.read(reinterpret_cast<char*>(bytes), N));
}

// Follow only IFD0, never the thumbnail or arbitrary nested offsets.
// All offsets are relative to the TIFF header and bounded by its container.
int tiffOrientation(std::istream& input, uint32_t length) {
    Byte header[8];
    if (length < sizeof header || !read(input, header)) return 1;
    const bool little = u16(header) == 0x4949;
    if ((!little && u16(header) != 0x4d4d) || u16(header + 2, little) != 42) return 1;

    const auto offset = u32(header + 4, little);
    if (offset < sizeof header || offset > length - 2) return 1;
    input.seekg(offset - sizeof header, std::ios::cur);
    Byte count[2];
    if (!read(input, count)) return 1;
    const auto entries = u16(count, little);
    Byte field[12];
    if (entries > (length - offset - 2) / sizeof field) return 1;
    for (unsigned i = 0; i < entries; ++i) {
        if (!read(input, field)) return 1;
        if (u16(field, little) != 0x0112) continue;
        if (u16(field + 2, little) != 3 || u32(field + 4, little) != 1) return 1;
        const int value = u16(field + 8, little);
        return value >= 1 && value <= 8 ? value : 1;
    }
    return 1;
}

int jpegOrientation(std::istream& input) {
    while (input.get() == 0xff) {
        int marker;
        do { marker = input.get(); } while (marker == 0xff);
        if (marker <= 0 || marker == 0xda || marker == 0xd9) break;
        if (marker == 1 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        Byte size[2];
        if (!read(input, size) || u16(size) < 2) break;
        int remaining = u16(size) - 2;
        if (marker == 0xe1 && remaining >= 6) {
            Byte prefix[6];
            if (!read(input, prefix)) break;
            remaining -= 6;
            if (std::memcmp(prefix, "Exif\0\0", 6) == 0) return tiffOrientation(input, remaining);
        }
        input.seekg(remaining, std::ios::cur);
    }
    return 1;
}
}

int image_io::orientation(const std::string& path) {
    std::ifstream input(path, std::ios::binary);
    Byte magic[2];
    if (!read(input, magic)) return 1;
    if (u16(magic) == 0xffd8) return jpegOrientation(input);
    if (u16(magic) == 0x5249) {
        Byte header[10];
        if (!read(input, header) || std::memcmp(header, "FF", 2) ||
            std::memcmp(header + 6, "WEBP", 4)) return 1;
        uint32_t remaining = u32(header + 2, true);
        if (remaining < 4) return 1;
        remaining -= 4;
        Byte chunk[8];
        while (remaining >= 8 && read(input, chunk)) {
            const auto length = u32(chunk + 4, true);
            if (length > remaining - 8) break;
            if (!std::memcmp(chunk, "EXIF", 4)) {
                Byte prefix[6];
                if (length < 6 || !read(input, prefix)) return 1;
                if (!std::memcmp(prefix, "Exif\0\0", 6)) return tiffOrientation(input, length - 6);
                input.seekg(-6, std::ios::cur);
                return tiffOrientation(input, length);
            }
            const auto padded = length + (length & 1);
            if (padded > remaining - 8) break;
            remaining -= 8 + padded;
            input.seekg(padded, std::ios::cur);
        }
        return 1;
    }
    Byte signature[6];
    if (u16(magic) != 0x8950 || !read(input, signature) ||
        std::memcmp(signature, "NG\r\n\x1a\n", 6) != 0) return 1;

    // PNG eXIf contains TIFF directly. Skip compressed pixels without copying them.
    Byte chunk[8];
    while (read(input, chunk)) {
        const auto length = u32(chunk);
        if (length > 0x7fffffff || std::memcmp(chunk + 4, "IEND", 4) == 0) break;
        if (std::memcmp(chunk + 4, "eXIf", 4) == 0) return tiffOrientation(input, length);
        input.seekg(static_cast<std::streamoff>(length) + 4, std::ios::cur);
    }
    return 1;
}
