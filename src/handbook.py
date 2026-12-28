"""Shared site directory and the section menu for offline reading."""
from html import escape
import json
from pathlib import Path
import re

from reading_layout import heading_marks

DIRECTORY = {
    'Assessment': ['menu', 'descriptors', 'obtunded', 'ov_intro'],
    'Monitors & Ventway': ['monitors', 'ventilator'],
    'Airway & Breathing': ['airway', 'ov_chest', 'oxygen', 'ov_oxygen'],
    'Bleeding & Rhythms': ['bleeding', 'clotting', 'ov_bleeding', 'circulation', 'ov_circ'],
    'IV Access & Fluids': ['access', 'fluids', 'iv-sets', 'ov_access'],
    'Injuries': ['injuries', 'blast', 'tbi', 'ov_tbi'],
    'Transport': ['transport', 'flight'],
    'Setup & Training': ['settings', 'accessibility', 'zeus', 'debug'],
}
SHORTCUTS = {'index': 'Home', 'medications': 'Medications', 'quick-reference': 'Charts', 'glossary': 'Glossary', 'items': 'Items', 'troubleshooting': 'Troubleshooting'}


ICONS = {
    'index': 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
    'medications': 'M5 19a5 5 0 0 1 0-7l7-7a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7 0ZM8.5 8.5l7 7',
    'quick-reference': 'M4 3h16v18H4ZM4 9h16M4 15h16M10 9v12',
    'troubleshooting': 'M4 5v5a5 5 0 0 0 10 0V5M3 5h3m6 0h3M9 15v1a5 5 0 0 0 10 0v-4m0 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
    'items': 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5ZM3 7.5l9 4.5 9-4.5M12 12v9M7.5 5.25l9 4.5',
    'glossary': 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
}


def library(current, pages, body):
    links = {slug: (file, title) for slug, file, title, _ in pages}
    assert set(links) == set(SHORTCUTS).union(*DIRECTORY.values())

    # Use the same anchors as the full outline where that column folds.
    jumps = ''
    if current not in {'index', 'items', 'quick-reference', 'medications', 'glossary'}:
        marks = heading_marks(body)
        headings = []
        for i, (_, level, anchor, name, _) in enumerate(marks):
            # Keep a chapter label distinct from a real destination. Both
            # can have children, which share a labeled group in the drawer.
            next_is_child = i + 1 < len(marks) and marks[i + 1][1] == 'sub'
            is_parent = level != 'sub' and next_is_child
            label = f' id="jump-{anchor}"' if is_parent else ''
            if level == 'group':
                headings.append(f'<span class="jump-label"{label}>{escape(name)}</span>')
            else:
                headings.append(f'<a href="#{anchor}" data-jump="{anchor}"{label}>{escape(name)}</a>')
            if is_parent:
                headings.append(f'<div class="jump-children" role="group" aria-labelledby="jump-{anchor}">')
            elif level == 'sub' and not next_is_child:
                headings.append('</div>')
        if headings:
            jumps = '<div class="guide-jumps">' + ''.join(headings) + '</div>'

    def link(slug, label=None):
        file, title = links[slug]
        active = ' class="on" aria-current="page"' if slug == current else ''
        icon = (f'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" '
                f'fill="none" stroke="currentColor" stroke-width="1.6"><path d="{ICONS[slug]}"/></svg>'
                if slug in ICONS else '')
        row = f'<a href="{file}"{active}>{icon}{escape(label or title)}</a>'
        return row + jumps if active and slug not in SHORTCUTS else row

    # The troubleshooting shortcut sits above the scrollable directory.
    groups = [jumps] if current in SHORTCUTS else []
    for name, items in DIRECTORY.items():
        opened = ' open' if current in items else ''
        groups.append(f'<details class="nav-topic"{opened}>'
                      f'<summary><span class="topic-label">{escape(name)}</span></summary><div>' +
                      ''.join(map(link, items)) + '</div></details>')
    return ('<nav class="shortcuts" aria-label="Reference">' +
            ''.join(link(k, v) for k, v in SHORTCUTS.items()) + '</nav>'
            '<nav class="nav library" aria-label="All guides">' + ''.join(groups) + '</nav>')


MEDICATIONS = json.loads(Path(__file__).with_name('medication_index.json').read_text(encoding='utf-8-sig'))


def medication_index(body):
    """Keep the directory in sync with the names and artwork on the cards."""
    cards = re.findall(r'<div class="drug" id="([^"]+)"><header>(.*?)</header>', body, re.S)
    if len(cards) != len(MEDICATIONS) or {key for key, _ in cards} != set(MEDICATIONS):
        raise ValueError("Medication index and generated cards differ")
    rows = []
    for key, header in cards:
        name = re.search(r'<span class="dn">([^<]+)</span>', header)
        image = re.search(r'<img [^>]*class="med-vial[^"]*"[^>]*src="([^"]+)"', header)
        if not name or not image:
            raise ValueError(f"Missing medication name or icon for {key}")
        rows.append((name[1], key, image[1]))
    out = ['<nav aria-label="Medication cards" class="med-index">']
    for name, key, image in sorted(rows, key=lambda row: row[0].casefold()):
        out.append(f'<a href="#{key}"><img src="{image}" alt="" width="32" height="32">'
                   f'<span>{name}</span></a>')
    out.append('</nav>')
    return ''.join(out)


def medication_directory():
    return '<script type="application/json" id="medInfo">' + json.dumps(MEDICATIONS, ensure_ascii=True).replace('<', r'\u003c') + '</script>'


def contents(slug, body):
    """Shortcuts reference the same stable anchors used by the search index."""
    if slug in {'index', 'quick-reference', 'glossary', 'items'}:
        return ''
    medication = slug == 'medications'
    marks = heading_marks(body)
    out = ['<div class="secbar" id="secbar">',
           '<button type="button" class="sb-now" id="sbNow" aria-controls="sbList" aria-expanded="false">',
           '<span class="sb-lab">' + ('Find medication' if medication else 'Contents') + '</span>',
           '<span class="sb-cur" id="sbCur"></span><span class="sb-caret"></span></button>',
           '<nav class="sb-list" id="sbList" aria-label="In this guide">',
           '<div class="outline-head"><strong>' + ('Medications' if medication else 'In this guide') + '</strong>']
    if not medication:
        out.append('<span class="guide-count"></span>')
    out.append('</div>')
    grouped = False
    for _, level, anchor, label, _ in marks:
        if level == 'group':
            if grouped:
                out.append('</details>')
            out.append('<details class="nav-topic" open>'
                       f'<summary><span class="topic-label">{escape(label)}</span></summary>')
            grouped = True
        else:
            child = ' class="subentry"' if level == 'sub' and not grouped else ''
            out.append(f'<a href="#{anchor}" data-a="{anchor}"{child}>{escape(label)}</a>')
    if grouped:
        out.append('</details>')
    if medication:
        out.append(medication_directory())
    out.append('</nav></div>')
    return '\n'.join(out)


def connect_lessons(pages):
    """Use the home list as the single source of the reading order."""
    lessons = re.findall(r'<a href="([^"]+\.html\?learn=1#\S+?)" data-scene="[^"]+" class="task-link">'
                         r'<img [^>]+><strong>([^<]+)</strong>', pages['index'])
    if not lessons or len(lessons) != len({link for link, _ in lessons}) or pages['index'].count('?learn=1#') != 2 * len(lessons):
        raise ValueError("Start here needs a distinct destination for each lesson")
    for i, (link, _) in enumerate(lessons):
        slug, anchor = link.split('.html?learn=1#')
        body = pages[slug]
        pos = body.index('</section>', body.index(f'id="{anchor}"'))
        href, label = (lessons[i + 1] if i + 1 < len(lessons) else
                       ('index.html#quick-reference', 'Procedures'))
        links = (
            '<nav class="lesson-nav" hidden><a href="index.html#start-here"><span>Start here</span>'
            f' <bdi>{i + 1} / {len(lessons)}</bdi></a>'
            f'<a href="{href}" rel="next"><span>Next</span> <strong>{label}</strong></a></nav>'
        )
        pages[slug] = body[:pos] + links + body[pos:]
