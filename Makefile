# ---- CMake wrapper (native + tests) ----
SIMD_ROOT ?= build
ifeq ($(origin SIMD),undefined)
BUILD_DIR ?= build
WASM_OUT_DIR ?= build/web
NATIVE_SIMD := ON
WASM_SIMD := OFF
else
ifneq ($(SIMD),ON)
ifneq ($(SIMD),OFF)
$(error SIMD must be ON or OFF)
endif
endif
VARIANT := $(if $(filter ON,$(SIMD)),simd,scalar)
BUILD_DIR ?= $(SIMD_ROOT)/native-$(VARIANT)
WASM_OUT_DIR ?= $(SIMD_ROOT)/wasm-$(VARIANT)
NATIVE_SIMD := $(SIMD)
WASM_SIMD := $(SIMD)
endif
BUILD_TYPE ?= Release
JOBS ?= 4

# encuentra cmake/ctest en PATH (portable a GitHub Actions y tu PC)
CMAKE  ?= $(shell command -v cmake  2>/dev/null)
CTEST  ?= $(shell command -v ctest  2>/dev/null)

.PHONY: all configure build test run clean cmake_clean wasm

all: build

configure:
	@test -n "$(CMAKE)" || (echo "ERROR: cmake not found in PATH" && exit 127)
	$(CMAKE) -S . -B $(BUILD_DIR) -DCMAKE_BUILD_TYPE=$(BUILD_TYPE) -DBATCHPIX_SIMD=$(NATIVE_SIMD)

build: configure
	$(CMAKE) --build $(BUILD_DIR) --parallel $(JOBS)

test: build
	@test -n "$(CTEST)" || (echo "ERROR: ctest not found in PATH (install CMake/CTest)" && exit 127)
	$(CTEST) --test-dir $(BUILD_DIR) --output-on-failure

run: build
	./$(BUILD_DIR)/imgengine

clean: cmake_clean
cmake_clean:
	rm -rf $(BUILD_DIR)


include engine/wasm/build.mk

DIST_DIR ?= ./backend/dist

.PHONY: dist dist_clean

dist: wasm wasm-validator
	cp $(WASM_OUT_DIR)/engine.js $(WASM_OUT_DIR)/engine.wasm $(WASM_OUT_DIR)/engine.data frontend/wasm/
	npm run build
	rm -rf $(DIST_DIR)
	mkdir -p $(DIST_DIR)
	cp -R frontend/dist/. $(DIST_DIR)/

dist_clean:
	rm -rf $(DIST_DIR)

# Visual regression checks. CI runs the native and freshly built WASM halves separately.
GOLDEN_DIR := engine/tests/golden
ifdef SIMD
golden-test golden-update golden-probe: wasm
GOLDEN_BUNDLE := WASM_DIR="$(abspath $(WASM_OUT_DIR))"
endif
GOLDEN_RUN := BUILD_DIR="$(BUILD_DIR)" $(GOLDEN_BUNDLE) node $(GOLDEN_DIR)/run.cjs

.PHONY: golden-test golden-update golden-probe golden-deps
golden-deps: $(GOLDEN_DIR)/node_modules/.golden-installed
	node --test $(GOLDEN_DIR)/compare.test.cjs

$(GOLDEN_DIR)/node_modules/.golden-installed: $(GOLDEN_DIR)/package-lock.json $(GOLDEN_DIR)/package.json
	npm ci --prefix $(GOLDEN_DIR) --ignore-scripts --no-audit --no-fund
	@touch $@

golden-test: build golden-deps
	$(GOLDEN_RUN)

golden-update: build golden-deps
	$(GOLDEN_RUN) --update

golden-probe: build golden-deps
	@status=0; $(GOLDEN_RUN) --probe || status=$$?; test "$$status" = 1
	$(GOLDEN_RUN)

BENCH_ARGS ?= 1920 1080 1 9
.PHONY: benchmark benchmark-build benchmark-compare vector-report
benchmark-build: configure
	$(CMAKE) --build $(BUILD_DIR) --target imgengine_benchmark --parallel $(JOBS)

benchmark: benchmark-build
	$(BUILD_DIR)/imgengine_benchmark $(BENCH_ARGS)

benchmark-compare:
	$(MAKE) benchmark-build SIMD=OFF BUILD_DIR="$(SIMD_ROOT)/native-scalar"
	$(MAKE) benchmark-build SIMD=ON BUILD_DIR="$(SIMD_ROOT)/native-simd"
	python3 engine/benchmarks/compare.py "$(SIMD_ROOT)" $(BENCH_ARGS)

vector-report: configure
	python3 engine/benchmarks/vector_report.py $(BUILD_DIR)
