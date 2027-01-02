"""Inline B456 medical menu symbols and their body map views.

body-map.json records each PAA path relative to addons, its default RGB(A)
multiplier and the focus rectangle on the 576 by 1024 body view. The ACE
body regions retain their own colors and opacity. HPMK replaces only
the background. See gui/gui.hpp, gui/functions/fnc_updateBodyImage.sqf
and the ACME updateBodyImage handlers for the visibility rules.
"""
import json
import re
from pathlib import Path

MARKS = json.loads(Path(__file__).with_name("body-map.json").read_text(encoding="utf-8"))
JUNCTIONS = {"open": "junctionalwound", "packed": "junctionalwound_packed",
             "wrapped": "junctionalwrap", "xstat": "junctionalwound_xstat"}


def marker(key):
    meta = MARKS[key]
    focus = meta["focus"]
    crop = ' data-focus="' + ' '.join(map(str, focus)) + '"' if focus else ''
    if key.startswith("junction-"):
        state = key.removeprefix("junction-")
        files = JUNCTIONS[state]
        sizes = {"open": [(64, 78)] * 2, "packed": [(95, 78)] * 2,
                 "wrapped": [(324, 239), (364, 365)], "xstat": [(95, 71)] * 2}
        art = '<span class="wound-marks" aria-hidden="true">' + ''.join(
            f'<img src="img/mod/{files}_{side}_ca.png" width="{w}" height="{h}" alt="">'
            for side, (w, h) in zip(("rightarm", "leftleg"), sizes[state])) + '</span>'
    else:
        art = f'<img src="img/map/{key}.png" width="{meta["w"]}" height="{meta["h"]}" alt="">'
    return (f'<a class="map-mark" data-mark="{key}" data-no-glossary{crop} '
            f'href="img/map/{key}.webp" aria-label="Body map">{art}</a>')


# Menu selections on the front facing 512px ACE body. The casualty's right
# arm is on the reader's left. Paired marks mean either side is selectable.
SITES = {
    'head': (256, 61), 'neck': (256, 90), 'torso': (256, 140),
    'arm': (194, 185), 'arms': (194, 185), 'legs': (229, 302),
    'wrists': (183, 228), 'groin': (235, 245), 'axilla': (216, 141),
    'abdomen': (256, 202), 'sternum': (256, 118), 'shoulders': (210, 110),
    'shins': (227, 367)
}
VIEWS = {'upper': (145, 20, 237, 275), 'full': (133, 18, 261, 471),
         'limbs': (133, 20, 261, 395), 'chest': (144, 18, 237, 177)}


def placement_map(match):
    opening, view, rows = match.groups()
    x, y, width, height = VIEWS[view or 'upper']
    keys = re.findall(r'class="site-([a-z]+)"', rows)
    # Output usable connectors even in print and without scripting.
    groups = []
    for i, key in enumerate(keys):
        cx, cy = SITES[key]
        points = [cx] if cx == 256 or key == 'arm' else [cx, 512 - cx]
        dots = ''.join(f'<circle cx="{px}" cy="{cy}" r="6"/>' for px in points)
        end = round(y + height * (i + .5) / len(keys))
        pair = f'<line x1="{cx}" x2="{points[-1]}" y1="{cy}" y2="{cy}"/>' if len(points)>1 else ''
        path = f'M{points[-1]} {cy}H334L{x+width-18} {end}H{x+width}'
        groups.append(f'<g class="site-{key}"><path d="{path}"/>{pair}{dots}</g>')
    clip = f'inset({y}px 0 {512-y-height}px)'
    return (opening + f'<svg class="sensor-body" aria-hidden="true" viewBox="{x} {y} {width} {height}" '
            f'style="grid-row:1/{len(keys)+1}" xmlns="http://www.w3.org/2000/svg">'
            f'<image href="experimental/torso/ace_body.png" width="512" height="512" style="clip-path:{clip}"/>'
            + ''.join(groups) + '</svg>' + rows)


def body_marks(html):
    html = re.sub(r'(<div class="sensor-sites"(?: data-view="(\w+)")?>)(.*?)(?=</nav>)',
                  placement_map, html, flags=re.S)
    # Equipment labels come from the game inventory, after parsing the source title.
    html = re.sub(r'(<h[2345]\b[^>]*) data-map="([\w-]+)"(>.*?)(</h[2345]>)',
                  lambda m: m[1] + m[3] + marker(m[2]) + m[4], html, flags=re.S)
    # Keep each menu action and its map link together as a single translation
    # slot, with separate targets for the menu screenshot and the body view.
    html = re.sub(r'(<span class="game-action"[^>]*>[^<]+</span>)<!--map:([\w-]+)-->',
                  lambda m: f'<span class="action-mark">{m[1]}{marker(m[2])}</span>', html)
    return re.sub(r'<!--map:([\w-]+)-->', lambda m: marker(m[1]), html)
