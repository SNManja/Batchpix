#pragma once

#include <memory>
#include <vector>
#include <optional>
#include <stdexcept>
#include <string>
#include <utility>
#include <json.hpp>

#include "filter_restrictions.hpp"
#include "restriction_traits.hpp"

enum class UIHint { Auto, Color, Seed, GradientSlider, Point2D, GradientEditor, Palette, Collapsible, Segmented, Toggle };

struct ParameterUI {
    UIHint hint = UIHint::Auto;
    std::vector<std::string> gradient = {};
    // Only the first color declares the other endpoint, in display order.
    std::string pairWith = {};
};

enum class ParameterValidation {
    Valid,
    InvalidType,
    InvalidLength, InvalidOrder, UnknownField,
    OutOfRange,
    RestrictionViolation,
    OutsideSuggestedRange
};

struct ParameterIssue {
    ParameterValidation status;
    ParamType expected;
    std::string path;
};

class FilterParameterBase {
protected:
    std::string name_;
    std::string description_;

public:
    FilterParameterBase(std::string name, std::string description)
        : name_(std::move(name)), description_(std::move(description)) {}

    virtual ~FilterParameterBase() = default;

    const std::string& name() const noexcept { return name_; }
    const std::string& description() const noexcept { return description_; }

    virtual std::vector<ParameterIssue> validateJson(const nlohmann::json& value) const = 0;
    virtual ParamType type() const noexcept = 0;
    virtual nlohmann::json toJson() const = 0;
    virtual std::shared_ptr<FilterParameterBase> clone() const = 0;
};

template<typename T>
class FilterParameter : public FilterParameterBase {
public:
    using RestrictionType = typename RestrictionTraits<T>::type;

private:
    T defaultValue_;
    RestrictionType restriction_;
    ParameterUI ui_;

public:
    FilterParameter(
        std::string name,
        T defaultValue,
        std::string description,
        RestrictionType restriction,
        ParameterUI ui = {}
    );

    ParamType type() const noexcept override;
    const T& defaultValue() const noexcept;
    T read(const nlohmann::json& step) const {
        return readFrom(step.contains("params") ? &step.at("params") : nullptr, false);
    }

private:
    friend struct filterContext;
    friend class ParameterValues;
    T readFrom(const nlohmann::json* params, bool validated) const {
        if (!params || !params->contains(name_)) return defaultValue_;
        const nlohmann::json& value = params->at(name_);
        // Raw C++ calls have no batch validator. Use the same rule before conversion.
        if (!validated) {
            for (const auto& issue : validateJson(value)) {
                if (issue.status == ParameterValidation::OutsideSuggestedRange) continue;
                const auto path = name_ + issue.path;
                throw std::invalid_argument("Invalid value for " + path + ". " + description_);
            }
        }
        return value.get<T>();
    }

public:
    const RestrictionType& restriction() const noexcept;

    std::vector<ParameterIssue> validateJson(const nlohmann::json& value) const override;
    bool validate(const T& value) const;
    bool inSuggestedRange(const T& value) const;

    nlohmann::json toJson() const override;
    std::shared_ptr<FilterParameterBase> clone() const override;
};

#include "registry/filter_parameter.tpp"