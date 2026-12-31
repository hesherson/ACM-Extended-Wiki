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


def option_groups():
    """Every option can be linked. Keep existing links and use stable config keys for new ones."""
    groups = json.loads(read("options.json"))
    seen = set()
    for group in groups:
        for row in group['items']:
            row.setdefault('anchor', 'opt-' + row['key'].lower().replace('_', '-'))
            if row['anchor'] in seen:
                raise ValueError(f"Duplicate option anchor: {row['anchor']}")
            seen.add(row['anchor'])
    return groups


def default_text(row):
    """Shared by the printable option list and the search results."""
    value = row['value']
    if row['kind'] == 'list':
        values, labels = row['params']
        return labels[values.index(value)]
    if row['kind'] == 'checkbox':
        return 'On' if value else 'Off'
    if row['kind'] == 'slider' and row['params'][3]:
        return f'{value * 100:g}%'
    if row.get('unit'):
        return str(value) + row['unit']
    return str(value) if value != '' else 'Empty'


def option_records(title, fname):
    """Send searches for linked settings to their controls in the explorer."""
    for group in option_groups():
        for row in group["items"]:
            yield {"p": title, "f": fname, "a": row["anchor"], "h": row["title"],
                   "t": row["info"].replace("\n", " "), "aliases": group["title"] + " " + row["section"]}


def render_options(page):
    groups = option_groups()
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
            default = escape(default_text(row))
            description = escape(row['info'])
            if '[' in description:
                description = show_menus(re.sub(
                    r'\[([^\]]+)\]', r'<span class="game-action" data-no-glossary>\1</span>',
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
    records = f'<script type="application/json" id="option-data">{data}</script>'
    return page.replace('<!-- OPTION_EXPLORER -->', ''.join(anchors) + panel + records), images
