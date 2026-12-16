file(GLOB_RECURSE TEST_SOURCES CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/*_test.cpp")
add_executable(imgengine_tests ${TEST_SOURCES})
target_compile_definitions(imgengine_tests PRIVATE
    TEST_FIXTURES="${CMAKE_CURRENT_SOURCE_DIR}/fixtures/pipelines"
    TEST_IMAGES="${REPO_ROOT}/pics"
    TEST_OUTPUT="${CMAKE_BINARY_DIR}/test_output"
)
target_link_libraries(imgengine_tests PRIVATE imgengine_core Catch2::Catch2WithMain)
target_compile_options(imgengine_tests PRIVATE -O3)
include("${CATCH_DIR}/extras/Catch.cmake")
catch_discover_tests(imgengine_tests WORKING_DIRECTORY "${REPO_ROOT}")
