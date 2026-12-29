"""Render mouse controls with a fixed size icon and a readable button name."""
import re
from html import escape, unescape
from pathlib import Path
import json

BUTTONS = {
    'LMB': ('Left', 'M9 3a7 7 0 0 0-7 7v2h7Z'),
    'RMB': ('Right', 'M15 3a7 7 0 0 1 7 7v2h-7Z'),
    'MMB': ('Middle', 'M10 4h4v7h-4Z'),
}


def mouse_key(match):
    if not match[1]:
        return match[0]
    key = match[1]
    side, shape = BUTTONS[key]
    return (f'<abbr class="mouse-key" title="{side} mouse button" data-no-glossary>{key}'
            '<svg viewBox="0 0 24 30" width="20" height="25" aria-hidden="true" focusable="false">'
            '<rect x="1" y="1" width="22" height="28" rx="10" fill="#f6f7f7" stroke="#12171b" stroke-width="1.5"/>'
            f'<path fill="#d63623" d="{shape}"/>'
            '<g stroke="#12171b" stroke-width="1.4"><path d="M1 13h22M9 1v12M15 1v12"/>'
            f'<rect x="9" y="3" width="6" height="10" rx="3" fill="{"#d63623" if key=="MMB" else "#eff1f1"}"/></g>'
            '</svg></abbr>')


def illustrate_controls(body):
    # Preserve attributes, including the accessible names of the IV controls.
    return re.sub(r'<[^>]+>|\b([LMR]MB)\b', mouse_key, show_menus(body))


# Store native frames once. A CSS viewport shows the relevant controls at text size.
PHOTOS = json.loads(Path(__file__).with_name("menu-photos.json").read_text(encoding="utf-8"))
ACTIONS = {name.casefold(): photo for photo in PHOTOS.values() for name in photo["actions"]}


def screenshot(name, *, ratio=None, limit=None, align_top=False):
    photo = PHOTOS[name]
    x, y, w, h = photo["box"]
    focus = ""
    if ratio and w / h > ratio:
        # Show more of the source above and below a shorter crop. The
        # original bounds still drive zoom and action previews.
        focus = f' data-focus="{x} {y} {w} {h}"'
        height = w / ratio
        top = photo.get("pairTop", y if align_top else y - (height - h) / 2)
        # Never move a requested frame beyond the screenshot or its subject.
        y = max(0, y + h - height, min(y, 1080 - height, top))
        y, h = round(y, 4), round(height, 4)
    caption, path = escape(photo["caption"]), photo["path"]
    build = photo.get("build", "B455" if "/menus/" in path or "/options/" in path else "B451")
    style = f"--mx:{x};--my:{y};--mw:{w};--mh:{h};--limit:{limit or min(round(w*1.27),610)}px"
    return (f'<figure class="game-shot menu-close" data-build="{build}" style="{style}">'
            f'<a href="{path}" class="shot-view menu-frame"{focus} aria-label="Enlarge screenshot. {caption}">'
            f'<img src="{path}" width="1920" height="1080" alt="{caption}" loading="lazy" decoding="async">'
            '<span aria-hidden="true" class="expand-shot"></span></a>'
            f'<figcaption>{caption}</figcaption></figure>')


def menu_group(match):
    keys = match[1].split()
    if len(keys) == 1:
        return screenshot(keys[0])
    boxes = [PHOTOS[key]["box"] for key in keys]
    ratio = min(w / h for _, _, w, h in boxes)
    widest = max(w for _, _, w, _ in boxes)
    if widest / ratio > 1080:
        raise ValueError(f"Adjust screenshot crops to fit a common frame: {keys}")
    limit = min(round(widest * 1.27), 610)
    align_top = len({y for _, y, _, _ in boxes}) == 1
    content = ''.join(screenshot(k, ratio=ratio, limit=limit, align_top=align_top) for k in keys)
    return f'<div class="shot-pair menu-pair">{content}</div>'


def preview(match):
    label = unescape(match[2]).strip().casefold()
    photo = ACTIONS.get(label)
    if not photo:
        return match[0]
    x, y, w, h = photo["box"]
    props = f' data-menu-src="{photo["path"]}" data-menu-box="{x} {y} {w} {h}"'
    return f'{match[1]}{props}>{match[2]}</span>'


def show_menus(body):
    body = re.sub(r'<!-- photos: ([\w -]+) -->', menu_group, body)
    return re.sub(r'(<span class="game-action"[^>]*)>([^<]+?)</span>', preview, body)