#include <catch2/catch_test_macros.hpp>
#include "execution/parallel_for_rows.hpp"

TEST_CASE("A single row thread runs the entire range on the caller", "[execution]") {
    const auto caller = std::this_thread::get_id();
    std::thread::id actual;
    int first = -1, last = -1;
    execution::rowThreads = 1;
    parallelForRows(13, 0, [&](int begin, int end) {
        actual = std::this_thread::get_id();
        first = begin;
        last = end;
    });
    execution::rowThreads = 0;
    CHECK(actual == caller);
    CHECK(first == 0);
    CHECK(last == 13);
}

TEST_CASE("Uneven row partitions cover every row once", "[execution]") {
    std::vector<int> visits(13);
    parallelForRows(13, 4, [&](int begin, int end) {
        for (int i = begin; i < end; ++i) ++visits[i];
    });
    CHECK(visits == std::vector<int>(13, 1));
}
