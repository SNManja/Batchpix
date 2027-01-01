#pragma once

#include "registry/parameter_group.hpp"

// Typed definitions shared by descriptors and the filters that read each step.
namespace parameters {
extern const FilterParameter<bool> blurAlpha;
extern const FilterParameter<bool> filterAlpha;
extern const FilterParameter<bool> pixelateAlpha;
extern const FilterParameter<bool> extendAlpha;
extern const FilterParameter<bool> includeAlphaEdges;

extern const FilterParameter<LengthValue> stride;
extern const FilterParameter<float> scale;
extern const FilterParameter<float> offset;
extern const FilterParameter<std::string> border;
extern const FilterParameter<bool> splitKernelEnabled;

extern const FilterParameter<LengthValue> blurSize;
extern const FilterParameter<float> maxVal;
extern const FilterParameter<float> minVal;
extern const FilterParameter<float> thresholdValue;
extern const SelectorParameter mode;
extern const GroupParameter outputRange;
extern const FilterParameter<std::string> flipDirection;
extern const FilterParameter<float> center;
extern const FilterParameter<float> sharpenAmount;
extern const FilterParameter<float> linearScale;
extern const FilterParameter<float> linearOffset;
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
extern const FilterParameter<LengthValue> gaussianSigma;
extern const FilterParameter<LengthValue> pixelateSize;
using Point = std::array<float, 2>;
extern const FilterParameter<LengthValue> motionSize;
extern const FilterParameter<float> motionAngle;
extern const FilterParameter<LengthValue> medianSize;
extern const FilterParameter<LengthValue> detailSize;
extern const FilterParameter<float> detailAmount;
extern const FilterParameter<float> detailThreshold;
extern const FilterParameter<float> sepiaAmount;
extern const FilterParameter<float> vignetteAmount;
extern const FilterParameter<float> vignetteRadius;
extern const FilterParameter<float> vignetteSoftness;
extern const FilterParameter<Point> effectCenter;
extern const FilterParameter<float> grainAmount;
extern const FilterParameter<int> grainSeed;
extern const FilterParameter<bool> monochrome;
extern const FilterParameter<RGB> shadows;
extern const FilterParameter<RGB> highlights;
extern const FilterParameter<float> duotoneAmount;
extern const FilterParameter<LengthValue> aberrationAmount;
extern const FilterParameter<LengthValue> bloomSize;
extern const FilterParameter<LengthValue> bloomSigma;
extern const FilterParameter<float> bloomAmount;
extern const FilterParameter<float> bloomThreshold;
extern const FilterParameter<LengthValue> dotSize;
extern const FilterParameter<float> dotAngle;
extern const FilterParameter<std::string> dotShape;
extern const FilterParameter<Palette> mappingPalette;
extern const FilterParameter<float> bayerAmount;
extern const FilterParameter<std::vector<float>> customLevels;
extern const GroupParameter noiseSettings;
extern const SelectorParameter dithering;
extern const SelectorParameter quantization;
extern const FilterParameter<float> mappingContrast;
extern const FilterParameter<LengthValue> ditherSize;
extern const SelectorParameter interpolation;
extern const FilterParameter<Gradient> gradientStops;
extern const FilterParameter<LengthValue> crtPitch;
extern const FilterParameter<float> crtLines;
extern const FilterParameter<float> crtMask;
} // namespace parameters
