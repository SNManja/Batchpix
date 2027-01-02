# ---- WASM ----
EMCC = em++
WASM_OUT = $(WASM_OUT_DIR)/engine.js
WASM_BRIDGE = engine/wasm/wasm_bridge.cpp

CORE_SRCS = $(filter-out engine/src/pipeline/batch.cpp engine/src/io/histogram_graph.cpp,$(shell find engine/src -name "*.cpp"))

# One processImage coordinator plus up to six row workers.
WASM_POOL_SIZE = 7
WASM_FLAGS = -I$(WASM_OUT_DIR)/generated -std=c++17 -O3 -Iengine/include -Iengine/third_party \
            -pthread \
            -s USE_PTHREADS=1 \
            -s PTHREAD_POOL_SIZE=$(WASM_POOL_SIZE) -DBATCHPIX_WASM_POOL_SIZE=$(WASM_POOL_SIZE) \
            -s MODULARIZE=1 \
            -s EXPORT_NAME='createEngine' \
            -s EXPORTED_RUNTIME_METHODS='["cwrap", "ccall", "FS"]' \
            -s TEXTDECODER=1 \
            -s ASSERTIONS=1 \
            --bind \
            --preload-file assets/presets@/presets

WASM_FLAGS += -s INITIAL_MEMORY=1024MB
WASM_FLAGS += -s ALLOW_MEMORY_GROWTH=1
WASM_FLAGS += -s MAXIMUM_MEMORY=2048MB
WASM_FLAGS += -fwasm-exceptions -ffp-contract=off
ifeq ($(WASM_SIMD),ON)
WASM_FLAGS += -msimd128 -fvectorize -fslp-vectorize
else
WASM_FLAGS += -fno-vectorize -fno-slp-vectorize
endif

WEBP_DIR = $(WASM_OUT_DIR)/webp
WEBP_LIBS = $(WEBP_DIR)/libwebp.a $(WEBP_DIR)/libsharpyuv.a

wasm:
	emcmake $(CMAKE) -S engine/third_party/webp -B $(WEBP_DIR) -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_FLAGS=-pthread -DCMAKE_ARCHIVE_OUTPUT_DIRECTORY=$(abspath $(WEBP_DIR))
	$(CMAKE) --build $(WEBP_DIR) --target webp --parallel $(JOBS)
	mkdir -p $(WASM_OUT_DIR)
	python3 engine/tools/analysis_schema.py $(WASM_OUT_DIR)/generated/analysis/channels.hpp
	$(EMCC) $(WASM_BRIDGE) $(CORE_SRCS) -I$(WEBP_DIR)/_deps/libwebp-src/src $(WEBP_LIBS) $(WASM_FLAGS) -o $(WASM_OUT)

# Node-only preset validator. No image codecs, worker pool, MEMFS or sample assets.
VALIDATOR_OUT_DIR ?= backend/src/wasm
VALIDATOR_SRCS = engine/wasm/validator_bridge.cpp \
    engine/src/validation/pipeline_validator.cpp \
    $(addprefix engine/src/registry/,filter_descriptor.cpp parameter_group.cpp filter_registry.cpp filter_restrictions.cpp init_filter_registry.cpp) \
    $(wildcard engine/src/registry/parameters/*.cpp engine/src/registry/registrations/*.cpp)

.PHONY: wasm-validator
wasm-validator:
	mkdir -p $(VALIDATOR_OUT_DIR)
	$(EMCC) $(VALIDATOR_SRCS) -std=c++17 -O3 -Iengine/include -Iengine/third_party -DBATCHPIX_VALIDATOR_ONLY \
	    -fwasm-exceptions --bind -sENVIRONMENT=node -sFILESYSTEM=0 -sMODULARIZE=1 \
	    -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=262144 -o $(VALIDATOR_OUT_DIR)/validator.mjs
