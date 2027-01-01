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

    for (std::size_t i = 0; i < steps.size(); ++i) {
        validateStep(steps[i], i + 1, result);
    }
    return result;
}

void PipelineValidator::validateStep(const nlohmann::json& step, std::size_t index,
                                     ValidationResult& result) const {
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
    if (step.contains("enabled") && !step.at("enabled").is_boolean()) {
        result.issues.push_back({index, filter, "enabled", "Expected enabled to be a boolean."});
    }
    const auto descriptor = registry_.getDescriptor(filter);
    if (!descriptor) {
        result.issues.push_back({index, filter, "", "Unknown filter."});
        return;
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

        for (const auto& issue : issues) {
            const auto path = key + issue.path;
            switch (issue.status) {
                case ParameterValidation::Valid:
                    break;
                case ParameterValidation::InvalidOrder:
                    result.issues.push_back({index, filter, path, "Values must be strictly increasing."});
                    break;
                case ParameterValidation::UnknownField:
                    result.issues.push_back({index, filter, path, "Unknown field."});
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
