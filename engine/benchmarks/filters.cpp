#include "execution/parallel_for_rows.hpp"
#include "filters/color.hpp"
#include "filters/artistic.hpp"
#include <charconv>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <iomanip>
#include <iostream>
#include <random>

namespace {
int positive(const char* s) {
    int value;
    const auto end = s + std::strlen(s);
    const auto result = std::from_chars(s, end, value);
    if (result.ec != std::errc{} || result.ptr != end || value <= 0)
        throw std::invalid_argument("Expected positive integers");
    return value;
}

// Hash RGB float bits outside the timed region, ignoring any struct padding.
uint64_t fingerprint(const image<float>& img) {
    uint64_t hash = 14695981039346656037ULL;
    for (const auto& p : img.data) {
        for (float channel : {p.r, p.g, p.b}) {
            uint32_t bits;
            static_assert(sizeof(bits) == sizeof(channel));
            std::memcpy(&bits, &channel, sizeof(bits));
            hash = (hash ^ bits) * 1099511628211ULL;
        }
    }
    return hash;
}

void measure(const char* name, const BasicFilter& filter, const json& params,
             const image<float>& src, image<float>& dst, int runs) {
    const json step = {{"params", params}};
    const filterContext ctx(step);
    filter(src, dst, ctx);
    // The comparison tool requests a separate untimed stream of packed RGB floats.
    if (runs == 0) {
        static_assert(sizeof(pixel<float>) == 3 * sizeof(float));
        std::cout.write(reinterpret_cast<const char*>(dst.data.data()), dst.data.size() * sizeof(pixel<float>));
        if (!std::cout) throw std::runtime_error("Failed to write RGB stream");
        return;
    }
    std::vector<double> times;
    using Clock = std::chrono::steady_clock;
    for (int i = 0; i < runs; ++i) {
        const auto start = Clock::now();
        filter(src, dst, ctx);
        times.push_back(std::chrono::duration<double, std::milli>(Clock::now() - start).count());
    }
    std::sort(times.begin(), times.end());
    const double ms = (times[(runs - 1) / 2] + times[runs / 2]) / 2;
    std::cout << name << ',' << src.width << ',' << src.height << ',' << execution::rowThreads
              << ',' << runs << ',' << std::fixed << std::setprecision(6) << ms << ','
              << (ms > 0 ? src.data.size() / (1000 * ms) : 0) << ','
              << std::hex << fingerprint(dst) << std::dec << '\n';
}
}

int main(int argc, char** argv) try {
    if (argc != 5) throw std::invalid_argument("Usage: imgengine_benchmark WIDTH HEIGHT THREADS RUNS|--rgb");
    const int width = positive(argv[1]), height = positive(argv[2]);
    execution::rowThreads = positive(argv[3]);
    const int runs = std::strcmp(argv[4], "--rgb") == 0 ? 0 : positive(argv[4]);
    if (int64_t(width) * height > INT32_MAX || execution::rowThreads > 256)
        throw std::invalid_argument("Image too large or more than 256 threads");
    image<float> src(width, height), dst(width, height);
    std::mt19937 rng(42);
    auto channel = [&] { return (rng() >> 8) * 0x1p-24f; };
    for (auto& p : src.data) p = {channel(), channel(), channel()};

    if (runs) std::cout << "filter,width,height,threads,runs,median_ms,mpix_s,rgb_hash\n";
    measure("invert", invertFilter, {}, src, dst, runs);
    measure("linear", linearAdjustment, {{"scale", 1.2f}, {"offset", -0.05f}}, src, dst, runs);
    measure("grayscale", blackAndWhiteFilter, {}, src, dst, runs);
    measure("saturation", saturationFilter, {{"amount", 1.25f}}, src, dst, runs);
    measure("gamma", gammaFilter, {{"gamma", 1.4f}}, src, dst, runs);
    measure("white_balance", whiteBalanceFilter, {{"temperature", 0.25f}, {"tint", -0.1f}}, src, dst, runs);
    measure("sepia", sepiaFilter, {{"amount", 0.7f}}, src, dst, runs);
    measure("duotone", duotoneFilter, {{"amount", 0.7f}}, src, dst, runs);
    measure("threshold", thresholdingFilter, {{"threshold", 0.45f}}, src, dst, runs);
} catch (const std::exception& e) {
    std::cerr << e.what() << '\n';
    return 1;
}
