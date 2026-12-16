#include <emscripten/bind.h>
#include "validation/pipeline_validator.hpp"

namespace {
using json = nlohmann::json;

std::string serialize(const ValidationResult& result) {
    auto issues = json::array();
    for (const auto& issue : result.issues) {
        issues.push_back({
            {"step", issue.step}, {"filter", issue.filter}, {"parameter", issue.parameter},
            {"message", issue.message},
            {"severity", issue.severity == ValidationIssue::Severity::Error ? "error" : "warning"}
        });
    }
    return json{{"valid", result.isValid()}, {"issues", issues}}.dump();
}

std::string validatePreset(const std::string& text) {
    static const PipelineValidator validator(getFilterRegistry(), PipelineValidator::UnknownParameter::Reject);
    json steps;
    try {
        // Bound nested input before constructing a deeply recursive JSON tree.
        steps = json::parse(text, [](int depth, json::parse_event_t, json&) {
            if (depth > 32) throw std::length_error("Pipeline nesting is too deep");
            return true;
        });
    } catch (const json::exception&) {
        return serialize({{{0, "", "", "Invalid pipeline JSON."}}});
    } catch (const std::length_error& e) {
        return serialize({{{0, "", "", e.what()}}});
    }
    if (steps.is_array() && steps.empty())
        return serialize({{{0, "", "", "A published preset needs at least one filter."}}});
    return serialize(validator.validatePipeline(steps));
}
}

EMSCRIPTEN_BINDINGS(batchpix_validator) {
    emscripten::function("validatePreset", &validatePreset);
}
