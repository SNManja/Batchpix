#include "analysis/analysis.hpp"
#include "pipeline/pipeline.hpp"
#include <catch2/catch_test_macros.hpp>
#include <numeric>

TEST_CASE("Analysis preserves the seven 8-bit distributions in a single pass", "[analysis]") {
    const image<float> input(4, 1, {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}, {0.5f, 0.5f, 0.5f}});
    analysis::Config config;
    config.histograms.set();
    const auto result = analysis::analyze(input, config);
    const auto& h = result.histograms;
    for (const auto& bins : h) {
        REQUIRE(std::accumulate(bins.begin(), bins.end(), std::uint64_t{}) == 4);
    }
    for (auto channel : {analysis::redChannel, analysis::greenChannel, analysis::blueChannel}) {
        CHECK(h[channel][0] == 2);
        CHECK(h[channel][255] == 1);
        CHECK(h[channel][127] == 1);
    }
    CHECK(h[analysis::greyscale][54] == 1);
    CHECK(h[analysis::greyscale][182] == 1);
    CHECK(h[analysis::greyscale][18] == 1);
    CHECK(h[analysis::greyscale][127] == 1);
    CHECK(h[analysis::intensity][85] == 3);
    CHECK(h[analysis::intensity][127] == 1);
    CHECK(h[analysis::value][255] == 3);
    CHECK(h[analysis::value][127] == 1);
    CHECK(h[analysis::chroma][255] == 3);
    CHECK(h[analysis::chroma][0] == 1);
}

TEST_CASE("Statistics switches are validated before processing", "[analysis]") {
    auto doc = json::parse(R"({"pipeline":[],"output_extension":"png"})");
    CHECK_FALSE(Pipeline(doc).statistics().has_value());
    doc["statistics"] = json::object();
    CHECK(Pipeline(doc).statistics()->histograms.none());
    for (const auto& info : analysis::channels) {
        doc["statistics"]["histograms"] = {{info.name, true}};
        const Pipeline pipeline(doc);
        REQUIRE(pipeline.statistics()->histograms.count() == 1);
        const auto result = analysis::analyze(image<float>(1, 1), *pipeline.statistics());
        for (std::size_t i = 0; i < analysis::channelCount; ++i) {
            CHECK(result.histograms[i][0] == (std::string(info.name) == analysis::channels[i].name));
        }
    }
    for (const auto& bad : json::parse(R"([false,{"unknown":true},{"histograms":[]},
        {"histograms":{"missing":true}},{"histograms":{"greyscale":1}}])")) {
        doc["statistics"] = bad;
        CHECK_THROWS_AS(Pipeline{doc}, std::invalid_argument);
    }
}
