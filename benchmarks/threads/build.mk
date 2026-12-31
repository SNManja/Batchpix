include engine/wasm/build.mk
WASM_OUT_DIR = build/thread-study
WASM_POOL_SIZE = 9
WASM_FLAGS += -DBATCHPIX_THREAD_BENCHMARK
