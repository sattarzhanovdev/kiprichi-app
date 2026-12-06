"""R-11: PDF-презентация объекта в стиле приложения.

Одна функция вёрстки (`layout`) рисует через «кисть» с одинаковым API:
`PdfPainter` пишет PDF (reportlab), `ImagePainter` — картинки страниц (Pillow) для предпросмотра.
Обе кисти меряют текст одной метрикой reportlab, поэтому переносы и позиции совпадают —
предпросмотр показывает ровно тот файл, который уйдёт клиенту.
"""
import base64
import io
from dataclasses import dataclass, field
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

FONT_DIR = Path(__file__).parent / "fonts"
FONTS = {"regular": "Manrope_400Regular.ttf", "medium": "Manrope_500Medium.ttf", "bold": "Manrope_600SemiBold.ttf"}

W, H = 595.28, 841.89  # A4, pt
M = 36  # поля
BOTTOM = H - 58

CANVAS = "#F4F1EC"
PAPER = "#FFFFFF"
INK = "#1C1A17"
MUTED = "#8A847C"
LINE = "#E4DED6"
ACCENT = "#E98936"
TINT = "#F8E0CB"
WARM = "#ECE6DE"
SHADOW = "#E6DFD5"


# ---------- данные ----------
@dataclass
class Contact:
    name: str
    caption: str = ""
    phone: str = ""
    extra: str = ""
    photo: str | None = None


@dataclass
class Deck:
    title: str
    kicker: str = ""            # «Продажа · Квартиры»
    price: str = ""
    price_note: str = ""        # «1 113 $ за м²»
    bargain: bool = False
    address: str = ""
    facts: list = field(default_factory=list)   # [(label, value)] до 4
    specs: list = field(default_factory=list)   # [(label, value)]
    description: str = ""
    photos: list = field(default_factory=list)  # пути к файлам, первый — обложка
    contact: Contact | None = None
    date: str = ""


# ---------- метрика ----------
_registered = False


def _register():
    global _registered
    if _registered:
        return
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    for key, fname in FONTS.items():
        pdfmetrics.registerFont(TTFont(f"Manrope-{key}", str(FONT_DIR / fname)))
    _registered = True


def text_width(text, weight, size):
    from reportlab.pdfbase.pdfmetrics import stringWidth

    _register()
    return stringWidth(text, f"Manrope-{weight}", size)


def wrap(text, weight, size, max_w):
    out = []
    for para in (text or "").replace("\r", "").split("\n"):
        words, line = para.split(), ""
        if not words:
            out.append("")
            continue
        for word in words:
            probe = f"{line} {word}".strip()
            if text_width(probe, weight, size) <= max_w:
                line = probe
                continue
            if line:
                out.append(line)
            while text_width(word, weight, size) > max_w:  # очень длинное слово
                cut = len(word)
                while cut > 1 and text_width(word[:cut], weight, size) > max_w:
                    cut -= 1
                out.append(word[:cut])
                word = word[cut:]
            line = word
        out.append(line)
    while out and not out[-1]:
        out.pop()
    return out


def ellipsize(text, weight, size, max_w):
    if text_width(text, weight, size) <= max_w:
        return text
    while text and text_width(text + "…", weight, size) > max_w:
        text = text[:-1]
    return text.rstrip() + "…"


def _cover(path, w_px, h_px):
    """Обрезка фото «cover» под нужное соотношение сторон."""
    im = Image.open(path)
    im = ImageOps.exif_transpose(im).convert("RGB")
    return ImageOps.fit(im, (max(1, int(w_px)), max(1, int(h_px))), Image.LANCZOS)


# ---------- кисти ----------
class PdfPainter:
    def __init__(self):
        from reportlab.pdfgen import canvas

        _register()
        self.buf = io.BytesIO()
        self.c = canvas.Canvas(self.buf, pagesize=(W, H))
        self.c.setTitle("Презентация объекта · Кирпичи")
        self.c.setAuthor("Кирпичи")
        self.pages = 0

    def _color(self, hex_):
        from reportlab.lib.colors import HexColor

        return HexColor(hex_)

    def new_page(self):
        if self.pages:
            self.c.showPage()
        self.pages += 1

    def rect(self, x, y, w, h, r, fill):
        self.c.setFillColor(self._color(fill))
        if r:
            self.c.roundRect(x, H - y - h, w, h, r, fill=1, stroke=0)
        else:
            self.c.rect(x, H - y - h, w, h, fill=1, stroke=0)

    def line(self, x1, y1, x2, y2, color, width=0.6):
        self.c.setStrokeColor(self._color(color))
        self.c.setLineWidth(width)
        self.c.line(x1, H - y1, x2, H - y2)

    def circle(self, cx, cy, r, fill):
        self.c.setFillColor(self._color(fill))
        self.c.circle(cx, H - cy, r, fill=1, stroke=0)

    def text(self, x, y, s, weight, size, color):
        self.c.setFillColor(self._color(color))
        self.c.setFont(f"Manrope-{weight}", size)
        self.c.drawString(x, H - y, s)

    def image(self, path, x, y, w, h, r):
        from reportlab.lib.utils import ImageReader

        im = _cover(path, w * 2.2, h * 2.2)  # ~160 dpi: чётко и лёгкий файл
        b = io.BytesIO()
        im.save(b, "JPEG", quality=84, optimize=True)
        b.seek(0)
        self.c.saveState()
        p = self.c.beginPath()
        p.roundRect(x, H - y - h, w, h, r)
        self.c.clipPath(p, stroke=0, fill=0)
        self.c.drawImage(ImageReader(b), x, H - y - h, width=w, height=h)
        self.c.restoreState()

    def finish(self):
        self.c.save()
        return self.buf.getvalue()


class ImagePainter:
    def __init__(self, scale=2.0):
        self.s = scale
        self.pages: list[Image.Image] = []
        self.d = None
        self._fonts = {}

    def _font(self, weight, size):
        key = (weight, size)
        if key not in self._fonts:
            self._fonts[key] = ImageFont.truetype(str(FONT_DIR / FONTS[weight]), max(1, round(size * self.s)))
        return self._fonts[key]

    def _box(self, x, y, w, h):
        s = self.s
        return [round(x * s), round(y * s), round((x + w) * s) - 1, round((y + h) * s) - 1]

    def new_page(self):
        im = Image.new("RGB", (round(W * self.s), round(H * self.s)), CANVAS)
        self.pages.append(im)
        self.d = ImageDraw.Draw(im)

    def rect(self, x, y, w, h, r, fill):
        if r:
            self.d.rounded_rectangle(self._box(x, y, w, h), radius=round(r * self.s), fill=fill)
        else:
            self.d.rectangle(self._box(x, y, w, h), fill=fill)

    def line(self, x1, y1, x2, y2, color, width=0.6):
        s = self.s
        self.d.line([(x1 * s, y1 * s), (x2 * s, y2 * s)], fill=color, width=max(1, round(width * s)))

    def circle(self, cx, cy, r, fill):
        s = self.s
        self.d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], fill=fill)

    def text(self, x, y, s_, weight, size, color):
        self.d.text((x * self.s, y * self.s), s_, font=self._font(weight, size), fill=color, anchor="ls")

    def image(self, path, x, y, w, h, r):
        box = self._box(x, y, w, h)
        size = (box[2] - box[0] + 1, box[3] - box[1] + 1)
        im = _cover(path, *size)
        mask = Image.new("L", size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=round(r * self.s), fill=255)
        self.pages[-1].paste(im, (box[0], box[1]), mask)

    def finish(self, quality=82):
        out = []
        for im in self.pages:
            b = io.BytesIO()
            im.save(b, "JPEG", quality=quality, optimize=True)
            out.append("data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode())
        return out


# ---------- вёрстка ----------
class _Flow:
    def __init__(self, p, deck):
        self.p, self.deck, self.y, self.page_no = p, deck, 0.0, 0

    def page(self):
        p = self.p
        p.new_page()
        self.page_no += 1
        p.rect(0, 0, W, H, 0, CANVAS)
        # шапка: знак + название сервиса, справа — подпись документа
        p.rect(M, 30, 22, 22, 7, ACCENT)
        p.text(M + 11 - text_width("К", "bold", 12) / 2, 45.5, "К", "bold", 12, PAPER)
        p.text(M + 30, 45.5, "Кирпичи", "bold", 12.5, INK)
        right = f"Презентация объекта · {self.deck.date}" if self.deck.date else "Презентация объекта"
        p.text(W - M - text_width(right, "medium", 8.5), 45, right, "medium", 8.5, MUTED)
        # подвал
        p.line(M, H - 40, W - M, H - 40, LINE)
        p.text(M, H - 26, "Кирпичи — недвижимость Кыргызстана", "regular", 7.5, MUTED)
        num = f"{self.page_no}"
        p.text(W - M - text_width(num, "medium", 7.5), H - 26, num, "medium", 7.5, MUTED)
        self.y = 70

    def ensure(self, h):
        if self.y + h > BOTTOM:
            self.page()

    def card(self, x, y, w, h, r=16, fill=PAPER):
        self.p.rect(x, y + 2, w, h, r, SHADOW)  # мягкая «тень»
        self.p.rect(x, y, w, h, r, fill)

    def section(self, title, caption=""):
        self.ensure(70)
        self.y += 10
        self.p.text(M, self.y + 16, title, "bold", 15, INK)
        if caption:
            self.p.text(M + text_width(title, "bold", 15) + 8, self.y + 16, caption, "regular", 9.5, MUTED)
        self.y += 30


def layout(p, deck: Deck):
    f = _Flow(p, deck)
    f.page()
    cw = W - 2 * M

    # обложка
    hero_h = 290
    if deck.photos:
        p.image(deck.photos[0], M, f.y, cw, hero_h, 20)
    else:
        p.rect(M, f.y, cw, hero_h, 20, WARM)
        msg = "Фото объекта"
        p.text(W / 2 - text_width(msg, "medium", 12) / 2, f.y + hero_h / 2 + 4, msg, "medium", 12, MUTED)
    if deck.kicker:
        kw = text_width(deck.kicker, "bold", 9) + 24
        p.rect(M + 14, f.y + 14, kw, 24, 12, PAPER)
        p.text(M + 26, f.y + 30, deck.kicker, "bold", 9, INK)
    f.y += hero_h + 22

    # заголовок + цена
    price_w = max(text_width(deck.price, "bold", 24), text_width(deck.price_note, "regular", 9)) if deck.price else 0
    left_w = cw - (price_w + 24 if price_w else 0)
    title_lines = wrap(deck.title, "bold", 21, left_w)[:2]
    ty = f.y
    for i, line in enumerate(title_lines):
        p.text(M, ty + 20 + i * 26, line, "bold", 21, INK)
    ty += 20 + (len(title_lines) - 1) * 26
    if deck.address:
        ty += 20
        p.circle(M + 3, ty - 3.5, 2.6, ACCENT)
        p.text(M + 11, ty, ellipsize(deck.address, "regular", 10.5, left_w - 11), "regular", 10.5, MUTED)
    if deck.price:
        p.text(W - M - text_width(deck.price, "bold", 24), f.y + 22, deck.price, "bold", 24, INK)
        ny = f.y + 38
        if deck.price_note:
            p.text(W - M - text_width(deck.price_note, "regular", 9), ny, deck.price_note, "regular", 9, MUTED)
            ny += 8
        if deck.bargain:
            tw = text_width("Торг уместен", "bold", 8.5) + 18
            p.rect(W - M - tw, ny, tw, 19, 9.5, TINT)
            p.text(W - M - tw + 9, ny + 13, "Торг уместен", "bold", 8.5, ACCENT)
            ny += 19
        ty = max(ty, ny)
    f.y = ty + 22

    # ключевые параметры
    if deck.facts:
        n = len(deck.facts)
        gap = 10
        fw = (cw - gap * (max(n, 3) - 1)) / max(n, 3)  # 1–2 карточки не растягиваем на всю ширину
        for i, (label, value) in enumerate(deck.facts):
            x = M + i * (fw + gap)
            f.card(x, f.y, fw, 62, 14)
            p.text(x + 14, f.y + 22, ellipsize(label, "medium", 8.5, fw - 28), "medium", 8.5, MUTED)
            p.text(x + 14, f.y + 46, ellipsize(str(value), "bold", 15, fw - 28), "bold", 15, INK)
        f.y += 62 + 18

    # пара фото под параметрами
    rest = deck.photos[1:]
    if rest:
        pair = rest[:2]
        ph = min(170, BOTTOM - f.y)
        if ph >= 110:
            pw = (cw - 10) / len(pair)
            for i, path in enumerate(pair):
                p.image(path, M + i * (pw + 10), f.y, pw, ph, 16)
            f.y += ph + 18
            rest = rest[2:]

    # описание
    if deck.description:
        f.section("Об объекте")
        lines = wrap(deck.description, "regular", 10.5, cw - 40)
        lh = 15.5
        while lines:
            room = int((BOTTOM - f.y - 40) // lh)
            if room < 3:
                f.page()
                continue
            chunk, lines = lines[:room], lines[room:]
            h = 36 + lh * (len(chunk) - 1) + 8
            f.card(M, f.y, cw, h, 16)
            for i, line in enumerate(chunk):
                p.text(M + 20, f.y + 26 + i * lh, line, "regular", 10.5, INK)
            f.y += h + 14

    # характеристики — карточка в две колонки
    if deck.specs:
        f.section("Характеристики")
        rows = [deck.specs[i:i + 2] for i in range(0, len(deck.specs), 2)]
        rh, colw = 40, (cw - 40) / 2
        while rows:
            room = int((BOTTOM - f.y - 10) // rh)
            if room < 2:
                f.page()
                continue
            chunk, rows = rows[:room], rows[room:]
            h = rh * len(chunk) + 8
            f.card(M, f.y, cw, h, 16)
            for r_i, row in enumerate(chunk):
                ry = f.y + 4 + r_i * rh
                if r_i:
                    p.line(M + 20, ry, W - M - 20, ry, LINE)
                for c_i, (label, value) in enumerate(row):
                    cx = M + 20 + c_i * (colw + 0)
                    p.text(cx, ry + 16, ellipsize(label, "regular", 8.5, colw - 16), "regular", 8.5, MUTED)
                    p.text(cx, ry + 31, ellipsize(str(value), "bold", 10.5, colw - 16), "bold", 10.5, INK)
            f.y += h + 14

    # галерея
    if rest:
        f.section("Фотографии", f"{len(deck.photos)} шт.")
        gw, gh = (cw - 10) / 2, 180
        for i in range(0, len(rest), 2):
            f.ensure(gh)
            for j, path in enumerate(rest[i:i + 2]):
                p.image(path, M + j * (gw + 10), f.y, gw, gh, 16)
            f.y += gh + 10
        f.y += 4

    # контакт
    if deck.contact:
        c = deck.contact
        f.ensure(126)
        f.y += 8
        h = 104
        p.rect(M, f.y, cw, h, 20, TINT)
        ax, ay, ar = M + 22 + 30, f.y + h / 2, 30
        if c.photo:
            p.image(c.photo, ax - ar, ay - ar, ar * 2, ar * 2, ar)
        else:
            p.circle(ax, ay, ar, ACCENT)
            ini = "".join(w[0] for w in c.name.split()[:2]).upper() or "К"
            p.text(ax - text_width(ini, "bold", 18) / 2, ay + 6.5, ini, "bold", 18, PAPER)
        tx = ax + ar + 18
        p.text(tx, f.y + 30, "Ваш специалист", "medium", 8.5, MUTED)
        p.text(tx, f.y + 50, ellipsize(c.name, "bold", 15, 220), "bold", 15, INK)
        if c.caption:
            p.text(tx, f.y + 67, ellipsize(c.caption, "regular", 9.5, 220), "regular", 9.5, MUTED)
        if c.phone:
            pw_ = text_width(c.phone, "bold", 16)
            p.rect(W - M - 22 - pw_ - 28, f.y + 26, pw_ + 28, 34, 17, PAPER)
            p.text(W - M - 22 - pw_ - 14, f.y + 48, c.phone, "bold", 16, INK)
            if c.extra:
                p.text(W - M - 22 - text_width(c.extra, "medium", 8.5), f.y + 78, c.extra, "medium", 8.5, MUTED)
        f.y += h + 10
    return p


def render_pdf_bytes(deck: Deck) -> bytes:
    return layout(PdfPainter(), deck).finish()


def render_preview(deck: Deck, scale=2.0) -> list[str]:
    return layout(ImagePainter(scale), deck).finish()
