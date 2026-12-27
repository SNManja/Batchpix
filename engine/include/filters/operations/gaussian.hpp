#pragma once

#include "filters/operations/convolution.hpp"

// Use the registered, validated window and sigma for all Gaussian-based effects.
Kernel gaussianKernel(int size, double sigma);
