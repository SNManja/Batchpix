#pragma once

#include <cmath>
#include <limits>
#include <type_traits>
#include <stdexcept>
#include <utility>
#include <memory>

template<typename T>
FilterParameter<T>::FilterParameter(
    std::string name,
    T defaultValue,
    std::string description,
    typename FilterParameter<T>::RestrictionType restriction,
    ParameterUI ui
)
    : FilterParameterBase(std::move(name), std::move(description)),
      defaultValue_(std::move(defaultValue)),
      restriction_(std::move(restriction)),
      ui_(std::move(ui))
{
    if (ui_.hint == UIHint::GradientSlider) {
        if (!std::is_same_v<T, float> || ui_.gradient.size() < 2)
            throw std::invalid_argument("A gradient needs a float and at least two colors");
        for (const auto& color : ui_.gradient)
            if (color.size() != 7 || color[0] != '#' || color.find_first_not_of("0123456789abcdefABCDEF", 1) != std::string::npos)
                throw std::invalid_argument("Expected a #RRGGBB gradient stop");
    } else if (!ui_.gradient.empty()) {
        throw std::invalid_argument("Unexpected gradient stops");
    }
    if ((ui_.hint == UIHint::Color && !std::is_same_v<T, std::array<float, 3>>) ||
        (ui_.hint == UIHint::Point2D && !std::is_same_v<T, std::array<float, 2>>) ||
        (ui_.hint == UIHint::Seed && !std::is_same_v<T, int>) ||
        (!ui_.pairWith.empty() && (ui_.hint != UIHint::Color || ui_.pairWith == name_)))
        throw std::invalid_argument("Invalid parameter presentation for " + name_);

    if (name_.empty()) {
        throw std::invalid_argument("Parameter name cannot be empty");
    }

    if (!restriction_.validate(defaultValue_)) {
        throw std::invalid_argument("Default value does not satisfy restriction");
    }
}

template<typename T>
ParamType FilterParameter<T>::type() const noexcept {
    return RestrictionTraits<T>::paramType;
}

template<typename T>
const T& FilterParameter<T>::defaultValue() const noexcept {
    return defaultValue_;
}

template<typename T>
const typename FilterParameter<T>::RestrictionType& FilterParameter<T>::restriction() const noexcept {
    return restriction_;
}

template<typename T>
ParameterValidation validateScalarJson(const nlohmann::json& value,
                                       const typename RestrictionTraits<T>::type& rule) {
    using RestrictionType = typename RestrictionTraits<T>::type;
    using Result = ParameterValidation;
    // Check before get<T> so JSON conversions cannot truncate or wrap an integer.
    if constexpr (std::is_same_v<T, int>) {
        if (!value.is_number_integer()) return Result::InvalidType;
        if (value.is_number_unsigned()) {
            if (value.get<nlohmann::json::number_unsigned_t>() > std::numeric_limits<int>::max())
                return Result::OutOfRange;
        } else {
            const auto n = value.get<nlohmann::json::number_integer_t>();
            if (n < std::numeric_limits<int>::lowest() || n > std::numeric_limits<int>::max())
                return Result::OutOfRange;
        }
    } else if constexpr (std::is_same_v<T, float>) {
        if (!value.is_number()) return Result::InvalidType;
        const double n = value.get<double>();
        if (!std::isfinite(n) || std::abs(n) > std::numeric_limits<float>::max())
            return Result::OutOfRange;
    } else if constexpr (std::is_same_v<T, bool>) {
        if (!value.is_boolean()) return Result::InvalidType;
    } else {
        static_assert(std::is_same_v<T, std::string>, "Define JSON validation for this parameter type");
        if (!value.is_string()) return Result::InvalidType;
    }

    // Compare at restriction precision before narrowing to the filter type.
    const auto typed = value.get<typename RestrictionType::ValueType>();
    if (!rule.validate(typed)) return Result::RestrictionViolation;
    if (!rule.inSuggestedRange(typed)) return Result::OutsideSuggestedRange;
    return Result::Valid;
}

template<typename T>
std::vector<ParameterIssue> FilterParameter<T>::validateJson(const nlohmann::json& value) const {
    std::vector<ParameterIssue> issues;
    if constexpr (RestrictionTraits<T>::paramType == ParamType::Array) {
        if (!value.is_array()) return {{ParameterValidation::InvalidType, type(), std::nullopt}};
        if (value.size() != defaultValue_.size())
            return {{ParameterValidation::InvalidLength, type(), std::nullopt}};
        for (std::size_t i = 0; i < value.size(); ++i) {
            const auto status = validateScalarJson<typename T::value_type>(value[i], restriction_.element());
            if (status != ParameterValidation::Valid)
                issues.push_back({status, restriction_.element().type(), i});
        }
    } else {
        const auto status = validateScalarJson<T>(value, restriction_);
        if (status != ParameterValidation::Valid) issues.push_back({status, type(), std::nullopt});
    }
    return issues;
}

template<typename T>
bool FilterParameter<T>::validate(const T& value) const {
    return restriction_.validate(value);
}

template<typename T>
bool FilterParameter<T>::inSuggestedRange(const T& value) const {
    return restriction_.inSuggestedRange(value);
}

template<typename T>
nlohmann::json FilterParameter<T>::toJson() const {
    nlohmann::json j;
    j["name"] = name_;
    j["type"] = toString(type());
    j["description"] = description_;
    j["defaultValue"] = defaultValue_;
    j["restriction"] = restriction_.toJson();
    switch (ui_.hint) {
        case UIHint::Auto: j["uiHint"] = "auto"; break;
        case UIHint::Point2D: j["uiHint"] = "point2D"; break;
        case UIHint::Seed: j["uiHint"] = "seed"; break;
        case UIHint::Color:
            j["uiHint"] = "color";
            if (!ui_.pairWith.empty()) j["pairWith"] = ui_.pairWith;
            break;
        case UIHint::GradientSlider:
            j["uiHint"] = "gradientSlider";
            j["gradient"] = ui_.gradient;
            break;
    }
    return j;
}

template<typename T>
std::shared_ptr<FilterParameterBase> FilterParameter<T>::clone() const {
    return std::make_shared<FilterParameter<T>>(*this);
}
