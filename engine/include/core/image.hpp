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

inline void linearizeGamma(image<float>& img) {
    for (pixel<float>& p : img.data) {
        p.r = std::pow(p.r, 2.2f);
        p.g = std::pow(p.g, 2.2f);
        p.b = std::pow(p.b, 2.2f);
    }
}

inline void perceptualGamma(image<float>& img) {
    for (pixel<float>& p : img.data) {
        p.r = std::pow(p.r, (1.0f / 2.2f));
        p.g = std::pow(p.g, (1.0f / 2.2f));
        p.b = std::pow(p.b, (1.0f / 2.2f));
    }
}

template <typename T> pixel<T>* pixel_ptr(image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelClamped(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelConstant(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelWrapped(const image<T>& img, int x, int y);
template <typename T> pixel<T> getPixelMirrored(const image<T>& img, int x, int y);

template <typename T> void setPixel(image<T>& img, int x, int y, pixel<T> p);


void write_image(image<float>& img, std::string output_path);
image<float> read_image(std::string input_path);

#include "core/pixel_operations.tpp"
