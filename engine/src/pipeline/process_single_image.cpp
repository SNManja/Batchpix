#include "pipeline/pipeline.hpp"
#include "io/image_io.hpp"
#include "histograms/histogram.hpp"
#include <filesystem>
#include <fstream>
#include <iostream>

namespace {
namespace fs = std::filesystem;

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
} // namespace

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
