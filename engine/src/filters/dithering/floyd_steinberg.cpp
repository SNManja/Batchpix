#include "filters/dithering.hpp"
#include "filters/operations/point_transform.hpp"
#include "registry/parameters.hpp"
#include <optional>
#include <random>

void insertError(pixel<float>& p, pixel<float> errorPixel, float errorAmount, float randFactor) {
	p += errorPixel * (errorAmount * randFactor);
}


void floydSteinbergFilter(const image<float>& src, image<float>& dst, const filterContext& ctx) {

    dst=src;
	int h = src.height;
	int w = src.width;

	bool perceptual = ctx.read(parameters::perceptual);
	float errorAmount = ctx.read(parameters::diffusionAmount);
    int depth = ctx.read(parameters::depth);
	const float noiseAmount = ctx.read(parameters::noise);
	const int seed = ctx.read(parameters::noiseSeed);
	bool serpentine = ctx.read(parameters::serpentine);
	std::string domain = ctx.read(parameters::domain);

	// Restart the stream for every image, independently of batch order.
	std::optional<std::mt19937> generator;
	if (noiseAmount > 0.f && errorAmount > 0.f)
		generator.emplace(seed == 0 ? std::random_device{}() : static_cast<unsigned>(seed));

	if(strcmp(domain.c_str(), "clamp") == 0){
		clampImage(dst);
	}
	if (perceptual){
		perceptualGamma(dst);
	}
	for (int y = 0; y < h; y++) {
		bool reverse = (y % 2 != 0) && serpentine; // Filas impares van al revés
    	int dir = reverse ? -1 : 1;
		for (int i = 0; i < w; i++) {
			float randFactor = 1.f;
			if (generator) {
				// Map the top 24 bits explicitly for identical native and WASM samples.
				const float unit = ((*generator)() >> 8) * 0x1p-24f;
				randFactor += (2.f * unit - 1.f) * noiseAmount;
			}
			int x = reverse ? (w - 1 - i) : i;
			pixel<float>* p = pixel_ptr(dst, x, y);
			if (!p) continue;

			float newPixelR = round(p->r * (depth - 1)) / (depth - 1);
			float newPixelG = round(p->g * (depth - 1)) / (depth - 1);
			float newPixelB = round(p->b * (depth - 1)) / (depth - 1);


			float rError = p->r - newPixelR;
			float gError = p->g - newPixelG;
			float bError = p->b - newPixelB;
			pixel<float> errorPixel = { rError, gError, bError };

			setPixel(dst, x, y, {newPixelR, newPixelG, newPixelB});

			int nx = x + dir;
			if (nx >= 0 && nx < w) {
				pixel<float>* pNext = pixel_ptr(dst, nx, y);
				if (pNext) insertError(*pNext, errorPixel, errorAmount, randFactor * 7.0f / 16.0f);
			}

			nx = x - dir;
			int ny = y + 1;
			if (nx >= 0 && nx < w && ny < h) {
				pixel<float>* pBL = pixel_ptr(dst, nx, ny);
				if (pBL) insertError(*pBL, errorPixel, errorAmount, randFactor * 3.0f / 16.0f);
			}

			if (y + 1 < h) {
				pixel<float>* pB = pixel_ptr(dst, x, y + 1);
				if (pB) insertError(*pB, errorPixel, errorAmount, randFactor * 5.0f / 16.0f);
			}

			nx = x + dir;
			if (nx >= 0 && nx < w && ny < h) {
				pixel<float>* pBR = pixel_ptr(dst, nx, ny);
				if (pBR) insertError(*pBR, errorPixel, errorAmount, randFactor * 1.0f / 16.0f);
			}
		}
	}
	if(perceptual){
		linearizeGamma(dst);
	}
	if(strcmp(domain.c_str(), "clamp") == 0){
		clampImage(dst);
	}
}
