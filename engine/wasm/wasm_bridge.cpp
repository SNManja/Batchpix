#include <emscripten.h>
#include <emscripten/bind.h> 
#include <iostream>
#include "cli_helpers.h"      
#include "registry/filter_registry.hpp"
#include <fstream> 
#include <thread>


extern "C" {
    EMSCRIPTEN_KEEPALIVE
    void run_pipeline(const char* json_pipeline) {
        std::string PICS_DIR = "./pics";
        std::string OUTPUT_DIR = "./output";
        std::string JSON_PATH = "./pipeline.json";

        std::ofstream config_pipeline(JSON_PATH);
        if (!config_pipeline.is_open()) {
            MAIN_THREAD_EM_ASM({
                if (window.onEngineError) {
                    window.onEngineError("Failed to fetch ./pipeline.json into MEMFS");
                }
            });
            return;
        }

        config_pipeline << json_pipeline;
        config_pipeline.close();

        std::thread([=]() {
            try {
                batchPipelineViaJson(PICS_DIR, OUTPUT_DIR, JSON_PATH, [](const std::string& warnings) {
                    // Wait for the UI to release old MEMFS outputs before writing new ones.
                    const int ready = MAIN_THREAD_EM_ASM_INT({
                        if (!window.onEngineReady) return 1;
                        return window.onEngineReady(UTF8ToString($0)) ? 1 : 0;
                    }, warnings.c_str());
                    if (!ready) throw std::runtime_error("Failed to prepare output files");
                });

                MAIN_THREAD_EM_ASM({
                    if (window.onEngineFinished) {
                        window.onEngineFinished();
                    }
                });

            } catch (const std::exception& e) {
                std::string msg = e.what();

                MAIN_THREAD_EM_ASM({
                    if (window.onEngineError) {
                        window.onEngineError(UTF8ToString($0));
                    }
                }, msg.c_str());

            } catch (...) {
                MAIN_THREAD_EM_ASM({
                    if (window.onEngineError) {
                        window.onEngineError("Unknown engine error");
                    }
                });
            }
        }).detach();
    }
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