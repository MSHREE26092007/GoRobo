"""Draws the circuit-board artwork used by the models (original artwork).

    python build_textures.py OUT_DIR
"""
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONTS = ("DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
SILK = (226, 232, 236)


def font(px):
    for f in FONTS:
        try:
            return ImageFont.truetype(f, px)
        except OSError:
            pass
    return ImageFont.load_default(px)


class Board:
    """Canvas addressed in centimetres from the lower-left corner."""

    def __init__(self, w, h, ppc, base, trace, seed):
        self.k, self.h = ppc, h
        self.im = Image.new("RGB", (round(w * ppc), round(h * ppc)), base)
        self.d = ImageDraw.Draw(self.im)
        self.rng, self.w, self.base, self.trace = random.Random(seed), w, base, trace

    def p(self, x, y):
        return x * self.k, (self.h - y) * self.k

    def pour(self, n=9):
        """Faint copper-pour patches under the solder mask."""
        c = tuple(round(a + (b - a) * 0.28) for a, b in zip(self.base, self.trace))
        for _ in range(n):
            x, y = self.rng.uniform(0, self.w), self.rng.uniform(0, self.h)
            w, h = self.rng.uniform(0.6, 2.0), self.rng.uniform(0.4, 1.4)
            self.d.rounded_rectangle((*self.p(x, y + h), *self.p(x + w, y)), 0.08 * self.k, fill=c)

    def traces(self, n):
        for _ in range(n):
            x, y = self.rng.uniform(0.2, self.w - 0.2), self.rng.uniform(0.2, self.h - 0.2)
            pts, horiz = [(x, y)], self.rng.random() < 0.6
            for _ in range(self.rng.randint(2, 4)):
                s, L = self.rng.choice((-1, 1)), self.rng.uniform(0.25, 1.3)
                x, y = (x + s * L, y) if horiz else (x, y + s * L)
                pts.append((x, y))
                j = self.rng.uniform(0.08, 0.25)
                x, y = x + self.rng.choice((-j, j)), y + self.rng.choice((-j, j))
                pts.append((x, y))
                horiz = not horiz
            self.d.line([self.p(*q) for q in pts], fill=self.trace, width=max(2, round(0.028 * self.k)), joint="curve")
            for q in (pts[0], pts[-1]):
                self.via(*q)

    def via(self, x, y, r=0.032):
        cx, cy = self.p(x, y)
        a, b = r * self.k, r * 0.45 * self.k
        self.d.ellipse((cx - a, cy - a, cx + a, cy + a), fill=(176, 142, 78))
        self.d.ellipse((cx - b, cy - b, cx + b, cy + b), fill=(14, 14, 16))

    def pads(self, x, y, n, pitch=0.254):
        for i in range(n):
            self.via(x + i * pitch, y, 0.085)

    def text(self, x, y, s, size=0.16, rot=0, anchor="mm"):
        f = font(max(7, round(size * self.k)))
        l, t, r, b = f.getbbox(s)
        im = Image.new("L", (r - l + 4, b - t + 4), 0)
        ImageDraw.Draw(im).text((2 - l, 2 - t), s, 255, font=f)
        im = im.rotate(rot, expand=True)
        cx, cy = self.p(x, y)
        ox = {"m": im.width / 2, "l": 0, "r": im.width}[anchor[0]]
        self.im.paste(SILK, (round(cx - ox), round(cy - im.height / 2)), im)

    def frame(self, x, y, w, h):
        self.d.rectangle((*self.p(x - w / 2, y + h / 2), *self.p(x + w / 2, y - h / 2)), outline=SILK, width=max(2, round(0.02 * self.k)))

    def save(self, path):
        self.im.filter(ImageFilter.GaussianBlur(0.4)).save(path, "WEBP", quality=80, method=6)


def esp32(out):
    b = Board(5.15, 2.83, 200, (16, 20, 26), (34, 42, 52), 32)
    b.pour(); b.traces(46)
    top = "VIN GND D13 D12 D14 D27 D26 D25 D33 D32 D35 D34 VN VP EN".split()
    bot = "3V3 GND D15 D2 D4 RX2 TX2 D5 D18 D19 D21 RX0 TX0 D22 D23".split()
    x0 = 5.15 / 2 - 7 * 0.254
    b.pads(x0, 2.83 / 2 + 1.24, 15); b.pads(x0, 2.83 / 2 - 1.24, 15)
    for i in range(15):
        b.text(x0 + i * 0.254, 2.42, top[i], 0.075, 90); b.text(x0 + i * 0.254, 0.41, bot[i], 0.075, 90)
    b.text(0.62, 2.0, "EN", 0.1); b.text(0.66, 0.85, "BOOT", 0.1); b.frame(1.13, 1.46, 0.75, 0.75)
    b.text(1.02, 0.86, "PWR", 0.07); b.text(1.02, 2.0, "D2", 0.07)
    b.save(f"{out}/pcb-esp32.webp")


def uno(out):
    b = Board(6.86, 5.33, 160, (10, 74, 128), (22, 98, 156), 328)
    b.pour(12); b.traces(95)
    for x, n, y in ((1.907, 10, 5.08), (4.631, 8, 5.08), (2.761, 8, 0.25), (5.065, 6, 0.25)):
        b.pads(x, y, n)
    for i, s in enumerate("SCL SDA AREF GND 13 12 ~11 ~10 ~9 8".split()):
        b.text(1.907 + i * 0.254, 4.76, s, 0.095, 90)
    for i, s in enumerate("7 ~6 ~5 4 ~3 2 TX1 RX0".split()):
        b.text(4.631 + i * 0.254, 4.76, s, 0.095, 90)
    for i, s in enumerate(["", "IOREF", "RESET", "3.3V", "5V", "GND", "GND", "VIN"]):
        if s:
            b.text(2.761 + i * 0.254, 0.6, s, 0.085, 90)
    for i in range(6):
        b.text(5.065 + i * 0.254, 0.58, f"A{i}", 0.1, 90)
    b.text(5.0, 4.38, "DIGITAL (PWM~)", 0.13); b.text(5.5, 0.84, "ANALOG IN", 0.1); b.text(3.4, 0.86, "POWER", 0.1)
    b.text(5.0, 2.95, "UNO R3", 0.42); b.text(5.0, 2.55, "COMPATIBLE BOARD", 0.12)
    b.text(2.92, 4.2, "L", 0.1); b.text(2.92, 4.45, "TX", 0.1); b.text(5.8, 3.6, "ON", 0.1); b.text(0.62, 4.56, "RESET", 0.1)
    b.frame(6.35, 2.75, 0.62, 0.62); b.frame(1.9, 4.6, 0.62, 0.62); b.frame(4.55, 1.45, 3.85, 1.15)
    b.save(f"{out}/pcb-uno.webp")


def sensor(out):
    b = Board(4.5, 2.05, 160, (12, 66, 140), (26, 92, 172), 4)
    b.pour(5); b.traces(26); b.pads(2.25 - 0.381, 0.165, 4)
    for i, s in enumerate("Vcc Trig Echo Gnd".split()):
        b.text(2.25 - 0.381 + i * 0.254, 0.42, s, 0.08, 90)
    b.text(2.25, 1.93, "HC-SR04", 0.15); b.text(0.16, 1.025, "T", 0.2); b.text(4.34, 1.025, "R", 0.2)
    b.save(f"{out}/pcb-sensor.webp")


def driver(out):
    b = Board(4.3, 4.3, 128, (126, 16, 18), (160, 34, 34), 298)
    b.pour(8); b.traces(48)
    b.text(1.25, 0.85, "+12V  GND  +5V", 0.13); b.text(0.75, 2.15, "OUT1", 0.12, 90); b.text(3.55, 2.15, "OUT4", 0.12, 90)
    for i, s in enumerate("ENA IN1 IN2 IN3 IN4 ENB".split()):
        b.text(2.7 + i * 0.2, 0.72, s, 0.09, 90)
    b.text(2.15, 1.42, "L298N", 0.24)
    b.save(f"{out}/pcb-driver.webp")


def marks(out):
    """Top half: servo label. Bottom half: chip marking."""
    im = Image.new("RGB", (512, 512), (18, 18, 20))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 511, 255), fill=(16, 17, 20))
    d.rectangle((8, 8, 503, 247), outline=(224, 120, 40), width=6)
    d.text((256, 92), "MG995", (236, 238, 240), font=font(104), anchor="mm")
    d.rectangle((40, 158, 471, 162), fill=(224, 120, 40))
    d.text((256, 200), "METAL GEAR SERVO", (190, 196, 202), font=font(36), anchor="mm")
    for i, (s, px) in enumerate((("GOROBO", 76), ("CONTROL CORE", 44), ("CHENNAI", 36))):
        d.text((256, 318 + i * 66), s, (150, 154, 158), font=font(px), anchor="mm")
    im.save(f"{out}/marks.webp", "WEBP", quality=82, method=6)


if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for f in (esp32, uno, sensor, driver, marks):
        f(out)
    print({f: os.path.getsize(os.path.join(out, f)) // 1024 for f in sorted(os.listdir(out))})
