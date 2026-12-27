#pragma once
#include <algorithm>
#include <thread>
#include <vector>
template <class Fn>
inline void parallelForRows(int height, int threadCount, Fn&& fn) {
    if (threadCount <= 0) threadCount = (int)std::thread::hardware_concurrency();
    if (threadCount <= 0) threadCount = 2;
#ifdef BATCHPIX_WASM_POOL_SIZE
    // The outer processImage worker already occupies one slot.
    static_assert(BATCHPIX_WASM_POOL_SIZE > 1);
    threadCount = std::min(threadCount, BATCHPIX_WASM_POOL_SIZE - 1);
#endif

    int chunk = (height + threadCount - 1) / threadCount;

    std::vector<std::thread> threads;
    threads.reserve(threadCount);

    for (int t = 0; t < threadCount; ++t) {
        int y0 = t * chunk;
        int y1 = std::min(height, y0 + chunk);
        if (y0 >= y1) break;

        threads.emplace_back([&, y0, y1] {
            fn(y0, y1);
        });
    }

    for (auto& th : threads) th.join();
}
