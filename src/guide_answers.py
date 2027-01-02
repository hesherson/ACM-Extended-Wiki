"""Build searchable answers from complete wiki facts, including inline controls.

Keep the title, label, sentence and its translation slots separate. Search can
then distinguish causes from actions without guessing at sentence boundaries.
"""
from collections import defaultdict
from html.parser import HTMLParser
import json
from pathlib import Path
import re


class Block:
    def __init__(self, tag, attrs=()):
        self.tag = tag
        self.props = dict(attrs)
        self.classes = set(self.props.get('class', '').split())
        self.id = self.props.get('id', '')
        self.content = []

    def children(self):
        return (c for c in self.content if isinstance(c, Block))

    def text(self):
        return clean(''.join(c if isinstance(c, str) else c.text() for c in self.content))

    def template(self):
        """Use the same numbered slots as sentence() in languages.js."""
        text, slots = '', []
        for c in self.content:
            if isinstance(c, str):
                text += c
            elif c.tag not in ('ul', 'ol', 'dl', 'table', 'p', 'div', 'figure', 'details'):
                value = c.text()
                if value:
                    slots.append(value)
                    text += f'[{len(slots)}]'
        if text.strip() == '[1]':
            return slots
        return [clean(text), *slots]


def clean(s):
    return ' '.join(s.split())


def fill(template):
    return re.sub(r'\[(\d+)\]', lambda m: template[int(m[1])] if int(m[1]) < len(template) else m[0], template[0])


class Article(HTMLParser):
    void = set('area base br col embed hr img input link meta param source track wbr'.split())
    skip = set('source-details nerd-stats nerd-code step-seek mobile-column-label map-mark '
               'print-terms gear-weight action-label iv-control law-source button-row '
               'tp-guide page-jump volume-sample item-actions skill-phase-label'.split())

    def __init__(self, html):
        super().__init__()
        self.root = Block('article')
        self.parents = [self.root]
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag == 'br':
            self.handle_data(' ')
        if tag in self.void:
            return
        block = Block(tag, attrs)
        if (tag not in ('style','script','template','noscript','svg','select','button','video')
                and not block.classes & self.skip and ('data-extra-stats' not in block.props or tag in ('details','div'))
                and block.props.get('aria-hidden') != 'true'):
            self.parents[-1].content.append(block)
        self.parents.append(block)

    def handle_endtag(self, tag):
        if len(self.parents) > 1 and self.parents[-1].tag == tag:
            self.parents.pop()

    def handle_data(self, text):
        self.parents[-1].content.append(text)


def facts(root, records):
    """Collect facts only inside their heading, including embedded list and table rows."""
    key, phase = '', ''
    rows = defaultdict(list)
    order = []
    levels = {}

    def add(label, template):
        text = fill(template)
        if (not text or len(text) > 420 or len(label) > 98 or text == label
                or re.match(r'^(?:See |See also|Open the chart|Click to |Select a row|Jump to |Game files|Source:)', text)
                or len(text) < 10 and not label):
            return
        row = [label, *template]
        if row not in rows[key]:
            rows[key].append(row)

    def visit(node, label=''):
        nonlocal key, phase
        tag = node.tag
        if node.id and node.id in records and tag in ('h1','h2','h3','h4','h5','h6','summary','details','article'):
            key, phase = node.id, ''
            order.append(key)
            levels[key] = int(tag[1]) if tag.startswith('h') else 4
        if node.classes & {'skill-phase','hand-required'}:
            phase = node.text()
            return
        if 'sensor-sites' in node.classes:
            for link in node.children():
                if link.tag in ('a', 'div'):
                    site, *units = link.children()
                    for unit in units:
                        add(site.text(), unit.template())
            return
        if 'ik' in node.classes:
            icon, description = list(node.children())[:2]
            add(icon.text(), description.template())
            return
        if tag == 'small' and key == 'study-climb' and 'sea level' in node.text():
            add('', node.template())
        if tag == 'table':
            headings = []
            for group in node.children():
                if group.tag == 'thead':
                    headings = [c.text() for tr in group.children() for c in tr.children()]
                elif group.tag == 'tbody':
                    for tr in group.children():
                        visit(tr, headings)
                else:
                    visit(group)
            return
        if tag == 'dl':
            parent = key
            name = ''
            for child in node.children():
                if child.tag == 'dt':
                    key = child.id if child.id in records and child.id else parent
                    name = child.text()
                elif child.tag == 'dd':
                    visit(child, name)
            key = parent
            return
        if tag == 'tr':
            cells = []
            for cell in node.children():
                value = next((c for c in cell.children() if 'table-value' in c.classes), cell)
                cells.append(value)
            if len(cells) >= 2:
                title = cells[0].text()
                for i, cell in enumerate(cells[1:], 1):
                    column = label[i] if len(cells)>2 and i<len(label) else ''
                    visit(cell, title+' · '+column if column else title)
            return
        if tag in ('p','li','dd','td','th','figcaption') or 'table-value' in node.classes:
            if tag != 'figcaption' or not any(c.tag.startswith('h') for c in node.children()):
                add(label or phase or ('Photo' if tag == 'figcaption' else ''), node.template())
        for child in node.children():
            parent, stage = key, phase
            visit(child, label)
            if child.classes & {'item-entry','sensor-key','vein-step'} or child.tag == 'details':
                key, phase = parent, stage
    visit(root)
    # Section introductions can be empty when the first fact sits one level down.
    for i in range(len(order)-1, -1, -1):
        k = order[i]
        if not any(f[0] not in ('Equipment','Photo') and len(fill(f[1:]))>24 for f in rows[k]):
            for child in order[i+1:]:
                if levels[child]<=levels[k]:
                    break
                candidates = [f for f in rows[child] if f[0] not in ('Equipment','Photo') and len(fill(f[1:]))>24]
                if candidates:
                    rows[k] += [[f[0] or records[child]['h'], *f[1:]] for f in candidates[:2]]
                    break
    return rows


def add_guide_answers(index, bodies, outlines):
    pages = defaultdict(dict)
    for record in index:
        pages[record['f'].removesuffix('.html')][record['a']] = record
    for slug, body in bodies.items():
        if slug in ('items','glossary','medications','quick-reference','index'):
            continue
        records = pages[slug]
        page = records['']
        for parent, headings in outlines[slug][1].items():
            for anchor, title, role in headings:
                if anchor not in records and role not in ('phase', 'item') and len(title) < 100:
                    records[anchor] = dict(f=page['f'], p=page['h'], h=title, a=anchor, t='')
                if anchor in records and parent != anchor and parent in records:
                    records[anchor]['parent'] = records[parent]['h']
        if slug == 'troubleshooting':
            for anchor, title in (('iv-leak','Leaking IV'),('tube-too-deep','Tube too deep')):
                records.setdefault(anchor, dict(f=page['f'], p=page['h'], h=title, a=anchor, t=''))
        article = Article(body)
        rows = facts(article.root, records)
        for anchor, record in records.items():
            if not rows[anchor] or record.get('answers'):
                continue
            record['facts'] = rows[anchor]
            if not record['t'] and anchor.startswith('part-'):
                record['t'] = ' '.join(fill(f[1:]) for f in rows[anchor])[:500]
            if record not in index:
                index.append(record)
        # A whole guide may open directly on its first section without a lead.
        if not page.get('facts') and slug not in ('settings','infusions'):
            first = next((r for r in records.values() if r.get('facts')), None)
            if first:
                page['facts'] = first['facts'][:2]
    by_url = {r['f']+'#'+r['a']:r for r in index}
    for r in index:
        if r['a'].startswith('stats-'):
            r['answers'] = {'purpose':['Stats for Nerds · Source Code Explorer']}
    for href, text in INTRODUCTIONS.items():
        by_url[href]['answers'] = {'purpose': [text]}
    for r in pages['quick-reference'].values():
        r['answers'] = {'purpose': [r['t'].removeprefix('Charts ').split('. ')[0].rstrip('.')+'.']}
    # Resolve authored hints here. Shipping an index into the current facts
    # avoids duplicating the copy and breaks the build if a quote goes stale.
    for name in ('guide','device'):
        def load(suffix):
            path = Path(__file__).with_name(f'{name}_{suffix}.json')
            return json.loads(path.read_text(encoding='utf-8-sig'))
        evidence = load('evidence')
        for url, phrases in load('queries').items():
            record = by_url[url]
            for phrase in phrases:
                quote = evidence.pop(phrase, '')
                matches = [i for i, row in enumerate(record.get('facts', []))
                           if quote and (quote in row[1] or quote in fill(row[1:]))]
                if quote and len(matches) != 1:
                    raise ValueError(f'Expected one passage for {phrase} at {url}, found {len(matches)}')
                record.setdefault('queries', []).append([phrase, *matches])
        if evidence:
            raise ValueError(f'Unlinked answer hints in {name}: {list(evidence)}')


# Interactive pages and menus do not have introductory prose in the HTML.
INTRODUCTIONS = {
    'monitors.html#tempus-tour': 'Select Tempus Pro or Tempus LS, then choose Guided tour or Explore.',
    'ventilator.html#ventway-tour': 'Choose Screen, Device or Rear to inspect the Ventway controls.',
    'access.html#iv-step-14': 'Press RMB on the band to remove it and restore flow.',
    'index.html#': 'Search the wiki',
    'bleeding.html#hemorrhage-classes': 'A tourniquet stops bleeding below it on an arm or leg. A dressing covers the wound itself.',
    'bleeding.html#topic-bleeding-control': 'Select the injured area in the medical menu. Recheck after treatment, movement or pressure changes.',
    'drip.html#pfc-and-tfc': 'Check the running bag’s drop set. The roller clamp defaults to steps of 5 drops/min.',
    'index.html#continue-where-you-left-off': 'Continue where you left off',
    'index.html#saved': 'Select the bookmark beside a heading to save it here.',
    'index.html#start-here': 'Start with pressure and flow, then examine a casualty.',
    'index.html#symptoms': 'Select a symptom to open the matching check.',
    'index.html#quick-reference': 'Select a procedure to open its steps.',
    'index.html#system-guides': 'Troubleshooting · Items · Medications · Cardiac rhythms',
    'index.html#article-revision': 'At 65% effectiveness, ACME prompts you to switch medics.',
    'index.html#torso-zones': 'Experimental Zone > Torso zones',
    'index.html#efast': 'Experimental Zone > eFAST',
    'glossary.html#': 'Select a term with a dotted underline in any guide to open its definition.',
    'glossary.html#all-terms': 'Select a term with a dotted underline in any guide to open its definition.',
}
