#include "profiling/profile.hpp"
#include "pipeline/pipeline.hpp"
#include "io/format_registry.hpp"
#include "registry/filter_registry.hpp"
#include "validation/pipeline_validator.hpp"
#include <algorithm>
#include <unordered_map>

static std::string explicitOutputFormat(const json& data) {
    const auto it = data.find("output_extension");
    if (it == data.end() || !it->is_string()) return "";

    const auto format = it->get<std::string>();
    const auto* descriptor = image_io::ImageFormatRegistry::instance().find(format);
    return descriptor && descriptor->encode ? format : "";
}

static std::size_t channelIndex(const std::string& name) {
    const auto channel = std::find_if(std::begin(analysis::channels), std::end(analysis::channels),
        [&](const auto& info) { return name == info.name; });
    if (channel == std::end(analysis::channels)) throw std::invalid_argument("Unknown histogram: " + name);
    return channel - std::begin(analysis::channels);
}

static void parseDescriptive(const json& options, analysis::Config& config) {
    if (!options.is_object() || !options.contains("channels") || !options["channels"].is_array()
        || options["channels"].empty())
        throw std::invalid_argument("statistics.descriptive.channels requires at least one channel.");
    for (const auto& item : options.items()) {
        if (item.key() != "channels" && item.key() != "percentiles")
            throw std::invalid_argument("Unknown descriptive option: " + item.key());
    }
    for (const auto& name : options.at("channels")) {
        if (!name.is_string()) throw std::invalid_argument("Expected a channel name.");
        const auto index = channelIndex(name.get_ref<const std::string&>());
        if (config.descriptive.test(index)) throw std::invalid_argument("Duplicate descriptive channel.");
        config.descriptive.set(index);
    }
    if (!options.contains("percentiles")) return;
    const auto& values = options.at("percentiles");
    if (!values.is_array()) throw std::invalid_argument("Expected an array of percentiles.");
    config.percentiles.clear();
    std::bitset<101> seen;
    for (const auto& item : values) {
        if (!item.is_number() || item < 0 || item > 100 || std::trunc(item.get<double>()) != item.get<double>())
            throw std::invalid_argument("Percentiles must be whole numbers from 0 to 100.");
        const int percent = item.get<int>();
        if (seen.test(percent)) throw std::invalid_argument("Duplicate percentile.");
        seen.set(percent);
        config.percentiles.push_back(percent);
    }
}

static analysis::Config parseStatistics(const json& stats) {
    if (!stats.is_object()) throw std::invalid_argument("statistics must be an object.");
    analysis::Config config;
    for (const auto& [key, switches] : stats.items()) {
        if (key == "alpha_mode") {
            const auto end = std::end(analysis::modeNames);
            const auto mode = std::find(std::begin(analysis::modeNames), end, switches);
            if (mode == end) throw std::invalid_argument("Invalid statistics.alpha_mode.");
            config.mode = static_cast<analysis::AlphaMode>(mode - std::begin(analysis::modeNames));
            continue;
        }
        if (key == "descriptive") {
            parseDescriptive(switches, config);
            continue;
        }
        if (key != "histograms") throw std::invalid_argument("Unknown statistics option: " + key);
        if (!switches.is_object()) throw std::invalid_argument("statistics.histograms must be an object.");
        for (const auto& [name, enabled] : switches.items()) {
            if (!enabled.is_boolean()) throw std::invalid_argument("statistics.histograms." + name + " must be a boolean.");
            config.histograms.set(channelIndex(name), enabled.get<bool>());
        }
    }
    return config;
}

Pipeline::Pipeline(json config) : config_(std::move(config)) {
    if (!config_.contains("pipeline")) throw std::invalid_argument("Invalid JSON: pipeline not found");
    const auto& steps = config_.at("pipeline");
    if (!steps.is_array()) throw std::invalid_argument("Invalid JSON: pipeline is not an array");
    if (steps.empty() && explicitOutputFormat(config_).empty())
        throw std::invalid_argument("An empty pipeline requires a supported output_extension other than auto.");
    for (const auto& format : image_io::ImageFormatRegistry::instance().formats()) {
        if (format.quality && config_.contains(format.quality->field)) {
            const auto& range = *format.quality;
            const auto& quality = config_.at(range.field);
            if (!quality.is_number_integer() || quality < range.min || quality > range.max)
                throw std::invalid_argument(range.field + " must be an integer from " +
                    std::to_string(range.min) + " to " + std::to_string(range.max));
        }
        if (!format.modeField.empty() && config_.contains(format.modeField)) {
            const auto& mode = config_.at(format.modeField);
            if (!mode.is_string() || std::find(format.compression.begin(), format.compression.end(),
                    mode.get_ref<const std::string&>()) == format.compression.end())
                throw std::invalid_argument("Unsupported " + format.modeField);
        }
    }
    for (const auto* partName : {"prefix", "suffix"}) {
        const auto key = std::string("output_") + partName;
        const auto it = config_.find(key);
        if (it == config_.end() || !it->is_string()) continue;
        const auto& part = it->get_ref<const std::string&>();
        if (part.find_first_of("/\\") != std::string::npos || part.find(char(0)) != std::string::npos)
            throw std::invalid_argument(std::string("Output ") + partName + " must be part of a filename.");
    }

    if (config_.contains("background_color")) {
        const auto& color = config_.at("background_color");
        if (!color.is_array() || color.size() != 3 ||
            !std::all_of(color.begin(), color.end(), [](const json& v) {
                return v.is_number() && v >= 0 && v <= 1;
            }))
            throw std::invalid_argument("background_color requires three linear RGB values in [0, 1].");
        background_ = {color[0].get<float>(), color[1].get<float>(), color[2].get<float>()};
    }

    if (config_.contains("statistics")) {
        statistics_ = parseStatistics(config_.at("statistics"));
        statistics_->background = background_;
    }

    const auto& registry = getFilterRegistry();
    const PipelineValidator validator(registry, PipelineValidator::UnknownParameter::Warn);
    const auto result = validator.validatePipeline(steps);
    if (!result.isValid()) throw std::invalid_argument(result.formatIssues());
    warnings_ = result.formatIssues();
    filters_.reserve(steps.size());
    for (const auto& step : steps) {
        const auto descriptor = registry.getDescriptor(step.at("filter").get_ref<const std::string&>());
        filters_.push_back(descriptor->prepare({step, filterContext::Validated{}}));
    }
}

void Pipeline::apply(image<float>& src) const {
    if (filters_.empty()) return;
    const auto& steps = config_.at("pipeline");
    for (std::size_t i = 0; i < filters_.size(); ++i) {
        if (!steps[i].value("enabled", true)) continue;
        auto* profile = profiling::current;
        if (profile) profile->steps.push_back({i, steps[i].at("filter").get<std::string>()});
        const auto start = profile ? profiling::Clock::now() : profiling::Clock::time_point{};
        image<float> dst;
        const filterContext ctx(steps[i], filterContext::Validated{});
        filters_[i](src, dst, ctx);
        if (src.hasAlpha() && !dst.hasAlpha()) dst.takeAlphaFrom(src);
        std::swap(src, dst);
        if (profile) profile->steps.back().elapsed = profiling::Clock::now() - start;
    }
}

image_io::EncodeOptions Pipeline::encoding(const std::string& output) const {
    const auto* format = image_io::ImageFormatRegistry::instance().find(image_io::imageExtension(output));
    image_io::EncodeOptions options;
    if (format && format->quality)
        options.quality = config_.value(format->quality->field, format->quality->defaultValue);
    if (format && !format->modeField.empty())
        options.lossless = config_.value(format->modeField, format->compression.front()) == "lossless";
    return options;
}

std::string Pipeline::outputName(const std::string& fileName) const {
    const auto& data = config_;
    std::string base = fileName.substr(0, fileName.find_last_of("."));
    std::string chosenExt = explicitOutputFormat(data);
    if (chosenExt.empty()) chosenExt = fileName.substr(fileName.find_last_of(".") + 1);
    const auto part = [&](const char* key) {
        const auto it = data.find(key);
        return it != data.end() && it->is_string() ? it->get<std::string>() : std::string{};
    };
    return part("output_prefix") + base + part("output_suffix") + "." + chosenExt;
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
        if (statistics()) check("stats/" + output + "_stats.json");
        outputs.push_back(output);
    }
    return outputs;
}
