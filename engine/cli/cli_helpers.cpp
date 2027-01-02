#include "io/format_registry.hpp"
#include <map>
#include <string>
#include "cli_helpers.hpp"
#include <iostream>
#include "registry/filter_registry.hpp"
#include "analysis/channels.hpp"



// usa el registry global
std::shared_ptr<FilterDescriptor> getFilterDescriptor(const std::string& filterName) {
    return getFilterRegistry().getDescriptor(filterName);
}

void filterList() {
    auto& reg = getFilterRegistry();
    auto j = reg.toJson();
    // j es un objeto mapping name -> descriptorJson
    for (auto it = j.begin(); it != j.end(); ++it) {
        const std::string& name = it.key();
        const auto& desc = it.value();
        std::string description = "";
        if (desc.contains("description") && desc["description"].is_string()) {
            description = desc["description"];
        }
        std::cout << name << " - " << description << std::endl;
    }
}

void printHelp() {
    constexpr const char* HELP_TEXT = R"(

=============================================================================================================================================
                                                Image Processing Engine
=============================================================================================================================================

How it works:
-------------
1. Move your images to ./pics
2. Modify pipeline.json with the pipeline of your liking
3. Run the engine with: ./imgengine [--threads auto|N] [--profile]
   --profile prints JSON timings in milliseconds per image, stage and filter to stdout.
   auto (default) uses hardware concurrency. 1 disables row parallelism.
   N must be between 1 and hardware concurrency.
4. Results will be written to ./output

---------------------------------------------------------------------------------------------------------------------------------------------

JSON pipeline format:
--------------------
{
  "pipeline": [
    {
      "filter": "filter_name",
      "params": {
        "param1": "value1",
        "param2": "value2",
            .
            .
            .
      }
    }
  ],
  "statistics": {
    "alpha_mode": "weighted",
    "descriptive": { "channels": ["greyscale"], "percentiles": [5, 50, 95] },
    "histograms": {
      "histogramType1": (bool),
      "histogramType2": (bool),
            .
            .
            .
    }
  },
  "output_prefix": (string),
  "output_suffix": (string),
  "webp_mode": "lossy" (default) | "lossless",
  "webp_quality": (integer) 0 to 100, default 80 (lossy only),
  "jpeg_quality": (integer) 1 to 100, default 90,
  "output_extension": (string) <= "auto")";
    std::cout << HELP_TEXT;
    for (const auto& ext : image_io::ImageFormatRegistry::instance().outputExtensions())
        std::cout << " | \"" << ext << "\"";
    const char* helpEnd = R"(
}

Notes:
------
- Filters are applied sequentially in the order they appear in the pipeline.
- The JSON pipeline is the only supported external API.
- All images are processed as [0,1] linearized HDR pipeline.
- Histogram support. Calculated at the end of the pipeline before output.

---------------------------------------------------------------------------------------------------------------------------------------------

Info commands:
--------------
- --help : Displays this help message.
- --list : Lists all available filters, with their respective descriptions and parameters.
- --histograms: List all available histograms and output format
)";
    std::puts(helpEnd);
}


void printHistograms(){

    printf("\nAvailable histograms:\n");
    printf("-----------------------\n");
    for (const auto& [name, description] : analysis::channels) {
        printf("- %s: %s\n", name, description);
    }
    constexpr const char* HELP_TEXT = R"(

---------------------------------------------------------------------------------------------------------------------------------------------

Output format:
--------------
Histogram output can be seen in ./output/stats/ directory

The format is:
{
    "alpha_mode": "weighted",
    "histogramName1": [value0, value1, ..., value255],
    "histogramName2": [value0, value1, ..., value255],
    "histogramName3": [value0, value1, ..., value255]
        .
        .
        .
}

---------------------------------------------------------------------------------------------------------------------------------------------

statistics.alpha_mode controls color frequencies. Weighted (default) counts
fractional pixel coverage. Use "visible" to skip zero opacity, "raw" to count
all pixels, or "composite" to use background_color before output gamma.
The alpha channel always counts original opacity from 0 to 255.

To save a brightness and contrast summary without PNG plots, use
"statistics": { "descriptive": { "channels": ["greyscale"] } }
Choose any of the channel names above. Optional percentiles are distinct
whole numbers between 0 and 100. You can request plots and metrics together.

)";

    std::puts(HELP_TEXT);

}