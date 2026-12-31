#include "registry/parameter_group.hpp"
#include <unordered_set>

using nlohmann::json;
using Status = ParameterValidation;

ParameterGroup::ParameterGroup(std::initializer_list<Field> fields) {
    for (const auto& field : fields) add(field);
}

void ParameterGroup::add(Field field) {
    if (!field || field->name().empty()) throw std::invalid_argument("Expected a named parameter");
    if (find(field->name())) throw std::invalid_argument("Duplicate parameter: " + field->name());
    fields_.push_back(std::move(field));
}

const FilterParameterBase* ParameterGroup::find(const std::string& key) const noexcept {
    for (const auto& field : fields_) if (field->name() == key) return field.get();
    return nullptr;
}

json ParameterGroup::metadata() const {
    json out = json::object();
    for (const auto& field : fields_) out[field->name()] = field->toJson();
    return out;
}

static json defaultsFrom(const json& metadata) {
    json out = json::object();
    for (const auto& [name, field] : metadata.items()) out[name] = field.at("defaultValue");
    return out;
}

std::vector<ParameterIssue> ParameterGroup::validate(const json& value) const {
    if (!value.is_object()) return {{Status::InvalidType, ParamType::Object, ""}};
    std::vector<ParameterIssue> issues;
    for (const auto& [name, child] : value.items()) {
        const auto* field = find(name);
        if (!field) {
            issues.push_back({Status::UnknownField, ParamType::Object, "." + name});
            continue;
        }
        for (auto issue : field->validateJson(child)) {
            issue.path = "." + name + issue.path;
            issues.push_back(std::move(issue));
        }
    }
    return issues;
}

namespace {
const json* readObject(const FilterParameterBase& field, const json* params, bool checked) {
    if (!params || !params->contains(field.name())) return nullptr;
    const auto& value = params->at(field.name());
    if (!checked) {
        for (const auto& issue : field.validateJson(value))
            if (issue.status != Status::OutsideSuggestedRange)
                throw std::invalid_argument("Invalid value for " + field.name() + issue.path);
    }
    return &value;
}
}

GroupParameter::GroupParameter(std::string name, std::string label, ParameterGroup fields, UIHint hint)
    : FilterParameterBase(std::move(name), std::move(label)), fields_(std::move(fields)), hint_(hint) {
    if (name_.empty() || description_.empty() || (hint != UIHint::Auto && hint != UIHint::Collapsible))
        throw std::invalid_argument("Invalid group definition: " + name_);
}

std::shared_ptr<FilterParameterBase> GroupParameter::clone() const {
    return std::make_shared<GroupParameter>(*this);
}

json GroupParameter::toJson() const {
    const auto fields = fields_.metadata();
    return {{"name",name_}, {"type","group"}, {"description",description_},
            {"uiHint",hint_ == UIHint::Collapsible ? "collapsible" : "auto"},
            {"params",fields}, {"defaultValue",defaultsFrom(fields)}};
}

std::vector<ParameterIssue> GroupParameter::validateJson(const json& value) const {
    return fields_.validate(value);
}

ParameterValues GroupParameter::readFrom(const json* params, bool checked) const {
    return ParameterValues(readObject(*this, params, checked));
}

SelectorParameter::SelectorParameter(std::string name, std::string label, std::string defaultOption,
                                     std::vector<SelectorOption> options, UIHint hint)
    : FilterParameterBase(std::move(name), std::move(label)), defaultOption_(std::move(defaultOption)),
      options_(std::move(options)), hint_(hint) {
    std::unordered_set<std::string> ids;
    for (const auto& option : options_)
        if (option.id.empty() || option.label.empty() || !ids.insert(option.id).second)
            throw std::invalid_argument("Invalid or duplicate selector option: " + option.id);
    if (name_.empty() || description_.empty() || !find(defaultOption_) ||
        (hint != UIHint::Auto && hint != UIHint::Segmented && hint != UIHint::Toggle) ||
        (hint == UIHint::Toggle && options_.size() != 2))
        throw std::invalid_argument("Invalid selector definition: " + name_);
}

const SelectorOption* SelectorParameter::find(const std::string& id) const {
    for (const auto& option : options_) if (option.id == id) return &option;
    return nullptr;
}

std::shared_ptr<FilterParameterBase> SelectorParameter::clone() const {
    return std::make_shared<SelectorParameter>(*this);
}

json SelectorParameter::toJson() const {
    json choices = json::array();
    json defaults;
    for (const auto& option : options_) {
        auto fields = option.fields.metadata();
        if (option.id == defaultOption_) defaults = defaultsFrom(fields);
        choices.push_back({{"id",option.id}, {"displayName",option.label}, {"description",option.description},
                           {"params",std::move(fields)}});
    }
    const auto hint = hint_ == UIHint::Segmented ? "segmented" : hint_ == UIHint::Toggle ? "toggle" : "auto";
    return {{"name",name_}, {"type","selector"}, {"description",description_}, {"uiHint",hint},
            {"options",std::move(choices)},
            {"defaultValue",{{"type",defaultOption_},{"params",std::move(defaults)}}}};
}

std::vector<ParameterIssue> SelectorParameter::validateJson(const json& value) const {
    if (!value.is_object()) return {{Status::InvalidType, ParamType::Object, ""}};
    if (!value.contains("type") || !value["type"].is_string())
        return {{Status::InvalidType, ParamType::String, ".type"}};
    const auto* option = find(value["type"].get_ref<const std::string&>());
    if (!option) return {{Status::RestrictionViolation, ParamType::String, ".type"}};
    std::vector<ParameterIssue> issues;
    for (const auto& [key, child] : value.items()) {
        if (key == "type") continue;
        if (key != "params") {
            issues.push_back({Status::UnknownField, ParamType::Object, "." + key});
            continue;
        }
        for (auto issue : option->fields.validate(child)) {
            issue.path = ".params" + issue.path;
            issues.push_back(std::move(issue));
        }
    }
    return issues;
}

SelectedOption SelectorParameter::readFrom(const json* params, bool checked) const {
    const auto* value = readObject(*this, params, checked);
    return {value ? value->at("type").get<std::string>() : defaultOption_,
            ParameterValues(value && value->contains("params") ? &value->at("params") : nullptr)};
}
