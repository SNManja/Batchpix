#pragma once

#include "core/length.hpp"
#include "registry/filter_restrictions.hpp"
#include <array>
#include <string_view>

inline constexpr std::array lengthUnits{
    "px", "percentMin", "percentMax", "percentWidth", "percentHeight", "percentDiagonal"
};

inline std::optional<LengthUnit> parseLengthUnit(std::string_view name) {
    for (std::size_t i = 0; i < lengthUnits.size(); ++i)
        if (name == lengthUnits[i]) return static_cast<LengthUnit>(i);
    return std::nullopt;
}

inline void to_json(nlohmann::json& json, const LengthValue& length) {
    if (length.unit == LengthUnit::Pixels) json = length.value;
    else json = {{"value", length.value}, {"unit", lengthUnits.at(static_cast<std::size_t>(length.unit))}};
}

inline void from_json(const nlohmann::json& json, LengthValue& length) {
    if (json.is_number()) {
        length = {json.get<double>()};
        return;
    }
    const auto unit = parseLengthUnit(json.at("unit").get_ref<const std::string&>());
    if (!unit) throw std::invalid_argument("Unknown length unit");
    length = {json.at("value").get<double>(), *unit};
}

class LengthRestriction final : public IRestriction<LengthValue> {
public:
    LengthRestriction(int minimum, int maximum) : minimum_(minimum), maximum_(maximum) {
        if (minimum > maximum) throw std::invalid_argument("Invalid pixel range");
    }

    ParamType type() const override { return ParamType::Length; }
    RestrictionMode mode() const override { return RestrictionMode::Strict; }
    bool validate(const LengthValue& length) const override {
        if (!std::isfinite(length.value)) return false;
        if (length.unit != LengthUnit::Pixels) return length.value > 0;
        return length.value >= minimum_ && length.value <= maximum_ && std::trunc(length.value) == length.value;
    }
    bool inSuggestedRange(const LengthValue& length) const override { return validate(length); }

    // A valid percentage may be below one pixel or above a filter's limit for a given image.
    int resolve(LengthValue value, const Length& converter) const {
        const double rounded = std::round(converter.toPixels(value));
        return static_cast<int>(std::clamp(rounded, double(minimum_), double(maximum_)));
    }

    nlohmann::json toJson() const override {
        return {{"mode", toString(mode())}, {"min", minimum_}, {"max", maximum_}, {"units", lengthUnits}};
    }
private:
    int minimum_, maximum_;
};
