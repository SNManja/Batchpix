#include "pipeline/pipeline.hpp"
#include "io/image_io.hpp"
#include "histograms/histogram.hpp"
#include <filesystem>
#include <fstream>
#include <stdexcept>

namespace {
namespace fs = std::filesystem;

void saveJson(const json& j, const std::string& path) {
    std::ofstream out(path);
    if (!out.is_open()) {
        throw std::runtime_error("Could not open file: " + path);
    }
    out << j.dump(4);
    out.close();
    if (!out) throw std::runtime_error("Could not write statistics: " + path);
}

void calcStatistics(const image<unsigned char>& img, const json& statsConfig, std::string OUT_PATH, std::string fileName) {
    std::string STAT_PATH = OUT_PATH + fileName.substr(0, fileName.find_last_of(".")) + "_stats.json";
    json histogramsJson = json::object();
    HistogramRegistry histogramsReg = getHistogramRegistry();
    if(statsConfig.contains("histograms")){
        for(const auto& [name, desc] : histogramsReg) {
            if(statsConfig["histograms"].contains(name) && statsConfig["histograms"][name]) {
                histogram histResult = desc.func(img);
                graphicHistogram(histResult, OUT_PATH + fileName + "_" + name + ".png");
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
        fs::create_directories(dir);
        calcStatistics(static_cast<image<unsigned char>>(src), *stats, dir, output);
    }
    write_image(src, (outputDir + "/" + output).c_str());
}
