"""Build the offline item directory and its entries in the shared search index."""
from html import escape
import json
from pathlib import Path
import re

SRC = Path(__file__).parent


def anchor(title):
    return "item-" + re.sub("[^a-z0-9]+", "-", title.lower()).strip("-")


def card(item, sources, keys):
    title = item["title"]
    options = []
    for variant in item["variants"]:
        key = variant["key"]
        image = variant["image"]
        name = variant["name"]
        locations = variant["where"]
        if (key in keys or not locations or not name or not item["use"]
                or not image.startswith("img/") or not (SRC / image).is_file()):
            raise ValueError(f"Invalid item variant or duplicate key: {key}")
        keys.add(key)
        stock = ""
        if key.startswith("ACME_MedicalChest"):
            stock = name if name in sources else "Medical Chest Full Stock"
        elif "SupplyCrate" in key:
            stock = title
        if stock and stock not in sources:
            raise ValueError(f"Missing inventory: {stock}")
        options.append(
            f'<option value="{escape(key)}" data-src="{escape(image)}" '
            f'data-places="{escape("|".join(locations))}" data-stock="{escape(stock)}">'
            f'{escape(name)}</option>'
        )
    first = item["variants"][0]
    visual = " is-photo" if not first["image"].startswith("img/items/") else ""
    guide = item.get("guide", "")
    return f'''<div class="item-slot" id="{anchor(title)}">
<button type="button" class="item-card" aria-haspopup="dialog" data-tags="{escape(item.get('tags', ''))}">
<span class="item-art{visual}"><img src="{first['image']}" width="96" height="96" loading="lazy" alt=""></span>
<span class="item-copy"><strong>{escape(title)}</strong>
<span class="item-use">{escape(item['use'])}</span>
<span class="item-place">{escape(first['where'][0])}</span></span>
</button>
<template>{"".join(options)}</template>
{f'<a hidden href="{escape(guide)}">Open guide</a>' if guide else ''}
</div>'''


def build_catalog():
    groups = json.loads((SRC / "items.json").read_text(encoding="utf-8"))
    sources = {place for group in groups.values() for item in group
               for variant in item["variants"] for place in variant["where"]}
    keys = set()
    records = [dict(p="Items", f="items.html", a="", h="Items",
                    t="Pictures, uses and locations of equipment and supplies.",
                    aliases="inventory gear arsenal equipment catalog")]
    sections = []
    for group, items in groups.items():
        cards = []
        for item in items:
            title = item["title"]
            cards.append(card(item, sources, keys))
            records.append(dict(p="Items", f="items.html", a=anchor(title), h=title,
                                t=item["use"] + " " + item["variants"][0]["where"][0],
                                aliases=item.get("tags", "")))
        sections.append(f'<section class="item-group"><h2>{escape(group)}</h2>'
                        f'<div class="item-grid">{"".join(cards)}</div></section>')

    def options(values):
        return "".join(f'<option>{escape(text)}</option>' for text in values)

    return f'''<h1>Items</h1>
<p class="item-intro">In <b>ACE Arsenal</b>, select a uniform, vest or backpack to see <b>Medical Items</b>. Select an item below for sizes and supply locations.</p>
<div class="item-tools" role="search" aria-label="Items">
<div class="item-controls">
<label class="item-query"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>
<input id="item-search" aria-label="Search items" type="search" autocomplete="off" placeholder="Search by name or use"></label>
<label class="item-picker"><select id="item-group" aria-label="Category"><option value="">All categories</option>{options(groups)}</select></label>
<label class="item-picker"><select id="item-source" aria-label="Location"><option value="">All locations</option>{options(sorted(sources))}</select></label>
</div>
<div class="item-feedback"><output id="item-count" aria-live="polite">{len(records)-1} items</output>
<button type="button" id="item-reset" hidden>Clear filters</button></div>
</div>
<p id="item-empty" hidden>No items match these filters.</p>
{"".join(sections)}
<dialog id="item-detail" aria-labelledby="item-title">
<div class="item-overlay">
<button class="item-close" type="button" aria-label="Close" autofocus><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button>
<div class="item-preview"><img alt=""></div>
<div class="item-description">
<h2 id="item-title"></h2>
<p id="item-purpose"></p>
<span class="item-label" id="item-inventory">In game</span>
<label class="item-picker"><select id="item-variant" aria-label="Item variant"></select></label>
<span id="item-name"></span>
<span class="item-label">Where to find it</span>
<ul id="item-places"></ul>
<a id="item-guide">Open guide</a>
<button type="button" id="item-stock">View contents</button>
</div></div></dialog>''', records
