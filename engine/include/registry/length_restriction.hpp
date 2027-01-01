#pragma once

#include "core/length.hpp"
#include "registry/filter_restrictions.hpp"
#include <array>
#include <limits>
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
    if (length.unit == LengthUnit::Pixels) {
        if (std::trunc(length.value) == length.value && length.value >= std::numeric_limits<int>::min() &&
            length.value <= std::numeric_limits<int>::max()) json = static_cast<int>(length.value);
        else json = length.value;
    }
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
    enum class Resolution { Whole, Odd, Continuous, Stride };

    LengthRestriction(double minimum, double maximum, Resolution resolution = Resolution::Whole)
        : minimum_(minimum), maximum_(maximum), resolution_(resolution) {
        if (minimum > maximum) throw std::invalid_argument("Invalid pixel range");
    }

    ParamType type() const override { return ParamType::Length; }
    RestrictionMode mode() const override { return RestrictionMode::Strict; }
    bool continuous() const { return resolution_ == Resolution::Continuous; }
    // Preserve the original integer JSON contract for kernels and sampling stride.
    bool requiresIntegerToken() const { return resolution_ == Resolution::Odd || resolution_ == Resolution::Stride; }

    bool validate(const LengthValue& length) const override {
        const double n = length.value;
        if (!std::isfinite(n)) return false;
        if (length.unit != LengthUnit::Pixels) return minimum_ < 0 || n > 0;
        if (n < minimum_ || n > maximum_) return false;
        if (continuous()) return true;
        return std::trunc(n) == n && (resolution_ != Resolution::Odd || std::fmod(n, 2) != 0);
    }
    bool inSuggestedRange(const LengthValue& length) const override { return validate(length); }

    // Only relative values need snapping. Even pixel counts tie between two odd sizes.
    double resolve(LengthValue value, const Length& converter) const {
        const double px = std::clamp(converter.toPixels(value), minimum_, maximum_);
        if (continuous()) return px;
        if (resolution_ == Resolution::Odd) return 2 * std::floor(px / 2) + 1;
        return std::round(px);
    }

    nlohmann::json toJson() const override {
        nlohmann::json result = {{"mode", toString(mode())}, {"min", minimum_}, {"max", maximum_}, {"units", lengthUnits}};
        if (continuous()) result["continuous"] = true;
        if (resolution_ == Resolution::Stride) result["stride"] = true;
        if (resolution_ == Resolution::Odd) result["oddOnly"] = true;
        return result;
    }
private:
    double minimum_, maximum_;
    Resolution resolution_;
};
