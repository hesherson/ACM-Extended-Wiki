"""Shared B456 inventory labels and carried weights for guide entries and Items."""
import json
from html import escape
from pathlib import Path
import re

SRC = Path(__file__).parent


def load(name):
    return json.loads((SRC / name).read_text(encoding="utf-8"))


GROUPS = load("items.json")
FAMILIES = {v["key"]: item for items in GROUPS.values() for item in items for v in item["variants"]}
VARIANTS = {v["key"]: v for item in FAMILIES.values() for v in item["variants"]}
MASSES = load("item-weights.json")
NAMES = load("item-names.json")
# Keep the expanded name alongside the initials that players use in the field.
LABELS = {"ACME_EmergencyTraumaDressing": "Emergency Trauma Dressing (ETD)",
          "ACME_HPMK": "NAR HPMK (HPMK-I)"}


def game_name(key):
    return LABELS.get(key, NAMES[key])


def weight(key):
    """ACE Arsenal treats each inventory mass unit as a tenth of a pound."""
    mass = MASSES.get(key)
    if mass is None:
        return ""
    lb = mass / 10
    kg = lb / 2.2046
    metric = f"{kg:.2f}kg" if kg >= 1 else f"{kg*1000:.0f}g"
    return f"{metric} / {mass:g}MU"


def weight_text(value=""):
    """Keep the unit order fixed when the label is translated."""
    return f'<span>Weight: <bdi translate="no" dir="ltr">{value}</bdi></span>'


def load_label(key, *, placeholder=False):
    value = weight(key)
    if not value and not placeholder:
        return ""
    return f'<span class="gear-weight"{"" if value else " hidden"}>{weight_text(value)}</span>'


def icon(key):
    picture = escape(VARIANTS[key]['image'])
    return f'<img class="gear-icon" src="{picture}" alt="" loading="lazy" width="64" height="64">'


def label(key):
    return f'<bdi data-no-glossary translate="no" dir="ltr">{escape(game_name(key))}</bdi>'


def picked_label(key, keys):
    items = FAMILIES[key]["variants"]
    if len(items) == 1 or sum(v["key"] in keys for v in items) > 1:
        return f"<strong>{label(key)}</strong>"
    choices = ''.join(
        f'<option value="{v["key"]}" data-weight="{weight(v["key"])}" '
        f'data-img="{escape(v["image"])}"{" selected" if v["key"] == key else ""}>'
        f'{escape(v["name"])}</option>' for v in items)
    return (f'<select class="gear-variant" dir="ltr" aria-label="{escape(FAMILIES[key]["title"])}" '
            f'translate="no">{choices}</select>')


def strip(keys, actions=""):
    """A sequence of distinct, named items for a procedure or a set of sizes."""
    rows = []
    for key in keys:
        rows.append(f'<div class="gear-row" data-key="{key}">{icon(key)}'
                    f'{picked_label(key, keys)}{load_label(key)}</div>')
    if actions:
        buttons = ''.join(f'<b>{escape(action)}</b>' for action in actions.split('|'))
        rows.append(f'<div class="item-actions" data-no-glossary>{buttons}</div>')
    return '<div class="gear-set" data-no-glossary>' + ''.join(rows) + '</div>'


def equipment(body):
    """Expand explicit inventory references before building the guide outline."""
    def entry(match):
        keys = match['keys'].split()
        tag, title = match['tag'], match['title']
        # A combination keeps one heading and lists the weight of each part.
        # Individual entries always take the display name from the game.
        if len(keys) == 1:
            key = keys[0]
            content = f'{icon(key)}{tag}<span translate="no" dir="ltr">{escape(game_name(key))}</span></h3>{load_label(key)}'
        else:
            content = f'{tag}<span translate="no" dir="ltr">{title}</span></h3>{strip(keys)}'
        return match['start'] + content

    body = re.sub(r'(?P<start><article class="item-entry" data-gear="(?P<keys>[^"]+)">\s*'
                  r'<div class="item-line">\s*)(?P<tag><h3\b[^>]*>)(?P<title>[^<]*)</h3>', entry, body)
    # Inline markers allow existing step lists, captures and anchors to stay intact.
    return re.sub(r'<div data-equipment="([^"]+)"(?: data-actions="([^"]*)")?></div>',
                  lambda m: strip(m[1].split(), m[2]), body)


def inventory_actions(pages):
    """Share the guide's rendered controls with the corresponding inventory item.
    A combined procedure cannot tell us which part owns the action. Only import
    named, single item blocks and leave multi item steps in their original guide.
    """
    actions = {}
    for page in pages.values():
        for key, section in re.findall(r'<article class="item-entry" data-gear="(\w+)">(.*?)</article>', page, re.S):
            controls = re.findall(r'<div class="item-actions"[^>]*>(.*?)</div>', section, re.S)
            if not controls:
                continue
            buttons = list(dict.fromkeys(re.findall(r'<span class="game-action"[^>]*>[^<]+</span>', ''.join(controls))))
            if not buttons:
                continue
            title = 'Action:' if len(buttons) == 1 else 'Actions:'
            actions[key] = (f'<div class="item-actions" data-no-glossary><span class="action-label">{title}</span>'
                            + ''.join(buttons) + '</div>')
    return re.sub(r'<!-- gear-actions:(\w+) -->', lambda m: actions.get(m[1], ''), pages["items"])
