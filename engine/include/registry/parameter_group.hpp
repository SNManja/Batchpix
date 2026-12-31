#pragma once
#include "registry/filter_parameter.hpp"

// The same field definitions describe a filter, a nested object or one option.
class ParameterGroup {
public:
    using Field = std::shared_ptr<FilterParameterBase>;
    ParameterGroup() = default;
    ParameterGroup(std::initializer_list<Field> fields);
    void add(Field field);
    const std::vector<Field>& fields() const { return fields_; }
    const FilterParameterBase* find(const std::string& key) const noexcept;
    nlohmann::json metadata() const;
    std::vector<ParameterIssue> validate(const nlohmann::json& value) const;
private:
    std::vector<Field> fields_;
};

// Non-owning view of a validated step. Omitted children read their own defaults.
class ParameterValues {
    const nlohmann::json* values_;
    friend class GroupParameter;
    friend class SelectorParameter;
    explicit ParameterValues(const nlohmann::json* values) : values_(values) {}
public:
    template<class P> auto read(const P& field) const {
        return field.readFrom(values_, true);
    }
};

class GroupParameter final : public FilterParameterBase {
public:
    GroupParameter(std::string name, std::string label, ParameterGroup fields, UIHint hint = UIHint::Auto);
    const ParameterGroup& fields() const { return fields_; }
    ParamType type() const noexcept override { return ParamType::Group; }
    nlohmann::json toJson() const override;
    std::vector<ParameterIssue> validateJson(const nlohmann::json& value) const override;
    std::shared_ptr<FilterParameterBase> clone() const override;
private:
    friend struct filterContext;
    friend class ParameterValues;
    ParameterValues readFrom(const nlohmann::json* params, bool checked) const;
    ParameterGroup fields_;
    UIHint hint_;
};

struct SelectorOption {
    std::string id;
    std::string label;
    ParameterGroup fields;
    std::string description = {};
};

struct SelectedOption {
    std::string type;
    ParameterValues params;
};

class SelectorParameter final : public FilterParameterBase {
public:
    SelectorParameter(std::string name, std::string label, std::string defaultOption,
                      std::vector<SelectorOption> options, UIHint hint = UIHint::Auto);
    ParamType type() const noexcept override { return ParamType::Selector; }
    nlohmann::json toJson() const override;
    std::vector<ParameterIssue> validateJson(const nlohmann::json& value) const override;
    std::shared_ptr<FilterParameterBase> clone() const override;
private:
    friend struct filterContext;
    friend class ParameterValues;
    SelectedOption readFrom(const nlohmann::json* params, bool checked) const;
    const SelectorOption* find(const std::string& id) const;
    std::string defaultOption_;
    std::vector<SelectorOption> options_;
    UIHint hint_;
};
