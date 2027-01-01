#pragma once

#include <algorithm>
#include <cmath>
#include <stdexcept>

enum class LengthUnit { Pixels, PercentMin, PercentMax, PercentWidth, PercentHeight, PercentDiagonal };

struct LengthValue {
    double value = 0;
    LengthUnit unit = LengthUnit::Pixels;
};

// Only the value and unit belong to the recipe. Dimensions belong to the current image.
class Length {
public:
    Length(int width, int height) : width_(width), height_(height) {}

    double scale(LengthUnit unit) const {
        switch (unit) {
            case LengthUnit::Pixels: return 1;
            case LengthUnit::PercentMin: return std::min(width_, height_) / 100.0;
            case LengthUnit::PercentMax: return std::max(width_, height_) / 100.0;
            case LengthUnit::PercentWidth: return width_ / 100.0;
            case LengthUnit::PercentHeight: return height_ / 100.0;
            case LengthUnit::PercentDiagonal: return std::hypot(width_, height_) / 100.0;
        }
        throw std::invalid_argument("Unknown length unit");
    }

    double toPixels(LengthValue length) const { return length.value * scale(length.unit); }
    double fromPixels(double pixels, LengthUnit unit) const { return pixels / scale(unit); }

private:
    int width_, height_;
};
