#pragma once

#include "filters/basic_filter.hpp"
#include "analysis/analysis.hpp"
#include <optional>
#include "io/format_descriptor.hpp"

// A Pipeline owns the complete configuration. Construction either resolves
// every filter against its checked step or throws before any image is read.
class Pipeline {
public:
    explicit Pipeline(json config);
    const std::string& warnings() const { return warnings_; }
    std::string outputName(const std::string& input) const;
    std::vector<std::string> validateOutputNames(const std::vector<std::string>& inputs) const;
    const std::optional<analysis::Config>& statistics() const { return statistics_; }
    pixel<float> backgroundColor() const { return background_; }
    image_io::EncodeOptions encoding(const std::string& output) const;
    void apply(image<float>& src) const;

private:
    const json config_;
    pixel<float> background_{1.f, 1.f, 1.f};
    std::optional<analysis::Config> statistics_;
    std::vector<BasicFilter> filters_;
    std::string warnings_;
};

// Returns seconds spent in Pipeline::apply.
double processSingleImage(const std::string& filename, const std::string& inputDir,
                        const std::string& outputDir, const Pipeline& pipeline);

// Processes the image once and returns exclusive stage durations in milliseconds.
json profileSingleImage(const std::string& filename, const std::string& inputDir,
                        const std::string& outputDir, const Pipeline& pipeline);
