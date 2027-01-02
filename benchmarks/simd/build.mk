# Use the existing timing callback and the production pool size.
include Makefile
ifndef SIMD
$(error Select SIMD=ON or SIMD=OFF)
endif
WEBP_DIR = $(SIMD_ROOT)/wasm-$(VARIANT)/webp
WASM_OUT_DIR = $(SIMD_ROOT)/simd-study/$(VARIANT)
WASM_FLAGS += -DBATCHPIX_THREAD_BENCHMARK
