#include <chrono>
#include "profiling/profile.hpp"
#include "pipeline/pipeline.hpp"
#include "io/image_io.hpp"
#include "io/analysis_export.hpp"

double processSingleImage(const std::string& filename, const std::string& inputDir,
                        const std::string& outputDir, const Pipeline& pipeline) {
    image<float> src = read_image(inputDir + "/" + filename);
    if (auto* profile = profiling::current) {
        profile->width = src.width;
        profile->height = src.height;
    }
    const auto start = std::chrono::steady_clock::now();
    {
        profiling::Stage stage(&profiling::Record::filters);
        pipeline.apply(src);
    }
    const auto elapsed = std::chrono::steady_clock::now() - start;
    const auto output = pipeline.outputName(filename);
    if (const auto& stats = pipeline.statistics()) {
        auto result = [&] {
            profiling::Stage stage(&profiling::Record::analysis);
            return analysis::analyze(src, *stats);
        }();
        profiling::Stage stage(&profiling::Record::exportAnalysis);
        exportAnalysis(result, outputDir, output);
    }
    write_image(src, outputDir + "/" + output, pipeline.backgroundColor(), pipeline.encoding(output));
    return std::chrono::duration<double>(elapsed).count();
}
