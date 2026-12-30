#pragma once
#include "analysis/analysis.hpp"
#include <string>

void graphicHistogram(const analysis::Histogram& hist, const std::string& path);
void exportAnalysis(const analysis::Result& result, const std::string& outputDir, const std::string& outputName);
