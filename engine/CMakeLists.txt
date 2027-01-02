cmake_minimum_required(VERSION 3.20)
project(ImageProcessingEngine LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)
add_compile_options(-Wall)
include(CTest)

# Keep the existing build/imgengine and build/imgengine_tests entry points.
set(CMAKE_RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}")
set(CMAKE_ARCHIVE_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}")
get_filename_component(REPO_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/.." ABSOLUTE)

file(GLOB_RECURSE CORE_SOURCES CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/src/*.cpp")

find_package(Threads REQUIRED)
add_subdirectory(third_party/webp EXCLUDE_FROM_ALL)
find_package(Python3 REQUIRED COMPONENTS Interpreter)
set(ANALYSIS_HEADER "${CMAKE_CURRENT_BINARY_DIR}/generated/analysis/channels.hpp")
add_custom_command(OUTPUT "${ANALYSIS_HEADER}"
    COMMAND Python3::Interpreter "${CMAKE_CURRENT_SOURCE_DIR}/tools/analysis_schema.py" "${ANALYSIS_HEADER}"
    DEPENDS tools/analysis_schema.py schemas/analysis.schema.json
    VERBATIM)
add_library(imgengine_core STATIC ${CORE_SOURCES} "${ANALYSIS_HEADER}")
target_include_directories(imgengine_core PUBLIC include third_party "${CMAKE_CURRENT_BINARY_DIR}/generated")
target_compile_options(imgengine_core PRIVATE -O3)
option(BATCHPIX_SIMD "Enable automatic vectorization of the image engine" ON)
if(CMAKE_CXX_COMPILER_ID STREQUAL "GNU")
    target_compile_options(imgengine_core PRIVATE
        $<IF:$<BOOL:${BATCHPIX_SIMD}>,-ftree-vectorize,-fno-tree-vectorize>)
elseif(CMAKE_CXX_COMPILER_ID MATCHES "Clang")
    if(BATCHPIX_SIMD)
        target_compile_options(imgengine_core PRIVATE -fvectorize -fslp-vectorize)
    else()
        target_compile_options(imgengine_core PRIVATE -fno-vectorize -fno-slp-vectorize)
    endif()
else()
    message(WARNING "BATCHPIX_SIMD is unsupported by ${CMAKE_CXX_COMPILER_ID}")
endif()
# Match WASM rounding at pixel boundaries even on CPUs with FMA.
if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
    target_compile_options(imgengine_core PRIVATE -ffp-contract=off)
endif()
target_link_libraries(imgengine_core PUBLIC Threads::Threads PRIVATE webp)

add_executable(imgengine cli/main.cpp cli/cli_helpers.cpp cli/args_parser.cpp)
target_link_libraries(imgengine PRIVATE imgengine_core)
target_compile_options(imgengine PRIVATE -O3)

if(BUILD_TESTING)
    set(CATCH_DIR "${REPO_ROOT}/external/catch2")
    add_subdirectory("${CATCH_DIR}" "${CMAKE_CURRENT_BINARY_DIR}/catch2")
    add_subdirectory(tests)
endif()

add_executable(imgengine_benchmark EXCLUDE_FROM_ALL benchmarks/filters.cpp)
target_link_libraries(imgengine_benchmark PRIVATE imgengine_core)
