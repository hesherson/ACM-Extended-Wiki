"""Build the illustrated B455 settings guide for both Pages and the offline wiki."""
from html import escape
import json
import re
from game_controls import show_menus
from pathlib import Path

SRC = Path(__file__).parent


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def render_options(page):
    groups = json.loads(read("options.json"))
    images = {"options/pause.png"}
    fallback = []
    for group in groups:
        images.update('options/' + f['file'] for f in group['frames'])
        fallback.append('<details><summary>' + escape(group['title']) + '</summary><dl>')
        for row in group['items']:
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
                row['formatted'] = description
            fallback.append(f'<dt>{escape(row["section"])} &gt; {escape(row["title"])}</dt>'
                            f'<dd>{description} Default {default}</dd>')
        fallback.append('</dl></details>')
    data = json.dumps(groups, separators=(',', ':')).replace('<', r'\u003c')
    panel = read('options.html').replace('<!-- OPTION_FALLBACK -->', ''.join(fallback))
    scripts = f'<script type="application/json" id="option-data">{data}</script><script>{read("options.js")}</script>'
    page = page.replace('<!-- OPTION_EXPLORER -->', panel)
    page = page.replace('</head>', '<style>' + read('options.css') + '</style></head>', 1)
    return page.replace('</body>', scripts + '</body>'), images
