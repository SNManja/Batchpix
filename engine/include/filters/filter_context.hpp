#pragma once

#include "core/image.hpp"
#include "core/length.hpp"
#include <cmath>
#include <cstddef>
#include <vector>
#include <functional>
#include <string>
#include "json.hpp"
using json = nlohmann::json;


template<typename T> class FilterParameter;

struct filterContext {
    filterContext(const json& step) : data(step) {}

    template<typename P>
    auto read(const P& parameter) const {
        return parameter.readFrom(data.contains("params") ? &data.at("params") : nullptr, validated_);
    }

    template<typename P>
    double resolve(const P& parameter, const image<float>& src) const {
        return parameter.restriction().resolve(read(parameter), Length(src.width, src.height));
    }

    const json& data;

private:
    // Only the executor can pair a checked step with its registered function.
    friend class Pipeline;
    struct Validated {};
    filterContext(const json& step, Validated)
        : data(step), validated_(true) {}
    bool validated_ = false;
};
