#include "cli_helpers.h"
#include "core/image.hpp"
#include "filters/basic_filter.hpp"
#include <json.hpp>
#include <fstream>
#include <dirent.h>
#include "histograms/histogram.hpp"
#include <iostream>
#include <filesystem>
#include <algorithm>
#include <chrono>
#include "registry/filter_registry.hpp"

using json = nlohmann::json;
namespace fs = std::filesystem;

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

void ensureFolder(const std::string& ruta) {
    try {
        // create_directories no lanza error si la carpeta ya existe, 
        // simplemente devuelve false.
        if (fs::create_directories(ruta)) {
            std::cout << "Folder made at: " << ruta << std::endl;
        }
    } catch (const fs::filesystem_error& e) {
        std::cerr << "Error creating folder: " << e.what() << std::endl;
    }
}

void batchPipelineViaJson(std::string PICS_DIR, std::string OUTPUT_DIR, std::string JSON_PATH,
                          BatchReady onReady) {
    auto time_init = std::chrono::high_resolution_clock::now();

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
            std::string ext = fileName.substr(fileName.find_last_of(".") + 1);
            if (ext == "ppm" || ext == "jpg" || ext == "jpeg" || ext == "png") {
                imgQueue.push_back(fileName);
            }
        }
    }
    closedir(directory);

    pipeline.validateOutputNames(imgQueue);
    if (onReady) onReady(pipeline.warnings());
    else if (!pipeline.warnings().empty()) std::cerr << pipeline.warnings() << '\n';
    clearFolder(OUTPUT_DIR + "/stats/");

    for (auto it = imgQueue.rbegin(); it != imgQueue.rend(); ++it)
        processSingleImage(*it, PICS_DIR, OUTPUT_DIR, pipeline);

    const auto elapsed = std::chrono::high_resolution_clock::now() - time_init;
    printf("Pipeline finished in %.3f seconds\n", std::chrono::duration<double>(elapsed).count());
}

void processSingleImage(const std::string& filename, const std::string& inputDir,
                        const std::string& outputDir, const Pipeline& pipeline) {
    image<float> src = read_image(inputDir + "/" + filename);
    pipeline.apply(src);
    const auto output = pipeline.outputName(filename);
    if (const auto* stats = pipeline.statistics()) {
        const auto dir = outputDir + "/stats/";
        ensureFolder(dir);
        calcStatistics(static_cast<image<unsigned char>>(src), *stats, dir, output);
    }
    write_image(src, (outputDir + "/" + output).c_str());
}

void saveJson(const json& j, const std::string& path) {
    std::ofstream out(path);
    if (!out.is_open()) {
        throw std::runtime_error("Could not open file: " + path);
    }
    out << j.dump(4); // 4 = indent bonito
}

void calcStatistics(const image<unsigned char>& img, const json& statsConfig, std::string OUT_PATH, std::string fileName) {
    std::string STAT_PATH = OUT_PATH + fileName.substr(0, fileName.find_last_of(".")) + "_stats.json";
    json histogramsJson = json::object();
    HistogramRegistry histogramsReg = getHistogramRegistry();
    if(statsConfig.contains("histograms")){
        for(const auto& [name, desc] : histogramsReg) {
            if(statsConfig["histograms"].contains(name) && statsConfig["histograms"][name]) {
                histogram histResult = desc.func(img);
                graphicHistogram(histResult, fileName + "_" + name);
                histogramsJson[name] = histResult;
            }
        }
    }
    saveJson(histogramsJson, STAT_PATH);
}



