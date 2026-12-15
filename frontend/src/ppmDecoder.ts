export type Ppm = {
	width: number;
	height: number;
	max: number;
	rgb: Uint8Array;
};

const whitespace = (byte: number) => byte === 32 || (byte >= 9 && byte <= 13);

function sampleAt(rgb: Uint8Array, offset: number, bytesPerSample: number) {
	return bytesPerSample === 1 ? rgb[offset] : rgb[offset] * 256 + rgb[offset + 1];
}

export function parsePpm(bytes: Uint8Array): Ppm {
	if (bytes[0] !== 80 || bytes[1] !== 54 || !whitespace(bytes[2])) {
		throw new Error("Expected a binary P6 image.");
	}

	let pos = 2;
	function readNumber() {
		while (pos < bytes.length) {
			if (whitespace(bytes[pos])) pos++;
			else if (bytes[pos] === 35) {
				while (pos < bytes.length && bytes[pos] !== 10 && bytes[pos] !== 13) pos++;
			} else break;
		}

		let value = 0;
		while (bytes[pos] >= 48 && bytes[pos] <= 57) {
			value = value * 10 + bytes[pos++] - 48;
		}
		if (!Number.isSafeInteger(value) || value < 1 || !whitespace(bytes[pos])) {
			throw new Error("Invalid P6 header.");
		}
		return value;
	}

	const width = readNumber();
	const height = readNumber();
	const max = readNumber();
	if (max > 65535) throw new Error("Invalid P6 maximum sample value.");

	// Consume exactly one separator. The first pixel can itself start with whitespace or '#'.
	const bytesPerSample = max > 255 ? 2 : 1;
	const size = width * height * 3 * bytesPerSample;
	if (bytes[pos++] === 13 && bytes[pos] === 10 && bytes.length - pos === size + 1) pos++;
	const rgb = bytes.subarray(pos);
	if (rgb.length !== size) throw new Error("P6 pixel data does not match the image dimensions.");
	if (max !== 255 && max !== 65535) {
		for (let i = 0; i < rgb.length; i += bytesPerSample) {
			const sample = sampleAt(rgb, i, bytesPerSample);
			if (sample > max) throw new Error("P6 sample exceeds the declared maximum.");
		}
	}
	return { width, height, max, rgb };
}

export async function ppmPreview({ width, height, max, rgb }: Ppm): Promise<Blob> {
	// Bound the temporary RGBA buffer without resizing the engine input.
	const scale = Math.min(1, 2048 / Math.max(width, height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas unavailable.");
	const image = ctx.createImageData(canvas.width, canvas.height);
	const bytesPerSample = max > 255 ? 2 : 1;
	let dest = 0;
	for (let y = 0; y < canvas.height; y++) {
		const row = Math.floor(y * height / canvas.height) * width;
		for (let x = 0; x < canvas.width; x++) {
			let src = (row + Math.floor(x * width / canvas.width)) * 3 * bytesPerSample;
			for (let c = 0; c < 3; c++) {
				const sample = sampleAt(rgb, src, bytesPerSample);
				src += bytesPerSample;
				image.data[dest++] = sample * 255 / max;
			}
			image.data[dest++] = 255;
		}
	}
	ctx.putImageData(image, 0, 0);
	return new Promise((resolve, reject) => {
		canvas.toBlob(blob => {
			canvas.width = canvas.height = 0;
			if (blob) resolve(blob);
			else reject(new Error("Could not encode the PPM preview."));
		}, "image/png");
	});
}
