#include "core/image.hpp"

template <typename T> pixel<T>* pixel_ptr(image<T>& img, int x, int y){
    int width = img.width;
    int height = img.height;

    if (x < 0 || x >= width || y < 0 || y >= height) {
        return nullptr;
    }

    return &img.data[y * width + x];
}


template <typename T> pixel<T> getPixelClamped(const image<T>& img, int x, int y){
    int width = img.width;
    int height = img.height;

    if (x < 0) x = 0;
    if (x >= width) x = width - 1;
    if (y < 0) y = 0;
    if (y >= height) y = height - 1;

    return img.data[y * width + x];
}


template <typename T> pixel<T> getPixelConstant(const image<T>& img, int x, int y){
    int width = img.width;
    int height = img.height;

    if (x < 0 || x >= width || y < 0 || y >= height) {
        pixel<T> constantPixel = {0, 0, 0};  // Black pixel
        return constantPixel;
    }

    return img.data[y * width + x];
}

template <typename T> pixel<T> getPixelWrapped(const image<T>& img, int x, int y) {
    int width = img.width;
    int height = img.height;

    int wrappedX = ((x % width) + width) % width;
    int wrappedY = ((y % height) + height) % height;
    return img.data[wrappedY * width + wrappedX];
}

// Reflect without repeating the endpoints, even when a kernel spans multiple widths.
inline int mirrorCoordinate(int position, int length) {
    if (position >= 0 && position < length) return position;
    if (length == 1) return 0;
    const auto period = 2LL * (length - 1);
    auto index = position % period;
    if (index < 0) index += period;
    return static_cast<int>(index < length ? index : period - index);
}

template <typename T> pixel<T> getPixelMirrored(const image<T>& img, int x, int y) {
    const int mirroredX = mirrorCoordinate(x, img.width);
    const int mirroredY = mirrorCoordinate(y, img.height);
    return img.data[mirroredY * img.width + mirroredX];
}

template <typename T> void setPixel(image<T>& img, int x, int y, pixel<T> p) {
    if(x < 0 || x >= img.width || y < 0 || y >= img.height) {
        perror("Coordenadas fuera de los límites");
        return;
    }
    img.data[y * img.width + x] = p;
}