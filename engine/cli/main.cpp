#include <charconv>
#include "execution/parallel_for_rows.hpp"
#include <stdio.h>
#include <vector>
#include <string.h>
#include <dirent.h>
#include "core/image.hpp"
#include "pipeline/batch.hpp"
#include "args_parser.hpp"
#include "cli_helpers.hpp"
#include "registry/filter_registry.hpp"
#include "json.hpp"

std::string PICS_DIR = "./pics";
std::string OUTPUT_DIR = "./output";
std::string JSON_PATH = "./pipeline.json";

void testFilterRegistry() {
    auto& registry = getFilterRegistry();               // obtener la instancia (por referencia)
    nlohmann::json JSONReg = registry.toJson();         // llamar al método en la variable
    printf("%s\n", JSONReg.dump(4).c_str());            // imprimir con newline
}

int main(const int argc, const char* argv[])
{

    bool configureThreads = false, profile = false;
    int arg = 1;
    while (arg < argc) {
        const std::string flag = argv[arg];
        if (flag == "--profile" && !profile) {
            profile = true;
            ++arg;
            continue;
        }
        if (flag != "--threads" || configureThreads) break;
        configureThreads = true;
        ++arg;
        const std::string value = arg < argc ? argv[arg++] : "";
        if (value != "auto") {
            int count = 0;
            const auto end = value.data() + value.size();
            const auto result = std::from_chars(value.data(), end, count);
            if (result.ec != std::errc{} || result.ptr != end ||
                count < 1 || count > execution::defaultThreads()) {
                fprintf(stderr, "Usage: imgengine --threads auto|1..%d\n", execution::defaultThreads());
                return 1;
            }
            execution::rowThreads = count;
        }
    }
    if (arg == argc) {
        // Defaults to json config
        try {
            json report;
            const double seconds = batchPipelineViaJson(PICS_DIR, OUTPUT_DIR, JSON_PATH, {},
                                                        profile ? &report : nullptr);
            if (profile) {
                printf("%s\n", report.dump(2).c_str());
            } else if (configureThreads) {
                printf("Row thread limit: %d\nFilter seconds: %.9f\n",
                       execution::rowThreads ? execution::rowThreads : execution::defaultThreads(), seconds);
            }
        } catch (const std::exception& error) {
            fprintf(stderr, "%s\n", error.what());
            return 1;
        }
        return 0;
    }

    if (profile || configureThreads) {
        fprintf(stderr, "Usage: imgengine [--threads auto|N] [--profile]\n");
        return 1;
    }
    const std::string flag = getStringArg(argv, 1, "");


    if(strcmp(flag.c_str(),"--test-registry") == 0){
        testFilterRegistry();
    }

    if(strcmp(flag.c_str(), "--list") == 0) {
        filterList();
        return 0;
    }


    if(strcmp(flag.c_str(), "--help") == 0) {
        printHelp();
        return 0;
    }

    if(strcmp(flag.c_str(), "--histograms") == 0) {
        printHistograms();
        return 0;
    }

    printf("Invalid parameters\n");
    return 1;
}

