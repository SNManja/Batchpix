#pragma once

#include <vector>
#include <cstddef>

class Kernel {
public:
    using Matrix = std::vector<std::vector<float>>;

    explicit Kernel(Matrix values);
    static Kernel outerProduct(const std::vector<float>& weights);
    bool isOuterProduct() const noexcept { return outerProduct_; }
    std::size_t size() const noexcept { return values_.size(); }
    const Matrix& values() const noexcept { return values_; }

private:
    const Matrix values_;
    bool outerProduct_ = false;
};
