#pragma once

#include <string>
#include <array>
#include <algorithm>
#include <stdexcept>
#include <utility>

#include "filter_restrictions.hpp"
#include "length_restriction.hpp"
/*
The restriction system is designed to be extensible.

Adding a new parameter type requires:
1. Defining a restriction type in param_restrictions that matches the IRestriction interface
2. Adding a RestrictionTraits specialization so FilterParameter can resolve the matching restriction type
*/

template<typename T>
struct RestrictionTraits;

template<>
struct RestrictionTraits<std::string> {
    using type = StringRestriction;
    static constexpr ParamType paramType = ParamType::String;
};

template<>
struct RestrictionTraits<LengthValue> {
    using type = LengthRestriction;
    static constexpr ParamType paramType = ParamType::Length;
};

template<>
struct RestrictionTraits<int> {
    using type = IntRestriction;
    static constexpr ParamType paramType = ParamType::Int;
};

template<>
struct RestrictionTraits<float> {
    using type = FloatRestriction;
    static constexpr ParamType paramType = ParamType::Float;
};

template<>
struct RestrictionTraits<bool> {
    using type = BoolRestriction;
    static constexpr ParamType paramType = ParamType::Bool;
};


template<typename T, std::size_t N>
class ArrayRestriction : public IRestriction<std::array<T, N>> {
public:
    using Array = std::array<T, N>;
    bool acceptsLength(std::size_t size) const { return size == N; }
    using ElementRule = typename RestrictionTraits<T>::type;

    explicit ArrayRestriction(ElementRule rule, std::vector<std::string> labels = {})
        : element_(std::move(rule)), labels_(std::move(labels)) {
        if (!labels_.empty() && labels_.size() != N)
            throw std::invalid_argument("Array labels must match its length");
    }

    ParamType type() const override { return ParamType::Array; }
    RestrictionMode mode() const override { return element_.mode(); }
    const ElementRule& element() const { return element_; }

    bool validate(const Array& values) const override {
        return std::all_of(values.begin(), values.end(), [&](const T& v) { return element_.validate(v); });
    }

    bool inSuggestedRange(const Array& values) const override {
        return std::all_of(values.begin(), values.end(), [&](const T& v) { return element_.inSuggestedRange(v); });
    }

    nlohmann::json toJson() const override {
        nlohmann::json rule = {{"type", "array"}, {"mode", toString(mode())}, {"length", N},
                               {"elementType", toString(element_.type())}, {"elementRestriction", element_.toJson()}};
        if (!labels_.empty()) rule["labels"] = labels_;
        return rule;
    }

private:
    ElementRule element_;
    std::vector<std::string> labels_;
};

template<typename T, std::size_t N>
struct RestrictionTraits<std::array<T, N>> {
    using type = ArrayRestriction<T, N>;
    static constexpr ParamType paramType = ParamType::Array;
};

namespace parameters {
using RGB = std::array<float, 3>;
struct GradientStop {
    float position;
    RGB color;
    NLOHMANN_DEFINE_TYPE_INTRUSIVE(GradientStop, position, color)
};
using Gradient = std::vector<GradientStop>;
using Palette = std::vector<RGB>;
}

class GradientStopRestriction : public IRestriction<parameters::GradientStop> {
public:
    FloatRestriction position{RestrictionMode::Strict, 0, 1};
    ArrayRestriction<float, 3> color{FloatRestriction(RestrictionMode::Strict, 0, 1), {"R","G","B"}};
    ParamType type() const override { return ParamType::Object; }
    RestrictionMode mode() const override { return RestrictionMode::Strict; }
    bool validate(const ValueType& stop) const override {
        return position.validate(stop.position) && color.validate(stop.color);
    }
    bool inSuggestedRange(const ValueType& stop) const override { return validate(stop); }
    nlohmann::json toJson() const override {
        return {{"type","object"}, {"mode","strict"},
                {"fields", {{"position",position.toJson()}, {"color",color.toJson()}}}};
    }
};

template<> struct RestrictionTraits<parameters::GradientStop> {
    using type = GradientStopRestriction;
    static constexpr ParamType paramType = ParamType::Object;
};

template<typename T>
class VectorRestriction : public IRestriction<std::vector<T>> {
public:
    using ElementRule = typename RestrictionTraits<T>::type;
    explicit VectorRestriction(ElementRule element, std::size_t min = 0,
                               std::optional<std::size_t> max = std::nullopt, bool increasing = false)
        : element_(std::move(element)), min_(min), max_(max), increasing_(increasing) {
        if (max && *max < min) throw std::invalid_argument("Invalid vector length range");
    }
    bool increasing() const { return increasing_; }
    bool acceptsLength(std::size_t n) const { return n >= min_ && (!max_ || n <= *max_); }
    ParamType type() const override { return ParamType::Array; }
    RestrictionMode mode() const override { return element_.mode(); }
    const ElementRule& element() const { return element_; }
    bool validate(const std::vector<T>& values) const override {
        if (!acceptsLength(values.size())) return false;
        for (std::size_t i = 0; i < values.size(); ++i) {
            if (!element_.validate(values[i])) return false;
            if constexpr (std::is_same_v<T, float>)
                if (increasing_ && i && values[i-1] >= values[i]) return false;
            if constexpr (std::is_same_v<T, parameters::GradientStop>)
                if (i && values[i-1].position >= values[i].position) return false;
        }
        return true;
    }
    bool inSuggestedRange(const std::vector<T>& values) const override {
        return std::all_of(values.begin(), values.end(), [&](const T& v) { return element_.inSuggestedRange(v); });
    }
    nlohmann::json toJson() const override {
        nlohmann::json rule = {{"type","array"}, {"mode",toString(mode())}, {"minLength",min_},
            {"elementType",toString(element_.type())}, {"elementRestriction",element_.toJson()}};
        if (max_) rule["maxLength"] = *max_;
        if (increasing_) rule["strictlyIncreasing"] = true;
        if constexpr (std::is_same_v<T, parameters::GradientStop>) rule["strictlyIncreasing"] = "position";
        return rule;
    }
private:
    ElementRule element_;
    std::size_t min_;
    std::optional<std::size_t> max_;
    bool increasing_;
};

template<typename T>
struct RestrictionTraits<std::vector<T>> {
    using type = VectorRestriction<T>;
    static constexpr ParamType paramType = ParamType::Array;
};
