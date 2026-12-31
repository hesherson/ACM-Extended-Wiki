"""Release checks for the visible guide. Exclude code samples and search data."""
from html import unescape
from html.parser import HTMLParser
from math import isclose
from pathlib import Path
from xml.etree.ElementTree import TreeBuilder
import json
import re

from check_fact_translations import VOID, guide_keys, check_points

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
SRC = ROOT / "src"


def read(path):
    return path.read_text(encoding="utf-8")


def plain(text):
    return " ".join(unescape(re.sub(r"<[^>]*>", "", text)).split())


def require(test, error):
    if not test:
        raise ValueError(error)


for name in ("README.md", "AGENTS.md"):
    require("DESIGN.md" in read(ROOT / name), f"{name} must link the standard")
require((ROOT / "DESIGN.md").is_file(), "Missing design and writing standard")

pages = {}
version = re.search(r'<p class="lede">(v[\d.]+ \(B\d+\))</p>', read(SRC / "content/index.html"))[1]
removed = re.compile(
    r"[\u2190-\u21ff\u2794\u279c\u27a1]|high and tight|Arma 3|BATDOK|"
    r"\bAAJT S\b|\bHPMK I\b|\bPlasmaLyte\b(?!-A)", re.I)
actions = 0
preview = None
for page in sorted(DOCS.glob("*.html")):
    html = read(page)
    require(f'<span class="ver">{version}</span>' in html, f"{page.name}: missing sidebar build")
    article = re.search(r"<main\b[^>]*>(.*?)</main>", html, re.S)[1]
    article = re.sub(r"<(script|style|pre|code)\b[^>]*>.*?</\1>", "", article, flags=re.S)
    # Every guide can open the same separate preview. Check its actions,
    # wording and translations once, and compare it on all other pages.
    panel = re.search(r'</main>(<div id="previewContent" role="main" hidden>.*?)\n</div>\n<div id="glpop"', html, re.S)
    require(panel and (preview is None or panel[1] == preview), f"{page.name}: missing or inconsistent preview")
    preview = panel[1]
    if page.stem == 'index':
        article += preview
    pages[page.name] = article
    if 'id="sbList"' in html and page.stem != 'medications':
        # Section IDs beginning with "topic-" may still be real content.
        # Only the invisible group labels are exempt from direct navigation.
        for block in re.findall(r'<div class="sec-head\b[^"]*">(.*?)</div>', article, re.S):
            heading = re.search(r'<h[23]\b[^>]*\bid="([^"]+)"', block)
            require(heading, f"{page.name}: section needs an addressable heading")
            anchor = heading[1]
            require(f'href="#{anchor}" data-a="{anchor}"' in html,
                    f"{page.name}: missing contents link for {anchor}")
            require(f'href="#{anchor}" data-jump="{anchor}"' in html,
                    f"{page.name}: missing sidebar link for {anchor}")
    for group in re.findall(r'<dl class="[^"]*\bprocedure-facts\b[^"]*">(.*?)</dl>', article, re.S):
        fields = re.findall(r'<(dt|dd)\b', group)
        require(fields and fields == ['dt', 'dd'] * (len(fields) // 2),
                f"{page.name}: each label needs its own explanation")
        for text in re.findall(r'<dd>(.*?)</dd>', group, re.S):
            if 'class="fact-list"' not in text:
                require(len(plain(text)) < 148 or '. ' not in plain(text),
                        f"{page.name}: separate the facts in {plain(text)[:48]}")
    match = removed.search(plain(article))
    if match:
        raise ValueError(f"{page.name}: check wording {match[0]!r}")
    for heading in re.findall(r"<h[1-4]\b[^>]*>(.*?)</h[1-4]>", article, re.S):
        require("?" not in plain(heading), f"{page.name}: use a descriptive heading")
    for action in re.findall(r'<span class="game-action"[^>]*>(.*?)</span>', article, re.S):
        actions += 1
        require(re.fullmatch(r"[^\[\]]+", plain(action)), f"{page.name}: remove brackets from {action}")
    for tag in re.findall(r'<img\b[^>]*\bsrc="[^"]+"[^>]*>', article):
        for attr in ("width", "height"):
            require(re.search(rf'\s{attr}="[1-9]\d*"', tag), f"{page.name}: reserve {attr} for {tag[:100]}")

catalogue = json.loads(read(SRC / "items.json"))
items = [item for group in catalogue.values() for item in group]
require(pages["items.html"].count('<details class="item-group wiki-disclosure" data-group=') == len(catalogue),
        "Every item category needs a collapsed disclosure")
require(pages["items.html"].count('<details class="item-disclosure wiki-disclosure">') == len(items),
        "Every item needs its own inline disclosure")
for file in ("languages.js", "language-loader.js", "search.js"):
    require(not re.search(r"translate\.goog|_x_tr_tl|window\.open\(", read(SRC / file)),
            f"{file}: keep language changes in the wiki")
points = guide_keys(pages)
# Check the same individual definitions and suggested searches that players see.
runtime = read(DOCS / "wiki.js")
terms = json.loads(re.search(r"var TERMS=(.*?);\n", runtime)[1])
questions = json.loads(re.search(r"var QUESTIONS=(.*?);\n", runtime)[1])
prompts = [q['ask'] if q['ask'].endswith('?') else 'How do I ' + q['ask'] + '?' for q in questions]
points.update({line: "glossary" for _, body in terms.values() for line in body.splitlines()})
points.update({label: "search" for label in prompts})
points.update({item['use']: "items" for item in items})
# Check shortcuts against the published article, including steps inside folded help.
quick = json.loads(read(SRC / "quick-answers.json"))
for row in quick:
    path, _, anchor = row["href"].partition("#")
    page = path.partition("?")[0]
    require(anchor and f'id="{anchor}"' in pages.get(page, ""), f"Missing search destination {row['href']}")
    require(row["title"].strip() and all(row["match"]) and row["match"], f"Incomplete shortcut {row['href']}")
    if row.get("example"):
        points[row["example"]] = row["href"]
    require(len(row.get("answer", [])) <= 2, f"Keep the answer short for {row['href']}")
    for label, *slots in row.get("answer", []):
        require(re.findall(r"\[(\d+)\]", label) == [str(i+1) for i in range(len(slots))],
                f"Check the controls in {row['href']}")
        points[label] = row["href"]
for feature in ("reader", "procedures", "practice", "troubleshooting", "physics",
                "concise", "field-air", "field-circ", "field-trauma", "field-care"):
    points.update({label: feature for label in json.loads(read(SRC / "locales" / (feature + ".json")))})

for source in (SRC / "locales").glob("concise-*.json"):
    points.update({label: source.stem for label in json.loads(read(source))})

# Preserve complete decimal values even where grammar changes their order.
def card_values(text):
    values = re.findall(r"\d+(?:[.,]\d+)?", text.replace("٫", "."))
    return sorted(v.replace(",", ".") for v in values), text.replace("٪", "%").count("%")


card_labels = json.loads(read(SRC / "locales" / "medication-cards.json"))
packs = sorted((DOCS / "locales").glob("*.js"))
require(packs, "Missing language packs")
vocabulary = json.loads(read(SRC / "locales" / "abbreviations.json"))
require(set(vocabulary) == {p.stem for p in packs}, "Missing abbreviation vocabulary")
for pack in packs:
    payload = read(pack).strip().removeprefix("window.WikiPacks.install(").removesuffix(")")
    language, entries, names = json.loads("[" + payload + "]")
    require(language == pack.stem and names == vocabulary[language],
            f"{pack.stem}: check first use terminology in the offline pack")
    check_points(pack.stem, entries, points)
    # Clotting symbols belong to the in game display, including screenshot descriptions.
    for label, translated in entries.items():
        if "saline" in label.lower() and "sarin" not in label.lower():
            require(not re.search(r"サリン|沙林|萨林|사린|\b(?:sarin|зарин)\b", translated, re.I),
                    f"{pack.stem}: saline translated as sarin in {label!r}")
        markers = re.findall(r"\[[CWS]\]", label)
        if markers:
            require(re.findall(r"\[[CWS]\]", translated) == markers,
                    f"{pack.stem}: check wound markers in {label!r}")
    for label in card_labels:
        require(label in entries and card_values(label) == card_values(entries[label]),
                f"{pack.stem}: check medication numbers in {label!r}")
    destinations = {}
    for label, question in zip(prompts, questions):
        query = entries[label].strip(" ¿?？؟").casefold()
        require(destinations.setdefault(query, question["href"]) == question["href"],
                f"{pack.stem}: ambiguous question {query}")
guided = [item for item in items if item.get("guide")]
for item in guided:
    page, _, anchor = item["guide"].partition("#")
    require(item.get("guideTitle") and anchor and f'id="{anchor}"' in pages.get(page, ""),
            f"{item['title']}: add a named guide link to the exact section")

meds = re.findall(r'<div class="drug" id="([^"]+)">(<header>.*?)(?=<div class="med-details">)', pages["medications.html"], re.S)
data = json.loads(read(SRC / "medication_cards.json"))
require(len(meds) == len(data) and set(dict(meds)) == set(data), "Missing medication grid")
for key, med in meds:
    groups = data[key]['indications']
    require(groups and len(groups) == med.count('class="med-use"'), f"{key}: missing indications")
    require('class="game-action"' not in med, f"{key}: move controls to a procedure guide")
    require(not re.search(r'\d\s+(?:mL|mcg|mg|kg|g|s|min|mins)\b', plain(med)), f"{key}: attach units to quantities")
    for group in groups:
        require(group['routes'] and group['use'], f"{key}: missing indication or route")
        for row in group['routes']:
            require(all(row[k] for k in ('route', 'dose', 'peak')), f"{key}: incomplete route")
            require(len(row['dose'].split()) <= 2, f"{key}: keep explanations outside dose cells")
            if 'volume' in row:
                require(re.fullmatch(r'[\d.]+mL', row['volume']), f"{key}: use a separate volume")


class InfusionBlocks(HTMLParser):
    """Read the two rendered views without depending on wrapper tags or attribute order."""

    def __init__(self, html, *, recipes=False):
        super().__init__()
        self.recipes = recipes
        self.blocks = {}
        self.depth = 0
        self.feed(html)
        self.close()
        require(not self.depth, "Unclosed infusion block")

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if not self.depth:
            if self.recipes:
                if tag != "tr" or "data-infusion" not in attrs or "data-art" not in attrs:
                    return
            elif "med-infusion" not in attrs.get("class", "").split():
                return
            self.tree = TreeBuilder()
        self.tree.start(tag, attrs)
        if tag in VOID:
            self.tree.end(tag)
        else:
            self.depth += 1

    def handle_data(self, text):
        if self.depth:
            self.tree.data(text)

    def handle_endtag(self, tag):
        if not self.depth or tag in VOID:
            return
        self.tree.end(tag)
        self.depth -= 1
        if not self.depth:
            block = self.tree.close()
            anchor = block.get('id')
            require(anchor and anchor not in self.blocks, f"Missing or duplicate infusion ID: {anchor}")
            self.blocks[anchor] = block


def iv_text(node):
    return ' '.join(''.join(node.itertext()).split())


# Verify final volumes and units against the guide, independently of the renderer.
recipes = InfusionBlocks(pages["infusions.html"], recipes=True).blocks
panels = InfusionBlocks(pages["medications.html"]).blocks
require(len(recipes) == 18 and set(panels) == set(recipes) and 'infusion-epinephrine-cardiac-vial' not in recipes,
        'Keep one card per supported B456 infusion')
# B456 at 83kg after induction, in mg/min before display rounding.
estimates = {'infusion-ketamine': 0.919890883, 'infusion-midazolam': 0.030738106,
             'infusion-propofol': 2.99522437}
def check_infusion(anchor, panel):
    fields = {}
    for node in panel.iter():
        for name in node.get("class", "").split():
            fields.setdefault(name, []).append(node)

    def field(name):
        matches = fields.get(name, [])
        require(len(matches) == 1, f"{anchor}: expected one {name}")
        return matches[0]

    require(f'href="medications.html#{anchor}"' in pages["infusions.html"], f"{anchor}: missing rate link")
    workspace = field('iv-workspace')
    cells = [iv_text(next(cell.iterfind('.//*[@class="table-value"]'), cell)).replace(' ', '')
             for cell in recipes[anchor].iter('td')]
    require(len(cells) in (4, 6), f"{anchor}: incomplete recipe")
    amount, volume = (cells[1], cells[3]) if len(cells) == 6 else cells[:2]
    product = re.search(r'[\d.]+(?:g|mg|mcg)/\d+mL$', iv_text(field('iv-product')))
    require(product and product[0] == f"{amount}/{volume}", f"{anchor}: check bag total")
    mass, unit = re.fullmatch(r'([\d.]+)(g|mg|mcg)', amount).groups()
    volume = int(volume.removesuffix('mL'))
    if anchor in ('infusion-hypertonic-saline-3', 'infusion-mannitol'):
        expected, quantity = 'mL', volume
    else:
        expected = 'mcg' if anchor in ('infusion-epinephrine', 'infusion-norepinephrine', 'infusion-fentanyl') else 'mg'
        quantity = float(mass) * {'g': 1000, 'mg': 1, 'mcg': .001}[unit]
        if expected == 'mcg':
            quantity *= 1000
    require(workspace.get('data-unit') == expected and int(workspace.get('data-volume')) == volume
            and isclose(float(workspace.get('data-quantity')), quantity), f"{anchor}: recipe and controls disagree")

    if len(cells) == 6:
        bags = list(field('iv-bag').iter('option'))
        require([int(b.get('value')) for b in bags] == [50, 100, 250, 500, 1000]
                and [b.get('value') for b in bags if 'selected' in b.attrib] == ['100'],
                f"{anchor}: check saline sizes")
        draw = float(cells[2].removesuffix('mL'))
        dose_input = field('iv-amount')
        # Original recipe and editable stock must agree in both label and output units.
        require(isclose(draw + 100, volume) and isclose(float(dose_input.get('value')), float(mass))
                and isclose(float(workspace.get('data-stock')) * draw, float(mass))
                and isclose(float(workspace.get('data-scale')) * float(mass), quantity)
                and isclose(float(dose_input.get('step')) * 100, float(workspace.get('data-stock'))),
                f"{anchor}: check syringe volume, draw resolution and medication units")
    else:
        require('iv-bag' not in fields and 'iv-amount' not in fields and 'data-stock' not in workspace.attrib,
                f"{anchor}: no mixing controls for fixed products")
    options = list(field('iv-set').iter('option'))
    selected = [int(opt.get('value')) for opt in options if 'selected' in opt.attrib]
    require([int(opt.get('value')) for opt in options] == [10, 15, 20, 60] and len(selected) == 1
            and all(iv_text(opt) == f"{opt.get('value')}gtt/mL" for opt in options), f"{anchor}: check drip set")
    drop_set = selected[0]
    position = int(workspace.get('data-position'))
    require(0 <= position <= 100 and field('iv-clamp').get('aria-valuenow') == str(position)
            and iv_text(field('iv-percent')) == f"{position}%", f"{anchor}: inconsistent clamp position")
    # fn_clampPositionToDrops uses a quadratic curve and rounds to 5gtt/min.
    drops = 5 * int(120 * (position / 100) ** 2 / 5 + .5)
    require(drops > 0 and iv_text(field('iv-drops')) == f"{drops}gtt/min", f"{anchor}: check drip rate")
    dose, result_unit = re.fullmatch(r'([\d.]+)(mg|mcg|mL)/min', iv_text(field('iv-rate'))).groups()
    rate = quantity / volume * drops / drop_set
    digits = 2 if rate >= .1 else 1 - int(f'{rate:e}'.split('e')[1])
    require(result_unit == expected and isclose(float(dose),round(rate, digits),abs_tol=1e-8),
            f"{anchor}: rate does not match the example")
    if anchor in estimates:
        target = estimates[anchor]
        fixed = anchor == 'infusion-midazolam'
        if fixed:
            require('iv-weight' not in fields and iv_text(field('iv-fixed')) == 'Weight does not change this rate.',
                    f"{anchor}: identify the fixed maintenance estimate")
        else:
            require(field('iv-weight').get('value') == '83', f"{anchor}: check the default weight")
        require(workspace.get('data-weighted') == ('0' if fixed else '1')
                and isclose(float(workspace.get('data-maintenance')), target, rel_tol=1e-6)
                and iv_text(field('iv-estimate').find('strong')) == f'≈{target:.2g}mg/min',
                f"{anchor}: check the B456 maintenance estimate at 83kg")
        require(quantity / volume * (drops - 5) / drop_set < target <= rate
                and iv_text(field('iv-target')).endswith(f"{position}% · {drops}gtt/min"),
                f"{anchor}: use the first drip rate that reaches the maintenance estimate")
    else:
        require('data-maintenance' not in workspace.attrib and 'iv-estimate' not in fields,
                f"{anchor}: unexpected sedation estimate")


for anchor, panel in panels.items():
    check_infusion(anchor, panel)

issues = re.findall(r'<h2 id="([^"]+)">.*?</h2>(.*?)(?=<h2 |$)', pages["troubleshooting.html"], re.S)
require(len(issues) >= 5, "Missing troubleshooting scenarios")
for anchor, body in issues:
    require(re.search(r'href="[^"]+\.html#[^"]+"', body), f"{anchor}: link to the relevant procedure")
    require(any(f'href="troubleshooting.html#{anchor}"' in text for name, text in pages.items()
                if name != "troubleshooting.html"), f"{anchor}: missing link from the guide")
print(f"Checked {len(pages)} pages, {actions} game actions, {len(guided)} item destinations, "
      f"{len(meds)} medication lists, {len(issues)} troubleshooting sections and "
      f"{len(points)} guide entries in {len(packs)} translations.")
