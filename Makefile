# ---- CMake wrapper (native + tests) ----
BUILD_DIR ?= build
BUILD_TYPE ?= Release
JOBS ?= 4

# encuentra cmake/ctest en PATH (portable a GitHub Actions y tu PC)
CMAKE  ?= $(shell command -v cmake  2>/dev/null)
CTEST  ?= $(shell command -v ctest  2>/dev/null)

.PHONY: all configure build test run clean cmake_clean wasm

all: build

configure:
	@test -n "$(CMAKE)" || (echo "ERROR: cmake not found in PATH" && exit 127)
	$(CMAKE) -S . -B $(BUILD_DIR) -DCMAKE_BUILD_TYPE=$(BUILD_TYPE)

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
GOLDEN_RUN := BUILD_DIR="$(BUILD_DIR)" node $(GOLDEN_DIR)/run.cjs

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
.PHONY: benchmark vector-report
benchmark: configure
	$(CMAKE) --build $(BUILD_DIR) --target imgengine_benchmark --parallel $(JOBS)
	$(BUILD_DIR)/imgengine_benchmark $(BENCH_ARGS)

vector-report: configure
	python3 engine/benchmarks/vector_report.py $(BUILD_DIR)
