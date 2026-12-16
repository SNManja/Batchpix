#include "cli_helpers.h"
#include <filesystem>
#include <fstream>
#include <chrono>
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

TEST_CASE("Batch validation precedes output cleanup and reports warnings once", "[registry][batch]") {
    namespace fs = std::filesystem;
    const auto root = fs::temp_directory_path() /
        ("batchpix-validation-" + std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()));
    REQUIRE(fs::create_directory(root));
    struct Cleanup {
        fs::path dir;
        ~Cleanup() { std::error_code ec; fs::remove_all(dir, ec); }
    } cleanup{root};

    const auto input = root / "pics";
    const auto output = root / "output";
    const auto previous = output / "stats" / "previous.json";
    const auto config = root / "pipeline.json";
    fs::create_directories(previous.parent_path());
    std::ofstream(previous) << "{}";
    int calls = 0;
    std::string warnings;
    auto run = [&] {
        batchPipelineViaJson(input.string(), output.string(), config.string(), [&](const std::string& msg) {
            ++calls;
            warnings = msg;
        });
    };

    // The input directory deliberately does not exist yet.
    std::ofstream(config) << R"({"pipeline":[
        {"filter":"blur","params":{"size":4}},
        {"filter":"alphaBlending","params":{"alpha":[3,0.18,1]}}
    ]})";
    try {
        run();
        FAIL("Expected invalid parameters to stop the batch");
    } catch (const std::invalid_argument& error) {
        const std::string message = error.what();
        REQUIRE(message.find("step 1 (blur) size") != std::string::npos);
        REQUIRE(message.find("step 2 (alphaBlending) alpha[0]") != std::string::npos);
    }
    REQUIRE(calls == 0);
    REQUIRE(fs::exists(previous));

    fs::create_directory(input);
    for (const auto* name : {"one.ppm", "two.ppm"})
        std::ofstream(input / name, std::ios::binary) << "P6\n1 1\n255\nabc";
    const auto doc = json::parse(R"({"pipeline":[
        {"filter":"threshold","params":{"threshold":1.5,"typo":1}}
    ]})");
    REQUIRE_FALSE(PipelineValidator(getFilterRegistry()).validatePipeline(doc.at("pipeline")).isValid());
    std::ofstream(config) << doc;
    REQUIRE_NOTHROW(run());
    REQUIRE(calls == 1);
    REQUIRE(warnings.find("typo") != std::string::npos);
    REQUIRE(warnings.find("outside the suggested range") != std::string::npos);
    REQUIRE_FALSE(fs::exists(previous));
    REQUIRE(fs::exists(output / "one.ppm"));
    REQUIRE(fs::exists(output / "two.ppm"));

    std::ofstream(config) << R"({"pipeline":[],"output_extension":"png"})";
    REQUIRE_NOTHROW(run());
    REQUIRE(calls == 2);
    REQUIRE(warnings.empty());
    REQUIRE(fs::exists(output / "one.png"));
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
