"""Shared site directory and the section menu for offline reading."""
from html import escape
import json
from pathlib import Path
import re

from reading_layout import heading_marks, plain

DIRECTORY = {
    'Assessment': ['menu', 'descriptors', 'obtunded', 'ov_intro'],
    'Bleeding': ['bleeding', 'clotting'],
    'Airway': ['airway'],
    'Breathing': ['airway#topic-breathing-support', 'airway#topic-chest-injuries', 'ov_chest'],
    'Circulation': ['ov_bleeding', 'circulation', 'ov_circ'],
    'Monitors & Ventway': ['monitors', 'ventilator'],
    'Oxygen': ['oxygen', 'ov_oxygen'],
    'IV access': ['access', 'ov_access'],
    'Fluids': ['fluids', 'iv-sets'],
    'Injuries': ['injuries', 'blast'],
    'Head injuries': ['tbi', 'ov_tbi'],
    'Transport': ['transport', 'flight'],
    'Setup': ['settings', 'accessibility'],
    'Training': ['zeus', 'debug'],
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


def sidebar_outline(body):
    """Attach addressable procedures to their section, skipping slide frames."""
    marks = heading_marks(body)
    skills = {}
    for i, (_, level, anchor, _, end) in enumerate(marks):
        if level == 'group':
            continue
        stop = marks[i+1][0] if i + 1 < len(marks) else len(body)
        for match in re.finditer(r'<(h[345])\b[^>]*\bid="([^"]+)"[^>]*>(.*?)</\1>', body[end:stop], re.S):
            if re.search(r'-step-\d+$', match[2]):
                continue
            skills.setdefault(anchor, []).append((match[2], plain(match[3])))
    return marks, skills


def library(current, pages, outlines):
    links = {slug: (file, title) for slug, file, title, _ in pages}
    entries = {item.partition('#')[0] for items in DIRECTORY.values() for item in items}
    assert set(links) == set(SHORTCUTS) | entries

    def jumps(slug, marks):
        headings = []
        skills = outlines[slug][1]
        prefix = '' if slug == current else links[slug][0]
        for i, (_, level, anchor, name, _) in enumerate(marks):
            next_is_child = i + 1 < len(marks) and marks[i + 1][1] == 'sub'
            is_parent = level != 'sub' and next_is_child
            key = f'jump-{slug}-{anchor}'
            label = f' id="{key}"' if is_parent else ''
            if level == 'group':
                headings.append(f'<span class="jump-label"{label}>{escape(name)}</span>')
            else:
                local = f' data-jump="{anchor}"' if slug == current else ''
                if anchor in skills:
                    assert not is_parent, f'{slug}#{anchor}: group this section before adding skills'
                    children = ''.join(
                        f'<a href="{prefix}#{topic}">{escape(title)}</a>' for topic, title in skills[anchor])
                    headings.append(
                        f'<div class="skill-branch"><button type="button" aria-expanded="false" '
                        f'aria-labelledby="{key}" aria-controls="skills-{key}"></button>'
                        f'<a href="{prefix}#{anchor}"{local} id="{key}">{escape(name)}</a>'
                        f'<div id="skills-{key}" class="skill-links">{children}</div></div>')
                else:
                    headings.append(f'<a href="{prefix}#{anchor}"{local}{label}>{escape(name)}</a>')
            if is_parent:
                headings.append(f'<div class="jump-children" role="group" aria-labelledby="{key}">')
            elif level == 'sub' and not next_is_child:
                headings.append('</div>')
        return ''.join(headings)

    def link(entry, label=None):
        slug, _, chapter = entry.partition('#')
        file, title = links[slug]
        active = ' class="on" aria-current="page"' if entry == current else ''
        if slug in SHORTCUTS:
            icon = (f'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" '
                    f'fill="none" stroke="currentColor" stroke-width="1.6"><path d="{ICONS[slug]}"/></svg>')
            return f'<a href="{file}"{active}>{icon}{escape(label)}</a>'

        marks = outlines[slug][0]
        # Split this continuous guide at its actual chapter boundaries.
        # Existing bookmarks and links from search still use the same file.
        if slug == 'airway':
            start = next(i for i, mark in enumerate(marks) if mark[2] == (chapter or 'topic-airway-management'))
            end = next((i for i in range(start+1, len(marks)) if marks[i][1] == 'group'), len(marks))
            if chapter:
                title = 'BVM and EMMA' if chapter == 'topic-breathing-support' else marks[start][3]
                file += '#' + marks[start+1][2]
            marks = [(p, 'sec', a, n, e) for p, _, a, n, e in marks[start+1:end]]
        key = chapter or slug
        expanded = 'true' if active else 'false'
        return (f'<div class="guide-branch"><div class="guide-row">'
                f'<button type="button" aria-labelledby="page-{key}" aria-controls="sections-{key}" '
                f'aria-expanded="{expanded}"></button>'
                f'<a href="{file}" id="page-{key}"{active}>{escape(title)}</a></div>'
                f'<div class="guide-jumps" id="sections-{key}">{jumps(slug, marks)}</div></div>')

    groups = []
    if current == 'troubleshooting':
        groups.append(f'<div class="guide-jumps">{jumps(current, outlines[current][0])}</div>')
    for name, items in DIRECTORY.items():
        opened = ' open' if current in items else ''
        groups.append(f'<details class="nav-topic"{opened}>'
                      f'<summary><span class="topic-label">{escape(name)}</span></summary><div>' +
                      ''.join(map(link, items)) + '</div></details>')
    return ('<nav class="shortcuts" aria-label="Reference">' +
            ''.join(link(k, v) for k, v in SHORTCUTS.items()) + '</nav>'
            '<div class="zone-tools"><a class="zone-link" href="index.html#experimental-zone">'
            '<span>Experimental Zone</span></a>'
            '<button type="button" id="exitZone" aria-label="Exit Experimental Zone" title="Exit Experimental Zone">'
            '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.3" '
            'aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></div>'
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
