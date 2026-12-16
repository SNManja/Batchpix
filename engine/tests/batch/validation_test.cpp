#include "cli_helpers.h"
#include <filesystem>
#include <fstream>
#include <chrono>
#include <catch2/catch_test_macros.hpp>
#include "validation/pipeline_validator.hpp"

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
