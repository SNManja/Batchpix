#pragma once

#include "core/image.hpp"
#include <cmath>
#include <cstddef>
#include <vector>
#include <functional>
#include <string>
#include "json.hpp"
using json = nlohmann::json;


template<typename T> class FilterParameter;

struct filterContext {
    filterContext(const json& step, const image<float>& original) : data(step), base(original) {}

    template<typename T>
    T read(const FilterParameter<T>& parameter) const {
        return parameter.read(data, validated_);
    }

    const json& data;
    const image<float>& base;

private:
    // Only the executor can pair a checked step with its registered function.
    friend class Pipeline;
    struct Validated {};
    filterContext(const json& step, const image<float>& original, Validated)
        : data(step), base(original), validated_(true) {}
    bool validated_ = false;
};
