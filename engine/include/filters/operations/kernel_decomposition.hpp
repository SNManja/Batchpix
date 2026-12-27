#pragma once

#include "filters/operations/kernel.hpp"

struct SplitKernel {
    Kernel::Matrix rowValues;
    Kernel::Matrix colValues;
};

SplitKernel splitKernel(const Kernel& k);
