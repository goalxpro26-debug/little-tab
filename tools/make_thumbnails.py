#!/usr/bin/env python3
"""Little Tab - GD thumbnails from a real gameplay screenshot.
Rules enforced: JPG only; exact sizes 512x384 / 512x512 / 200x120 /
1280x720 / 1280x550; no squeezing (crops match target aspect exactly);
200x120 and 1280x550 have NO text, logo, or buttons; main sizes carry
large bold stencil-style title text; no IP (all original art).
Usage: python3 tools/make_thumbnails.py [source.png]
Default source: verify/04-play-jump.png (mid-play, mission banner
already expired, cart + coins + a dish + a tray visible, the
"CLOSE! +15" near-miss popup at ~(230,185) is avoided by the
no-text crops).
Layout (page coords, PNG y down = 640 - GUI y): HUD strip y 0-55,
stalls/lanterns y 55-140, court floor y 140-480, stall counters y
480-610, hint line y 616-635. On-screen buttons: UP x 25-115
y 490-560, DOWN x 25-115 y 570-635, JUMP x 1020-1110 y 490-560.
Player cart x ~220. The 512 sizes crop the left-center (cart +
coins + dishes) and end above the hint line; their titles sit over
the dark court floor. The wide sizes crop the full court; the
1280x720 title sits over the floor, the 1280x550 has no title and
starts below the near-miss popup.
"""
import sys
import os
from PIL import Image, ImageDraw, ImageFont

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)


def crop_exact(im, box, tw, th):
    """Crop `box` (x0,y0,x1,y1) adjusted to exactly tw:th aspect, centred."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    want = tw / th
    if w / h > want:
        nw = int(h * want)
        cx = (x0 + x1) // 2
        x0, x1 = cx - nw // 2, cx + nw // 2
    else:
        nh = int(w / want)
        cy = (y0 + y1) // 2
        y0, y1 = cy - nh // 2, cy + nh // 2
    return im.crop((x0, y0, x1, y1)).resize((tw, th), Image.LANCZOS)


def add_title(im, lines, y_frac, scale=1.0):
    """Large bold stencil-style title: white letters with a dark
    outline and two thin horizontal cuts across the letter band,
    centred at y_frac."""
    d = ImageDraw.Draw(im)
    W, H = im.size
    fs = int(W * 0.115 * scale)
    font = ImageFont.truetype(FONT, fs)
    while True:
        widths = [d.textbbox((0, 0), ln, font=font,
                             stroke_width=max(2, fs // 12))[2] for ln in lines]
        if max(widths) <= int(W * 0.92) or fs <= 10:
            break
        fs = int(fs * 0.92)
        font = ImageFont.truetype(FONT, fs)
    lh = int(fs * 1.25)
    total = lh * len(lines)
    y = int(H * y_frac - total / 2)
    for line in lines:
        bb = d.textbbox((0, 0), line, font=font, stroke_width=max(2, fs // 12))
        tw = bb[2] - bb[0]
        x = (W - tw) / 2
        d.text((x, y), line, font=font, fill=(255, 246, 220),
               stroke_width=max(2, fs // 12), stroke_fill=(24, 20, 40))
        # Stencil cuts across the letter band (sample the backdrop
        # colour from just above the text so the cuts blend in).
        for gy in (y + int(fs * 0.38), y + int(fs * 0.62)):
            cut = im.crop((0, max(0, y - 6), W, max(1, y - 2))).resize((W, 3))
            im.paste(cut, (0, gy))
        y += lh
    return im


def save(im, path):
    im.convert('RGB').save(path, 'JPEG', quality=90)
    print('wrote', path, im.size)


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        PROJ, 'verify', '04-play-jump.png')
    im = Image.open(src).convert('RGB')
    out = os.path.join(PROJ, 'dist', 'gd-upload')
    os.makedirs(out, exist_ok=True)
    jobs = [
        # Cart + coins + dishes + floor, left-center. Starts y=60 so
        # the HUD (ends y=55) is excluded; ends y=540 so the hint
        # line (y 616) is excluded; x starts at 130 so the UP/DOWN
        # buttons are excluded. Title over the EMPTY floor between
        # the lanes (y_frac 0.47), not over the cart.
        ('thumbnail_512x384.jpg', (130, 60, 770, 540), 512, 384,
         ['LITTLE TAB'], 0.47, 0.7),
        # Cart + coins, exact 1:1. Box shifted left so the cart is
        # not cut at the edge. Title over the floor.
        ('thumbnail_512x512.jpg', (140, 60, 620, 540), 512, 512,
         ['LITTLE TAB'], 0.47, 0.7),
        # Floor band with cart + a coin, no text: starts y=200 so
        # the "CLOSE! +15" popup (y ~185) is excluded; x starts at
        # 130 so the UP/DOWN buttons are excluded; ends y=560 so
        # the hint line is excluded.
        ('thumbnail_200x120.jpg', (130, 200, 730, 560), 200, 120,
         None, 0, 1.0),
        # Near-full court: stalls, cart, coins, dishes, counters.
        # x 130-1000 so the UP/DOWN (x <115) and JUMP (x >1020)
        # buttons are fully excluded; ends y=549 so the hint line
        # (y 616) is excluded. Title over the empty floor.
        ('thumbnail_1280x720.jpg', (130, 60, 1000, 549), 1280, 720,
         ['LITTLE TAB'], 0.47, 0.7),
        # Court band with cart + coins + dishes, no title: starts
        # y=200 so the "CLOSE! +15" popup is excluded; x ends at
        # 1000 so the JUMP button (x 1020+) is excluded; ends y=574
        # so the hint line is excluded.
        ('thumbnail_1280x550.jpg', (130, 200, 1000, 574), 1280, 550,
         None, 0, 1.0),
    ]
    for name, box, tw, th, title, y_frac, scale in jobs:
        img = crop_exact(im, box, tw, th)
        if title:
            img = add_title(img, title, y_frac, scale=scale)
        save(img, os.path.join(out, name))


if __name__ == '__main__':
    main()
