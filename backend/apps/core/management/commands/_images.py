"""Генерация демо-изображений в стиле макетов: фасады, интерьеры, планировки."""
import io
import random

from PIL import Image, ImageDraw, ImageFilter

SKIES = [(220, 228, 238), (214, 226, 232), (230, 232, 236), (222, 230, 226)]
FACADES = [(198, 184, 166), (186, 188, 196), (210, 200, 182), (176, 182, 190), (204, 192, 172), (190, 176, 160)]
WINDOWS = [(140, 146, 156), (132, 142, 160), (156, 158, 162), (120, 132, 150)]
GREENS = [(146, 160, 128), (132, 150, 116), (156, 168, 140)]


def _jpeg(img):
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=82)
    return buf.getvalue()


def facade(seed, w=1280, h=960):
    r = random.Random(seed)
    img = Image.new("RGB", (w, h), r.choice(SKIES))
    d = ImageDraw.Draw(img)
    fc = r.choice(FACADES)
    top = int(h * r.uniform(0.12, 0.28))
    left, right = int(w * r.uniform(0.0, 0.08)), int(w * r.uniform(0.92, 1.0))
    d.rectangle([left, top, right, h], fill=fc)
    cols, rows = r.choice([6, 7, 8]), r.choice([5, 6, 7])
    gx = (right - left) / cols
    gy = (h - top) / (rows + 0.6)
    win = r.choice(WINDOWS)
    for i in range(cols):
        for j in range(rows):
            x0 = left + i * gx + gx * 0.2
            y0 = top + j * gy + gy * 0.3
            shade = tuple(max(0, c - r.choice([0, 0, 12, 24])) for c in win)
            d.rounded_rectangle([x0, y0, x0 + gx * 0.6, y0 + gy * 0.5], radius=6, fill=shade)
    ground = int(h * 0.86)
    d.rectangle([0, ground, w, h], fill=tuple(int(c * 0.82) for c in r.choice(GREENS)))
    for _ in range(r.randint(2, 4)):
        cx = r.choice([r.randint(-80, 140), r.randint(w - 140, w + 80)])
        rad = r.randint(120, 200)
        d.ellipse([cx - rad, ground - rad * 0.9, cx + rad, ground + rad * 1.1], fill=r.choice(GREENS))
    return _jpeg(img.filter(ImageFilter.GaussianBlur(0.6)))


def interior(seed, w=1280, h=960):
    r = random.Random(seed)
    wall = r.choice([(236, 232, 226), (228, 230, 234), (240, 236, 228)])
    img = Image.new("RGB", (w, h), wall)
    d = ImageDraw.Draw(img)
    floor_y = int(h * 0.68)
    d.rectangle([0, floor_y, w, h], fill=r.choice([(196, 168, 136), (178, 150, 120), (210, 190, 166)]))
    wx = r.randint(120, 520)
    d.rounded_rectangle([wx, 120, wx + 420, floor_y - 120], radius=12, fill=(214, 228, 240))
    d.line([wx + 210, 120, wx + 210, floor_y - 120], fill=wall, width=10)
    sofa = r.choice([(120, 130, 146), (150, 140, 126), (110, 124, 118)])
    sx = r.randint(560, 760)
    d.rounded_rectangle([sx, floor_y - 170, sx + 440, floor_y + 20], radius=24, fill=sofa)
    d.rounded_rectangle([sx + 20, floor_y - 230, sx + 420, floor_y - 120], radius=24,
                        fill=tuple(c + 14 for c in sofa))
    d.ellipse([200, floor_y + 60, 480, floor_y + 140], fill=(160, 150, 138))
    d.rectangle([900, 140, 1040, 300], fill=(198, 186, 170))
    return _jpeg(img.filter(ImageFilter.GaussianBlur(0.8)))


def plan(seed, w=1280, h=960):
    r = random.Random(seed)
    img = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = 140, 120, w - 140, h - 120
    d.rectangle([x0, y0, x1, y1], outline=(0, 0, 0), width=10)
    split = r.randint(int(w * 0.42), int(w * 0.58))
    d.line([split, y0, split, y1], fill=(0, 0, 0), width=8)
    mid = r.randint(int(h * 0.42), int(h * 0.58))
    d.line([x0, mid, split, mid], fill=(0, 0, 0), width=8)
    d.line([split, mid + 60, x1, mid + 60], fill=(0, 0, 0), width=8)
    for (a, b) in [((split - 4, mid - 160), (split + 4, mid - 60)), ((x0 + 200, mid - 4), (x0 + 300, mid + 4))]:
        d.rectangle([a, b], fill=(255, 255, 255))
    d.rectangle([x1 - 260, y0 - 6, x1 - 80, y0 + 6], fill=(255, 89, 0))
    return _jpeg(img)


def avatar_bg(seed, w=600, h=600):
    r = random.Random(seed)
    img = Image.new("RGB", (w, h), (243, 243, 247))
    d = ImageDraw.Draw(img)
    c = r.choice([(198, 184, 166), (186, 188, 196), (176, 182, 190)])
    d.ellipse([170, 110, 430, 370], fill=c)
    d.ellipse([90, 380, 510, 760], fill=c)
    return _jpeg(img)
