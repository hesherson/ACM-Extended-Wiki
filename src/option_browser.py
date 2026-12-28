"""Build the illustrated settings guide for both Pages and the offline wiki."""
from html import escape
import json
import re
from game_controls import show_menus
from guide_facts import fact_list
from pathlib import Path

SRC = Path(__file__).parent


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def option_records(title, fname):
    """Send searches for linked settings to their controls in the explorer."""
    for group in json.loads(read("options.json")):
        for row in group["items"]:
            if "anchor" in row:
                yield {"p": title, "f": fname, "a": row["anchor"], "h": row["title"],
                       "t": row["info"].replace("\n", " "), "aliases": group["title"] + " " + row["section"]}


def render_options(page):
    groups = json.loads(read("options.json"))
    anchors = []
    images = {"options/pause.png"}
    fallback = []
    for group in groups:
        images.update('options/' + f['file'] for f in group['frames'])
        fallback.append('<details><summary>' + escape(group['title']) + '</summary><dl>')
        first_rows = {}
        printed = set()
        for frame in group['frames']:
            new = [i for i, _ in frame['rows'] if i not in printed]
            if new:
                first_rows[new[0]] = frame["file"]
                printed.update(new)
        for idx, row in enumerate(group['items']):
            if "anchor" in row:
                anchors.append(f'<span class="opt-anchor" id="{escape(row["anchor"])}"></span>')
            if "frame" in row and not any(i == idx for i, _ in group["frames"][row["frame"]]["rows"]):
                raise ValueError(f"Selected frame does not show {row['key']}")
            if idx in first_rows:
                path = 'img/options/' + first_rows[idx]
                fallback.append(f'<dt><a class="opt-screen" href="{path}"><img src="{path}" '
                                f'width="1920" height="1080" loading="lazy" '
                                f'alt="{escape(group["title"])} &gt; {escape(row["section"])}"></a></dt>')
            if "detail" in row and f'id="{row["detail"]}"' not in page:
                raise ValueError(f"Missing comparison for {row['key']}")
            value = row['value']
            if row['kind'] == 'list':
                values, labels = row['params']
                value = labels[values.index(value)]
            elif row['kind'] == 'checkbox':
                value = 'On' if value else 'Off'
            elif row['kind'] == 'slider' and row['params'][3]:
                value = f'{value * 100:g}%'
            elif row.get("unit"):
                value = str(value) + row["unit"]
            default = escape(str(value)) if value != '' else 'Empty'
            description = escape(row['info'])
            if '[' in description:
                description = show_menus(re.sub(
                    r'\[[^\]]+\]', r'<span class="game-action" data-no-glossary>\g<0></span>',
                    description))
            # Line breaks in the authored copy separate independent facts.
            if '\n' in description:
                description = fact_list(description.splitlines(), separator='\n')
            if '<' in description:
                row['formatted'] = description
            fallback.append(f'<dt>{escape(row["section"])} &gt; {escape(row["title"])}</dt>'
                            f'<dd>{description} Default {default}</dd>')
        fallback.append('</dl></details>')
    data = json.dumps(groups, separators=(',', ':')).replace('<', r'\u003c')
    panel = read('options.html').replace('<!-- OPTION_FALLBACK -->', ''.join(fallback))
    scripts = f'<script type="application/json" id="option-data">{data}</script><script>{read("options.js")}</script>'
    page = page.replace('<!-- OPTION_EXPLORER -->', ''.join(anchors) + panel)
    page = page.replace('</head>', '<style>' + read('options.css') + '</style></head>', 1)
    return page.replace('</body>', scripts + '</body>'), images
