#include "analysis/analysis.hpp"
#include "pipeline/pipeline.hpp"
#include <catch2/catch_test_macros.hpp>
#include <catch2/catch_approx.hpp>

TEST_CASE("Descriptive statistics use population moments and linear percentiles", "[analysis]") {
    analysis::Histogram bins{};
    bins[10] = bins[20] = 2;
    const auto m = analysis::describe(bins, {0, 40, 100});
    CHECK(m.min == 10);
    CHECK(m.max == 20);
    CHECK(m.range == 10);
    CHECK(m.mode == 10);
    CHECK(m.mean == 15);
    CHECK(m.median == 15);
    CHECK(m.variance == 25);
    CHECK(m.stdDeviation == 5);
    CHECK(m.entropy == 1);
    CHECK(m.skewness == 0);
    CHECK(m.kurtosis == -2);
    CHECK(m.iqr == 10);
    CHECK(m.percentiles.at(0) == 10);
    CHECK(m.percentiles.at(40) == 12);
    CHECK(m.percentiles.at(100) == 20);
    bins[20] = 1;
    const auto skewed = analysis::describe(bins, {});
    CHECK(skewed.median == 10);
    CHECK(skewed.mean == Catch::Approx(40.0 / 3));
    CHECK(*skewed.skewness == Catch::Approx(std::sqrt(0.5)));
    CHECK(*skewed.kurtosis == Catch::Approx(-1.5));
}

TEST_CASE("Constant channels have no defined skewness or kurtosis", "[analysis]") {
    analysis::Histogram bins{};
    CHECK_THROWS_AS(analysis::describe(bins, {}), std::invalid_argument);
    bins[255] = 1;
    const auto m = analysis::describe(bins, {99});
    CHECK(m.mean == 255);
    CHECK(m.percentiles.at(99) == 255);
    CHECK(m.iqr == 0);
    CHECK(m.entropy == 0);
    CHECK_FALSE(m.skewness);
    CHECK_FALSE(m.kurtosis);
    bins.fill(1);
    CHECK(analysis::describe(bins, {}).entropy == 8);
}

TEST_CASE("Metrics can share bins without exporting unwanted plots", "[analysis]") {
    auto doc = json::parse(R"({"pipeline":[],"output_extension":"png","statistics":{
        "histograms":{"blueChannel":true},
        "descriptive":{"channels":["redChannel","blueChannel"]}}})");
    const Pipeline pipeline(doc);
    const auto result = analysis::analyze(image<float>(2, 1, {{1,0,0},{0,0,0}}), *pipeline.statistics());
    CHECK(result.computed.histograms.count() == 1);
    CHECK_FALSE(result.computed.histograms[analysis::redChannel]);
    REQUIRE(result.descriptive[analysis::redChannel]);
    CHECK(result.descriptive[analysis::redChannel]->mean == 127.5);
    CHECK(result.descriptive[analysis::redChannel]->percentiles.at(25) == 63.75);
    CHECK(result.descriptive[analysis::blueChannel]->max == 0);
    CHECK_FALSE(result.descriptive[analysis::greenChannel]);
    auto& metrics = doc["statistics"]["descriptive"];
    for (const auto& bad : json::parse(R"([null,{},{"channels":[]},{"channels":[true]},
        {"channels":["unknown"]},{"channels":["value","value"]},{"channels":["value"],"extra":true}])")) {
        metrics = bad;
        CHECK_THROWS_AS(Pipeline{doc}, std::invalid_argument);
    }
    metrics = {{"channels", {"value"}}};
    for (const auto& bad : json::parse(R"([null,5,[-1],[101],[true],[3.5],[5,5],["1"]])")) {
        metrics["percentiles"] = bad;
        CHECK_THROWS_AS(Pipeline{doc}, std::invalid_argument);
    }
}
