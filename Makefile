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

.PHONY: dist dist_clean serve


# ---- Tailwind (CLI build) ----
TAILWIND_CLI ?= npx --no-install @tailwindcss/cli
TAILWIND_INPUT ?= legacy-frontend/tailwind.css
TAILWIND_OUTPUT ?= $(DIST_DIR)/tailwind.css


dist: wasm
	rm -rf $(DIST_DIR)
	mkdir -p $(DIST_DIR)

	# ---- Tailwind build ----
	$(TAILWIND_CLI) -i $(TAILWIND_INPUT) -o $(TAILWIND_OUTPUT) --minify

	cp -f $(WASM_OUT_DIR)/engine.js   $(DIST_DIR)/
	cp -f $(WASM_OUT_DIR)/engine.wasm $(DIST_DIR)/
	@if [ -f "$(WASM_OUT_DIR)/engine.data" ]; then cp -f $(WASM_OUT_DIR)/engine.data $(DIST_DIR)/; fi
	@if [ -f "$(WASM_OUT_DIR)/engine.worker.js" ]; then cp -f $(WASM_OUT_DIR)/engine.worker.js $(DIST_DIR)/; fi

	cp -f legacy-frontend/index.html $(DIST_DIR)/
	cp -f legacy-frontend/main.js    $(DIST_DIR)/

	cp -r legacy-frontend/ui              $(DIST_DIR)/
	cp -r legacy-frontend/file-processing $(DIST_DIR)/
	@if [ -d "legacy-frontend/vendor" ]; then cp -r legacy-frontend/vendor $(DIST_DIR)/; fi
	
dist_clean:
	rm -rf $(DIST_DIR)

