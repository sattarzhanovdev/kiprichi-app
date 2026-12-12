"""Картинки меток для карты (Яндекс MapKit показывает метку только как изображение).

Стиль повторяет PriceMarker приложения: белая плашка с точкой и ценой, активная — тёмная,
группа — кружок с числом. Рисуется в 3x, приложение задаёт масштаб 1/3.
"""
from functools import lru_cache
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = Path(__file__).with_name("data") / "fonts" / "Manrope_600SemiBold.ttf"
EMBER, EMBER_TINT, CARBON, PAPER, LINE, INK = "#E98936", "#F8E0CB", "#15191E", "#FFFFFF", "#D4CEC6", "#000000"
STYLES = {"price", "active", "group", "pin"}
S = 3  # масштаб рисования


@lru_cache(maxsize=1)
def _font():
    return ImageFont.truetype(str(FONT), 11 * S)


def _shadow(size, box, radius):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    x0, y0, x1, y1 = box
    ImageDraw.Draw(layer).rounded_rectangle((x0, y0 + S, x1, y1 + S), radius, fill=(0, 7, 16, 40))
    return layer.filter(ImageFilter.GaussianBlur(2 * S))


@lru_cache(maxsize=2048)
def render(label: str, style: str) -> bytes:
    label = (label or "")[:16]
    pad = 4 * S  # место под тень
    if style == "pin":
        d = 26 * S
        w = h = d + 2 * pad
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        box = (pad, pad, pad + d, pad + d)
        img.alpha_composite(_shadow((w, h), box, d // 2))
        draw = ImageDraw.Draw(img)
        draw.ellipse(box, fill=EMBER, outline=PAPER, width=3 * S)
        c, r = pad + d // 2, 3 * S
        draw.ellipse((c - r, c - r, c + r, c + r), fill=PAPER)
    else:
        font = _font()
        text_w = int(font.getlength(label))
        group = style == "group"
        h_body = (29 if group else 27) * S
        dot = 0 if group else 5 * S + 4 * S  # точка + отступ
        body_w = max(h_body if group else 0, text_w + dot + 2 * (5 if group else 8) * S)
        w, h = body_w + 2 * pad, h_body + 2 * pad
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        box = (pad, pad, pad + body_w - 1, pad + h_body - 1)
        img.alpha_composite(_shadow((w, h), box, h_body // 2))
        draw = ImageDraw.Draw(img)
        fill, border, color, dot_color = {
            "price": (PAPER, LINE, INK, EMBER),
            "active": (CARBON, CARBON, PAPER, EMBER_TINT),
            "group": (EMBER_TINT, EMBER, INK, EMBER),
        }[style]
        draw.rounded_rectangle(box, h_body // 2, fill=fill, outline=border, width=S if group else max(1, S // 2))
        x = pad + (body_w - text_w - dot) // 2
        cy = pad + h_body // 2
        if dot:
            r = 5 * S // 2
            draw.ellipse((x, cy - r, x + 2 * r, cy + r), fill=dot_color)
            x += dot
        draw.text((x, cy), label, font=font, fill=color, anchor="lm")
    out = BytesIO()
    img.save(out, "PNG", optimize=True)
    return out.getvalue()
