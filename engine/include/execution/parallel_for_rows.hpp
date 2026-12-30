#pragma once
#include <algorithm>
#include <thread>
#include <vector>

namespace execution {
// Per calling thread so independent pipelines can choose their own limit.
inline thread_local int rowThreads = 0;

inline int defaultThreads() {
    const auto count = std::thread::hardware_concurrency();
    return count ? static_cast<int>(count) : 2;
}
}

template <class Fn>
inline void parallelForRows(int height, int threadCount, Fn&& fn) {
    if (height <= 0) return;
    if (threadCount <= 0) threadCount = execution::rowThreads;
    if (threadCount <= 0) threadCount = execution::defaultThreads();
    if (threadCount == 1) {
        fn(0, height);
        return;
    }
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
