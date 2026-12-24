# -*- coding: utf-8 -*-
"""生成轻鸿体育所需图标、应用图标、圆屏底部渐隐与 1024 发布图标。"""
import math
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COMMON = os.path.join(ROOT, "entry", "src", "main", "js", "MainAbility", "common")
APPSCOPE_MEDIA = os.path.join(ROOT, "AppScope", "res", "media")
ENTRY_MEDIA = os.path.join(ROOT, "entry", "src", "main", "resources", "base", "media")

WHITE = (255, 255, 255, 255)
GOLD = (255, 214, 0, 255)


def save_icon(size, draw_fn, path):
    scale = 8
    big = Image.new("RGBA", (80 * scale, 80 * scale), (0, 0, 0, 0))
    draw_fn(big, scale)
    out = big.resize((size, size), Image.LANCZOS)
    out.save(path, optimize=True)


def draw_grid(big, s):
    d = ImageDraw.Draw(big)
    for x, y in [(12, 12), (42, 12), (12, 42), (42, 42)]:
        d.rounded_rectangle([x * s, y * s, (x + 26) * s, (y + 26) * s], radius=7 * s, fill=WHITE)


def draw_refresh(big, s):
    d = ImageDraw.Draw(big)
    cx, cy, r, w = 40, 40, 23, 6.5
    d.arc([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], start=-55, end=225, fill=WHITE, width=int(w * s))
    ang = math.radians(225)
    px = cx + r * math.cos(ang)
    py = cy + r * math.sin(ang)
    tx = -math.sin(ang)
    ty = math.cos(ang)
    nx = math.cos(ang)
    ny = math.sin(ang)
    tip = ((px + tx * 13) * s, (py + ty * 13) * s)
    b1 = ((px + nx * 10) * s, (py + ny * 10) * s)
    b2 = ((px - nx * 10) * s, (py - ny * 10) * s)
    d.polygon([tip, b1, b2], fill=WHITE)


def draw_chevron(big, s, left=True):
    d = ImageDraw.Draw(big)
    if left:
        pts = [(48, 17), (25, 40), (48, 63)]
    else:
        pts = [(32, 17), (55, 40), (32, 63)]
    p = [(x * s, y * s) for x, y in pts]
    d.line(p, fill=WHITE, width=int(7.5 * s), joint="curve")
    for x, y in p:
        r = 3.75 * s
        d.ellipse([x - r, y - r, x + r, y + r], fill=WHITE)


def star_points(cx, cy, outer, inner, n=5):
    pts = []
    for i in range(n * 2):
        r = outer if i % 2 == 0 else inner
        ang = -math.pi / 2 + i * math.pi / n
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    return pts


def draw_star(big, s, filled):
    d = ImageDraw.Draw(big)
    pts = star_points(40, 41.5, 31, 13.5)
    p = [(x * s, y * s) for x, y in pts]
    if filled:
        d.polygon(p, fill=GOLD)
    else:
        d.line(p + [p[0]], fill=WHITE, width=int(4.4 * s), joint="curve")


def make_app_master(n=1024):
    scale = 2
    N = n * scale
    # vertical gradient
    grad = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    top = (22, 122, 243)
    bottom = (8, 38, 102)
    for y in range(N):
        t = y / float(N - 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        gd.line([(0, y), (N, y)], fill=(c[0], c[1], c[2], 255))
    mask = Image.new("L", (N, N), 0)
    md = ImageDraw.Draw(mask)
    c = N // 2
    r = int(N * 0.486)
    md.ellipse([c - r, c - r, c + r, c + r], fill=255)
    icon = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    icon.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(icon)
    k = N / 1024.0
    # subtle inner ring
    rr = int(N * 0.455)
    d.ellipse([c - rr, c - rr, c + rr, c + rr], outline=(255, 255, 255, 42), width=int(7 * k))
    # trophy handles
    hw = int(32 * k)
    d.arc([int(204 * k), int(306 * k), int(414 * k), int(520 * k)], start=90, end=270, fill=WHITE, width=hw)
    d.arc([int(610 * k), int(306 * k), int(820 * k), int(520 * k)], start=270, end=90, fill=WHITE, width=hw)
    # cup
    cup = [(330, 300), (694, 300), (654, 466), (592, 552), (512, 582), (432, 552), (370, 466)]
    d.polygon([(x * k, y * k) for x, y in cup], fill=WHITE)
    d.rounded_rectangle([318 * k, 282 * k, 706 * k, 330 * k], radius=22 * k, fill=WHITE)
    # stem and base
    d.rounded_rectangle([476 * k, 560 * k, 548 * k, 640 * k], radius=20 * k, fill=WHITE)
    d.rounded_rectangle([396 * k, 632 * k, 628 * k, 696 * k], radius=28 * k, fill=WHITE)
    # gold star on cup
    sp = [(x * k, y * k) for x, y in star_points(512, 420, 86, 37)]
    d.polygon(sp, fill=GOLD)
    return icon.resize((n, n), Image.LANCZOS)


def main():
    os.makedirs(COMMON, exist_ok=True)
    os.makedirs(APPSCOPE_MEDIA, exist_ok=True)
    os.makedirs(ENTRY_MEDIA, exist_ok=True)

    save_icon(80, draw_grid, os.path.join(COMMON, "ic_grid.png"))
    save_icon(80, draw_refresh, os.path.join(COMMON, "ic_refresh.png"))
    save_icon(80, lambda b, s: draw_chevron(b, s, True), os.path.join(COMMON, "ic_left.png"))
    save_icon(80, lambda b, s: draw_chevron(b, s, False), os.path.join(COMMON, "ic_right.png"))
    save_icon(80, lambda b, s: draw_star(b, s, False), os.path.join(COMMON, "ic_star.png"))
    save_icon(80, lambda b, s: draw_star(b, s, True), os.path.join(COMMON, "ic_star_fill.png"))

    # round shader 466x48
    sh = Image.new("RGBA", (466, 48), (0, 0, 0, 0))
    px = sh.load()
    for y in range(48):
        a = min(255, int(round(y * 255.0 / 40.0)))
        for x in range(466):
            px[x, y] = (0, 0, 0, a)
    sh.save(os.path.join(COMMON, "shader_r.png"), optimize=True)

    master = make_app_master(1024)
    icon92 = master.resize((92, 92), Image.LANCZOS)
    icon92.save(os.path.join(APPSCOPE_MEDIA, "app_icon.png"), optimize=True)
    icon92.save(os.path.join(ENTRY_MEDIA, "icon.png"), optimize=True)
    icon92.save(os.path.join(ENTRY_MEDIA, "icon_small.png"), optimize=True)
    os.makedirs(os.path.join(ROOT, "frames"), exist_ok=True)
    master.save(os.path.join(ROOT, "frames", "app_icon_1024.png"), optimize=True)
    # preview on dark background (for docs)
    preview = Image.new("RGBA", (1024, 1024), (0, 0, 0, 255))
    preview.alpha_composite(master)
    preview.save(os.path.join(ROOT, "frames", "app_icon_preview.png"), optimize=True)
    print("assets generated")


if __name__ == "__main__":
    main()