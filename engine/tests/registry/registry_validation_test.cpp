#include "pipeline/pipeline.hpp"
#include "registry/filter_registry.hpp"
#include "filters/blending.hpp"
#include "filters/blur.hpp"
#include <catch2/catch_test_macros.hpp>
#include "validation/pipeline_validator.hpp"

TEST_CASE("Floating point bounds are checked before float rounding", "[registry]") {
    const PipelineValidator validator(getFilterRegistry());
    auto check = [&](const char* filter, const char* key, double value) {
        return validator.validatePipeline(json::array({{
            {"filter", filter}, {"params", {{key, value}}}
        }}));
    };
    for (double value : {0.0, 1.0, 0.99999999}) {
        REQUIRE(check("FSDithering", "amount", value).issues.empty());
    }
    for (double value : {1.00000001, -1e-50}) {
        REQUIRE_FALSE(check("FSDithering", "amount", value).isValid());
        const auto flex = check("threshold", "threshold", value);
        REQUIRE(flex.isValid());
        REQUIRE(flex.issues.size() == 1);
    }
}

TEST_CASE("Convolutions require positive stride", "[registry]") {
    const PipelineValidator validator(getFilterRegistry());
    image<float> src(8, 8), dst;
    for (const auto& stride : json::array({-1, 0, 1.5, 4294967297ULL, 1, 2})) {
        const bool valid = stride == 1 || stride == 2;
        json step = {{"filter", "blur"}, {"params", {{"stride", stride}}}};
        REQUIRE(validator.validatePipeline(json::array({step})).isValid() == valid);
        const filterContext ctx{step, src};
        if (!valid) {
            REQUIRE_THROWS_AS(boxblurFilter(src, dst, ctx), std::invalid_argument);
        } else {
            REQUIRE_NOTHROW(boxblurFilter(src, dst, ctx));
        }
    }
}

TEST_CASE("Omitting Bayer levels or threshold center matches registry defaults", "[registry]") {
    image<float> src(16, 16);
    for (size_t i = 0; i < src.data.size(); ++i) {
        float v = i / 255.0f;
        src.data[i] = {v, v, v};
    }
    auto check = [&](std::string name, std::string key, json params, json alternate) {
        auto filter = getFilterRegistry().getFilterFunction(name);
        json step = {{"filter", name}, {"params", params}};
        image<float> omitted, explicitDefault, different;
        filter(src, omitted, {step, src});
        step["params"][key] = getFilterRegistry().toJson().at(name).at("params").at(key).at("defaultValue");
        filter(src, explicitDefault, {step, src});
        REQUIRE(omitted == explicitDefault);
        step["params"][key] = alternate;
        filter(src, different, {step, src});
        REQUIRE_FALSE(omitted == different);
    };
    check("bayerDithering", "levels", json::object(), 4);
    check("threshold", "center", {{"mode", "magnitude"}}, 0.5);
}

TEST_CASE("Alpha is a fixed RGB array in metadata, validation and execution", "[registry]") {
    const auto& registry = getFilterRegistry();
    const PipelineValidator validator(registry);
    const auto alpha = registry.toJson().at("alphaBlending").at("params").at("alpha");
    REQUIRE(alpha.at("type") == "array");
    REQUIRE(alpha.at("defaultValue") == json::array({1, 1, 1}));
    REQUIRE(alpha.at("restriction").at("length") == 3);
    REQUIRE(alpha.at("restriction").at("elementRestriction").at("max") == 1);

    image<float> src(1, 1), base(1, 1), dst;
    src.data[0] = {1, 1, 1};
    json step = {{"filter", "alphaBlending"}};
    const filterContext ctx{step, base};
    alphaBlending(src, dst, ctx);
    REQUIRE(dst == src);
    auto& value = step["params"]["alpha"];
    value = {0, 0.5, 1};
    REQUIRE(validator.validatePipeline(json::array({step})).issues.empty());
    alphaBlending(src, dst, ctx);
    REQUIRE(dst.data[0] == pixel<float>(0, 0.5f, 1));
    for (const auto& bad : json::array({"[1,1,1]", nullptr, {1, 1}, {1, 1, 1, 1}, {1.00000001, 0, false}})) {
        value = bad;
        const auto result = validator.validatePipeline(json::array({step}));
        REQUIRE_FALSE(result.isValid());
        REQUIRE_THROWS_AS(alphaBlending(src, dst, ctx), std::invalid_argument);
        if (bad.is_array() && bad.size() == 3) {
            REQUIRE(result.issues.size() == 2);
            REQUIRE(result.issues[0].parameter == "alpha[0]");
            REQUIRE(result.issues[1].parameter == "alpha[2]");
        }
    }
}

TEST_CASE("Fixed arrays reuse scalar type and range checks", "[registry]") {
    FilterParameter<std::array<int, 2>> pair("pair", {1, 2}, "Two integers",
        ArrayRestriction<int, 2>(IntRestriction(RestrictionMode::Flex, 0, 3)));
    REQUIRE(pair.validateJson({0, 3}).empty());
    const auto issues = pair.validateJson({4, 2.5});
    REQUIRE(issues.size() == 2);
    REQUIRE(issues[0].status == ParameterValidation::OutsideSuggestedRange);
    REQUIRE(issues[1].status == ParameterValidation::InvalidType);
}

TEST_CASE("Each registered filter produces the same pixels with omitted and published defaults", "[registry]") {
    const auto& registry = getFilterRegistry();
    const auto metadata = registry.toJson();
    image<float> src(16, 16), base(16, 16);
    for (size_t i = 0; i < src.data.size(); ++i) {
        const float v = i / 255.0f;
        src.data[i] = {v, 1 - v, v * v};
    }
    for (const auto& [name, descriptor] : metadata.items()) {
        CAPTURE(name);
        auto filter = registry.getFilterFunction(name);
        json step = {{"filter", name}};
        image<float> omitted, explicitDefaults;
        filter(src, omitted, {step, base});
        for (const auto& [key, param] : descriptor.at("params").items())
            step["params"][key] = param.at("defaultValue");
        REQUIRE(PipelineValidator(registry).validatePipeline(json::array({step})).issues.empty());
        filter(src, explicitDefaults, {step, base});
        REQUIRE(omitted == explicitDefaults);
    }
}

TEST_CASE("Direct calls enforce the registry rules without a prepared batch", "[registry]") {
    const auto& registry = getFilterRegistry();
    image<float> src(8, 8), dst;
    auto reject = [&](const std::string& name, const std::string& key, json value) {
        CAPTURE(name, key, value);
        const json step = {{"filter", name}, {"params", {{key, value}}}};
        REQUIRE_FALSE(PipelineValidator(registry).validatePipeline(json::array({step})).isValid());
        const auto filter = registry.getFilterFunction(name);
        REQUIRE_THROWS_AS(filter(src, dst, {step, src}), std::invalid_argument);
    };
    reject("blur", "size", 4);
    reject("blur", "border", "other");
    reject("sobel", "stride", 0);
    reject("threshold", "mode", "other");
    reject("FSDithering", "depth", 1);
    reject("bayerDithering", "depth", 1);
    reject("bayerDithering", "levels", 9);
    reject("bayerDithering", "levels", 1.5);
    reject("alphaBlending", "alpha", {0, 1, 1, 1});
}

TEST_CASE("Valid parameters can still produce incompatible image dimensions", "[registry]") {
    const json step = {{"filter", "alphaBlending"}};
    REQUIRE(PipelineValidator(getFilterRegistry()).validatePipeline(json::array({step})).isValid());
    image<float> src(4, 4), original(8, 8), dst;
    REQUIRE_THROWS_AS(alphaBlending(src, dst, {step, original}), std::invalid_argument);
}

TEST_CASE("Original-size filters reject earlier downsampling before processing", "[registry]") {
    const PipelineValidator validator(getFilterRegistry(), PipelineValidator::UnknownParameter::Warn);
    const json blend = {{"filter", "alphaBlending"}};
    const json invert = {{"filter", "invert"}};
    for (const auto* filter : {"blur", "motionblur", "sharpen", "emboss", "lofg", "sobel"}) {
        CAPTURE(filter);
        json step = {{"filter", filter}, {"params", {{"stride", 2}}}};
        const auto steps = json::array({invert, step, invert, blend});
        const auto result = validator.validatePipeline(steps);
        REQUIRE_FALSE(result.isValid());
        REQUIRE(result.issues.size() == 1);
        REQUIRE(result.issues.front().step == 4);
        REQUIRE(result.issues.front().message.find("step 2") != std::string::npos);
        REQUIRE_THROWS_AS(Pipeline(json{{"pipeline", steps}}), std::invalid_argument);
        REQUIRE(validator.validatePipeline(json::array({blend, step})).isValid());
        step["params"]["stride"] = 1;
        REQUIRE(validator.validatePipeline(json::array({step, blend})).isValid());
        step.erase("params");
        REQUIRE(validator.validatePipeline(json::array({step, blend})).isValid());
    }
    const json ignored = {{"filter", "invert"}, {"params", {{"stride", 2}}}};
    REQUIRE(validator.validatePipeline(json::array({ignored, blend})).isValid());
}
