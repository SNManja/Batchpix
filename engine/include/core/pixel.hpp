#pragma once
#include <algorithm>
#include <vector>
#include <cstdio>
#include <type_traits>
#include <cmath>
#include <string>
constexpr float MAX_PIXEL_VALUE = 1.0f;
constexpr float MIN_PIXEL_VALUE = 0.0f;
constexpr unsigned char MAX_COLOR_VALUE = 255;
constexpr float MAX_COLOR_VALUE_FLOAT = 255.0f;

inline float clamp(float value) {
    if (value > MAX_PIXEL_VALUE) return MAX_PIXEL_VALUE;
    if (value < 0.0f) return 0;
    return value;
}

template <typename T> struct pixel {
    T r;
    T g;
    T b;

    pixel() : r(0), g(0), b(0) {}

    pixel(T r, T g, T b) : r(r), g(g), b(b) {}

    template <typename U>
        pixel(const pixel<U>& orig) {
            if constexpr (std::is_same_v<T, U>) {
            r = orig.r; g = orig.g; b = orig.b;
        }
        else if constexpr (std::is_floating_point_v<T> && std::is_integral_v<U>) {
            r = static_cast<T>(orig.r) / MAX_COLOR_VALUE_FLOAT;
            g = static_cast<T>(orig.g) / MAX_COLOR_VALUE_FLOAT;
            b = static_cast<T>(orig.b) / MAX_COLOR_VALUE_FLOAT;
        }
        else if constexpr (std::is_integral_v<T> && std::is_floating_point_v<U>) {
            r = static_cast<T>(clamp(static_cast<float>(orig.r)) * MAX_COLOR_VALUE_FLOAT);
            g = static_cast<T>(clamp(static_cast<float>(orig.g)) * MAX_COLOR_VALUE_FLOAT);
            b = static_cast<T>(clamp(static_cast<float>(orig.b)) * MAX_COLOR_VALUE_FLOAT);
        }
        else { // integral -> integral, float -> float (distintos), etc.
            r = static_cast<T>(orig.r);
            g = static_cast<T>(orig.g);
            b = static_cast<T>(orig.b);
        }
    }

    friend pixel<T> operator*(T s, const pixel<T>& p) {
        return {p.r * s, p.g * s, p.b * s};
    }

    pixel<T> operator+(const pixel<T>& other) const {
        return {r + other.r, g + other.g, b + other.b};
    }

    pixel<T> operator-(const pixel<T>& other) const {
        return {r - other.r, g - other.g, b - other.b};
    }

    bool operator==(const pixel& other) const {
        return r == other.r && g == other.g && b == other.b;
    }

    bool operator!=(const pixel& other) const {
        return !(*this == other);
    }

    pixel<T> operator*(T s) const {
        return {r * s, g * s, b * s};
    }

    pixel<T>& operator+=(const pixel<T>& other) {
        r += other.r;
        g += other.g;
        b += other.b;
        return *this;
    }
};

inline void clampPixel(pixel<float>& p) {
    p.r = clamp(p.r);
    p.g = clamp(p.g);
    p.b = clamp(p.b);
}

// Signed intermediate responses (e.g. LoG) must survive both gamma passes.
inline float signedGamma(float value, float exponent) {
    return std::copysign(std::pow(std::abs(value), exponent), value);
}

inline void applyGamma(pixel<float>& p, float exponent) {
    p.r = signedGamma(p.r, exponent);
    p.g = signedGamma(p.g, exponent);
    p.b = signedGamma(p.b, exponent);
}

inline constexpr float kLinearGamma = 2.2f;
inline constexpr float kPerceptualGamma = 1.0f / kLinearGamma;

inline void linearizeGamma(pixel<float>& p) {
    applyGamma(p, kLinearGamma);
}

inline void perceptualGamma(pixel<float>& p) {
    applyGamma(p, kPerceptualGamma);
}
