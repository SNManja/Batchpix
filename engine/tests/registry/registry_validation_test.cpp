#include "pipeline/pipeline.hpp"
#include "registry/filter_registry.hpp"
#include "registry/parameters.hpp"
#include "filters/blur.hpp"
#include <catch2/catch_test_macros.hpp>
#include "validation/pipeline_validator.hpp"

TEST_CASE("Floating point bounds are checked before float rounding", "[registry]") {
    const PipelineValidator validator(getFilterRegistry());
    auto check = [&](const char* filter, const char* key, json value) {
        return validator.validatePipeline(json::array({{
            {"filter", filter}, {"params", {{key, value}}}
        }}));
    };
    for (double value : {0.0, 1.0, 0.99999999}) {
        REQUIRE(check("posterize", "dithering", {{"type","floydSteinberg"},{"params",{{"amount",value}}}}).issues.empty());
    }
    for (double value : {1.00000001, -1e-50}) {
        REQUIRE_FALSE(check("posterize", "dithering", {{"type","floydSteinberg"},{"params",{{"amount",value}}}}).isValid());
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
        const filterContext ctx{step};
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
    {
        auto filter = getFilterRegistry().getFilterFunction("posterize");
        json step = {{"filter","posterize"},{"params",{{"dithering",{{"type","bayer"}}}}}};
        image<float> omitted, explicitDefault, different;
        filter(src, omitted, {step});
        auto& levels = step["params"]["dithering"]["params"]["levels"];
        levels = parameters::bayerLevels.defaultValue();
        filter(src, explicitDefault, {step});
        REQUIRE(omitted == explicitDefault);
        levels = 4;
        filter(src, different, {step});
        REQUIRE_FALSE(omitted == different);
    }
    const auto threshold = getFilterRegistry().getFilterFunction("threshold");
    json step = {{"filter","threshold"}, {"params",{{"mode",{{"type","magnitude"}}}}}};
    image<float> omitted, withDefault, different;
    threshold(src, omitted, {step});
    auto& center = step["params"]["mode"]["params"]["center"];
    center = parameters::center.defaultValue();
    threshold(src, withDefault, {step});
    CHECK(omitted == withDefault);
    center = .5;
    threshold(src, different, {step});
    CHECK_FALSE(omitted == different);
}

TEST_CASE("Duotone shadows use a fixed RGB array in metadata, validation and execution", "[registry]") {
    const auto& registry = getFilterRegistry();
    const PipelineValidator validator(registry);
    const auto shadows = registry.toJson().at("duotone").at("params").at("shadows");
    REQUIRE(shadows.at("type") == "array");
    REQUIRE(shadows.at("defaultValue").size() == 3);
    REQUIRE(shadows.at("restriction").at("length") == 3);
    REQUIRE(shadows.at("restriction").at("elementRestriction").at("max") == 1);

    image<float> src(1, 1), dst;
    src.data[0] = {0, 0, 0};
    json step = {{"filter", "duotone"}};
    const filterContext ctx{step};
    const auto duotone = registry.getFilterFunction("duotone");
    auto& value = step["params"]["shadows"];
    value = {0, 0.5, 1};
    REQUIRE(validator.validatePipeline(json::array({step})).issues.empty());
    duotone(src, dst, ctx);
    REQUIRE(dst.data[0] == pixel<float>(0, 0.5f, 1));
    for (const auto& bad : json::array({"[1,1,1]", nullptr, {1, 1}, {1, 1, 1, 1}, {1.00000001, 0, false}})) {
        value = bad;
        const auto result = validator.validatePipeline(json::array({step}));
        REQUIRE_FALSE(result.isValid());
        REQUIRE_THROWS_AS(duotone(src, dst, ctx), std::invalid_argument);
        if (bad.is_array() && bad.size() == 3) {
            REQUIRE(result.issues.size() == 2);
            REQUIRE(result.issues[0].parameter == "shadows[0]");
            REQUIRE(result.issues[1].parameter == "shadows[2]");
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
    image<float> src(16, 16);
    for (size_t i = 0; i < src.data.size(); ++i) {
        const float v = i / 255.0f;
        src.data[i] = {v, 1 - v, v * v};
    }
    for (const auto& [name, descriptor] : metadata.items()) {
        CAPTURE(name);
        auto filter = registry.getFilterFunction(name);
        json step = {{"filter", name}};
        image<float> omitted, explicitDefaults;
        filter(src, omitted, {step});
        for (const auto& [key, param] : descriptor.at("params").items())
            step["params"][key] = param.at("defaultValue");
        REQUIRE(PipelineValidator(registry).validatePipeline(json::array({step})).issues.empty());
        filter(src, explicitDefaults, {step});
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
        REQUIRE_THROWS_AS(filter(src, dst, {step}), std::invalid_argument);
    };
    reject("blur", "size", 4);
    reject("blur", "border", "other");
    reject("sobel", "stride", 0);
    reject("threshold", "mode", "other");
    reject("posterize", "quantization", {{"type","uniform"},{"params",{{"depth",1}}}});
    for (const auto& levels : json::array({9, 1.5}))
        reject("posterize", "dithering", {{"type","bayer"},{"params",{{"levels",levels}}}});
}

TEST_CASE("Dynamic arrays enforce length and validate nested paths", "[registry]") {
    FilterParameter<std::vector<int>> v("v", {1,2}, "Values",
        VectorRestriction<int>(IntRestriction(RestrictionMode::Strict,0,5), 1, 3));
    CHECK(v.validateJson({1}).empty());
    CHECK(v.validateJson({1,2,3}).empty());
    CHECK_FALSE(v.validateJson(json::array()).empty());
    CHECK_FALSE(v.validateJson({1,2,3,4}).empty());
    CHECK(v.toJson()["restriction"]["minLength"] == 1);
    CHECK(v.toJson()["restriction"]["maxLength"] == 3);
    CHECK_FALSE(v.toJson()["restriction"].contains("length"));
    const PipelineValidator validator(getFilterRegistry());
    auto bad = [&](const char* filter, const json& params, const char* path) {
        const auto result = validator.validatePipeline(json::array({{{"filter",filter},{"params",params}}}));
        REQUIRE_FALSE(result.isValid());
        REQUIRE(result.issues.at(0).parameter == path);
    };
    bad("paletteMapping", {{"palette", json::array()}}, "palette");
    bad("paletteMapping", {{"palette", {{0,1,0},{1,1.00000001,0}}}}, "palette[1][1]");
    bad("paletteMapping", {{"palette", json::array({{1,0}})}}, "palette[0]");
    json a = {{"position",.4},{"color",{1,0,0}}};
    for (const auto position : {.4, .1, .4000000001, 1.00000001}) {
        json b = a;
        b["position"] = position;
        bad("gradientMap", {{"gradient",json::array({a,b})}}, "gradient[1].position");
    }
    json b = {{"position",1},{"color",{1,0,false}}};
    bad("gradientMap", {{"gradient",json::array({a,b})}}, "gradient[1].color[2]");
    b.erase("color");
    bad("gradientMap", {{"gradient",json::array({a,b})}}, "gradient[1].color");
    a["extra"] = 0;
    bad("gradientMap", {{"gradient",json::array({a,b})}}, "gradient[0].extra");
    const auto catalog = getFilterRegistry().toJson();
    CHECK(catalog["gradientMap"]["params"]["gradient"]["uiHint"] == "gradientEditor");
    CHECK(catalog["paletteMapping"]["params"]["palette"]["uiHint"] == "palette");
}

TEST_CASE("Selectors validate the active branch and reject malformed definitions", "[registry]") {
    const auto& registry = getFilterRegistry();
    const auto invalid = [&](json mode, std::string path) {
        const json step = {{"filter","threshold"},{"params",{{"mode",mode}}}};
        auto result = PipelineValidator(registry).validatePipeline(json::array({step}));
        REQUIRE_FALSE(result.isValid());
        CHECK(result.issues.front().parameter == path);
        image<float> src(1,1), dst;
        CHECK_THROWS_AS(registry.getFilterFunction("threshold")(src,dst,{step}), std::invalid_argument);
    };
    invalid(json::object(), "mode.type");
    invalid({{"type","unknown"}}, "mode.type");
    invalid({{"type","absolute"},{"params",{{"center",.3}}}}, "mode.params.center");
    invalid({{"type","magnitude"},{"params",{{"center","invalid"}}}}, "mode.params.center");
    invalid({{"type","absolute"},{"params",false}}, "mode.params");
    invalid({{"type","absolute"},{"extra",1}}, "mode.extra");

    const SelectorOption a{"a","A",{}}, b{"b","B",{}};
    CHECK_THROWS_AS(SelectorParameter("s","S","a",{a,a}), std::invalid_argument);
    CHECK_THROWS_AS(SelectorParameter("s","S","unknown",{a,b}), std::invalid_argument);
    CHECK_THROWS_AS(SelectorParameter("s","S","a",{a},UIHint::Toggle), std::invalid_argument);
    CHECK_THROWS_AS(ParameterGroup({parameters::center.clone(),parameters::center.clone()}), std::invalid_argument);
}

TEST_CASE("Nested groups and selectors share defaults and preserve validation paths", "[registry]") {
    SelectorParameter outer("choice","Choice","enabled", {
        {"disabled","Off",{}},
        {"enabled","On",{parameters::outputRange.clone(), parameters::mode.clone()}}
    }, UIHint::Toggle);
    const auto metadata = outer.clone()->toJson();
    CHECK(metadata["uiHint"] == "toggle");
    CHECK(metadata["defaultValue"]["params"]["mode"]["type"] == "absolute");
    CHECK(outer.validateJson(metadata["defaultValue"]).empty());
    json step = {{"params",{{"choice",{
        {"type","enabled"}, {"params",{{"outputRange",{{"minVal",.2}}}}}
    }}}}};
    const auto selection = filterContext(step).read(outer);
    const auto range = selection.params.read(parameters::outputRange);
    CHECK(range.read(parameters::minVal) == .2f);
    CHECK(range.read(parameters::maxVal) == 1.f);
    step["params"]["choice"]["params"]["outputRange"]["minVal"] = "bad";
    const auto errors = outer.validateJson(step["params"]["choice"]);
    REQUIRE(errors.size() == 1);
    CHECK(errors[0].path == ".params.outputRange.minVal");
}

TEST_CASE("Visual sections keep convolution recipes flat and Threshold uses its output group", "[registry]") {
    const auto registry = getFilterRegistry().toJson();
    for (const auto name : {"blur","gaussianBlur","motionblur","sobel","lofg","emboss","sharpen"}) {
        const auto& meta = registry.at(name);
        CHECK(meta["params"].contains("stride"));
        CHECK_FALSE(meta["params"].contains("convolution"));
        CHECK(meta["sections"][0]["fields"].size() == 5);
    }
    image<float> src(2,1,{{0,0,0},{1,1,1}});
    Pipeline(json::parse(R"({"pipeline":[{"filter":"threshold","params":{
        "outputRange":{"minVal":0.2,"maxVal":0.8}
    }}]})")).apply(src);
    CHECK(src.data[0].r == .2f);
    CHECK(src.data[1].r == .8f);
}

TEST_CASE("Disabled filters remain validated and are skipped without shifting steps", "[registry][enabled]") {
    json steps = json::array({
        {{"filter", "invert"}, {"enabled", false}},
        {{"filter", "mirror"}, {"params", {{"direction", "vertical"}}}}
    });
    const auto apply = [&] {
        image<float> src(1, 2);
        src.data[0] = {0.25f, 0.f, 0.f};
        src.data[1] = {0.5f, 0.f, 0.f};
        Pipeline(json{{"pipeline", steps}}).apply(src);
        return src.data[0].r;
    };
    REQUIRE(apply() == 0.5f);
    steps[1]["enabled"] = false;
    REQUIRE(apply() == 0.25f);
    steps[1]["enabled"] = true;
    REQUIRE(apply() == 0.5f);
    steps[1]["enabled"] = "false";
    REQUIRE_THROWS_AS(apply(), std::invalid_argument);
    steps[1]["enabled"] = false;
    steps[1]["params"]["direction"] = "diagonal";
    REQUIRE_THROWS_AS(apply(), std::invalid_argument);
}
