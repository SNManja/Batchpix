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
list(REMOVE_ITEM CORE_SOURCES "${CMAKE_CURRENT_SOURCE_DIR}/src/main.cpp")

find_package(Threads REQUIRED)
add_library(imgengine_core STATIC ${CORE_SOURCES})
target_include_directories(imgengine_core PUBLIC include third_party)
target_compile_options(imgengine_core PRIVATE -O3)
target_link_libraries(imgengine_core PUBLIC Threads::Threads)

add_executable(imgengine src/main.cpp)
target_link_libraries(imgengine PRIVATE imgengine_core)
target_compile_options(imgengine PRIVATE -O3)

if(BUILD_TESTING)
    set(CATCH_DIR "${REPO_ROOT}/external/catch2")
    add_subdirectory("${CATCH_DIR}" "${CMAKE_CURRENT_BINARY_DIR}/catch2")
    add_subdirectory(tests)
endif()
