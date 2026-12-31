#include "execution/parallel_for_rows.hpp"
#include "pipeline/pipeline.hpp"
#include <chrono>
#include <iostream>
#include <sys/resource.h>

// One case per process. Keep the validated pipeline alive across all blocks.
int main() {
    json job;
    std::cin >> job;
    const Pipeline pipeline(json{{"pipeline", job.at("pipeline")}});
    if (!pipeline.warnings().empty()) throw std::runtime_error(pipeline.warnings());
    int n;
    while (std::cin >> n) {
        execution::rowThreads = n;
        const auto begin = std::chrono::steady_clock::now();
        const double filter = processSingleImage("test.ppm", "pics", "output", pipeline);
        const std::chrono::duration<double> total = std::chrono::steady_clock::now() - begin;
        rusage usage{};
        getrusage(RUSAGE_SELF, &usage);
        std::cout << json::array({filter * 1000, total.count() * 1000, usage.ru_maxrss}) << std::endl;
    }
}
