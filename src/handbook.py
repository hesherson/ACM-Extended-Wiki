"""Shared site directory and the section menu for offline reading."""
from html import escape
import json
from pathlib import Path
import re

from gear import VARIANTS, game_name
from med_cards import medication_pairs
from reading_layout import heading_marks, plain

ITEM_NAMES = {game_name(key) for key in VARIANTS}


def skill_name(text):
    if text in ITEM_NAMES:
        return f'<span translate="no">{escape(text)}</span>'
    return escape(text)


DIRECTORY = {
    'Physics in ACME': ['physics', 'physics-flight'],
    'Assessment': ['menu', 'descriptors', 'obtunded', 'ov_intro'],
    'Bleeding': ['bleeding', 'clotting'],
    'Airway': ['airway'],
    'Breathing': ['breathing', 'chest', 'ov_chest', 'ventilator', 'ov_oxygen', 'oxygen'],
    'Circulation': ['shock', 'ov_bleeding', 'circulation', 'ov_circ'],
    'Hypothermia': ['warming'],
    'Head injuries': ['ov_tbi', 'tbi'],
    'Monitoring': ['monitors'],
    'Vascular access': ['access'],
    'Fluids and blood': ['fluids', 'blood', 'iv-sets', 'drip', 'ov_access'],
    'Medications': ['infusions'],
    'Other injuries': ['injuries', 'blast', 'cbrn'],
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


def tree_label(content):
    return f'<span class="tree-label"><span>{content}</span></span>'


def part_links(rows, prefix=''):
    return ''.join(
        f'<a href="{prefix}#{key}"' + (f' class="part-{role}"' if role else '') +
        f'>{tree_label(skill_name(title))}</a>' for key, title, role in rows)


def library(current, pages, outlines):
    links = {slug: (file, title) for slug, file, title, _ in pages}
    entries = [slug for group in DIRECTORY.values() for slug in group]
    assert len(entries) == len(set(entries)), 'Each guide must belong to exactly one topic'
    assert set(links) == set(SHORTCUTS) | set(entries)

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
                headings.append(f'<span class="jump-label"{label}>{tree_label(escape(name))}</span>')
            else:
                local = f' data-jump="{anchor}"' if slug == current else ''
                if anchor in skills:
                    assert not is_parent, f'{slug}#{anchor}: group this section before adding skills'
                    children = part_links(skills[anchor], prefix)
                    headings.append(
                        f'<div class="skill-branch"><button type="button" aria-expanded="false" '
                        f'aria-labelledby="{key}" aria-controls="skills-{key}"></button>'
                        f'<a href="{prefix}#{anchor}"{local} id="{key}">{tree_label(escape(name))}</a>'
                        f'<div id="skills-{key}" class="skill-links">{children}</div></div>')
                else:
                    headings.append(f'<a href="{prefix}#{anchor}"{local}{label}>{tree_label(escape(name))}</a>')
            if is_parent:
                headings.append(f'<div class="jump-children" role="group" aria-labelledby="{key}">')
            elif level == 'sub' and not next_is_child:
                headings.append('</div>')
        return ''.join(headings)

    def link(slug, label=None):
        file, title = links[slug]
        active = ' class="on" aria-current="page"' if slug == current else ''
        if slug in SHORTCUTS:
            icon = (f'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" '
                    f'fill="none" stroke="currentColor" stroke-width="1.6"><path d="{ICONS[slug]}"/></svg>')
            return f'<a href="{file}"{active}>{icon}{escape(label)}</a>'

        marks = outlines[slug][0]
        # A single chapter needs no repeated heading in the tree.
        if marks and marks[0][1] == 'group' and sum(m[1] == 'group' for m in marks) == 1:
            marks = [(p, 'sec', a, n, e) for p, _, a, n, e in marks[1:]]
        key = slug
        expanded = 'true' if active else 'false'
        return (f'<div class="guide-branch"><div class="guide-row">'
                f'<button type="button" aria-labelledby="page-{key}" aria-controls="sections-{key}" '
                f'aria-expanded="{expanded}"></button>'
                f'<a href="{file}" id="page-{key}"{active}>{tree_label(escape(title))}</a></div>'
                f'<div class="guide-jumps" id="sections-{key}">{jumps(slug, marks)}</div></div>')

    groups = []
    for name, items in DIRECTORY.items():
        if name == 'Medications':
            # One shortcut for both views. Keep the delivery tree available
            # to View all and to readers who enter either view directly.
            hidden = '' if current in {'medications', 'infusions'} else ' hidden'
            groups.append(f'<div class="medication-tree"{hidden}>' + link('infusions') + '</div>')
            continue
        opened = ' open' if current in items else ''
        groups.append(f'<details class="nav-topic"{opened}>'
                      f'<summary><span class="topic-label">{escape(name)}</span></summary><div>' +
                      ('<a class="practice-entry" href="index.html#practice">Practice</a>' if name == 'Training' else '') +
                      ''.join(map(link, items)) + '</div></details>')
    # Extra links for this shortcut must not displace the topic tree.
    hidden = '' if current == 'troubleshooting' else ' hidden'
    groups.append(f'<div class="guide-jumps" data-shortcut="troubleshooting.html"{hidden}>'
                  f'{jumps("troubleshooting", outlines["troubleshooting"][0])}</div>')
    return ('<nav class="shortcuts" aria-label="Reference">' +
            ''.join(link(k, v) for k, v in SHORTCUTS.items()) + '</nav>'
            '<div class="zone-tools"><button type="button" class="zone-link" aria-pressed="false">'
            '<span>Experimental Zone</span></button></div>'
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
    def data(name, records):
        content = json.dumps(records, ensure_ascii=True).replace('<', r'\u003c')
        return f'<script type="application/json" id="{name}">{content}</script>'
    return data("medInfo", MEDICATIONS) + data("medPairs", medication_pairs())


def contents(slug, outline):
    """Shortcuts reference the same stable anchors used by the search index."""
    if slug in {'index', 'quick-reference', 'glossary', 'items'}:
        return ''
    medication = slug == 'medications'
    marks, skills = outline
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
            parts = skills.get(anchor, [])
            if parts:
                out.append(f'<button class="parts-toggle" type="button" aria-label="{escape(label)}" '
                           f'aria-expanded="false" aria-controls="outline-{anchor}"></button>')
            out.append(f'<a href="#{anchor}" data-a="{anchor}"{child}>{tree_label(escape(label))}</a>')
            if parts:
                out.append(f'<div class="rail-parts" id="outline-{anchor}" hidden>{part_links(parts)}</div>')
    if grouped:
        out.append('</details>')
    if medication:
        out.append(medication_directory())
    out.append('</nav></div>')
    return '\n'.join(out)


def next_guide(slug, pages, bodies):
    """Follow the same sequence as the topic tree, distinguishing group boundaries."""
    order = [(section, guide) for section, group in DIRECTORY.items() for guide in group]
    previous = ''
    for (current, guide), (section, target) in zip(order, order[1:]):
        if target == slug:
            _, file, _, _ = next(page for page in pages if page[0] == guide)
            _, _, anchor, label, _ = heading_marks(bodies[guide].rsplit('class="sec-head"', 1)[-1])[0]
            previous = (f'<a id="previous-guide" hidden href="{file}#{anchor}">'
                        f'{escape(label)}</a>')
        if guide != slug:
            continue
        _, file, title, _ = next(page for page in pages if page[0] == target)
        boundary = ''
        if section != current:
            boundary = f' data-next-section="{escape(section)}"'
            title = 'Continue on to ' + section
        return (previous + f'<a id="next-guide" class="guide-forward" hidden href="{file}"'
                f'{boundary}>{escape(title)}</a>')
    return previous


def connect_lessons(pages):
    """Use the home list as the single source of the reading order."""
    lessons = re.findall(r'<a href="([^"]+\.html\?learn=1#\S+?)" data-scene="[^"]+" class="task-link">'
                         r'<img [^>]+><strong>([^<]+)</strong>', pages['index'])
    if not lessons or len(lessons) != len({link for link, _ in lessons}) or pages['index'].count('?learn=1#') != 2 * len(lessons):
        raise ValueError("Start here needs a distinct destination for each lesson")
    section_of = {slug: section for section, entries in DIRECTORY.items() for slug in entries}
    for i, (link, _) in enumerate(lessons):
        slug, anchor = link.split('.html?learn=1#')
        body = pages[slug]
        pos = body.index('</section>', body.index(f'id="{anchor}"'))
        href, label = (lessons[i + 1] if i + 1 < len(lessons) else
                       ('index.html#quick-reference', 'Procedures'))
        section = section_of.get(href.partition('.html')[0])
        boundary = ''
        if section and section != section_of[slug]:
            boundary = f' data-next-section="{escape(section)}"'
            label = 'Continue on to ' + escape(section)
        back, back_label = lessons[i-1] if i else ('index.html#start-here', 'Start here')
        links = (
            f'<nav class="lesson-nav" data-previous="{back}" data-back-label="{escape(back_label)}" hidden><a href="index.html#start-here"><span>Start here</span>'
            f' <bdi>{i + 1} / {len(lessons)}</bdi></a>'
            f'<a href="{href}" rel="next"{boundary}><strong>{label}</strong></a></nav>'
        )
        pages[slug] = body[:pos] + links + body[pos:]
