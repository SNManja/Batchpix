#include "filters/operations/halftone.hpp"

namespace dithering {
Screen::Screen(int spacing, float degrees, const std::string& name) : size(spacing) {
    const double angle = degrees * std::acos(-1.0) / 180;
    cosine = std::cos(angle);
    sine = std::sin(angle);
    if (name == "circle") shape = Shape::Circle;
    else if (name == "square") shape = Shape::Square;
    else if (name == "diamond") shape = Shape::Diamond;
    else if (name == "line") shape = Shape::Line;
    else throw std::invalid_argument("Unknown halftone shape");
}

Screen::Cell Screen::cellAt(int x, int y, int width, int height) const {
    const int u = std::lround((x * cosine + y * sine) / size);
    const int v = std::lround((y * cosine - x * sine) / size);
    const double cx = u * size * cosine - v * size * sine;
    const double cy = u * size * sine + v * size * cosine;
    const int ix = std::clamp(int(std::lround(cx)), 0, width - 1);
    const int iy = std::clamp(int(std::lround(cy)), 0, height - 1);
    return {cx, cy, iy * width + ix, (uint64_t(uint32_t(u)) << 32) | uint32_t(v)};
}

// Zero at the ink center, one at the outer limit of the cell.
double Screen::distance(double dx, double dy) const {
    if (shape == Shape::Circle) return 2 * (dx * dx + dy * dy) / (size * size);
    const double u = std::abs(dx * cosine + dy * sine) / size;
    const double v = std::abs(dy * cosine - dx * sine) / size;
    if (shape == Shape::Line) return 2 * v;
    if (shape == Shape::Diamond) return u + v;
    return 4 * std::max(u, v) * std::max(u, v);
}
} // namespace dithering
