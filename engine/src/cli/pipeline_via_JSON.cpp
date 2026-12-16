#include "cli_helpers.h"
#include "image.h"
#include "filter.h"
#include <json.hpp>
#include <fstream>
#include <dirent.h>
#include "histogram.h"
#include <iostream>
#include <filesystem>
#include <algorithm>
#include <chrono>
#include <unordered_map>
#include "registry/filter_registry.hpp"
#include "validation/pipeline_validator.hpp"

using json = nlohmann::json;
namespace fs = std::filesystem;

void clearFolder(std::string path){
    DIR* directory = opendir(path.c_str());
    if(!directory){
        return;
    }
    struct dirent* dirEntry;
    while((dirEntry = readdir(directory)) != NULL){
        // TODO delete file
        if(dirEntry->d_type == DT_REG || dirEntry->d_type == DT_LNK) {
            std::string filePath = path + "/" + dirEntry->d_name;
            if (remove(filePath.c_str()) != 0) {
                perror(("Error deleting file: " + filePath).c_str());
            }
        }
    }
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

static std::string explicitOutputFormat(const json& data) {
    const auto it = data.find("output_extension");
    if (it == data.end() || !it->is_string()) return "";

    const auto format = it->get<std::string>();
    return std::find(outputFormats.begin(), outputFormats.end(), format) != outputFormats.end()
        ? format : "";
}

static std::string buildOutputFileName(const std::string& fileName, const json& data) {
    std::string base = fileName.substr(0, fileName.find_last_of("."));
    std::string chosenExt = explicitOutputFormat(data);
    if (chosenExt.empty()) chosenExt = fileName.substr(fileName.find_last_of(".") + 1);
    std::string suffix = "";
    if (data.contains("output_suffix") && data["output_suffix"].is_string()) {
        suffix = data["output_suffix"];
    }
    return base + suffix + "." + chosenExt;
}

static void validateOutputNames(const std::vector<std::string>& inputs, const json& data) {
    std::unordered_map<std::string, std::string> owners;
    for (const auto& input : inputs) {
        const auto output = buildOutputFileName(input, data);
        const auto [it, inserted] = owners.emplace(output, input);
        if (!inserted) {
            throw std::invalid_argument("Output filename conflict: " + it->second + " and " +
                                        input + " would both generate " + output);
        }
    }
}

// Keep the checked steps private so callers cannot mutate a batch after validation.
class ValidatedPipeline {
public:
    explicit ValidatedPipeline(json steps) : steps_(std::move(steps)) {
        const auto& registry = getFilterRegistry();
        const PipelineValidator validator(registry, PipelineValidator::UnknownParameter::Warn);
        const auto result = validator.validatePipeline(steps_);
        if (!result.isValid()) throw std::invalid_argument(result.formatIssues());
        warnings = result.formatIssues();

        filters_.reserve(steps_.size());
        for (const auto& step : steps_)
            filters_.push_back(registry.getFilterFunction(step.at("filter").get_ref<const std::string&>()));
    }

    void apply(image<float>& src) const {
        if (filters_.empty()) return;
        const image<float> original = src;
        for (std::size_t i = 0; i < filters_.size(); ++i) {
            image<float> dst;
            const filterContext ctx(steps_[i], original, filterContext::Validated{});
            filters_[i](src, dst, ctx);
            std::swap(src, dst);
        }
    }

    std::string warnings;

private:
    const json steps_;
    std::vector<BasicFilter> filters_;
};

static void processSingleImage(std::string fileName, const std::string& picsDir,
                               const std::string& outputDir, const json& data,
                               const ValidatedPipeline& pipeline);

void batchPipelineViaJson(std::string PICS_DIR, std::string OUTPUT_DIR, std::string JSON_PATH,
                          BatchReady onReady) {
    
    auto time_init = std::chrono::high_resolution_clock::now();


    std::ifstream file(JSON_PATH);
    if (!file.is_open()) throw std::runtime_error("Could not open JSON: " + JSON_PATH);

    json data = json::parse(file);
    
    if(!(data.contains("pipeline"))) throw std::invalid_argument("Invalid JSON: pipeline not found");   
    if(!data["pipeline"].is_array()) throw std::invalid_argument("Invalid JSON: pipeline is not an array");
    if (data["pipeline"].empty() && explicitOutputFormat(data).empty()) {
        throw std::invalid_argument("An empty pipeline requires a supported output_extension other than auto.");
    }

    const ValidatedPipeline pipeline(std::move(data.at("pipeline")));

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

    validateOutputNames(imgQueue, data);
    if (onReady) onReady(pipeline.warnings);
    else if (!pipeline.warnings.empty()) std::cerr << pipeline.warnings << '\n';
    clearFolder(OUTPUT_DIR + "/stats/");

    for (const auto& step : imgQueue){
        printf("%s, ", step.c_str());
    }
    printf("\n");
    std::string fileName;  

    while (true) {
        {
            if (imgQueue.empty()) { 
                auto time_end = std::chrono::high_resolution_clock::now();
                std::chrono::duration<double> elapsed = time_end - time_init;

                printf("Pipeline finished in %.3f seconds\n", elapsed.count());
                return;
            }
            printf("Processing image %s\n", imgQueue.back().c_str());
            fileName = imgQueue.back();
            imgQueue.pop_back();
        }    
        processSingleImage(fileName, PICS_DIR, OUTPUT_DIR, data, pipeline);
        printf("Finished image %s\n", fileName.c_str());
    }

   
}

void processSingleImage(std::string fileName, std::string picsDir, std::string outputDir, const json& data) {
    const ValidatedPipeline pipeline(data.at("pipeline"));
    if (!pipeline.warnings.empty()) std::cerr << pipeline.warnings << '\n';
    processSingleImage(fileName, picsDir, outputDir, data, pipeline);
}

static void processSingleImage(std::string fileName, const std::string& PICS_DIR,
                               const std::string& OUTPUT_DIR, const json& data,
                               const ValidatedPipeline& pipeline) {
    std::string ext = fileName.substr(fileName.find_last_of(".") + 1);
    if (ext == "ppm" || ext == "jpg" || ext == "jpeg" || ext == "png") {
        image<float> src = read_image(PICS_DIR + "/" + fileName);
        pipeline.apply(src);
        fileName = buildOutputFileName(fileName, data);

        json statsConfig = json::object();
        if (data.contains("statistics")) {
            statsConfig = data["statistics"];
            std::string histogramPath = OUTPUT_DIR + "/stats/";
            ensureFolder(histogramPath);
            calcStatistics((image<unsigned char>)src, statsConfig, histogramPath, fileName);
        }

        
        std::string outPath = OUTPUT_DIR + "/" + fileName;
        write_image(src, outPath.c_str());
    }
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



