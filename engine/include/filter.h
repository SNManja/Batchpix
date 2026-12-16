#ifndef FILTER_H
#define FILTER_H

#include "image.h"
#include <cmath>
#include <cstddef>
#include <vector>
#include <functional>
#include <string>
#include "json.hpp"




using json = nlohmann::json;


template<typename T> class FilterParameter;

struct filterContext {
    filterContext(const json& step, const image<float>& original) : data(step), base(original) {}

    template<typename T>
    T read(const FilterParameter<T>& parameter) const {
        return parameter.read(data, validated_);
    }

    const json& data;
    const image<float>& base;

private:
    // Only the executor can pair a checked step with its registered function.
    friend class ValidatedPipeline;
    struct Validated {};
    filterContext(const json& step, const image<float>& original, Validated)
        : data(step), base(original), validated_(true) {}
    bool validated_ = false;
};

using BasicFilter = std::function<void(const image<float>&,image<float>&, const filterContext&)>;
using coordinateFunction = std::function<void(const image<float>& src, image<float>& dst, int, int)>;

inline const float kDefaultThresholdCenter = std::pow(0.5f, 1.0f / 2.2f);
// point filters
void invertFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void blackAndWhiteFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void sepiaFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void thresholdingFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void mirrorFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);

void linearAdjustment(const image<float>& src, image<float>& dst, const filterContext& ctx);
void alphaBlending(const image<float>& src, image<float>& dst, const filterContext& ctx);

// convolutional filters
void boxblurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void sharpenFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void laplacianOfGaussianFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void motionblurFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
void embossFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);

// Gradient
void sobelOperatorFilter(const image<float>& src, image<float>& dst,const filterContext& cfg);


//
void floydSteinbergFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);
// Each level quadruples matrix storage. Level 8 caps the final float matrix
// at 256 KiB, while level 14 alone would require 1 GiB before recursive allocations.
inline constexpr int kDefaultBayerLevels = 2;
inline constexpr int kMinBayerLevels = 1;
inline constexpr int kMaxBayerLevels = 8;
void bayerDitheringFilter(const image<float>& src, image<float>& dst, const filterContext& ctx);



class Kernel {
public:
    using Matrix = std::vector<std::vector<float>>;

    explicit Kernel(Matrix values);
    std::size_t size() const noexcept { return values_.size(); }
    const Matrix& values() const noexcept { return values_; }

private:
    const Matrix values_;
};

struct SplitKernel {
    Kernel::Matrix rowValues;
    Kernel::Matrix colValues;
};

inline constexpr int kMinStride = 1;
struct convolutionConfig 
{
    float scale = 1.0f;
    float offset = 0.0f;
    const int stride = 1;
    std::string borderStrategy = "clamp";
    bool splitKernelEnabled = true; // Mainly for comparison and testing

    convolutionConfig() = default;
    explicit convolutionConfig(const filterContext& ctx);
};

void applyConvolution(const image<float>& src, image<float>& dst, const Kernel& kernel, const convolutionConfig& config={});
void applyPointTransform(const image<float>& src, image<float>& dst, coordinateFunction f);


template <typename T> T lookingForParamInCtx(const filterContext& ctx, std::string paramName, T defaultValue){
    nlohmann::json data = ctx.data;
    if (data.contains("params") && data["params"].contains(paramName)) {
        return data["params"][paramName].get<T>();
    }
    return defaultValue;
}


inline void resizeToMatchSrc(const image<float>& src, image<float>& dst) {
    dst.width = src.width;
    dst.height = src.height;
    dst.data.resize(src.width * src.height);
}


#endif
