# ---- WASM ----
EMCC = em++
WASM_OUT_DIR = build/web
WASM_OUT = $(WASM_OUT_DIR)/engine.js
WASM_BRIDGE = engine/wasm/wasm_bridge.cpp

SRCS = $(shell find engine/src -name "*.cpp")
CLI_MAIN = engine/src/main.cpp
CORE_SRCS = $(filter-out $(CLI_MAIN), $(SRCS))

WASM_FLAGS = -std=c++17 -O3 -Iengine/include \
            -pthread \
            -s USE_PTHREADS=1 \
            -s PTHREAD_POOL_SIZE=5 \
            -s MODULARIZE=1 \
            -s EXPORT_NAME='createEngine' \
            -s EXPORTED_RUNTIME_METHODS='["cwrap", "ccall", "FS"]' \
            -s TEXTDECODER=1 \
            -s ASSERTIONS=1 \
            --bind \
            --preload-file assets/presets@/presets \
            --preload-file assets/exportedPics@/pics

WASM_FLAGS += -s INITIAL_MEMORY=1024MB
WASM_FLAGS += -s ALLOW_MEMORY_GROWTH=1
WASM_FLAGS += -s MAXIMUM_MEMORY=2048MB
WASM_FLAGS += -fwasm-exceptions

wasm:
	mkdir -p $(WASM_OUT_DIR)
	$(EMCC) $(WASM_BRIDGE) $(CORE_SRCS) $(WASM_FLAGS) -o $(WASM_OUT)
