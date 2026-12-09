"""Render the 1200 × 630 ManaScout social image using Pillow and DejaVu Sans."""
import argparse
from math import hypot
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


WIDTH, HEIGHT = 1200, 630
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "assets/img/manascout-share.png"


def font(name, size):
    return ImageFont.truetype(f"DejaVuSans{name}.ttf", size)


def card(colour, angle, foil):
    width, height = 224, 312
    tile = Image.new("RGBA", (width, height))
    draw = ImageDraw.Draw(tile)
    draw.rounded_rectangle((1, 1, width - 2, height - 2), 17, fill="#151219", outline=colour, width=2)
    draw.rounded_rectangle((13, 14, width - 14, height - 15), 11, outline="#6f495a", width=1)
    draw.rounded_rectangle((23, 48, width - 24, 222), 6, fill="#281b30", outline="#493348", width=1)
    centre_x, centre_y = width // 2, 135
    for radius in (28, 47, 67):
        draw.polygon([(centre_x, centre_y - radius), (centre_x + radius, centre_y),
                      (centre_x, centre_y + radius), (centre_x - radius, centre_y)], outline=colour, width=1)
    draw.ellipse((centre_x - 5, centre_y - 5, centre_x + 5, centre_y + 5), fill=colour)
    for y, end in [(29, 106), (240, 161), (255, 149), (269, 172), (286, 87)]:
        draw.line((25, y, end, y), fill="#986679", width=2)
    if foil:
        light = Image.new("RGBA", tile.size)
        streak = ImageDraw.Draw(light)
        for offset, brush in enumerate(((119, 191, 186), (141, 131, 206), (205, 128, 159), (228, 196, 136))):
            left = -89 + offset * 55
            streak.polygon([(left, height), (left + 58, height), (left + 253, 0), (left + 195, 0)],
                           fill=(*brush, 43))
        light.putalpha(Image.composite(light.getchannel("A"), Image.new("L", tile.size), tile.getchannel("A")))
        tile = Image.alpha_composite(tile, light)
    return tile.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)


def render(output):
    image = Image.new("RGBA", (WIDTH, HEIGHT))
    image.putdata([
        (14 + int(glow * 43), 12 + int(glow * 17), 17 + int(glow * 34), 255)
        for y in range(HEIGHT) for x in range(WIDTH)
        for glow in [max(0, 1 - hypot((x - 877) / 645, (y - 280) / 486)) ** 2]
    ])
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((29, 29, WIDTH - 30, HEIGHT - 30), 32, outline="#48343e", width=2)
    draw.line((72, 483, 1130, 483), fill="#503843", width=1)
    image.alpha_composite(card("#9b6878", 13, False), (720, 86))
    image.alpha_composite(card("#e5a393", -12, True), (869, 123))
    draw = ImageDraw.Draw(image)
    draw.text((72, 82), "ManaScout", font=font("-Bold", 36), fill="#e9a2ad")
    draw.text((67, 173), "Find the card.", font=font("-Bold", 63), fill="#fbf1eb")
    draw.text((67, 254), "Find your favourite", font=font("-Bold", 58), fill="#fbf1eb")
    draw.text((67, 325), "printing.", font=font("-Bold", 58), fill="#fbf1eb")
    draw.text((72, 518), "MTG artwork, printings and foil comparisons", font=font("", 26), fill="#e6cfda")
    draw.text((1129, 518), "manascout.co.uk", font=font("-Bold", 20), fill="#e9a2ad", anchor="ra")
    image.convert("RGB").save(output, optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    render(parser.parse_args().output)
