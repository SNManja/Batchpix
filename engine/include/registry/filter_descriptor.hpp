#pragma once

#include <memory>
#include <string>
#include <vector>
#include "json.hpp"

#include "filter_parameter.hpp"
#include "filters/basic_filter.hpp"

// Declaration order determines the category order in Friendly and Help.
enum class FilterCategory {
    ColorTone,
    BlurSharpen,
    EdgeDetection,
    Dithering,
    Artistic,
    Transform,
    Blending
};

class FilterDescriptor {
private:
    std::string name_;
    std::string displayName_;
    std::string description_;
    BasicFilter filterFn_;
    bool requiresOriginalSize_ = false;
    std::vector<std::shared_ptr<FilterParameterBase>> parameters_;
    std::vector<FilterCategory> categories_;

public:
    FilterDescriptor(std::string name, std::string displayName, std::string description, BasicFilter filterFn);

    const std::string& name() const noexcept;
    const std::string& description() const noexcept;
    BasicFilter filterFunction() const noexcept;

    nlohmann::json toJson() const;

    const std::vector<std::shared_ptr<FilterParameterBase>>& parameters() const noexcept;
    const std::vector<FilterCategory>& categories() const noexcept;

    void addParam(std::shared_ptr<FilterParameterBase> param);
    void addParams(std::vector<std::shared_ptr<FilterParameterBase>>&& params);
    void addCategory(FilterCategory category);
    void requireOriginalSize() noexcept { requiresOriginalSize_ = true; }
    bool requiresOriginalSize() const noexcept { return requiresOriginalSize_; }

    const FilterParameterBase* findParam(const std::string& paramName) const noexcept;
    bool hasParam(const std::string& paramName) const noexcept;

    FilterDescriptor(const FilterDescriptor&) = delete;
    FilterDescriptor& operator=(const FilterDescriptor&) = delete;
    FilterDescriptor(FilterDescriptor&&) noexcept = default;
    FilterDescriptor& operator=(FilterDescriptor&&) noexcept = default;
};