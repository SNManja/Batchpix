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
};

class PipelineValidator {
public:
    explicit PipelineValidator(const FilterRegistry& registry) : registry_(registry) {}
    PipelineValidator(FilterRegistry&&) = delete;

    // Accepts the array of steps. The caller decides whether an empty array is allowed.
    [[nodiscard]] ValidationResult validatePipeline(const nlohmann::json& steps) const;

private:
    const FilterRegistry& registry_;
    void validateStep(const nlohmann::json& step, std::size_t index, ValidationResult& result) const;
};
