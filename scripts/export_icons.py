#!/usr/bin/env python3
"""Export the simple rect-and-polygon Auto Playback SVG to PNG without dependencies."""

import math
import re
import struct
import zlib
from pathlib import Path
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parent.parent
SVG_PATH = ROOT / "icons" / "autoplay.svg"
ICON_SIZES = (16, 32, 48, 128)
SCALE = 4


def parse_color(value):
    match = re.fullmatch(r"#([0-9a-fA-F]{6})", value)
    if not match:
        raise ValueError(f"Unsupported SVG fill color: {value}")
    hex_value = match.group(1)
    return tuple(int(hex_value[index:index + 2], 16) for index in (0, 2, 4))


def parse_svg():
    root = ElementTree.parse(SVG_PATH).getroot()
    view_box = [float(part) for part in root.attrib["viewBox"].split()]
    shapes = []

    for element in root:
        tag = element.tag.rsplit("}", 1)[-1]
        fill = parse_color(element.attrib["fill"])
        if tag == "rect":
            shapes.append({
                "type": "rect",
                "x": float(element.attrib["x"]),
                "y": float(element.attrib["y"]),
                "width": float(element.attrib["width"]),
                "height": float(element.attrib["height"]),
                "radius": float(element.attrib.get("rx", "0")),
                "fill": fill
            })
        elif tag == "polygon":
            points = [
                tuple(float(coordinate) for coordinate in point.split(","))
                for point in element.attrib["points"].split()
            ]
            shapes.append({"type": "polygon", "points": points, "fill": fill})
        else:
            raise ValueError(f"Unsupported SVG element: {tag}")
    return view_box, shapes


def in_rounded_rect(x, y, shape):
    left = shape["x"]
    top = shape["y"]
    right = left + shape["width"]
    bottom = top + shape["height"]
    radius = min(shape["radius"], shape["width"] / 2, shape["height"] / 2)
    if not (left <= x <= right and top <= y <= bottom):
        return False
    center_x = min(max(x, left + radius), right - radius)
    center_y = min(max(y, top + radius), bottom - radius)
    return (x - center_x) ** 2 + (y - center_y) ** 2 <= radius ** 2


def in_polygon(x, y, points):
    inside = False
    previous = points[-1]
    for current in points:
        x1, y1 = current
        x2, y2 = previous
        if (y1 > y) != (y2 > y):
            crossing_x = (x2 - x1) * (y - y1) / (y2 - y1) + x1
            if x < crossing_x:
                inside = not inside
        previous = current
    return inside


def render_supersampled(width, height, view_box, shapes):
    view_x, view_y, view_width, view_height = view_box
    pixels = bytearray(width * height * 3)
    for shape in shapes:
        if shape["type"] == "rect":
            bounds = (
                shape["x"], shape["y"],
                shape["x"] + shape["width"], shape["y"] + shape["height"]
            )
        else:
            xs = [point[0] for point in shape["points"]]
            ys = [point[1] for point in shape["points"]]
            bounds = (min(xs), min(ys), max(xs), max(ys))

        left, top, right, bottom = bounds
        start_x = max(0, math.floor((left - view_x) * width / view_width))
        end_x = min(width, math.ceil((right - view_x) * width / view_width))
        start_y = max(0, math.floor((top - view_y) * height / view_height))
        end_y = min(height, math.ceil((bottom - view_y) * height / view_height))

        for pixel_y in range(start_y, end_y):
            y = view_y + (pixel_y + 0.5) * view_height / height
            for pixel_x in range(start_x, end_x):
                x = view_x + (pixel_x + 0.5) * view_width / width
                inside = (
                    in_rounded_rect(x, y, shape)
                    if shape["type"] == "rect"
                    else in_polygon(x, y, shape["points"])
                )
                if inside:
                    offset = (pixel_y * width + pixel_x) * 3
                    pixels[offset:offset + 3] = bytes(shape["fill"])
    return pixels


def downsample(source, width, height, scale):
    output = bytearray(width * height * 3)
    sample_count = scale * scale
    for y in range(height):
        for x in range(width):
            totals = [0, 0, 0]
            for offset_y in range(scale):
                for offset_x in range(scale):
                    source_offset = (
                        ((y * scale + offset_y) * width * scale + x * scale + offset_x) * 3
                    )
                    for channel in range(3):
                        totals[channel] += source[source_offset + channel]
            target_offset = (y * width + x) * 3
            output[target_offset:target_offset + 3] = bytes(
                (total + sample_count // 2) // sample_count for total in totals
            )
    return output


def png_chunk(chunk_type, data):
    payload = chunk_type + data
    return struct.pack(">I", len(data)) + payload + struct.pack(">I", zlib.crc32(payload) & 0xFFFFFFFF)


def write_png(path, size, rgb_pixels):
    rows = bytearray()
    row_length = size * 3
    for row in range(size):
        rows.append(0)
        start = row * row_length
        rows.extend(rgb_pixels[start:start + row_length])

    png_data = b"\x89PNG\r\n\x1a\n"
    png_data += png_chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    png_data += png_chunk(b"IDAT", zlib.compress(bytes(rows), 9))
    png_data += png_chunk(b"IEND", b"")
    path.write_bytes(png_data)


def main():
    view_box, shapes = parse_svg()
    for size in ICON_SIZES:
        large_size = size * SCALE
        rendered = render_supersampled(large_size, large_size, view_box, shapes)
        icon = downsample(rendered, size, size, SCALE)
        destination = ROOT / "icons" / f"autoplay-{size}.png"
        write_png(destination, size, icon)
        print(f"Wrote {destination.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
