"""Generate exact 8-bit PNG inputs without external fonts, codecs or randomness."""
import argparse
import math
import struct
import zlib
from pathlib import Path


def chunk(name, data):
    return struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(name + data))


def png(width, height, pixel, alpha=False):
    header = struct.pack(">IIBBBBB", width, height, 8, 6 if alpha else 2, 0, 0, 0)
    rows = bytearray()
    for y in range(height):
        rows.append(0)
        for x in range(width):
            rows.extend(pixel(x, y))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
            chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


def gray(v):
    return v, v, v


def rgb(x, y):
    return [(x, 0, 0), (0, x, 0), (0, 0, x), (x, 255-x, x)][y // 48]


def wheel(x, y):
    dx, dy = x - 128, y - 128
    radius = math.isqrt(dx*dx + dy*dy)
    if radius > 128:
        return gray(24)
    hue = math.atan2(-dy, dx) * 3 / math.pi % 6
    return tuple(round(255 * (1 - radius / 128 * max(0, min(1, 2 - abs((hue + k) % 6 - 3)))))
                 for k in (0, 4, 2))


def checker(x, y):
    step = (1, 2, 4, 8, 16, 32)[x // 64]
    return gray(255 * ((x // step + y // step) % 2))


def lines(x, y):
    if x in (0, 256) or y in (0, 192):
        return 255, 0, 0
    on = (x % 5 == 0, y % 5 == 0, (x-y) % 7 == 0, (x+2*y) % 9 == 0)
    return gray(255 * on[(x >= 128) + 2 * (y >= 96)])


# Five-bit rows for each glyph keep the smallest strokes exactly one pixel wide.
FONT = {
    "B": [30,17,17,30,17,17,30], "A": [14,17,17,31,17,17,17],
    "T": [31,4,4,4,4,4,4], "C": [15,16,16,16,16,16,15],
    "H": [17,17,17,31,17,17,17], "P": [30,17,17,30,16,16,16],
    "I": [31,4,4,4,4,4,31], "X": [17,17,10,4,10,17,17],
}


def text(x, y):
    scale = (1, 2, 4, 8)[y // 80]
    col = (x - (400 - 47 * scale) // 2) // scale
    row = (y % 80 - (80 - 7 * scale) // 2) // scale
    ink = (0 <= col < 48 and col % 6 < 5 and 0 <= row < 7 and
           FONT["BATCHPIX"[col // 6]][row] & (16 >> (col % 6)))
    return gray(255 if bool(ink) == (y < 160) else 0)


def noise(x, y):
    # Stateless 32-bit integer mixing, independent of traversal order.
    n = (0xB47C + y * 256 + x) * 0x9E3779B1 & 0xffffffff
    n = ((n ^ (n >> 16)) * 0x85EBCA6B) & 0xffffffff
    n ^= n >> 13
    return gray(n & 255) if y < 128 else (n & 255, n >> 8 & 255, n >> 16 & 255)


def transparency(x, y):
    if y < 64:
        return 255, 90, 0, x
    if y < 128:
        return 0, 180, 255, (0, 1, 127, 128, 254, 255)[x * 6 // 256]
    # Deliberately retain nonzero RGB in fully transparent pixels.
    return (255, 255, 255, 255) if (x-128)**2 + (y-192)**2 <= 52**2 else (255, 0, 128, 0)


def shapes(x, y):
    if (x-96)**2 + (y-90)**2 < 64**2:
        return 255, 65, 32
    if abs(x-222) + abs(y-90) <= 65:
        return 25, 220, 180
    if 155 <= y < 220 and 30 <= x < 290:
        return 32, 100, 255
    return gray(18)


def odd(x, y):
    # Distinct corners and a one-pixel impulse expose edge padding and stride errors.
    if (x, y) == (65, 48):
        return gray(255)
    if x in (0, 130) or y in (0, 96):
        return (255 * (x == 130), 255 * (y == 96), 255 * (x == 0 or y == 0))
    return gray(32)


PATTERNS = {
    "grayscale-ramp": (256, 128, lambda x, y: gray(x)),
    "rgb-gradients": (256, 192, rgb),
    "hue-wheel": (257, 257, wheel),
    "checkerboard": (384, 192, checker),
    "one-pixel-lines": (257, 193, lines),
    "bitmap-text": (400, 320, text),
    "seeded-noise": (256, 256, noise),
    "alpha-edges": (256, 256, transparency, True),
    "geometric-shapes": (320, 240, shapes),
    "odd-borders": (131, 97, odd),
}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    args.directory.mkdir(exist_ok=True, parents=True)
    for name, spec in PATTERNS.items():
        (args.directory / (name + ".png")).write_bytes(png(*spec))
