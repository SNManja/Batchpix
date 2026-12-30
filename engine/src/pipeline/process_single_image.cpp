#include "pipeline/pipeline.hpp"
#include "io/image_io.hpp"
#include "io/analysis_export.hpp"

void processSingleImage(const std::string& filename, const std::string& inputDir,
                        const std::string& outputDir, const Pipeline& pipeline) {
    image<float> src = read_image(inputDir + "/" + filename);
    pipeline.apply(src);
    const auto output = pipeline.outputName(filename);
    if (const auto& stats = pipeline.statistics()) {
        exportAnalysis(analysis::analyze(src, *stats), outputDir, output);
    }
    write_image(src, (outputDir + "/" + output).c_str());
}
