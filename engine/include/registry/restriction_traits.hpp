#pragma once

#include <string>
#include <array>
#include <algorithm>
#include <stdexcept>
#include <utility>

#include "filter_restrictions.hpp"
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
