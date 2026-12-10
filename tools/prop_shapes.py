#!/usr/bin/env python3
"""Voxel shapes for the original props (ramen stall, vending machine, tree, lamp, scooter, street base).

Builds each prop with the sprite-stacking skill's VoxelVolume, shades it, grades it for night,
exports slice strips, then packs every strip into one atlas PNG plus a JSON manifest.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

# Where the sprite-stacking skill's scripts folder is (npx skills add danielwh2/sprite-stacking)
SKILL = Path(__file__).parent / '.agents/skills/sprite-stacking/scripts'
sys.path.insert(0, str(SKILL))
from articulate import VoxelVolume, MAT_SATIN, MAT_GLASS  # noqa: E402

OUT = Path(__file__).parent / 'film-props'


def hx(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def rnd(seed):
    r = np.random.default_rng(seed)
    return r


# ---------------------------------------------------------------- base: the street corner
def build_base():
    v = VoxelVolume(100, 100, 8)
    r = rnd(3)
    v.box(0, 99, 0, 99, 0, 1, hx('#2A2338'))
    v.box(0, 99, 0, 99, 2, 4, hx('#463A52'))
    v.box(0, 99, 0, 99, 5, 5, hx('#3A3048'))
    # stones in the soil band
    for _ in range(140):
        x, y, z = r.integers(0, 100), r.integers(0, 100), r.integers(2, 5)
        if x in (0, 99) or y in (0, 99):
            v.set(x, y, z, hx('#5C4E68') if r.random() < .6 else hx('#2F2740'))
    v.box(0, 99, 0, 99, 6, 6, hx('#6E7590'))
    # sidewalk tiles
    for y in range(0, 66):
        for x in range(0, 100):
            grout = (x % 11 == 0) or (y % 11 == 0)
            c = hx('#5A607A') if grout else (hx('#7A8099') if ((x // 11 + y // 11) % 2) else hx('#737992'))
            v.set(x, y, 7, c)
    # curb
    v.box(0, 99, 66, 69, 7, 7, hx('#A4AAC0'))
    v.box(0, 99, 69, 69, 7, 7, hx('#8B91A8'))
    # road
    v.box(0, 99, 70, 99, 7, 7, hx('#2F3348'))
    for _ in range(260):
        x, y = r.integers(0, 100), r.integers(70, 100)
        v.set(x, y, 7, hx('#373C53') if r.random() < .5 else hx('#292D40'))
    for x0 in range(2, 100, 14):
        v.box(x0, x0 + 7, 84, 85, 7, 7, hx('#E6DFC6'))
    # manhole
    yy, xx = np.mgrid[0:100, 0:100]
    d = np.sqrt((xx - 24) ** 2 + (yy - 77.5) ** 2)
    for (yv, xv) in zip(*np.nonzero(d <= 4.2)):
        v.set(xv, yv, 7, hx('#4C5268') if d[yv, xv] > 3.2 else (hx('#565C74') if (xv + yv) % 2 else hx('#444A60')))
    # puddle
    e = ((xx - 74) / 9.0) ** 2 + ((yy - 93) / 3.6) ** 2
    for (yv, xv) in zip(*np.nonzero(e <= 1)):
        v.set(xv, yv, 7, hx('#46548A') if e[yv, xv] > .45 else hx('#55669E'))
    # a few fallen petals on the sidewalk
    for _ in range(40):
        x, y = r.integers(52, 99), r.integers(0, 40)
        v.set(x, y, 7, hx('#E89AB9'))
    return v


# ---------------------------------------------------------------- the ramen stall
def build_stall():
    v = VoxelVolume(46, 36, 40)
    wood, wood_d, wood_l = hx('#8E5C3E'), hx('#6A432F'), hx('#C99062')
    # wheels
    for x0, x1 in ((1, 4), (41, 44)):
        v.cyl_x(16, 6, 5.6, x0, x1, hx('#3B2A24'))
        v.cyl_x(16, 6, 3.2, x0, x1, hx('#5B4134'))
        v.cyl_x(16, 6, 1.2, x0, x1, hx('#C9B48E'))
    # cart body with planks
    v.box(5, 40, 6, 24, 3, 15, wood)
    for z in (6, 10, 14):
        v.box(5, 40, 24, 24, z, z, wood_d)
        v.box(5, 40, 6, 6, z, z, wood_d)
    for x in (5, 40):
        v.box(x, x, 6, 24, 3, 15, wood_d)
    # counter (overhangs the front)
    v.box(3, 42, 19, 28, 16, 17, wood_l)
    v.box(3, 42, 28, 28, 16, 16, wood)
    # back panel / shelf with paper menu slips (no lettering)
    v.box(5, 40, 6, 8, 16, 33, wood_d)
    for i, x in enumerate(range(10, 36, 5)):
        v.box(x, x + 3, 9, 9, 23 + (i % 2), 29, hx('#F1E4CB'))
        v.box(x, x + 3, 9, 9, 29, 29, hx('#E9785C'))
    # posts
    for x in (5, 39):
        v.box(x, x + 1, 23, 24, 18, 33, wood_d)
    # pot on the cart top + bowls on the counter
    v.cyl_z(12, 14, 3.6, 16, 21, hx('#9AA3B8'), material=MAT_SATIN)
    v.cyl_z(12, 14, 2.4, 21, 21, hx('#F3E9D8'))
    v.cyl_z(30, 13, 2.6, 16, 18, hx('#9AA3B8'), material=MAT_SATIN)
    for cx in (17, 25, 33):
        v.cyl_z(cx, 25, 2.1, 18, 19, hx('#F4EEE4'))
        v.cyl_z(cx, 25, 1.3, 19, 19, hx('#E0A85A'))
        v.box(cx + 1, cx + 2, 23, 23, 20, 20, hx('#E9785C'))
    # roof: stepped hip roof
    tile, tile_d, ridge, trim = hx('#3A5578'), hx('#2C4261'), hx('#22334C'), hx('#D9C7A2')
    v.box(1, 44, 3, 31, 34, 34, trim)
    v.box(2, 43, 4, 30, 34, 34, tile)
    v.box(3, 42, 6, 28, 35, 35, tile_d)
    v.box(5, 40, 9, 25, 36, 36, tile)
    v.box(7, 38, 12, 22, 37, 37, tile_d)
    v.box(6, 39, 16, 18, 38, 38, ridge)
    for x in range(4, 42, 4):
        v.box(x, x, 4, 30, 34, 34, tile_d)
    # noren curtain (gaps reach the bottom edge so they stay open)
    cloth, cloth_d = hx('#33378A'), hx('#262A6B')
    v.box(4, 41, 30, 31, 27, 33, cloth)
    v.box(4, 41, 30, 31, 33, 33, cloth_d)
    for x in (12, 21, 30):
        v.box(x, x + 1, 30, 31, 27, 32, (0, 0, 0), fill=False)
    v.box(4, 41, 30, 31, 27, 27, hx('#FF7A59'))
    for cx in (8, 16, 25, 35):
        v.box(cx, cx + 1, 31, 31, 29, 30, hx('#FFB7D5'))
    # paper lanterns at the front corners (emissive)
    for cx in (2.5, 43.5):
        v.box(cx - 1, cx, 32, 33, 30, 33, hx('#3A221D'))
        v.cyl_z(cx, 33.5, 2.6, 22, 28, hx('#FF8A5F'), emissive=True)
        for z in (23, 25, 27):
            v.cyl_z(cx, 33.5, 2.6, z, z, hx('#FF6F4E'), emissive=True)
        v.cyl_z(cx, 33.5, 1.6, 21, 21, hx('#3A221D'))
        v.cyl_z(cx, 33.5, 1.6, 29, 29, hx('#3A221D'))
    # stools
    for cx in (13, 23, 33):
        v.box(cx - 1, cx, 33, 34, 0, 8, hx('#3B2C2C'))
    v2 = VoxelVolume(46, 40, 40)
    v2.occ[:, :36] = v.occ
    v2.rgb[:, :36] = v.rgb
    v2.emi[:, :36] = v.emi
    v2.mat[:, :36] = v.mat
    for cx in (13, 23, 33):
        v2.cyl_z(cx - .5, 35.5, 2.3, 9, 10, hx('#B04A3B'))
    return v2


# ---------------------------------------------------------------- vending machine + sleeping cat
def build_vending():
    v = VoxelVolume(16, 13, 37)
    body, band = hx('#E2E7F0'), hx('#3E6FD0')
    v.rrect_prism(1, 14, 1, 11, 0, 29, 1.4, body, material=MAT_SATIN)
    v.box(1, 14, 1, 11, 26, 29, band)
    v.box(1, 14, 1, 11, 29, 29, hx('#2F58AD'))
    # lit glass front with drink rows
    drinks = [hx(c) for c in ('#FF7A59', '#FFB7D5', '#7FD3FF', '#FFE27A', '#9BE27F')]
    v.box(3, 12, 11, 12, 12, 24, hx('#CFEFFF'), emissive=True, material=MAT_GLASS)
    for zr in (22, 18, 14):
        for i, x in enumerate(range(3, 13, 2)):
            v.box(x, x + 1, 12, 12, zr, zr + 1, drinks[(i + zr) % 5], emissive=True)
    v.box(3, 12, 12, 12, 9, 10, hx('#1E2233'))
    v.box(10, 11, 12, 12, 10, 10, hx('#9BE27F'), emissive=True)
    v.box(4, 11, 12, 12, 2, 5, hx('#171A26'))
    v.box(4, 11, 11, 11, 2, 5, hx('#171A26'))
    # sleeping cat loaf on top, facing the front
    cat, cat_d = hx('#E8964A'), hx('#B86A2C')
    v.rrect_prism(3, 11, 2, 9, 30, 32, 2.0, cat)
    for y in (3, 5, 7):
        v.box(4, 10, y, y, 32, 32, cat_d)
    v.rrect_prism(5, 10, 7, 11, 31, 34, 1.4, cat)
    v.box(5, 6, 8, 9, 35, 35, cat_d)
    v.box(9, 10, 8, 9, 35, 35, cat_d)
    v.box(6, 7, 11, 11, 33, 33, hx('#4A2A1C'))
    v.box(8, 9, 11, 11, 33, 33, hx('#4A2A1C'))
    v.box(11, 12, 3, 9, 30, 30, cat_d)
    return v


# ---------------------------------------------------------------- cherry tree
def build_tree():
    v = VoxelVolume(46, 46, 58)
    bark, bark_d = hx('#5F3F35'), hx('#46302A')
    v.cyl_z(23, 23, 4.6, 0, 2, bark_d)
    v.cyl_z(23, 23, 3.0, 0, 27, bark)
    v.tube((23, 23, 18), (12, 16, 31), 1.3, bark)
    v.tube((23, 23, 20), (34, 27, 32), 1.3, bark)
    v.tube((23, 23, 22), (21, 34, 34), 1.2, bark)
    pink, hi, sh = hx('#F0A0C2'), hx('#FFD4E5'), hx('#C46C98')
    for (cx, cy, cz, rx, ry, rz, s) in [
        (23, 23, 41, 16, 16, 10, 1), (12, 15, 35, 10, 9, 7, 2), (34, 29, 35, 10, 10, 7, 3),
        (24, 35, 37, 9, 8, 6, 4), (17, 12, 46, 9, 9, 6, 5), (31, 19, 48, 8, 8, 6, 6), (22, 27, 50, 8, 8, 5, 7),
    ]:
        v.foliage_tuft(cx, cy, cz, rx, ry, rz, pink, hi, sh, seed=s)
    return v


# ---------------------------------------------------------------- street lamp
def build_lamp():
    v = VoxelVolume(15, 10, 48)
    dark, pole = hx('#2A3040'), hx('#3B4256')
    v.box(4, 8, 3, 7, 0, 2, dark)
    v.box(5, 6, 4, 5, 3, 44, pole)
    v.box(5, 12, 4, 5, 44, 45, pole)
    v.box(9, 13, 3, 6, 39, 43, dark)
    v.box(10, 12, 3, 6, 40, 42, hx('#FFE7AE'), emissive=True)
    v.box(9, 13, 4, 5, 40, 42, hx('#FFE7AE'), emissive=True)
    v.box(8, 14, 2, 7, 43, 43, dark)
    v.box(10, 12, 4, 5, 46, 46, dark)
    return v


# ---------------------------------------------------------------- delivery scooter (front = +y)
def build_scooter():
    v = VoxelVolume(12, 23, 19)
    mint, mint_d = hx('#6FD6C1'), hx('#4BAE9C')
    for cy in (4, 18.5):
        v.cyl_x(cy, 3, 3.2, 5, 6, hx('#20222C'))
        v.cyl_x(cy, 3, 1.3, 5, 6, hx('#8C95AA'))
    v.box(3, 8, 6, 15, 3, 4, mint_d)
    v.rrect_prism(2, 9, 1, 10, 5, 10, 1.4, mint)
    v.box(3, 8, 3, 9, 11, 12, hx('#2A2A36'))
    v.box(4, 7, 14, 18, 5, 12, mint)
    v.box(1, 10, 16, 17, 13, 14, hx('#2A2A36'))
    v.box(5, 6, 19, 19, 10, 11, hx('#FFF2C2'), emissive=True)
    v.box(2, 9, 0, 5, 12, 17, hx('#FF7A59'))
    v.box(2, 9, 0, 5, 17, 17, hx('#E0603F'))
    v.box(4, 7, 0, 0, 14, 15, hx('#FFD3C6'))
    v.box(5, 6, 0, 0, 8, 8, hx('#FF5A5A'), emissive=True)
    return v


def night_grade(v: VoxelVolume, k=(0.80, 0.82, 0.98)):
    m = v.occ & ~v.emi
    rgb = v.rgb.astype(np.float32)
    rgb[m] = rgb[m] * np.array(k, np.float32)
    v.rgb = np.clip(rgb, 0, 255).astype(np.uint8)


def trimmed(v: VoxelVolume):
    zs, ys, xs = np.nonzero(v.occ)
    x0, x1, y0, y1, z0, z1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1, zs.min(), zs.max() + 1
    rgba = v.to_rgba_volume()[z0:z1, y0:y1, x0:x1]
    emi = (v.occ & v.emi)[z0:z1, y0:y1, x0:x1]
    return rgba, emi, (int(x0), int(y0), int(z0))


def lights_of(emi, max_lights=3):
    """Group emissive voxels into a few light centres (local coords about the slice centre)."""
    zs, ys, xs = np.nonzero(emi)
    if len(zs) == 0:
        return []
    H, L, W = emi.shape
    pts = np.stack([xs, ys, zs], 1).astype(np.float32)
    # simple clustering on x/y position
    clusters = []
    for p in pts:
        for c in clusters:
            if np.linalg.norm(c['sum'][:2] / c['n'] - p[:2]) < 6:
                c['sum'] += p
                c['n'] += 1
                break
        else:
            clusters.append({'sum': p.copy(), 'n': 1})
    clusters.sort(key=lambda c: -c['n'])
    out = []
    for c in clusters[:max_lights]:
        m = c['sum'] / c['n']
        out.append([round(float(m[0] - (W - 1) / 2), 2), round(float(m[1] - (L - 1) / 2), 2), round(float(m[2]), 2)])
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    props = {
        'base': build_base(), 'stall': build_stall(), 'vending': build_vending(),
        'tree': build_tree(), 'lamp': build_lamp(), 'scooter': build_scooter(),
    }
    strips, meta = {}, {}
    for name, v in props.items():
        if name != 'base':
            v.bevel_edges(1) if name in ('stall',) else None
        v.shade_surface(warm_top=1.12, cool_shadow=0.74, z_ao_min=0.82 if name != 'base' else 0.95)
        night_grade(v)
        rgba, emi, off = trimmed(v)
        H, L, W = rgba.shape[:3]
        strip = np.concatenate(list(rgba), axis=1)
        strips[name] = strip
        Image.fromarray(strip).save(OUT / f'{name}_slices.png')
        meta[name] = {'w': W, 'l': L, 'count': H, 'lights': lights_of(emi), 'off': off}
        print(f'{name}: {W}x{L} px, {H} slices, lights {meta[name]["lights"]}')

    # pack: one row per prop
    width = max(s.shape[1] for s in strips.values())
    height = sum(s.shape[0] for s in strips.values()) + len(strips)
    atlas = np.zeros((height, width, 4), np.uint8)
    y = 0
    for name, s in strips.items():
        atlas[y:y + s.shape[0], :s.shape[1]] = s
        meta[name]['y'] = y
        y += s.shape[0] + 1
    Image.fromarray(atlas).save(OUT / 'stall-atlas.png')
    (OUT / 'atlas.json').write_text(json.dumps(meta))
    print('atlas', atlas.shape, (OUT / 'stall-atlas.png').stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
