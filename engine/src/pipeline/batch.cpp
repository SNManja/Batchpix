#include "io/format_registry.hpp"
#include "pipeline/batch.hpp"
#include <chrono>
#include <dirent.h>
#include <fstream>
#include <iostream>

namespace {
void clearFolder(std::string path){
    DIR* directory = opendir(path.c_str());
    if(!directory){
        return;
    }
    struct dirent* dirEntry;
    while((dirEntry = readdir(directory)) != NULL){
        if(dirEntry->d_type == DT_REG || dirEntry->d_type == DT_LNK) {
            std::string filePath = path + "/" + dirEntry->d_name;
            if (remove(filePath.c_str()) != 0) {
                perror(("Error deleting file: " + filePath).c_str());
            }
        }
    }
    closedir(directory);
}
}

double batchPipelineViaJson(std::string PICS_DIR, std::string OUTPUT_DIR, std::string JSON_PATH,
                          BatchReady onReady, json* profile) {
    auto time_init = std::chrono::steady_clock::now();

    std::ifstream file(JSON_PATH);
    if (!file.is_open()) throw std::runtime_error("Could not open JSON: " + JSON_PATH);

    const Pipeline pipeline(json::parse(file));

    DIR* directory = opendir(PICS_DIR.c_str());
    if(!directory) throw std::runtime_error("Could not open directory: " + PICS_DIR);  // Directory opened successfully

    std::vector<std::string> imgQueue;
    struct dirent* dirEntry;
    while ((dirEntry = readdir(directory)) != NULL) {
        if (dirEntry->d_type == DT_REG) {
            std::string fileName = dirEntry->d_name;
            const auto* format = image_io::ImageFormatRegistry::instance().find(image_io::imageExtension(fileName));
            if (format && format->decode) {
                imgQueue.push_back(fileName);
            }
        }
    }
    closedir(directory);

    pipeline.validateOutputNames(imgQueue);
    if (onReady) onReady(pipeline.warnings());
    else if (!pipeline.warnings().empty()) std::cerr << pipeline.warnings() << '\n';
    clearFolder(OUTPUT_DIR + "/stats/");

    using Milliseconds = std::chrono::duration<double, std::milli>;
    if (profile) {
        *profile = {{"setupMs", Milliseconds(std::chrono::steady_clock::now() - time_init).count()},
                    {"images", json::array()}};
    }
    double filterSeconds = 0;
    for (auto it = imgQueue.rbegin(); it != imgQueue.rend(); ++it) {
        if (profile) {
            auto image = profileSingleImage(*it, PICS_DIR, OUTPUT_DIR, pipeline);
            filterSeconds += image.at("stagesMs").at("filters").get<double>() / 1000;
            (*profile)["images"].push_back(std::move(image));
        } else {
            filterSeconds += processSingleImage(*it, PICS_DIR, OUTPUT_DIR, pipeline);
        }
    }

    const auto elapsed = std::chrono::steady_clock::now() - time_init;
    if (profile) (*profile)["totalMs"] = Milliseconds(elapsed).count();
    else printf("Pipeline finished in %.3f seconds\n", std::chrono::duration<double>(elapsed).count());
    return filterSeconds;
}
