#!/usr/bin/env python3
"""Prop library for the sprite-stack studio: every prop and base as a slice strip, packed into
one colour atlas plus an emissive mask atlas, with a manifest the web app reads."""
import base64
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).parent
# Where the sprite-stacking skill's scripts folder is (npx skills add danielwh2/sprite-stacking)
SKILL = HERE / '.agents/skills/sprite-stacking/scripts'
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(SKILL))
import prop_shapes as B  # noqa: E402
from articulate import VoxelVolume, MAT_SATIN, MAT_GLASS  # noqa: E402

hx = B.hx
OUT = HERE.parent / "assets"


# ---------------------------------------------------------------- bases
def base_shell(v, side_a='#2A2338', side_b='#463A52', side_c='#3A3048', rim='#6E7590', seed=3):
    r = np.random.default_rng(seed)
    v.box(0, 99, 0, 99, 0, 1, hx(side_a))
    v.box(0, 99, 0, 99, 2, 4, hx(side_b))
    v.box(0, 99, 0, 99, 5, 5, hx(side_c))
    for _ in range(140):
        x, y, z = r.integers(0, 100), r.integers(0, 100), r.integers(2, 5)
        if x in (0, 99) or y in (0, 99):
            v.set(x, y, z, tuple(min(255, int(c * 1.3)) for c in hx(side_b)) if r.random() < .6 else hx(side_a))
    v.box(0, 99, 0, 99, 6, 6, hx(rim))


def build_park():
    v = VoxelVolume(100, 100, 8)
    base_shell(v, '#2B2433', '#4A3B3A', '#3B302F', '#3F6B3A', 5)
    r = np.random.default_rng(8)
    g = [hx('#5FA052'), hx('#6BAE5B'), hx('#56954B'), hx('#78B865')]
    for y in range(100):
        for x in range(100):
            v.set(x, y, 7, g[int(r.integers(0, 4))])
    # winding gravel path
    for y in range(100):
        cx = 50 + 14 * math.sin(y / 15.0)
        for x in range(int(cx - 7), int(cx + 8)):
            if 0 <= x < 100:
                v.set(x, y, 7, hx('#C9B48E') if r.random() < .7 else hx('#B39D78'))
    for _ in range(70):
        x, y = r.integers(0, 100), r.integers(0, 100)
        v.set(x, y, 7, [hx('#FFB7D5'), hx('#FFE27A'), hx('#F4EEE4')][int(r.integers(0, 3))])
    return v


def build_plaza():
    v = VoxelVolume(100, 100, 8)
    base_shell(v, '#2A2830', '#4E4A55', '#3E3A45', '#8A8594', 6)
    for y in range(100):
        for x in range(100):
            grout = (x % 10 == 0) or (y % 10 == 0)
            c = hx('#8F8A99') if grout else (hx('#BDB6C4') if ((x // 10 + y // 10) % 2) else hx('#ADA6B5'))
            v.set(x, y, 7, c)
    yy, xx = np.mgrid[0:100, 0:100]
    d = np.sqrt((xx - 50) ** 2 + (yy - 50) ** 2)
    for (yv, xv) in zip(*np.nonzero((d >= 14) & (d <= 16))):
        v.set(xv, yv, 7, hx('#D9C7A2'))
    return v


def build_snow():
    v = VoxelVolume(100, 100, 8)
    base_shell(v, '#2A2C3C', '#4B5068', '#3B3F55', '#C9D6EA', 7)
    r = np.random.default_rng(9)
    for y in range(100):
        for x in range(100):
            v.set(x, y, 7, hx('#F2F6FC') if r.random() < .8 else hx('#DCE6F4'))
    # footprints wandering across
    for i in range(18):
        x, y = 10 + i * 4.6, 80 - i * 3.4 + (i % 2) * 3
        v.box(x, x + 1, y, y + 2, 7, 7, hx('#BFCCE2'))
    return v


# ---------------------------------------------------------------- new props
def build_bench():
    v = VoxelVolume(24, 10, 12)
    wood, wood_d, iron = hx('#B07A4F'), hx('#8A5A3A'), hx('#3A3F52')
    for x in (3, 19):
        v.box(x, x + 1, 2, 3, 0, 5, iron)
        v.box(x, x + 1, 7, 8, 0, 5, iron)
        v.box(x, x + 1, 1, 2, 6, 11, iron)
    for y in (3, 5, 7):
        v.box(1, 22, y, y + 1, 6, 6, wood if y != 5 else wood_d)
    for z in (8, 10):
        v.box(1, 22, 1, 1, z, z + 1, wood)
    return v


def build_busstop():
    v = VoxelVolume(38, 18, 34)
    frame, glass, roof = hx('#3B4256'), hx('#BFE3F2'), hx('#59637E')
    for (x, y) in ((1, 1), (33, 1), (1, 14), (33, 14)):
        v.box(x, x + 1, y, y + 1, 0, 30, frame)
    v.box(0, 35, 0, 17, 31, 32, roof)
    v.box(0, 35, 0, 17, 33, 33, hx('#454D66'))
    v.box(3, 32, 1, 1, 6, 28, glass, material=MAT_GLASS)
    v.box(1, 1, 3, 13, 6, 28, glass, material=MAT_GLASS)
    v.box(1, 1, 4, 11, 10, 24, hx('#FFC9DE'), emissive=True)          # lit poster box
    v.box(6, 29, 3, 7, 7, 8, hx('#B07A4F'))
    for x in (8, 27):
        v.box(x, x + 1, 4, 5, 0, 6, frame)
    v.box(35, 36, 14, 15, 0, 27, hx('#C9CED9'))
    v.cyl_y(35.5, 28, 3.4, 13, 16, hx('#3E6FD0'))
    v.cyl_y(35.5, 28, 2.2, 16, 16, hx('#FFE27A'), emissive=True)
    return v


def build_konbini():
    v = VoxelVolume(50, 36, 38)
    wall, wall_d = hx('#ECE7DD'), hx('#CFC7B8')
    v.box(1, 48, 1, 33, 0, 32, wall)
    v.box(1, 48, 1, 1, 0, 32, wall_d)
    v.box(4, 45, 33, 34, 2, 21, hx('#DDF4FF'), emissive=True, material=MAT_GLASS)
    for x in range(4, 46, 7):
        v.box(x, x, 33, 34, 2, 21, hx('#4A5068'))
    v.box(4, 45, 33, 34, 1, 1, hx('#4A5068'))
    v.box(20, 29, 34, 34, 2, 19, hx('#B9E6FB'), emissive=True)
    stripes = [hx('#FFB7D5'), hx('#6FD6C1'), hx('#FFE27A')]
    for i, z in enumerate((26, 24, 22)):
        v.box(1, 48, 34, 34, z, z + 1, stripes[i])
    v.box(1, 48, 34, 35, 28, 31, hx('#FFF6EA'), emissive=True)         # lit sign band (no lettering)
    v.box(0, 49, 0, 35, 33, 33, hx('#9A93A6'))
    v.box(6, 15, 6, 13, 34, 37, hx('#C7C2CF'))
    v.box(7, 14, 7, 12, 37, 37, hx('#8F8A99'))
    v.box(32, 43, 8, 16, 34, 36, hx('#C7C2CF'))
    return v


def build_crossing():
    v = VoxelVolume(16, 8, 48)
    v.box(5, 10, 2, 6, 0, 2, hx('#3B4256'))
    for z in range(3, 38):
        v.box(7, 8, 3, 4, z, z, hx('#F2EBDD') if (z // 3) % 2 else hx('#262833'))
    v.box(2, 13, 3, 4, 28, 29, hx('#262833'))
    for cx in (3.5, 11.5):
        v.cyl_y(cx, 31, 2.6, 4, 5, hx('#262833'))
        v.cyl_y(cx, 31, 1.7, 5, 5, hx('#FF5A5A'), emissive=True)
    v.tube((2, 4, 36), (13, 4, 45), 0.8, hx('#FFE27A'))
    v.tube((13, 4, 36), (2, 4, 45), 0.8, hx('#FFE27A'))
    v.box(6, 9, 2, 5, 39, 41, hx('#3B4256'))
    return v


def build_postbox():
    v = VoxelVolume(10, 10, 18)
    red, red_d = hx('#D9483B'), hx('#B5372D')
    v.box(3, 6, 3, 6, 0, 2, hx('#3B4256'))
    v.rrect_prism(1, 8, 1, 8, 3, 15, 2.0, red)
    v.rrect_prism(1, 8, 1, 8, 15, 17, 2.0, red_d, taper_top=2.0)
    v.box(3, 6, 8, 8, 12, 12, hx('#2A1E22'))
    v.box(3, 6, 8, 8, 6, 9, hx('#F4EEE4'))
    return v


def build_bicycle():
    v = VoxelVolume(6, 26, 16)
    for cy in (5, 20):
        v.cyl_x(cy, 5, 4.8, 2, 3, hx('#262833'))
        v.cyl_x(cy, 5, 3.1, 2, 3, (0, 0, 0), fill=False)
        v.cyl_x(cy, 5, 0.9, 2, 3, hx('#A7AEC0'))
    mint = hx('#7FD3FF')
    v.tube((2.5, 5, 5), (2.5, 11, 10), 0.75, mint)
    v.tube((2.5, 11, 10), (2.5, 18, 10), 0.75, mint)
    v.tube((2.5, 11, 6), (2.5, 18, 10), 0.75, mint)
    v.tube((2.5, 20, 5), (2.5, 18, 12), 0.75, mint)
    v.box(1, 4, 9, 12, 11, 12, hx('#2A2A36'))
    v.box(0, 5, 17, 18, 13, 13, hx('#2A2A36'))
    v.box(1, 4, 20, 24, 10, 13, hx('#C79A5E'))
    v.box(2, 3, 21, 23, 13, 13, (0, 0, 0), fill=False)
    v.box(2, 3, 25, 25, 11, 11, hx('#FFF2C2'), emissive=True)
    return v


def build_gacha():
    v = VoxelVolume(22, 10, 20)
    for x0, col in ((1, hx('#FFB7D5')), (12, hx('#6FD6C1'))):
        v.box(x0, x0 + 8, 1, 8, 0, 9, col)
        v.box(x0, x0 + 8, 1, 8, 9, 9, tuple(int(c * .8) for c in col))
        v.cyl_z(x0 + 4, 4.5, 4.2, 10, 16, hx('#DDF3FF'), material=MAT_GLASS)
        v.cyl_z(x0 + 4, 4.5, 3.4, 17, 17, hx('#DDF3FF'), material=MAT_GLASS)
        r = np.random.default_rng(x0)
        for _ in range(14):
            v.set(x0 + 4 + r.integers(-3, 4), 4.5 + r.integers(-3, 4), r.integers(10, 15),
                  [hx('#FF7A59'), hx('#FFE27A'), hx('#3E6FD0'), hx('#FFB7D5')][int(r.integers(0, 4))])
        v.box(x0 + 3, x0 + 5, 8, 9, 5, 6, hx('#F4EEE4'))
        v.box(x0 + 3, x0 + 5, 8, 8, 1, 3, hx('#2A2A36'))
    return v


def build_cone():
    v = VoxelVolume(8, 8, 11)
    v.box(0, 7, 0, 7, 0, 0, hx('#E0603F'))
    for z in range(1, 10):
        r = 3.4 - z * 0.3
        v.cyl_z(3.5, 3.5, r, z, z, hx('#F4EEE4') if z in (4, 5) else hx('#FF7A59'))
    return v


PROPS = [
    # id, label, group, builder, extra
    ('stall', 'Ramen stall', 'Street food', B.build_stall, {'steam': True}),
    ('vending', 'Vending machine + cat', 'Street', B.build_vending, {}),
    ('konbini', 'Corner shop', 'Buildings', build_konbini, {}),
    ('busstop', 'Bus stop', 'Street', build_busstop, {}),
    ('crossing', 'Crossing signal', 'Street', build_crossing, {'blink': True}),
    ('tree', 'Cherry tree', 'Nature', B.build_tree, {'sway': True}),
    ('lamp', 'Street lamp', 'Street', B.build_lamp, {}),
    ('bench', 'Park bench', 'Park', build_bench, {}),
    ('postbox', 'Post box', 'Street', build_postbox, {}),
    ('gacha', 'Capsule toy machines', 'Street', build_gacha, {}),
    ('cone', 'Traffic cone', 'Street', build_cone, {}),
    ('scooter', 'Delivery scooter', 'Vehicles', B.build_scooter, {'vehicle': True}),
    ('bicycle', 'Bicycle', 'Vehicles', build_bicycle, {'vehicle': True}),
]
BASES = [
    ('base_street', 'Street corner', B.build_base),
    ('base_park', 'Park', build_park),
    ('base_plaza', 'Stone plaza', build_plaza),
    ('base_snow', 'Snowy ground', build_snow),
]


def main():
    strips, emis, meta = {}, {}, {}
    for pid, label, *rest in [(b[0], b[1], 'Base', b[2], {}) for b in BASES] + PROPS:
        group, fn, extra = rest
        v = fn()
        if pid == 'stall':
            v.bevel_edges(1)
        v.shade_surface(warm_top=1.12, cool_shadow=0.74, z_ao_min=0.95 if pid.startswith('base') else 0.82)
        rgba, em, off = B.trimmed(v)
        H, L, W = rgba.shape[:3]
        strips[pid] = np.concatenate(list(rgba), axis=1)
        emask = np.zeros_like(rgba)
        emask[em] = (255, 255, 255, 255)
        emis[pid] = np.concatenate(list(emask), axis=1)
        m = {'label': label, 'group': group, 'w': W, 'l': L, 'n': H, 'lights': B.lights_of(em, 3)}
        m.update(extra)
        if pid == 'stall':
            x0, y0, z0 = off
            m['steamAt'] = [round(12 - x0 - (W - 1) / 2, 2), round(14 - y0 - (L - 1) / 2, 2), 22 - z0]
        meta[pid] = m
        print(f'{pid:10s} {W:3d}x{L:3d}x{H:3d}  lights={m["lights"]}')

    # shelf-pack rows into a roughly square-ish atlas (max width 2600)
    maxw = 2600
    order = sorted(strips, key=lambda k: -strips[k].shape[0])
    x = y = rowh = 0
    pos = {}
    for k in order:
        h, w = strips[k].shape[:2]
        if x + w > maxw:
            x, y, rowh = 0, y + rowh + 1, 0
        pos[k] = (x, y)
        x += w + 1
        rowh = max(rowh, h)
    AW, AH = maxw, y + rowh
    col = np.zeros((AH, AW, 4), np.uint8)
    emi = np.zeros((AH, AW, 4), np.uint8)
    for k, (px, py) in pos.items():
        h, w = strips[k].shape[:2]
        col[py:py + h, px:px + w] = strips[k]
        emi[py:py + h, px:px + w] = emis[k]
        meta[k]['ax'], meta[k]['ay'] = px, py
    # crop unused width
    used = max(meta[k]['ax'] + meta[k]['w'] * meta[k]['n'] for k in meta)
    col, emi = col[:, :used], emi[:, :used]
    Image.fromarray(col).save(OUT / 'atlas.png', optimize=True)
    Image.fromarray(emi).save(OUT / 'emissive.png', optimize=True)
    (OUT / 'props.json').write_text(json.dumps(meta, separators=(',', ':')))
    print('atlas', col.shape, (OUT / 'atlas.png').stat().st_size, 'emissive', (OUT / 'emissive.png').stat().st_size)


if __name__ == '__main__':
    main()
