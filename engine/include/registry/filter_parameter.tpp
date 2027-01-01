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
    if (ui_.hint == UIHint::Collapsible || ui_.hint == UIHint::Segmented || ui_.hint == UIHint::Toggle ||
        (ui_.hint == UIHint::Palette && !std::is_same_v<T, parameters::Palette>) ||
        (ui_.hint == UIHint::GradientEditor && !std::is_same_v<T, parameters::Gradient>) ||
        (ui_.hint == UIHint::Color && !std::is_same_v<T, std::array<float, 3>>) ||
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
void validateValue(const nlohmann::json& value, const typename RestrictionTraits<T>::type& rule,
                   const std::string& path, std::vector<ParameterIssue>& issues) {
    constexpr auto type = RestrictionTraits<T>::paramType;
    using Status = ParameterValidation;
    if constexpr (type == ParamType::Length) {
        if (value.is_object()) {
            for (const auto& item : value.items())
                if (item.key() != "value" && item.key() != "unit")
                    issues.push_back({Status::UnknownField, type, path + "." + item.key()});
            if (!value.contains("unit") || !value.at("unit").is_string() ||
                !parseLengthUnit(value.at("unit").get_ref<const std::string&>())) {
                issues.push_back({Status::RestrictionViolation, type, path + ".unit"});
                return;
            }
            if (!value.contains("value") || !value.at("value").is_number()) {
                issues.push_back({Status::InvalidType, ParamType::Float, path + ".value"});
                return;
            }
        } else if (!value.is_number() || (rule.requiresIntegerToken() && !value.is_number_integer())) {
            issues.push_back({Status::InvalidType, type, path});
            return;
        }
        if (!rule.validate(value.get<LengthValue>()))
            issues.push_back({Status::RestrictionViolation, type, path + (value.is_object() ? ".value" : "")});
    } else if constexpr (type == ParamType::Array) {
        if (!value.is_array()) {
            issues.push_back({Status::InvalidType, type, path});
            return;
        }
        if (!rule.acceptsLength(value.size())) {
            issues.push_back({Status::InvalidLength, type, path});
            return;
        }
        for (std::size_t i = 0; i < value.size(); ++i) {
            const auto item = path + "[" + std::to_string(i) + "]";
            validateValue<typename T::value_type>(value[i], rule.element(), item, issues);
            if constexpr (std::is_same_v<T, std::vector<float>>) {
                if (rule.increasing() && i && value[i].is_number() && value[i-1].is_number() &&
                    value[i].get<float>() <= value[i-1].get<float>())
                    issues.push_back({Status::InvalidOrder, ParamType::Float, item});
            }
            if constexpr (std::is_same_v<T, parameters::Gradient>) {
                if (i && value[i].contains("position") && value[i-1].contains("position") &&
                    value[i]["position"].is_number() && value[i-1]["position"].is_number() &&
                    value[i]["position"].get<float>() <= value[i-1]["position"].get<float>())
                    issues.push_back({Status::InvalidOrder, ParamType::Float, item + ".position"});
            }
        }
    } else if constexpr (std::is_same_v<T, parameters::GradientStop>) {
        if (!value.is_object()) {
            issues.push_back({Status::InvalidType, type, path});
            return;
        }
        const nlohmann::json missing = nullptr;
        validateValue<float>(value.contains("position") ? value.at("position") : missing,
                             rule.position, path + ".position", issues);
        validateValue<parameters::RGB>(value.contains("color") ? value.at("color") : missing,
                                       rule.color, path + ".color", issues);
        for (auto it = value.begin(); it != value.end(); ++it)
            if (it.key() != "color" && it.key() != "position")
                issues.push_back({Status::UnknownField, type, path + "." + it.key()});
    } else {
        const auto status = validateScalarJson<T>(value, rule);
        if (status != Status::Valid) issues.push_back({status, type, path});
    }
}

template<typename T>
std::vector<ParameterIssue> FilterParameter<T>::validateJson(const nlohmann::json& value) const {
    std::vector<ParameterIssue> issues;
    validateValue<T>(value, restriction_, "", issues);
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
        case UIHint::Collapsible:
        case UIHint::Segmented:
        case UIHint::Toggle: throw std::logic_error("Composite hint on scalar parameter");
        case UIHint::Palette: j["uiHint"] = "palette"; break;
        case UIHint::GradientEditor: j["uiHint"] = "gradientEditor"; break;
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
