import io
import struct
import unittest

from compare import compare_rgb


class FloatComparisonTests(unittest.TestCase):
    def test_signed_zero_in_second_filter(self):
        # A numeric equality check would miss this one-bit difference.
        pixels = bytes(2 * 3 * 12)
        changed = pixels[:-4] + struct.pack("=f", -0.0)
        result = compare_rgb(io.BytesIO(pixels * 2), io.BytesIO(pixels + changed),
                             ["first", "second"], 2, 3)
        self.assertEqual(result, {"second": "(1, 2) B"})

    def test_block_boundary_inside_pixel(self):
        size = 12 * 90000
        pixels = bytes(size)
        changed = bytearray(pixels)
        changed[1 << 20] = 1
        result = compare_rgb(io.BytesIO(pixels), io.BytesIO(changed), ["test"], 300, 300)
        self.assertEqual(result, {"test": "(81, 291) G"})

    def test_rejects_wrong_length(self):
        for size in (11, 13):
            with self.subTest(size=size), self.assertRaises(ValueError):
                compare_rgb(io.BytesIO(bytes(size)), io.BytesIO(bytes(12)), ["test"], 1, 1)


if __name__ == "__main__":
    unittest.main()
