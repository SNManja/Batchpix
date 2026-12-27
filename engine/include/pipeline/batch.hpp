#pragma once
#include "pipeline/pipeline.hpp"

// Called synchronously after all batch checks, before changing any outputs.
using BatchReady = std::function<void(const std::string& warnings)>;
void batchPipelineViaJson(std::string PICS_DIR, std::string OUTPUT_DIR, std::string JSON_PATH,
                          BatchReady onReady = {});
