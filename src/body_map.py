"""Inline B456 medical menu symbols and their body map views.

body-map.json records each PAA path relative to addons, its default RGB(A)
multiplier and the focus rectangle on the 576 by 1024 body view. The ACE
base and neutral tissue layers are common to all views except HPMK, which
replaces the base. See gui/gui.hpp, gui/functions/fnc_updateBodyImage.sqf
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


def body_marks(html):
    # Equipment labels come from the game inventory, after parsing the source title.
    html = re.sub(r'(<h[2345]\b[^>]*) data-map="([\w-]+)"(>.*?)(</h[2345]>)',
                  lambda m: m[1] + m[3] + marker(m[2]) + m[4], html, flags=re.S)
    # Keep each menu action and its map link together as a single translation
    # slot, with separate targets for the menu screenshot and the body view.
    html = re.sub(r'(<span class="game-action"[^>]*>[^<]+</span>)<!--map:([\w-]+)-->',
                  lambda m: f'<span class="action-mark">{m[1]}{marker(m[2])}</span>', html)
    return re.sub(r'<!--map:([\w-]+)-->', lambda m: marker(m[1]), html)
