#pragma once

#include "registry/filter_parameter.hpp"

// Typed definitions shared by descriptors and the filters that read each step.
namespace parameters {
extern const FilterParameter<int> stride;
extern const FilterParameter<float> scale;
extern const FilterParameter<float> offset;
extern const FilterParameter<std::string> border;
extern const FilterParameter<bool> splitKernelEnabled;

using RGB = std::array<float, 3>;
extern const FilterParameter<int> blurSize;
extern const FilterParameter<float> maxVal;
extern const FilterParameter<float> minVal;
extern const FilterParameter<float> thresholdValue;
extern const FilterParameter<std::string> mode;
extern const FilterParameter<std::string> flipDirection;
extern const FilterParameter<float> center;
extern const FilterParameter<float> sharpenAmount;
extern const FilterParameter<float> linearScale;
extern const FilterParameter<float> linearOffset;
extern const FilterParameter<RGB> alpha;
extern const FilterParameter<bool> greyscale;
extern const FilterParameter<bool> scharr;
extern const FilterParameter<int> depth;
extern const FilterParameter<bool> perceptual;
extern const FilterParameter<float> diffusionAmount;
extern const FilterParameter<float> noise;
extern const FilterParameter<int> noiseSeed;
extern const FilterParameter<bool> serpentine;
extern const FilterParameter<std::string> domain;
extern const FilterParameter<int> bayerLevels;
extern const FilterParameter<float> saturationAmount;
extern const FilterParameter<float> gammaValue;
extern const FilterParameter<float> temperature;
extern const FilterParameter<float> tint;
extern const FilterParameter<float> gaussianSigma;
extern const FilterParameter<int> pixelateSize;
} // namespace parameters
