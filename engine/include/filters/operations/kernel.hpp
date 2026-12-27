#pragma once

#include <vector>
#include <cstddef>

class Kernel {
public:
    using Matrix = std::vector<std::vector<float>>;

    explicit Kernel(Matrix values);
    std::size_t size() const noexcept { return values_.size(); }
    const Matrix& values() const noexcept { return values_; }

private:
    const Matrix values_;
};
