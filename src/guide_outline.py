"""Make the visible guide headings addressable in both navigation trees."""
from html.parser import HTMLParser
import re

from reading_layout import heading_marks, plain


class GuideOutline(HTMLParser):
    """Collect destinations without serializing or changing the article text."""

    # Controls, hidden code, fallback markup and repeated field labels are
    # part of their enclosing topic, not independent reading destinations.
    skip = {'source-details', 'nerd-stats', 'nerd-code', 'infusion-bands', 'mixture-preview',
            'explorer-metrics', 'push-off-note', 'mixture-step', 'capno-pattern-field'}
    void = set('area base br col embed hr img input link meta param source track wbr'.split())

    def __init__(self, body):
        super().__init__(convert_charrefs=False)
        self.body = body
        self.offsets = [0] + [m.end() for m in re.finditer('\n', body)]
        self.sections = {key for _, _, key, _, _ in heading_marks(body)}
        self.ids = set(re.findall(r'\bid="([^"]+)"', body))
        self.headings = {}
        self.stack = []
        self.inserts = []
        self.parent = None
        self.in_equipment = False
        self.feed(body)
        self.close()

    def position(self):
        line, col = self.getpos()
        return self.offsets[line - 1] + col

    def handle_starttag(self, tag, attrs):
        if tag in self.void:
            return
        props = dict(attrs)
        classes = set(props.get('class','').split())
        key = props.get('id')
        ignored = (bool(self.stack) and self.stack[-1][1]) or tag in ('script','noscript','style','template','svg') or (
            'data-extra-stats' in props or bool(classes & self.skip))
        pos = self.position() + len(self.get_starttag_text())
        info = None
        if not ignored and key in self.sections:
            self.parent = key
            self.in_equipment = False
        elif not ignored and self.parent:
            label = props.get('data-infusion') or props.get('data-infusion-name')
            if label and key:
                self.add(key, label, pos, '')
            elif 'gear-row' in classes:
                info = (key,pos,'')
            elif tag == 'div' and 'skill-phase' in classes:
                self.in_equipment = props.get('data-phase') == 'equipment'
                info = (key,pos,'phase')
            elif tag in ('h3','h4','h5','h6'):
                if any('data-mixture-recipe' in p for _,_,p,_ in self.stack):
                    # The recipe selector needs its existing article anchor.
                    recipe = next(p for _,_,p,_ in self.stack if 'data-mixture-recipe' in p)
                    if 'mixture-recipe-header' in self.stack[-1][2].get('class',''):
                        info = (recipe['id'],pos,'')
                elif not any(
                        'data-hardcore-setting' in p or 'data-capno-pattern-note' in p and tag == 'h5'
                        for _,_,p,_ in self.stack):
                    info = (key,pos,'module' if 'data-module' in props else 'detail' if tag in ('h5','h6') else '')
            elif 'skill-restriction' in classes:
                info = (key,pos,'phase')
            elif tag == 'summary' and self.stack:
                parent = self.stack[-1][2]
                kinds = set(parent.get('class','').split())
                if kinds & {'dd','skill-help','opt-legend'} and not parent.get('data-infusion-name'):
                    info = (parent.get('id') or key,pos,'phase' if 'skill-help' in kinds else '')
        self.stack.append((tag,ignored,props,info))

    def handle_endtag(self, tag):
        if tag in self.void:
            return
        if not self.stack or self.stack[-1][0] != tag:
            return
        _,_,props,info = self.stack.pop()
        if not info:
            return
        key,pos,role = info
        html = self.body[pos:self.position()]
        name = re.search(r'<span class="dd-name"[^>]*>(.*?)</span>',html,re.S)
        if 'gear-row' in props.get('class','').split():
            # Include the visible item or variant family, without its mass.
            name = re.search(r'<strong>(.*?)</strong>|<select [^>]*aria-label="([^"]+)"', html,re.S)
            if not name:
                return
            html = name[1] or name[2]
        elif tag in ('h3','h4','h5') and self.body.startswith(f'</{tag}><div class="gear-set"', self.position()):
            # The combined item name is a visually hidden accessibility label.
            return
        elif name:
            html = name[1]
        title = plain(html)
        if not title or title.startswith('Game files'):
            return
        self.add(key,title,pos,role)

    def add(self,key,title,pos,role):
        rows = self.headings.setdefault(self.parent,[])
        if not key:
            stem = re.sub('[^a-z0-9]+','-', title.lower()).strip('-')
            base = 'part-' + self.parent + '-' + stem
            key = base
            n = 1
            while key in self.ids:
                n += 1
                key = base + '-' + str(n)
            self.ids.add(key)
            self.inserts.append((pos-1,' id="' + key + '"'))
        # Equipment can span several item articles or list inventory rows
        # inside one. The next phase or section ends the group.
        if self.in_equipment and role != 'phase':
            role = 'item'
        rows.append((key,title,role))

    def result(self):
        body = self.body
        for pos, markup in reversed(self.inserts):
            body = body[:pos] + markup + body[pos:]
        return body, self.headings
