"""Render the B456 inventory, detail viewer and shared search records."""
from html import escape
import json
from pathlib import Path
import re

from gear import GROUPS, MASSES, load_label, weight, weight_text

SRC = Path(__file__).parent


# Give each category a recognizable mix of shapes without changing its reading order.
FAN_ITEMS = {
    "Airway": ("OPA", "i-gel", "ACCUVAC", "Endotracheal Tube"),
    "Assessment & monitors": ("Pressure Cuff", "Pulse Oximeter", "Tempus Pro Monitor", "SureTemp Plus 690"),
    "Bleeding & dressings": ("Tourniquet (CAT)", "Combat Gauze", "Elastic Wrap", "XStat 30"),
    "Blood & storage": ("Stored Whole Blood", "Golden Hour CSWB-4U", "Fresh Whole Blood", "Field Blood Transfusion Kit"),
    "Breathing & oxygen": ("Bag-Valve-Mask", "Oxygen Tank", "Ventway Sparrow Robust", "Non-Rebreather Mask"),
    "Burns, eyes & gloves": ("Silver Nylon Dressing", "Eye Shield", "Eye Washer", "Nitrile Gloves"),
    "CBRN": ("CBRN Suit (Blue)", "Chemical Detector", "APR (Black) [CSAT]", "CS Grenade"),
    "Chest injuries": ("NCD Kit", "Chest Seal", "Thoracostomy Kit", "Chest Tube Kit"),
    "Fluids": ("Normal Saline", "Plasma", "PlasmaLyte-A", "Mannitol 20% (500mL)"),
    "IV & IO access": ("18g IV", "NAR BOA Constricting Band", "EZ-IO", "FAST1 IO"),
    "IV lines & equipment": ("IV Line (Administration Set) (QTTS)", "Pressure Infuser Bag", "LifeWarmer Quantum", "Y-Type Blood Tubing Set (QTTS)"),
    "Medical chests & crates": ("Medical Chest (Full Stock)", "Basic Medical Supply Crate",
                                "Medical Chest 08 (BLOOD)", "CBRN Supply Crate"),
    "Medication": ("Epinephrine Autoinjector", "Acetaminophen", "Amiodarone Vial", "Naloxone Nasal Spray"),
    "Other chest supplies": ("First Aid Kit", "Medikit", "Personal Aid Kit"),
    "Syringes": ("1 mL Drawn Syringe", "3 mL Drawn Syringe", "5 mL Drawn Syringe", "10 mL Drawn Syringe"),
    "Transport": ("Drag Straps", "SKED Rescue Stretcher", "NAR Talon® II 90C Bag", "Body Bag"),
}


# Only compare an attribute when both selected items have a documented value.
# An absent attribute says nothing about the item's capabilities.
COMPARISON_FIELDS = {
    "Self treatment": {"Pressure Bandage": "Yes", "Emergency Trauma Dressing (ETD)": "No"},
    "Secures a splint": {"Elastic Wrap": "Yes", "Surgical Kit": "No"},
    "Needs a covering dressing": {"Combat Gauze": "Yes", "XStat 30": "No", "NAR AAJT-S": "No"},
    "Stays in during vomiting": {"OPA": "No", "NPA": "Yes", "i-gel": "Yes"},
    "Inflatable cuff": {"i-gel": "No", "Endotracheal Tube": "Yes", "Cric Kit": "Yes", "NPA": "No", "OPA": "No"},
    "Continuous suction": {"Emergency Disposable Suction Bag": "No", "ACCUVAC": "Yes"},
    "Automatic breaths": {"Bag-Valve-Mask": "No", "Pocket BVM": "No", "Ventway Sparrow Robust": "Yes"},
    "Pacing": {"Automated External Defibrillator": "No", "Tempus LS Defibrillator": "Yes"},
    "Base flow": {"14g IV": "375mL/min", "16g IV": "250mL/min", "18g IV": "137.5mL/min", "20g IV": "87.5mL/min", "EZ-IO": "137.5mL/min", "FAST1 IO": "162.5mL/min"},
    "Extension tubing": {"Saline Lock": "No", "IV Extension Set": "Yes"},
    "Saline reserve": {"IV Line (Administration Set) (QTTS)": "No", "Y-Type Blood Tubing Set (QTTS)": "Yes"},
    "Fits a Talon II": {"IV Stand (Empty)": "No", "NAR adjustable IV pole": "Yes"},
    "Custom medication mixtures": {"Normal Saline": "Yes", "PlasmaLyte-A": "No"},
    "Immediate effective volume": {"Plasma": "30%", "Normal Saline": "0%", "PlasmaLyte-A": "0%", "Stored Whole Blood": "100% if accepted", "Fresh Whole Blood": "100% if accepted"},
    "Can speed up fluid conversion": {"Stored Whole Blood": "No", "Fresh Whole Blood": "Yes"},
    "Blood capacity": {"Golden Hour CSWB-1U": "500mL", "Golden Minute CSWB-2U": "1000mL", "Golden Hour CSWB-4U": "2000mL"},
    "Uses drinking water": {"Eye Washer": "No", "Canteen": "Yes", "Water Bottle": "Yes"},
    "IV access supplies": {"Basic Medical Supply Crate": "No", "Advanced Medical Supply Crate": "Yes"},
    "Wheeled carrier after setup": {"SKED Rescue Stretcher": "No", "SKED (laid out)": "No", "Talon II (deployed)": "Yes", "Talon II (folded)": "Yes"},
}


def comparison_data(title, variant):
    fields = {key: values[title] for key, values in COMPARISON_FIELDS.items() if title in values}
    if title == "IV Start Kit":
        gauge = re.search(r"\((\d+)G\)", variant["name"])[1]
        fields["Base flow"] = COMPARISON_FIELDS["Base flow"][f"{gauge}g IV"]
    if title == "Oxygen Tank":
        fields["Oxygen capacity"] = {"ACME_OxygenTank_255": "255L", "ACME_OxygenTank_425": "425L"}[variant["key"]]
    if title == "Pocket BVM":
        fields["Opens on first use"] = "Yes" if "(Stored)" in variant["name"] else "No"
    if title == "Bag-Valve-Mask":
        fields["Opens on first use"] = "No"
    attrs = ""
    if fields:
        attrs += f' data-features="{escape(json.dumps(fields, separators=(",", ":")))}"'
    if variant["key"] in MASSES:
        attrs += f' data-mass="{MASSES[variant["key"]]:g}"'
    return attrs


def item_fan(group, items):
    artwork = {item["title"]: item["variants"][0]["image"] for item in items}
    icons = ''.join(
        f'<span><img src="{escape(artwork[title])}" title="{escape(title)}" '
        f'width="48" height="48" loading="lazy" alt=""></span>'
        for title in FAN_ITEMS[group]
    )
    return f'<span class="item-fan" aria-hidden="true" translate="no">{icons}</span>'


def name_key(label):
    """Ignore case and sort sizes numerically, so 5 mL precedes 10 mL."""
    return re.sub(r"\d+", lambda number: number[0].zfill(12), label.casefold())


# Renaming inventory entries must not invalidate old links or comparison URLs.
SAVED_ANCHORS = {i["title"]: i["anchor"] for group in GROUPS.values() for i in group if "anchor" in i}


def anchor(title):
    if title in SAVED_ANCHORS:
        return SAVED_ANCHORS[title]
    return "item-" + re.sub("[^a-z0-9]+", "-", title.lower()).strip("-")


def source_options(sources):
    """Keep the full game location as the value for filtering and links."""
    categories = {group: [] for group in (
        "ACE Arsenal", "Medical chests", "Supply crates", "Eden",
        "Mission equipment", "Prepared items"
    )}
    for name in sorted(sources):
        label = name.split(" > ")[-1]
        if name.startswith("ACE Arsenal"):
            group = "ACE Arsenal"
        elif name.startswith("Medical Chest "):
            group = "Medical chests"
            label = name.removeprefix("Medical Chest ")
        elif name.endswith("Supply Crate"):
            group = "Supply crates"
            label = name.removesuffix(" Supply Crate")
        elif name.startswith("Eden"):
            group = "Eden"
        elif name.startswith(("Zeus", "Mission", "Talon", "Blood Fridge (Stocked)")):
            group = "Mission equipment"
        else:
            group = "Prepared items"
        categories[group].append(f'<option value="{escape(name)}">{escape(label)}</option>')
    return "".join(f'<optgroup label="{group}">{"".join(values)}</optgroup>'
                   for group, values in categories.items() if values)


def item_row(item, sources, keys, titles, priority):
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
            f'<option value="{escape(key)}" data-weight="{weight(key)}" data-src="{escape(image)}" '
            f'data-places="{escape("|".join(locations))}" data-stock="{escape(stock)}" '
            f'data-note="{escape(variant.get("note", ""))}"{comparison_data(title, variant)}>{escape(name)}</option>'
        )
    first = item["variants"][0]
    # Keep the mass directly under the name the reader sees. When the picker
    # replaces the inventory name, the label follows the selected variant.
    same_name = title in (first["name"], first["name"] + " (ETD)")
    in_heading = same_name and len(options) == 1
    mass = load_label(first["key"], placeholder=True)
    visual = " is-photo" if not first["image"].startswith("img/items/") else ""
    guide = item.get("guide", "")
    if guide and ("#" not in guide or not item.get("guideTitle")):
        raise ValueError(f"Link {title} directly to a named guide section")
    fallback = item.get("alternative")
    extra = ""
    if fallback:
        if fallback["title"] not in titles or fallback["title"] == title:
            raise ValueError(f"Invalid alternative for {title}")
        extra = (f' data-alternate="{anchor(fallback["title"])}"'
                 f' data-difference="{escape(fallback["difference"])}"')
    alternate = ""
    if fallback:
        alternate = (f'<div class="item-alternate"><h3>Alternative</h3>'
                     f'<a href="#{anchor(fallback["title"])}">{escape(fallback["title"])}</a>'
                     f'<p>{escape(fallback["difference"])}</p></div>')
    places = "".join(f'<li>{escape(place)}</li>' for place in first["where"])
    # Native summaries, guide links and the whole inventory remain usable offline
    # with scripts disabled. Only the interactive version uses the variant picker.
    remaining = "".join(
        f'<li><img src="{v["image"]}" width="48" height="48" loading="lazy" alt="">'
        f'<strong>{escape(v["name"])}</strong>{load_label(v["key"])}'
        f'<span>{escape(v.get("note", ""))}</span>'
        f'<span>{escape(", ".join(v["where"]))}</span></li>'
        for v in item["variants"][1:]
    )
    return f'''<li class="item-slot" id="{anchor(title)}" data-priority="{priority}"{extra}>
<details class="item-disclosure wiki-disclosure">
<summary class="item-card" data-tags="{escape(item.get('tags', ''))}">
<span class="item-art{visual}"><img src="{first['image']}" width="64" height="64" loading="lazy" alt=""></span>
<span class="item-copy"><strong>{escape(title)}</strong>{mass if in_heading else ''}</span>
<span class="item-place">{escape(first['where'][0])}</span>
</summary>
<div class="item-inline">
<div class="item-preview{visual}"><img src="{first['image']}" width="144" height="144" loading="lazy" alt="{escape(first['name'])}"></div>
<div class="item-facts">
<span class="item-name"{' hidden' if same_name else ''}>{escape(first['name'])}</span>
<label class="item-picker" hidden><select class="item-variant" aria-label="Item variant">{"".join(options)}</select></label>
{'' if in_heading else mass}
<!-- gear-actions:{first["key"]} -->
<p class="item-use">{escape(item['use'])}</p>
<p class="item-note"{' hidden' if not first.get('note') else ''}>{escape(first.get('note',''))}</p>
<div class="item-links">
{f'<a class="item-guide" href="{escape(guide)}">{escape(item["guideTitle"])}</a>' if guide else ''}
<button type="button" class="item-stock" hidden>View contents</button>
<button type="button" class="item-inline-compare" aria-haspopup="dialog" hidden>Compare</button>
</div>
<div><h3>Where to find it</h3><ul class="item-places">{places}</ul></div>
{f'<noscript><ul class="item-fallback">{remaining}</ul></noscript>' if remaining else ''}
{alternate}
<button type="button" class="item-inline-close" hidden>Close</button>
</div>
</div>
</details>
</li>'''


def detail_panel(second=False):
    """Fields align across both sides. Keep the first panel's stable IDs."""
    prefix = "item-other-" if second else "item-"
    side = "Second" if second else "First"
    return f'''<section id="{prefix}panel" class="item-panel" aria-labelledby="{prefix}title">
<label class="item-picker item-switch"><select id="{prefix}choice" aria-label="{side} item"></select></label>
<div class="item-preview"><img alt=""></div>
<div class="item-identity"><h2 id="{prefix}title"></h2>
<span id="{prefix}name"></span>
<label class="item-picker"><select id="{prefix}variant" aria-label="{'Second item' if second else 'Item'} variant"></select></label></div>
<div class="gear-weight" id="{prefix}weight" hidden>{weight_text()}<span class="weight-difference" hidden></span></div>
<div class="item-differences" id="{prefix}differences" hidden></div>
<div><p id="{prefix}purpose"></p><p id="{prefix}note"></p></div>
<div class="item-links"><a id="{prefix}guide"></a><button type="button" id="{prefix}stock">View contents</button></div>
<div><h3>Where to find it</h3><ul id="{prefix}places"></ul></div>
<div id="{prefix}alternative" class="item-alternate"><h3>Alternative</h3><button type="button"></button><p></p></div>
</section>'''


def build_catalog():
    groups = GROUPS
    sources = {place for group in groups.values() for item in group
               for variant in item["variants"] for place in variant["where"]}
    titles = {item["title"] for group in groups.values() for item in group}
    for field, values in COMPARISON_FIELDS.items():
        if unknown := values.keys() - titles:
            raise ValueError(f"Unknown items in {field}: {sorted(unknown)}")
    keys = set()
    records = [dict(p="Items", f="items.html", a="", h="Items",
                    t="Pictures, uses and locations of equipment and supplies.",
                    aliases="inventory gear arsenal equipment catalog")]
    # Keep the search index in its original order for equally ranked matches.
    # The rendered inventory and both comparison pickers use display order.
    sections = {}
    for group, items in groups.items():
        rows = []
        for item in items:
            title = item["title"]
            rows.append((name_key(title), item_row(item, sources, keys, titles, len(records))))
            records.append(dict(p="Items", f="items.html", a=anchor(title), h=title,
                                t=item["use"] + " " + item["variants"][0]["where"][0],
                                aliases=item.get("tags", "")))
        primary = {item["variants"][0]["where"][0] for item in items}
        common = escape(primary.pop()) if len(primary) == 1 else ""
        entries = "".join(row for _, row in sorted(rows))
        sections[group] = (
            f'<details class="item-group wiki-disclosure" data-group="{escape(group)}">'
            f'<summary class="item-section-head">{item_fan(group, items)}<h2>{escape(group)}</h2>'
            f'<span class="item-group-count">{len(items)}</span></summary>'
            f'<div class="item-group-source" translate="no">{common}</div>'
            f'<ul class="item-list">{entries}</ul></details>'
        )
    names = sorted(groups, key=name_key)
    choices = "".join(f'<option value="{escape(text)}">{escape(text)}</option>' for text in names)

    return f'''<h1>Items</h1>
<p class="item-intro">In <b>ACE Arsenal</b>, select a uniform, vest or backpack to see <b>Medical Items</b>.</p>
<noscript><style>.item-tools {{display:none}}</style></noscript>
<div class="item-tools" role="search" aria-label="Items">
<div class="item-controls">
<label class="item-query"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>
<input id="item-search" aria-label="Search items" type="search" autocomplete="off" placeholder="Search by name or use"></label>
<label class="item-picker"><select id="item-group" aria-label="Category"><option value="">All categories</option>{choices}</select></label>
<label class="item-picker"><select id="item-source" aria-label="Location"><option value="">All locations</option>{source_options(sources)}</select></label>
</div>
<div class="item-feedback"><output id="item-count" aria-live="polite">{len(records)-1} items</output>
<button type="button" id="item-reset" hidden>Clear filters</button>
<button type="button" id="item-compare" aria-haspopup="dialog">
<svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true"><path d="M1 3h7v14H1zM12 3h7v14h-7z"/></svg>Compare</button></div>
</div>
<p id="item-empty" hidden>No items match. Try a shorter name or clear the filters.</p>
<p id="item-origin" hidden></p>
<div id="item-results">{"".join(sections[name] for name in names)}</div>
<dialog id="item-detail" class="is-pair" aria-label="Compare items">
<div class="item-bar">
<button type="button" id="item-mode">End comparison</button>
<button class="item-close" type="button" aria-label="Close" autofocus><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button>
</div>
<div class="item-view">{detail_panel()}{detail_panel(True)}</div>
</dialog>''', records
