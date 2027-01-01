#include <chrono>
#include "pipeline/pipeline.hpp"
#include "io/image_io.hpp"
#include "io/analysis_export.hpp"

double processSingleImage(const std::string& filename, const std::string& inputDir,
                        const std::string& outputDir, const Pipeline& pipeline) {
    image<float> src = read_image(inputDir + "/" + filename);
    const auto start = std::chrono::steady_clock::now();
    pipeline.apply(src);
    const auto elapsed = std::chrono::steady_clock::now() - start;
    const auto output = pipeline.outputName(filename);
    if (const auto& stats = pipeline.statistics()) {
        exportAnalysis(analysis::analyze(src, *stats), outputDir, output);
    }
    write_image(src, outputDir + "/" + output, pipeline.backgroundColor(), pipeline.encoding(output));
    return std::chrono::duration<double>(elapsed).count();
}
