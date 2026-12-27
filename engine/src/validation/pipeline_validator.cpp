#include "validation/pipeline_validator.hpp"

#include <algorithm>
#include <sstream>

bool ValidationResult::isValid() const {
    return std::none_of(issues.begin(), issues.end(), [](const ValidationIssue& issue) {
        return issue.severity == ValidationIssue::Severity::Error;
    });
}

std::string ValidationResult::formatIssues() const {
    std::ostringstream out;
    for (const auto& issue : issues) {
        if (&issue != &issues.front()) out << '\n';
        out << (issue.severity == ValidationIssue::Severity::Error ? "Error" : "Warning");
        if (issue.step) out << " at step " << issue.step;
        if (!issue.filter.empty()) out << " (" << issue.filter << ")";
        if (!issue.parameter.empty()) out << " " << issue.parameter;
        out << ": " << issue.message;
    }
    return out.str();
}

ValidationResult PipelineValidator::validatePipeline(const nlohmann::json& steps) const {
    ValidationResult result;
    if (!steps.is_array()) {
        result.issues.push_back({0, "", "", "Expected an array of pipeline steps."});
        return result;
    }

    std::size_t firstStrideStep = 0;
    for (std::size_t i = 0; i < steps.size(); ++i) {
        validateStep(steps[i], i + 1, firstStrideStep, result);
    }
    return result;
}

void PipelineValidator::validateStep(const nlohmann::json& step, std::size_t index,
                                     std::size_t& firstStrideStep, ValidationResult& result) const {
    if (!step.is_object()) {
        result.issues.push_back({index, "", "", "Expected a filter step object."});
        return;
    }
    const auto name = step.find("filter");
    if (name == step.end() || !name->is_string() || name->get_ref<const std::string&>().empty()) {
        result.issues.push_back({index, "", "", "Expected a non-empty filter name."});
        return;
    }

    const auto& filter = name->get_ref<const std::string&>();
    const auto descriptor = registry_.getDescriptor(filter);
    if (!descriptor) {
        result.issues.push_back({index, filter, "", "Unknown filter."});
        return;
    }

    if (firstStrideStep && descriptor->requiresOriginalSize()) {
        result.issues.push_back({index, filter, "",
            "Requires original dimensions. Set stride to 1 at step " +
            std::to_string(firstStrideStep) + " and any other earlier downsampling steps, "
            "or move this filter before downsampling."});
    }

    const auto params = step.find("params");
    if (params == step.end()) return;
    if (!params->is_object()) {
        result.issues.push_back({index, filter, "", "Expected params to be an object."});
        return;
    }

    for (const auto& [key, value] : params->items()) {
        const auto* param = descriptor->findParam(key);
        if (!param) {
            if (unknown_ == UnknownParameter::Warn)
                result.issues.push_back({index, filter, key, "Unknown parameter ignored.",
                                         ValidationIssue::Severity::Warning});
            else
                result.issues.push_back({index, filter, key, "Unknown parameter."});
            continue;
        }

        const auto issues = param->validateJson(value);
        // Only registered, valid strides change the size contract. The default is 1.
        if (!firstStrideStep && key == "stride" && issues.empty() && value.get<int>() > 1)
            firstStrideStep = index;

        for (const auto& issue : issues) {
            const auto path = issue.index ? key + "[" + std::to_string(*issue.index) + "]" : key;
            switch (issue.status) {
                case ParameterValidation::Valid:
                    break;
                case ParameterValidation::InvalidLength:
                    result.issues.push_back({index, filter, path, "Incorrect array length."});
                    break;
                case ParameterValidation::InvalidType:
                    result.issues.push_back({index, filter, path, "Expected type " + toString(issue.expected) + "."});
                    break;
                case ParameterValidation::OutOfRange:
                    result.issues.push_back({index, filter, path, "Number outside the supported numeric range."});
                    break;
                case ParameterValidation::RestrictionViolation:
                    result.issues.push_back({index, filter, path, "Value violates the parameter restriction."});
                    break;
                case ParameterValidation::OutsideSuggestedRange:
                    result.issues.push_back({index, filter, path, "Value outside the suggested range.",
                                             ValidationIssue::Severity::Warning});
                    break;
            }
        }
    }
}
