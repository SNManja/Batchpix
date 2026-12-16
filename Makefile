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
