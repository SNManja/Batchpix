#pragma once
#include "io/format_descriptor.hpp"

namespace image_io {
class ImageFormatRegistry {
public:
    static const ImageFormatRegistry& instance();
    const std::vector<ImageFormatDescriptor>& formats() const { return entries; }
    const ImageFormatDescriptor* find(const std::string& extension) const;
    std::vector<std::string> outputExtensions() const;

private:
    ImageFormatRegistry();
    std::vector<ImageFormatDescriptor> entries;
};

std::string imageExtension(const std::string& path);
}
