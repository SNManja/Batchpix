#include "filters/dithering.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <cmath>

std::vector<std::vector<float>> calcBayerMatrix(int levels){
	std::vector<std::vector<float>> matrix;
	int size = 1 << levels;

	matrix.assign(size, std::vector<float>(size, 0));

	const std::vector<std::vector<float>> off = {{0,2},{3,1}};
	if (levels == 1){
		return off;
	}

	std::vector<std::vector<float>> D_n = calcBayerMatrix(levels-1);
	for (size_t i = 0; i < 2; i++){
		for (size_t j = 0; j < 2; j++){
			for (size_t y = 0; y < D_n.size(); y++){

				for (size_t x = 0; x < D_n.size(); x++){
					const float val = 4 * D_n[y][x] + off[i][j];
					matrix[i * D_n.size() + y][j * D_n.size() + x] = val;
				}

			}
		}
	}

	return matrix;
}

std::vector<std::vector<float>> getBayerMatrix(int levels){
	int totalElems = (1 << levels) * (1 << levels);


	std::vector<std::vector<float>> matrix = calcBayerMatrix(levels);

	for (auto& row : matrix)
		for (auto& x : row)
			x = (x+0.5f) / totalElems;

	return matrix;
}

void bayerDitheringFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {
	const int levels = ctx.read(parameters::bayerLevels);
	const int depth = ctx.read(parameters::depth);
	const bool perceptual = ctx.read(parameters::perceptual);
	const bool shouldClamp = ctx.read(parameters::domain) == "clamp";

	resizeToMatchSrc(src, dst);
	const auto bayerMatrix = getBayerMatrix(levels);
	const int bayerSize = 1 << levels;

	applyPointTransform(src, dst,
		[&bayerMatrix, depth, bayerSize, perceptual, shouldClamp]
		(const image<float>& src, image<float>& dst, int x, int y) {
		const float threshold = bayerMatrix[y % bayerSize][x % bayerSize];
		pixel<float> p = getPixelClamped(src, x, y);

		if (shouldClamp) clampPixel(p);
		if (perceptual) perceptualGamma(p);

		auto ditherChannel = [threshold, depth](float color) {
			float scaled = color * (depth - 1);
			float base = std::floor(scaled);
			float diff = scaled - base;

			return (diff > threshold ? base + 1.0f : base) / (depth - 1);
		};

		p.r = ditherChannel(p.r);
		p.g = ditherChannel(p.g);
		p.b = ditherChannel(p.b);

		if (perceptual) linearizeGamma(p);
		if (shouldClamp) clampPixel(p);
		setPixel(dst, x, y, p);
	});
}
