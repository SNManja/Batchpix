#pragma once
#include <chrono>
#include <cstddef>
#include <string>
#include <vector>

namespace profiling {
using Clock = std::chrono::steady_clock;
using Duration = Clock::duration;

struct Step {
    size_t index;
    std::string filter;
    Duration elapsed{};
};

// Only the image coordinator owns timings. Row workers are covered by the
// elapsed time of their enclosing filter, including its final join.
struct Record {
    Duration read{}, decode{}, readDecode{}, linearize{}, orientation{}, unpack{}, filters{};
    Duration analysis{}, exportAnalysis{}, raster{}, gamma{}, quantize{}, encode{}, write{}, encodeWrite{}, other{};
    std::vector<Step> steps;
    int width = 0, height = 0;
    Duration* stage = &other;
    Clock::time_point last = Clock::now();

    void enter(Duration* next) {
        const auto now = Clock::now();
        *stage += now - last;
        last = now;
        stage = next;
    }
};

inline thread_local Record* current = nullptr;

// Nested scopes pause the parent, so codec callbacks never count I/O twice.
class Stage {
    Record* record = current;
    Duration* parent = nullptr;
public:
    explicit Stage(Duration Record::*field) {
        if (record) {
            parent = record->stage;
            record->enter(&(record->*field));
        }
    }
    ~Stage() { if (record) record->enter(parent); }
    Stage(const Stage&) = delete;
    Stage& operator=(const Stage&) = delete;
};
}
