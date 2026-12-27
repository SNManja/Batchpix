#pragma once

#include <cstddef>
#include <string>
#include <vector>
#include "registry/filter_registry.hpp"

struct ValidationIssue {
    enum class Severity { Error, Warning };

    std::size_t step; // One-based. Zero refers to the pipeline array itself.
    std::string filter;
    std::string parameter;
    std::string message;
    Severity severity = Severity::Error;
};

struct ValidationResult {
    std::vector<ValidationIssue> issues;
    bool isValid() const;
    std::string formatIssues() const;
};

class PipelineValidator {
public:
    enum class UnknownParameter { Reject, Warn };

    explicit PipelineValidator(const FilterRegistry& registry,
                               UnknownParameter unknown = UnknownParameter::Reject)
        : registry_(registry), unknown_(unknown) {}
    PipelineValidator(FilterRegistry&&, UnknownParameter = UnknownParameter::Reject) = delete;

    // Accepts the array of steps. The caller decides whether an empty array is allowed.
    [[nodiscard]] ValidationResult validatePipeline(const nlohmann::json& steps) const;

private:
    const FilterRegistry& registry_;
    UnknownParameter unknown_;
    void validateStep(const nlohmann::json& step, std::size_t index,
                      std::size_t& firstStrideStep, ValidationResult& result) const;
};
