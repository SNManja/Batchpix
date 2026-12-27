#pragma once
#include "core/pixel.hpp"
template <typename T> struct image {
    int width = 0;
    int height = 0;
    std::vector<pixel<T>> data = {};

    image() = default;
    image(int w, int h, std::vector<pixel<T>> d)
        : width(w), height(h), data(std::move(d)) {}
    image(int w, int h)
        : width(w), height(h), data(w * h) {}

    template <typename U>
    image(const image<U>& other) : width(other.width), height(other.height) {
        data.reserve(other.data.size());
        for (const auto& p : other.data) {
            data.push_back(p);
        }
    }

    bool operator==(const image& other) const {
        if (width != other.width || height != other.height) {
            return false;
        }
        return data == other.data;
    }

    bool operator!=(const image& other) const {
        return !(*this == other);
    }
};


inline void clampPixel(pixel<float>& p) {
    // Usamos std::clamp (C++17) que es más limpio y evita valores negativos
    p.r = clamp(p.r);
    p.g = clamp(p.g);
    p.b = clamp(p.b);
}

inline void clampImage(image<float>& i) {
    for (pixel<float>& p : i.data) {
        clampPixel(p);
    }
}

// Signed intermediate responses (e.g. LoG) must survive both gamma passes.
inline float signedGamma(float value, float exponent) {
    return std::copysign(std::pow(std::abs(value), exponent), value);
}

inline void applyGamma(image<float>& img, float exponent) {
    for (auto& p : img.data) {
        p.r = signedGamma(p.r, exponent);
        p.g = signedGamma(p.g, exponent);
        p.b = signedGamma(p.b, exponent);
    }
}

inline void linearizeGamma(image<float>& img) {
    applyGamma(img, 2.2f);
}

inline void perceptualGamma(image<float>& img) {
    applyGamma(img, 1.0f / 2.2f);
}

template <typename T> pixel<T>* pixel_ptr(image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelClamped(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelConstant(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelWrapped(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelMirrored(const image<T>& img, int x, int y);

template <typename T> void setPixel(image<T>& img, int x, int y, pixel<T> p);
#include "core/pixel_operations.tpp"
