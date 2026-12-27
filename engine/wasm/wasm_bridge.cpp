#include <emscripten.h>
#include <emscripten/bind.h>
#include <emscripten/proxying.h>
#include "io/formats.hpp"
#include "registry/filter_registry.hpp"
#include "pipeline/pipeline.hpp"
#include <thread>

namespace {
using emscripten::val;

// Return a JS-owned handle only if the entire document and output list pass.
val createPipeline(const std::string& document, const val& names) {
    auto result = val::object();
    try {
        auto pipeline = std::make_shared<Pipeline>(json::parse(document));
        auto inputs = emscripten::vecFromJSArray<std::string>(names);
        const auto outputs = pipeline->validateOutputNames(inputs);
        result.set("outputs", val::array(outputs));
        result.set("warnings", pipeline->warnings());
        result.set("pipeline", pipeline);
    } catch (const std::exception& error) {
        result.set("error", std::string(error.what()));
    }
    return result;
}

void processImage(std::shared_ptr<Pipeline> pipeline, std::string filename, val done) {
    static emscripten::ProxyingQueue callbacks;
    const auto mainThread = pthread_self();
    // JS values belong to their creating thread. Only invoke and release the
    // callback there, and keep the C++ pipeline alive throughout the work.
    auto callback = std::make_unique<val>(std::move(done));
    std::thread([pipeline = std::move(pipeline), filename = std::move(filename), mainThread,
                 callback = std::move(callback)]() mutable {
        std::string error;
        try {
            processSingleImage(filename, "/pics", "/output", *pipeline);
        } catch (const std::exception& e) {
            error = e.what();
        } catch (...) {
            error = "Unknown engine error";
        }
        callbacks.proxySync(mainThread, [&] {
            (*callback)(error);
            callback.reset();
        });
    }).detach();
}
}

EMSCRIPTEN_BINDINGS(batchpix) {
    emscripten::class_<Pipeline>("Pipeline").smart_ptr<std::shared_ptr<Pipeline>>("PipelinePtr");
    emscripten::function("createPipeline", &createPipeline);
    emscripten::function("processImage", &processImage);
}

extern "C" {
    EMSCRIPTEN_KEEPALIVE
    const char* get_output_formats_json() {
        static const std::string formats = nlohmann::json(outputFormats).dump();
        return formats.c_str();
    }

    EMSCRIPTEN_KEEPALIVE
    const char* get_filter_registry_json() {
    // Use the new singleton registry and its JSON serializer
    FilterRegistry& registry = getFilterRegistry();
    nlohmann::json j = registry.toJson();

    // Static storage so the returned pointer is valid across the JS boundary
    static std::string json_cache;
    json_cache = j.dump();
    return json_cache.c_str();
    }
}
