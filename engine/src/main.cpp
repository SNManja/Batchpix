#include <stdio.h>
#include <vector>
#include <string.h>
#include <dirent.h>
#include "core/image.hpp"
#include "filters/basic_filter.hpp"
#include "args_parser.h"
#include "cli_helpers.h"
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

    if(argc == 1){
        // Defaults to json config
        try {
            batchPipelineViaJson(PICS_DIR, OUTPUT_DIR, JSON_PATH);
        } catch (const std::exception& error) {
            fprintf(stderr, "%s\n", error.what());
            return 1;
        }
        return 0;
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

