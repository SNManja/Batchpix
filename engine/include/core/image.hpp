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

inline void clampImage(image<float>& i) {
    for (pixel<float>& p : i.data) {
        clampPixel(p);
    }
}

inline void applyGamma(image<float>& img, float exponent) {
    for (auto& p : img.data) {
        applyGamma(p, exponent);
    }
}

inline void linearizeGamma(image<float>& img) {
    applyGamma(img, kLinearGamma);
}

inline void perceptualGamma(image<float>& img) {
    applyGamma(img, kPerceptualGamma);
}

template <typename T> pixel<T>* pixel_ptr(image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelClamped(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelConstant(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelWrapped(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelMirrored(const image<T>& img, int x, int y);

template <typename T> void setPixel(image<T>& img, int x, int y, pixel<T> p);
#include "core/pixel_operations.tpp"
