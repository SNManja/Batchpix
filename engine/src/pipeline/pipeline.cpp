#include "pipeline/pipeline.hpp"
#include "io/formats.hpp"
#include "registry/filter_registry.hpp"
#include "validation/pipeline_validator.hpp"
#include <algorithm>
#include <unordered_map>

static std::string explicitOutputFormat(const json& data) {
    const auto it = data.find("output_extension");
    if (it == data.end() || !it->is_string()) return "";

    const auto format = it->get<std::string>();
    return std::find(outputFormats.begin(), outputFormats.end(), format) != outputFormats.end()
        ? format : "";
}

Pipeline::Pipeline(json config) : config_(std::move(config)) {
    if (!config_.contains("pipeline")) throw std::invalid_argument("Invalid JSON: pipeline not found");
    const auto& steps = config_.at("pipeline");
    if (!steps.is_array()) throw std::invalid_argument("Invalid JSON: pipeline is not an array");
    if (steps.empty() && explicitOutputFormat(config_).empty())
        throw std::invalid_argument("An empty pipeline requires a supported output_extension other than auto.");
    if (config_.contains("output_suffix") && config_["output_suffix"].is_string()) {
        const auto& suffix = config_["output_suffix"].get_ref<const std::string&>();
        if (suffix.find_first_of("/\\") != std::string::npos || suffix.find(char(0)) != std::string::npos)
            throw std::invalid_argument("Output suffix must be part of a filename.");
    }

    const auto& registry = getFilterRegistry();
    const PipelineValidator validator(registry, PipelineValidator::UnknownParameter::Warn);
    const auto result = validator.validatePipeline(steps);
    if (!result.isValid()) throw std::invalid_argument(result.formatIssues());
    warnings_ = result.formatIssues();
    filters_.reserve(steps.size());
    for (const auto& step : steps)
        filters_.push_back(registry.getFilterFunction(step.at("filter").get_ref<const std::string&>()));
}

const json* Pipeline::statistics() const {
    return config_.contains("statistics") ? &config_.at("statistics") : nullptr;
}

void Pipeline::apply(image<float>& src) const {
    if (filters_.empty()) return;
    const auto& steps = config_.at("pipeline");
    const image<float> original = src;
    for (std::size_t i = 0; i < filters_.size(); ++i) {
        image<float> dst;
        const filterContext ctx(steps[i], original, filterContext::Validated{});
        filters_[i](src, dst, ctx);
        std::swap(src, dst);
    }
}

std::string Pipeline::outputName(const std::string& fileName) const {
    const auto& data = config_;
    std::string base = fileName.substr(0, fileName.find_last_of("."));
    std::string chosenExt = explicitOutputFormat(data);
    if (chosenExt.empty()) chosenExt = fileName.substr(fileName.find_last_of(".") + 1);
    std::string suffix = "";
    if (data.contains("output_suffix") && data["output_suffix"].is_string()) {
        suffix = data["output_suffix"];
    }
    return base + suffix + "." + chosenExt;
}

std::vector<std::string> Pipeline::validateOutputNames(const std::vector<std::string>& inputs) const {
    std::unordered_map<std::string, std::string> owners;
    std::vector<std::string> outputs;
    for (const auto& input : inputs) {
        const auto check = [&](const std::string& path) {
            const auto [it, inserted] = owners.emplace(path, input);
            if (!inserted)
                throw std::invalid_argument("Output filename conflict: " + it->second + " and " +
                                            input + " would both generate " + path);
        };
        const auto output = outputName(input);
        check(output);
        if (statistics()) check("stats/" + output.substr(0, output.rfind('.')) + "_stats.json");
        outputs.push_back(output);
    }
    return outputs;
}
