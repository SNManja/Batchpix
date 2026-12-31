#include "registry/filter_descriptor.hpp"

#include <stdexcept>
#include <utility>
#include <vector>
#include <memory>
#include <string>
#include <algorithm>
#include "json.hpp"


FilterDescriptor::FilterDescriptor(std::string name, std::string displayName, std::string description, BasicFilter filterFn)
    : name_(std::move(name)),
      displayName_(std::move(displayName)),
      description_(std::move(description)),
      filterFn_(filterFn) {
    if (name_.empty() || displayName_.empty()) {
        throw std::invalid_argument("FilterDescriptor name and display name cannot be empty");
    }

    if (filterFn_ == nullptr) {
        throw std::invalid_argument("FilterDescriptor filter function cannot be null");
    }
}

const std::string& FilterDescriptor::name() const noexcept {
    return name_;
}

const std::string& FilterDescriptor::description() const noexcept {
    return description_;
}

BasicFilter FilterDescriptor::filterFunction() const noexcept {
    return filterFn_;
}

const std::vector<std::shared_ptr<FilterParameterBase>>& FilterDescriptor::parameters() const noexcept {
    return parameters_.fields();
}

const std::vector<FilterCategory>& FilterDescriptor::categories() const noexcept {
    return categories_;
}

void FilterDescriptor::addParam(std::shared_ptr<FilterParameterBase> param) {
    parameters_.add(std::move(param));
}

void FilterDescriptor::addParams(std::vector<std::shared_ptr<FilterParameterBase>>&& params) {
    auto next = parameters_;
    for (auto& param : params) next.add(std::move(param));
    parameters_ = std::move(next);
}

// A display section owns no JSON key. Its children remain top-level parameters.
void FilterDescriptor::addSection(GroupParameter section) {
    for (const auto& existing : sections_)
        if (existing.name() == section.name()) throw std::invalid_argument("Duplicate section: " + section.name());
    addParams(std::vector<ParameterGroup::Field>(section.fields().fields()));
    sections_.push_back(std::move(section));
}

void FilterDescriptor::addCategory(FilterCategory category) {
    categories_.push_back(category);
}

const FilterParameterBase* FilterDescriptor::findParam(const std::string& paramName) const noexcept {
    return parameters_.find(paramName);
}

bool FilterDescriptor::hasParam(const std::string& paramName) const noexcept {
    return findParam(paramName) != nullptr;
}

nlohmann::json FilterDescriptor::toJson() const {
    nlohmann::json out;
    out["displayName"] = displayName_;
    out["description"] = description_;

    out["params"] = parameters_.metadata();
    for (const auto& section : sections_) {
        auto meta = section.toJson();
        auto names = nlohmann::json::array();
        for (const auto& field : section.fields().fields()) names.push_back(field->name());
        out["sections"].push_back({{"name",section.name()}, {"description",section.description()},
                                   {"uiHint",meta.at("uiHint")}, {"fields",std::move(names)}});
    }

    // If categories are provided, include the first one as a simple string for the frontend pill.
    if (!categories_.empty()) {
        auto cat = categories_.front();
        std::string catStr;
        switch (cat) {
            case FilterCategory::ColorTone: catStr = "Color & Tone"; break;
            case FilterCategory::BlurSharpen: catStr = "Blur & Sharpen"; break;
            case FilterCategory::EdgeDetection: catStr = "Edge Detection"; break;
            case FilterCategory::Dithering: catStr = "Quantization"; break;
            case FilterCategory::Artistic: catStr = "Artistic Effects"; break;
            case FilterCategory::Transform: catStr = "Transform"; break;
            default: catStr = "Unknown"; break;
        }
        out["category"] = catStr;
        out["categoryOrder"] = static_cast<int>(cat);
    }

    return out;
}