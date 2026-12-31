#pragma once

#include <memory>
#include <string>
#include <vector>
#include "json.hpp"

#include "parameter_group.hpp"
#include "filters/basic_filter.hpp"

// Declaration order determines the category order in Friendly and Help.
enum class FilterCategory {
    ColorTone,
    BlurSharpen,
    EdgeDetection,
    Dithering,
    Artistic,
    Transform,
};

class FilterDescriptor {
private:
    std::string name_;
    std::string displayName_;
    std::string description_;
    BasicFilter filterFn_;
    std::function<BasicFilter(const filterContext&)> prepare_;
    ParameterGroup parameters_;
    std::vector<GroupParameter> sections_;
    std::vector<FilterCategory> categories_;

public:
    FilterDescriptor(std::string name, std::string displayName, std::string description, BasicFilter filterFn);

    const std::string& name() const noexcept;
    const std::string& description() const noexcept;
    BasicFilter filterFunction() const noexcept;

    void setPreparation(std::function<BasicFilter(const filterContext&)> prepare) {
        prepare_ = std::move(prepare);
    }
    BasicFilter prepare(const filterContext& ctx) const { return prepare_ ? prepare_(ctx) : filterFn_; }

    nlohmann::json toJson() const;

    const std::vector<std::shared_ptr<FilterParameterBase>>& parameters() const noexcept;
    const std::vector<FilterCategory>& categories() const noexcept;

    void addParam(std::shared_ptr<FilterParameterBase> param);
    void addParams(std::vector<std::shared_ptr<FilterParameterBase>>&& params);
    void addSection(GroupParameter section);
    void addCategory(FilterCategory category);

    const FilterParameterBase* findParam(const std::string& paramName) const noexcept;
    bool hasParam(const std::string& paramName) const noexcept;

    FilterDescriptor(const FilterDescriptor&) = delete;
    FilterDescriptor& operator=(const FilterDescriptor&) = delete;
    FilterDescriptor(FilterDescriptor&&) noexcept = default;
    FilterDescriptor& operator=(FilterDescriptor&&) noexcept = default;
};