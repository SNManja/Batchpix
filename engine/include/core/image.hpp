#pragma once
#include "core/pixel.hpp"
#include <stdexcept>
#include <utility>

template <typename T> class image {
    // Straight alpha in linear coverage units. Empty means fully opaque.
    std::vector<float> alpha_;

public:
    int width = 0;
    int height = 0;
    std::vector<pixel<T>> data = {};

    image() = default;
    image(int w, int h, std::vector<pixel<T>> d)
        : width(w), height(h), data(std::move(d)) {}
    image(int w, int h)
        : width(w), height(h), data(w * h) {}

    template <typename U>
    image(const image<U>& other) : alpha_(other.alpha()), width(other.width), height(other.height) {
        data.reserve(other.data.size());
        for (const auto& p : other.data) {
            data.push_back(p);
        }
    }

    image rgbCopy() const { return {width, height, data}; }

    bool hasAlpha() const { return !alpha_.empty(); }
    const std::vector<float>& alpha() const { return alpha_; }
    float alphaAt(size_t i) const { return hasAlpha() ? alpha_.at(i) : 1.f; }

    void allocateAlpha() {
        if (!hasAlpha()) alpha_.assign(static_cast<size_t>(width) * height, 1.f);
    }

    void setAlpha(size_t i, float value) {
        if (!(value >= 0.f && value <= 1.f))
            throw std::invalid_argument("Alpha must be between 0 and 1");
        alpha_.at(i) = value;
    }

    void takeAlphaFrom(image& other) {
        if (width != other.width || height != other.height)
            throw std::invalid_argument("Cannot preserve transparency across a size change");
        alpha_ = std::move(other.alpha_);
    }

    bool operator==(const image& other) const {
        if (width != other.width || height != other.height) {
            return false;
        }
        return data == other.data && alpha_ == other.alpha_;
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
