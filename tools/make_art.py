#!/usr/bin/env python3
"""Little Tab - all art drawn in code with PIL. No AI images, no
downloads. An Iranian food court at dusk: cool evening blue sky
over warm stall lights, lanterns and string lights, terracotta
court floor, stall counters with dishes along the bottom. The cart
is TINY, so the court's everyday mess is drawn BIG relative to it:
giant chair legs, dropped trays, stall counters, spilled drinks.
PIL y is down; the game uses GUI coords (y up), so a GUI point
(x, y) is drawn at PIL (x, 640 - y). Lanes at GUI y 430/320/210
-> PIL y 210/320/430.
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(os.path.dirname(HERE), "art")
os.makedirs(ART, exist_ok=True)

rng = random.Random(20261205)

OUT = (40, 30, 40, 255)
SKY_T = (28, 42, 74, 255)
SKY_M = (70, 70, 110, 255)
SKY_B = (232, 138, 60, 255)
FLOOR = (176, 118, 78, 255)
FLOOR_L = (192, 132, 90, 255)
CURB = (200, 190, 170, 255)
WHITE = (245, 242, 230, 255)
GOLD = (255, 205, 60, 255)
RED = (235, 64, 56, 255)
PINK = (240, 90, 160, 255)
YELLOW = (255, 204, 51, 255)
GREEN = (64, 191, 89, 255)
TEAL = (33, 160, 150, 255)
BLUE = (60, 120, 235, 255)
PURPLE = (150, 90, 210, 255)
ORANGE = (245, 140, 40, 255)
SKIN = (222, 178, 140, 255)
WOOD = (150, 105, 60, 255)
WOOD_D = (110, 74, 40, 255)
BAMBOO = (205, 170, 105, 255)
BAMBOO_D = (160, 125, 70, 255)
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def save(img, name):
    p = os.path.join(ART, name)
    img.save(p, "PNG")
    print("wrote", p, img.size)



def blend(fg, bg, a):
    """Opaque RGBA result of drawing fg (RGB) at alpha a over bg (RGB)."""
    return tuple(int(fg[i] * a / 255 + bg[i] * (1 - a / 255))
                 for i in range(3)) + (255,)


def circle(d, cx, cy, r, fill, outline=None, width=1):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill,
              outline=outline, width=width)


def rrect(d, box, rad, fill, outline=None, width=1):
    d.rounded_rectangle(box, radius=rad, fill=fill, outline=outline, width=width)


def gy(y):
    """GUI y (up) -> PIL y (down)."""
    return 640 - y


def background():
    W, H = 1136, 640
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    # Dusk sky gradient (PIL y 0..140): cool blue up top, warm
    # orange at the horizon.
    for y in range(140):
        t = y / 140
        if t < 0.55:
            u = t / 0.55
            c = tuple(int(SKY_T[i] + (SKY_M[i] - SKY_T[i]) * u) for i in range(3))
        else:
            u = (t - 0.55) / 0.45
            c = tuple(int(SKY_M[i] + (SKY_B[i] - SKY_M[i]) * u) for i in range(3))
        d.line([(0, y), (W, y)], fill=c + (255,))
    # Stars in the upper sky + a crescent moon.
    for _ in range(46):
        x = rng.randint(4, W - 4)
        y = rng.randint(4, 62)
        r = rng.choice([1, 1, 2])
        b = rng.randint(170, 255)
        d.ellipse([x - r, y - r, x + r, y + r],
                  fill=(b, b, int(b * 0.94), 255))
    circle(d, 1020, 48, 26, (250, 240, 200, 255))
    circle(d, 1030, 42, 22, SKY_T)
    # Warm-lit food stalls along the top (PIL y 55..140).
    stalls = [
        (20, (190, 90, 60, 255)),
        (180, (120, 140, 90, 255)),
        (340, (200, 130, 60, 255)),
        (700, (170, 90, 120, 255)),
        (870, (90, 130, 170, 255)),
    ]
    for x0, col in stalls:
        w = 140
        # Stall front with warm glow.
        d.rectangle([x0, 78, x0 + w, 140], fill=col, outline=OUT, width=2)
        # Awning stripes.
        for i in range(5):
            d.rectangle([x0 + i * 28, 62, x0 + (i + 1) * 28, 78],
                        fill=(245, 220, 180, 255) if i % 2 == 0
                        else (200, 70, 50, 255))
        d.polygon([(x0 - 4, 62), (x0 + w + 4, 62), (x0 + w - 4, 52),
                   (x0 + 4, 52)], fill=(200, 70, 50, 255), outline=OUT)
        # Glowing window + dishes on the counter.
        d.rectangle([x0 + 16, 92, x0 + w - 16, 128],
                    fill=(255, 220, 140, 255), outline=OUT, width=2)
        for j, gc in enumerate((RED, YELLOW, GREEN)):
            circle(d, x0 + 34 + j * 36, 112, 9, gc, OUT, 2)
        # Hanging lantern.
        d.line([(x0 + w / 2, 62), (x0 + w / 2, 70)], fill=OUT, width=2)
        circle(d, x0 + w / 2, 78, 7, (255, 190, 90, 255), OUT, 2)
    # String lights across the sky (two swags, warm bulbs).
    for y0, y1, x0, x1 in ((8, 40, 0, 560), (4, 36, 560, 1136)):
        n = 18
        for i in range(n):
            t = i / (n - 1)
            x = x0 + (x1 - x0) * t
            y = y0 + (y1 - y0) * (1 - (2 * t - 1) ** 2) * 0.9
            circle(d, int(x), int(y), 4,
                   (255, 210, 110, 255), (120, 70, 20, 255), 1)
        d.arc([x0, y0 - 30, x1, y1 + 40], 20, 160, fill=OUT, width=2)
    # Divider line under the stalls.
    d.rectangle([0, 132, W, 140], fill=(60, 50, 60, 255))
    # Court floor (PIL y 140..490, GUI 150..500): warm terracotta.
    d.rectangle([0, 140, W, 490], fill=FLOOR)
    # Tile pattern: subtle checker + grout lines (pre-blended opaque:
    # PIL ImageDraw replaces pixels, so a semi-transparent fill would
    # punch a see-through hole to the dark GUI background).
    for ty in range(140, 490, 50):
        d.line([(0, ty), (W, ty)], fill=blend((0, 0, 0), FLOOR, 18), width=2)
    for tx in range(0, W, 70):
        d.line([(tx, 140), (tx, 490)], fill=blend((0, 0, 0), FLOOR, 14), width=2)
    for y0, y1 in ((140, 210), (210, 320), (320, 430), (430, 490)):
        if (y0 // 110) % 2 == 0:
            d.rectangle([0, y0, W, y1], fill=blend((0, 0, 0), FLOOR, 10))
    # Lane dividers (GUI y 375 and 265 -> PIL y 265 and 375).
    for py in (265, 375):
        for x in range(0, W, 64):
            d.rectangle([x, py - 3, x + 38, py + 3], fill=(240, 235, 210, 255))
    # Curbs.
    d.rectangle([0, 140, W, 150], fill=CURB)
    d.rectangle([0, 482, W, 490], fill=CURB)
    # Bottom band: stall counters + dishes (PIL y 490..640).
    d.rectangle([0, 490, W, 640], fill=(140, 95, 60, 255))
    d.rectangle([0, 490, W, 498], fill=(110, 72, 45, 255))
    counters = [
        (60, (235, 90, 90, 255), (255, 255, 255, 255)),
        (330, (90, 180, 120, 255), (255, 240, 150, 255)),
        (620, (120, 140, 235, 255), (255, 255, 255, 255)),
        (900, (240, 160, 60, 255), (200, 60, 60, 255)),
    ]
    for x0, c1, c2 in counters:
        # Awning.
        for i in range(6):
            d.rectangle([x0 + i * 26, 512, x0 + (i + 1) * 26, 532],
                        fill=c1 if i % 2 == 0 else c2)
        d.polygon([(x0 - 4, 512), (x0 + 160, 512), (x0 + 150, 500),
                   (x0 + 6, 500)], fill=c1, outline=OUT)
        # Counter + dishes.
        d.rectangle([x0 + 6, 556, x0 + 150, 596], fill=WOOD, outline=OUT, width=2)
        for j, gc in enumerate((RED, YELLOW, GREEN, ORANGE, PINK)):
            circle(d, x0 + 24 + j * 26, 548, 10, gc, OUT, 2)
        d.line([(x0 + 4, 512), (x0 + 4, 556)], fill=OUT, width=3)
        d.line([(x0 + 152, 512), (x0 + 152, 556)], fill=OUT, width=3)
    # Diner heads along the bottom edge.
    for x in range(10, W, 46):
        col = rng.choice([SKIN, (180, 130, 95, 255), (240, 200, 170, 255)])
        circle(d, x, 622, 12, col, OUT, 2)
        d.arc([x - 12, 608, x + 12, 622], 180, 360,
              fill=rng.choice([OUT, (60, 40, 30, 255), (20, 20, 20, 255)]),
              width=7)
    save(img, "background.png")


def cart():
    """The tiny bamboo cart, 120x76, facing right."""
    W, H = 120, 76
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([6, 68, 114, 74], fill=(0, 0, 0, 90))
    # Wheels: bamboo spokes.
    for cx in (30, 90):
        circle(d, cx, 60, 13, (60, 45, 25, 255), OUT, 2)
        circle(d, cx, 60, 6, BAMBOO, OUT, 2)
        d.line([(cx - 9, 60), (cx + 9, 60)], fill=OUT, width=1)
        d.line([(cx, 51), (cx, 69)], fill=OUT, width=1)
    # Bamboo bed: woven slats.
    rrect(d, [8, 34, 112, 60], 8, BAMBOO, OUT, 3)
    for x in range(14, 110, 12):
        d.line([(x, 36), (x, 58)], fill=BAMBOO_D, width=2)
    d.rectangle([8, 44, 112, 50], fill=BAMBOO_D)
    # Rails.
    d.rectangle([8, 30, 112, 36], fill=BAMBOO, outline=OUT)
    # A little bowl of noodles riding on the cart.
    d.ellipse([52, 18, 76, 34], fill=(240, 235, 220, 255), outline=OUT, width=2)
    d.ellipse([56, 20, 72, 28], fill=(245, 190, 90, 255))
    d.line([(58, 18), (66, 6)], fill=OUT, width=2)
    d.line([(66, 18), (74, 6)], fill=OUT, width=2)
    # Handle at the back + a small lantern on the front.
    d.line([(8, 44), (0, 34)], fill=OUT, width=3)
    circle(d, 110, 40, 5, (255, 190, 90, 255), OUT, 2)
    save(img, "cart.png")


def coin(color, name, star_emboss=True):
    """A dropped coin, 56x76 (floats over the lane)."""
    W, H = 56, 76
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([6, 24, 50, 70], fill=(0, 0, 0, 60))
    circle(d, 28, 24, 22, color, OUT, 3)
    circle(d, 28, 24, 15, color, (120, 80, 20, 255), 2)
    if star_emboss:
        pts = []
        for i in range(10):
            ang = -math.pi / 2 + i * math.pi / 5
            r = 10 if i % 2 == 0 else 4.5
            pts.append((28 + r * math.cos(ang), 24 + r * math.sin(ang)))
        d.polygon(pts, fill=(255, 245, 200, 255))
    # Shine (pre-blended cream: a semi-transparent fill would punch
    # a hole in the opaque coin).
    d.ellipse([16, 8, 26, 20], fill=(255, 246, 205, 255))
    save(img, name)


def dish_kebab():
    """A kebab plate: flat plate, two skewers, 72x72."""
    W, H = 72, 72
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([4, 56, 68, 66], fill=(0, 0, 0, 80))
    # Plate.
    d.ellipse([6, 30, 66, 60], fill=(240, 235, 220, 255), outline=OUT, width=2)
    d.ellipse([12, 34, 60, 56], fill=(250, 245, 235, 255), outline=OUT, width=1)
    # Skewers: sticks with brown kebab cubes.
    for dy in (38, 48):
        d.line([(10, dy), (62, dy)], fill=(120, 80, 40, 255), width=3)
        for cx in (18, 30, 42, 54):
            rrect(d, [cx - 5, dy - 6, cx + 5, dy + 6], 2,
                  (150, 85, 45, 255), OUT, 1)
    # Garnish.
    circle(d, 36, 44, 3, GREEN, OUT, 1)
    circle(d, 50, 40, 3, RED, OUT, 1)
    save(img, "dish_kebab.png")


def dish_noodle():
    """A noodle bowl: bowl, noodle swirls, chopsticks, 72x72."""
    W, H = 72, 72
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([4, 58, 68, 66], fill=(0, 0, 0, 80))
    # Bowl.
    d.pieslice([10, 22, 62, 62], 0, 180, fill=(60, 110, 190, 255), outline=OUT)
    d.rectangle([10, 22, 62, 30], fill=(60, 110, 190, 255), outline=OUT)
    d.ellipse([10, 18, 62, 32], fill=(245, 190, 90, 255), outline=OUT, width=2)
    # Noodle swirls.
    for cx, cy in ((26, 25), (36, 24), (46, 25)):
        d.arc([cx - 6, cy - 4, cx + 6, cy + 4], 0, 360,
              fill=(200, 140, 60, 255), width=2)
    # Chopsticks.
    d.line([(44, 8), (58, 30)], fill=OUT, width=3)
    d.line([(50, 6), (62, 28)], fill=OUT, width=3)
    # Steam.
    d.arc([28, 6, 36, 16], 200, 340, fill=(255, 255, 255, 200), width=2)
    d.arc([40, 4, 48, 14], 200, 340, fill=(255, 255, 255, 200), width=2)
    save(img, "dish_noodle.png")


def spill():
    """A spilled drink, 116x42 - a lake to the tiny cart, with two
    dropped coins glinting inside it."""
    W, H = 116, 42
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([4, 6, 112, 36], fill=(70, 140, 180, 255),
              outline=(150, 205, 235, 255), width=2)
    d.ellipse([16, 12, 100, 30], fill=(100, 170, 205, 255))
    d.ellipse([24, 16, 60, 26], fill=(190, 225, 245, 255))
    for _ in range(4):
        x = rng.randint(20, 95)
        y = rng.randint(14, 28)
        d.ellipse([x, y, x + 10, y + 3], outline=(220, 240, 250, 255), width=1)
    # Two dropped coins glinting in the spill.
    circle(d, 34, 22, 5, GOLD, OUT, 1)
    circle(d, 82, 20, 5, GOLD, OUT, 1)
    save(img, "spill.png")


def chair_leg():
    """A giant chair leg, 56x110 - a wall to the tiny cart."""
    W, H = 56, 110
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([4, 102, 52, 108], fill=(0, 0, 0, 90))
    # Seat edge at the top (the chair above, out of frame).
    d.rectangle([2, 0, 54, 14], fill=WOOD_D, outline=OUT, width=2)
    # Tapered leg.
    d.polygon([(14, 12), (42, 12), (38, 104), (18, 104)],
              fill=WOOD, outline=OUT)
    # Wood grain.
    d.line([(24, 16), (22, 100)], fill=WOOD_D, width=2)
    d.line([(32, 16), (34, 100)], fill=WOOD_D, width=2)
    # Cross rung.
    d.rectangle([8, 62, 48, 70], fill=WOOD_D, outline=OUT, width=2)
    # Foot.
    rrect(d, [14, 98, 42, 106], 3, WOOD_D, OUT, 2)
    save(img, "chair_leg.png")


def tray():
    """A dropped metal tray, 96x62, tipped over with a cup."""
    W, H = 96, 62
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([4, 54, 92, 60], fill=(0, 0, 0, 90))
    # Tilted tray.
    d.polygon([(8, 40), (88, 26), (92, 34), (12, 48)],
              fill=(200, 205, 215, 255), outline=OUT)
    d.polygon([(14, 38), (82, 26), (84, 30), (16, 42)],
              fill=(230, 235, 245, 255))
    # Tipped cup + spoon on the tray.
    d.ellipse([60, 14, 78, 26], fill=(240, 90, 90, 255), outline=OUT, width=2)
    d.line([(66, 26), (72, 34)], fill=OUT, width=2)
    d.line([(20, 34), (34, 44)], fill=(220, 220, 220, 255), width=3)
    circle(d, 34, 44, 3, (220, 220, 220, 255), OUT, 1)
    save(img, "tray.png")


def counter():
    """A stall counter front, 110x70, with dishes on top."""
    W, H = 110, 70
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([4, 62, 106, 68], fill=(0, 0, 0, 90))
    # Counter body.
    rrect(d, [6, 18, 104, 64], 4, WOOD, OUT, 3)
    d.rectangle([6, 18, 104, 26], fill=(190, 150, 90, 255), outline=OUT)
    # Planks.
    for x in range(24, 104, 20):
        d.line([(x, 28), (x, 62)], fill=WOOD_D, width=2)
    # Dishes on top.
    for j, gc in enumerate((RED, YELLOW, GREEN)):
        circle(d, 26 + j * 28, 14, 9, gc, OUT, 2)
    # Small lantern hanging off the side.
    d.line([(104, 22), (108, 14)], fill=OUT, width=2)
    circle(d, 108, 10, 4, (255, 190, 90, 255), OUT, 1)
    save(img, "counter.png")


def diner():
    """A diner at the court edge, arms up, 52x72."""
    W, H = 52, 72
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([6, 66, 46, 70], fill=(0, 0, 0, 80))
    # Arms up (waving).
    d.line([(18, 34), (8, 12)], fill=SKIN, width=5)
    d.line([(34, 34), (44, 12)], fill=SKIN, width=5)
    circle(d, 8, 10, 4, SKIN, OUT, 1)
    circle(d, 44, 10, 4, SKIN, OUT, 1)
    # Body: warm shirt.
    rrect(d, [14, 30, 38, 64], 6, rng.choice([RED, TEAL, ORANGE, PURPLE, GREEN]),
          OUT, 2)
    # Head + hair + smile.
    circle(d, 26, 22, 11, SKIN, OUT, 2)
    d.arc([15, 10, 37, 22], 180, 360, fill=(30, 22, 18, 255), width=6)
    circle(d, 22, 22, 1, (20, 20, 24, 255))
    circle(d, 30, 22, 1, (20, 20, 24, 255))
    d.arc([22, 24, 30, 30], 20, 160, fill=(20, 20, 24, 255), width=2)
    # A small flag in one hand.
    d.line([(44, 12), (44, 2)], fill=OUT, width=1)
    d.polygon([(44, 2), (52, 5), (44, 8)], fill=GOLD)
    save(img, "diner.png")


def title():
    """Stencil-letter title treatment, 560x110: bold letters with a
    dark outline and two thin horizontal cuts across the letter band,
    the way a stencil bridges its counters."""
    W, H = 560, 110
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # Plain Draw (not 'RGBA' mode): the stencil cuts below erase by
    # drawing fully transparent pixels, which only works when Draw
    # replaces pixels instead of blending.
    d = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, 78)
    text = "LITTLE TAB"
    bb = d.textbbox((0, 0), text, font=font, stroke_width=6)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    x = (W - tw) // 2 - bb[0]
    y = (H - th) // 2 - bb[1]
    d.text((x, y), text, font=font, fill=(255, 246, 220, 255),
           stroke_width=6, stroke_fill=(24, 20, 40, 255))
    # Stencil cuts: two clear gaps across the letter band.
    for gy0 in (y + int(th * 0.38), y + int(th * 0.62)):
        d.rectangle([0, gy0, W, gy0 + 4], fill=(0, 0, 0, 0))
    save(img, "title.png")


def star():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        r = 30 if i % 2 == 0 else 13
        pts.append((32 + r * math.cos(ang), 32 + r * math.sin(ang)))
    d.polygon(pts, fill=GOLD, outline=OUT, width=2)
    save(img, "star.png")


def lock():
    img = Image.new("RGBA", (40, 52), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    d.arc([8, 4, 32, 28], 180, 360, fill=OUT, width=5)
    rrect(d, [6, 22, 34, 48], 5, (90, 95, 105, 255), OUT, 3)
    circle(d, 20, 32, 4, GOLD, OUT, 2)
    d.rectangle([18, 34, 22, 42], fill=GOLD, outline=OUT)
    save(img, "lock.png")


def particle():
    img = Image.new("RGBA", (24, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, 'RGBA')
    circle(d, 12, 12, 9, WHITE, OUT, 2)
    circle(d, 12, 12, 4, GOLD)
    save(img, "particle.png")


if __name__ == "__main__":
    background()
    cart()
    coin(GOLD, "coin.png")
    coin((255, 225, 120, 255), "coin_gold.png")
    dish_kebab()
    dish_noodle()
    spill()
    chair_leg()
    tray()
    counter()
    diner()
    title()
    star()
    lock()
    particle()
    print("art done")
