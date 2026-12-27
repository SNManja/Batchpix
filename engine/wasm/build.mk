# ---- WASM ----
EMCC = em++
WASM_OUT_DIR = build/web
WASM_OUT = $(WASM_OUT_DIR)/engine.js
WASM_BRIDGE = engine/wasm/wasm_bridge.cpp

SRCS = $(shell find engine/src -name "*.cpp")
CLI_MAIN = engine/src/main.cpp
CORE_SRCS = $(filter-out $(CLI_MAIN), $(SRCS))

WASM_POOL_SIZE = 5
WASM_FLAGS = -std=c++17 -O3 -Iengine/include -Iengine/third_party \
            -pthread \
            -s USE_PTHREADS=1 \
            -s PTHREAD_POOL_SIZE=$(WASM_POOL_SIZE) -DBATCHPIX_WASM_POOL_SIZE=$(WASM_POOL_SIZE) \
            -s MODULARIZE=1 \
            -s EXPORT_NAME='createEngine' \
            -s EXPORTED_RUNTIME_METHODS='["cwrap", "ccall", "FS"]' \
            -s TEXTDECODER=1 \
            -s ASSERTIONS=1 \
            --bind \
            --preload-file assets/presets@/presets \
            --preload-file assets/exportedPics@/examples

WASM_FLAGS += -s INITIAL_MEMORY=1024MB
WASM_FLAGS += -s ALLOW_MEMORY_GROWTH=1
WASM_FLAGS += -s MAXIMUM_MEMORY=2048MB
WASM_FLAGS += -fwasm-exceptions

wasm:
	mkdir -p $(WASM_OUT_DIR)
	$(EMCC) $(WASM_BRIDGE) $(CORE_SRCS) $(WASM_FLAGS) -o $(WASM_OUT)

# Node-only preset validator. No image codecs, worker pool, MEMFS or sample assets.
VALIDATOR_OUT_DIR ?= backend/src/wasm
VALIDATOR_SRCS = engine/wasm/validator_bridge.cpp \
    engine/src/validation/pipeline_validator.cpp \
    $(addprefix engine/src/registry/,filter_descriptor.cpp filter_registry.cpp filter_restrictions.cpp init_filter_registry.cpp) \
    $(wildcard engine/src/registry/parameters/*.cpp engine/src/registry/registrations/*.cpp)

.PHONY: wasm-validator
wasm-validator:
	mkdir -p $(VALIDATOR_OUT_DIR)
	$(EMCC) $(VALIDATOR_SRCS) -std=c++17 -O3 -Iengine/include -Iengine/third_party -DBATCHPIX_VALIDATOR_ONLY \
	    -fwasm-exceptions --bind -sENVIRONMENT=node -sFILESYSTEM=0 -sMODULARIZE=1 \
	    -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=262144 -o $(VALIDATOR_OUT_DIR)/validator.mjs
