#include "stb_image.h"
#include <emscripten.h>
#include <emscripten/bind.h>
#include <emscripten/proxying.h>
#include "io/format_registry.hpp"
#include "registry/filter_registry.hpp"
#include "registry/length_restriction.hpp"
#include "pipeline/pipeline.hpp"
#include <thread>
#ifdef BATCHPIX_THREAD_BENCHMARK
#include "execution/parallel_for_rows.hpp"
#include <chrono>
#endif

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

template<bool Profile>
#ifdef BATCHPIX_THREAD_BENCHMARK
void processImage(std::shared_ptr<Pipeline> pipeline, std::string filename, val done, int threads) {
    if (threads < 1 || threads >= BATCHPIX_WASM_POOL_SIZE)
        throw std::invalid_argument("Thread count exceeds available row workers");
#else
void processImage(std::shared_ptr<Pipeline> pipeline, std::string filename, val done) {
#endif
    static emscripten::ProxyingQueue callbacks;
    const auto mainThread = pthread_self();
    // JS values belong to their creating thread. Only invoke and release the
    // callback there, and keep the C++ pipeline alive throughout the work.
    auto callback = std::make_unique<val>(std::move(done));
    std::thread([pipeline = std::move(pipeline), filename = std::move(filename), mainThread,
#ifdef BATCHPIX_THREAD_BENCHMARK
                 threads,
#endif
                 callback = std::move(callback)]() mutable {
        std::string error, report;
#ifdef BATCHPIX_THREAD_BENCHMARK
        execution::rowThreads = threads;
        const auto start = std::chrono::steady_clock::now();
        double filters = 0;
#endif
        try {
            if constexpr (Profile) {
                report = profileSingleImage(filename, "/pics", "/output", *pipeline).dump();
            } else {
#ifdef BATCHPIX_THREAD_BENCHMARK
                filters =
#endif
                processSingleImage(filename, "/pics", "/output", *pipeline);
            }
        } catch (const std::exception& e) {
            error = e.what();
        } catch (...) {
            error = "Unknown engine error";
        }
#ifdef BATCHPIX_THREAD_BENCHMARK
        const std::chrono::duration<double> total = std::chrono::steady_clock::now() - start;
#endif
        callbacks.proxySync(mainThread, [&] {
            if constexpr (Profile) {
                (*callback)(error, report);
            } else {
#ifdef BATCHPIX_THREAD_BENCHMARK
                (*callback)(error, filters * 1000, total.count() * 1000);
#else
                (*callback)(error);
#endif
            }
            callback.reset();
        });
    }).detach();
}
}

EMSCRIPTEN_BINDINGS(batchpix) {
    // Decode browser-unsupported formats without touching the batch filesystem.
    emscripten::function("decodePreview", +[](const std::string& bytes) {
        int w, h, channels;
        std::unique_ptr<stbi_uc, decltype(&stbi_image_free)> pixels(
            stbi_load_from_memory(reinterpret_cast<const stbi_uc*>(bytes.data()), bytes.size(),
                                  &w, &h, &channels, 4), stbi_image_free);
        if (!pixels) return val::null();
        auto result = val::object();
        result.set("width", w);
        result.set("height", h);
        auto view = emscripten::typed_memory_view(size_t(w) * h * 4, pixels.get());
        result.set("rgba", val::global("Uint8ClampedArray").new_(view));
        return result;
    });
    emscripten::function("lengthScale", +[](int width, int height, const std::string& unit) {
        return Length(width, height).scale(parseLengthUnit(unit).value());
    });
    emscripten::class_<Pipeline>("Pipeline").smart_ptr<std::shared_ptr<Pipeline>>("PipelinePtr");
    emscripten::function("createPipeline", &createPipeline);
    emscripten::function("processImage", &processImage<false>);
    emscripten::function("processImageProfiled", &processImage<true>);
}

extern "C" {
    EMSCRIPTEN_KEEPALIVE
    const char* get_image_formats_json() {
        using namespace image_io;
        static const std::string formats = [] {
            auto items = nlohmann::json::array();
            for (const auto& f : ImageFormatRegistry::instance().formats()) {
                nlohmann::json item{
                    {"name", f.name}, {"category", f.category}, {"mime", f.mime},
                    {"extensions", f.extensions}, {"canRead", f.decode != nullptr},
                    {"canWrite", f.encode != nullptr}, {"alpha", f.layout == Layout::RGBA},
                    {"compression", f.compression}, {"maxDimension", f.maxDimension},
                    {"preview", f.preview == Preview::Browser ? "browser" :
                                f.preview == Preview::Wasm ? "wasm" : "ppm"}
                };
                if (!f.modeField.empty()) item["modeField"] = f.modeField;
                if (f.quality) item["quality"] = {
                    {"field", f.quality->field}, {"min", f.quality->min}, {"max", f.quality->max}, {"default", f.quality->defaultValue}
                };
                items.push_back(std::move(item));
            }
            return items.dump();
        }();
        return formats.c_str();
    }

    EMSCRIPTEN_KEEPALIVE
    const char* get_output_formats_json() {
        static const std::string formats = nlohmann::json(image_io::ImageFormatRegistry::instance().outputExtensions()).dump();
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
