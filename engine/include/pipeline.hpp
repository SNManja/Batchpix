#pragma once

#include "filters/basic_filter.hpp"

// A Pipeline owns the complete configuration. Construction either resolves
// every filter against its checked step or throws before any image is read.
class Pipeline {
public:
    explicit Pipeline(json config);
    const std::string& warnings() const { return warnings_; }
    std::string outputName(const std::string& input) const;
    std::vector<std::string> validateOutputNames(const std::vector<std::string>& inputs) const;
    const json* statistics() const;
    void apply(image<float>& src) const;

private:
    const json config_;
    std::vector<BasicFilter> filters_;
    std::string warnings_;
};

void processSingleImage(const std::string& filename, const std::string& inputDir,
                        const std::string& outputDir, const Pipeline& pipeline);
