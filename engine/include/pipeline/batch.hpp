#pragma once
#include "pipeline/pipeline.hpp"

// Called synchronously after all batch checks, before changing any outputs.
using BatchReady = std::function<void(const std::string& warnings)>;
// Returns seconds spent in Pipeline::apply.
double batchPipelineViaJson(std::string PICS_DIR, std::string OUTPUT_DIR, std::string JSON_PATH,
                          BatchReady onReady = {}, json* profile = nullptr);
