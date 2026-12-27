#pragma once
#include "registry/filter_registry.hpp"

// Accesores / helpers usados por el CLI (declaraciones públicas)
std::shared_ptr<FilterDescriptor> getFilterDescriptor(const std::string& name);
void filterList();
void printHelp();
void printHistograms();
