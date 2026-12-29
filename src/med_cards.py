"""Build the compact indication and route grid from the v1.5 game data."""
from html import escape
import json
from pathlib import Path
import re


CARDS = json.loads(Path(__file__).with_name('medication_cards.json').read_text(encoding='utf8'))
_terms = json.loads(Path(__file__).with_name('abbreviations.json').read_text(encoding='utf8'))
ROUTE_TERMS = {key: _terms[key].capitalize() for key in ('IV', 'IO', 'IM')}


# Apply to rendered reference text only, never chart geometry or menu labels.
QUANTITY = re.compile(r'(?<![\w.])(\d+(?:\.\d+)?)\s+(min|s|h|ms|mL|mcg|mg|kg|g|mmHg|mEq|mmol|L)\b')


def compact_units(text):
    def unit(match):
        value, suffix = match.groups()
        if suffix == 'min' and value != '1':
            suffix = 'mins'
        return value + suffix

    def token(match):
        part = match[0]
        if part.startswith('<'):
            return re.sub(r'data-dose="([^"]+)"', lambda dose: QUANTITY.sub(unit, dose[0]), part)
        part = QUANTITY.sub(unit, part)
        return re.sub(r'(?<=\d)(mcg|mg|g|units) */ *(?=\d|mL)', r'\1/', part)
    return re.sub(r'<[^>]*>|[^<]+', token, text)


def render_card(key):
    card = CARDS[key]
    # Only combine uses when every route, amount, volume, peak and linked
    # infusion guide is identical. Distinct regimens must remain separate.
    regimens = []
    for indication in card["indications"]:
        routes = indication["routes"]
        if not routes:
            raise ValueError(f'Missing route for {key}')
        if regimens and regimens[-1][1] == routes:
            regimens[-1][0].append(indication["use"])
        else:
            regimens.append(([indication["use"]], routes))

    # Explain each abbreviated route once, without changing the dose rows.
    route_words = {word for _, routes in regimens for row in routes
                   for word in re.findall(r'\b[A-Z]+\b', row["route"])}
    codes = [code for code in ROUTE_TERMS if code in route_words]
    out = []
    if codes:
        legend = ' · '.join(f'{ROUTE_TERMS[code]} ({code})' for code in codes)
        out.append(f'<div class="med-route-key" data-terms="{" ".join(codes)}" data-no-glossary>{legend}</div>')
    out.append('<div class="med-indications" data-no-glossary>')
    for index, (uses, routes) in enumerate(regimens):
        label = f'{key}-use-{index}'
        title = ' <span class="med-or">or</span> '.join(
            f'<span class="med-use">{escape(use)}</span>' for use in uses)
        out.append(f'<div class="med-indication">'
                   f'<div class="med-caption" role="heading" aria-level="3" id="{label}">{title}</div>'
                   f'<div role="table" aria-labelledby="{label}" class="med-routes">'
                   '<div class="med-columns" role="row"><span role="columnheader">Route</span>'
                   '<span role="columnheader">Dose</span><span role="columnheader">Peak</span></div>')
        for row in routes:
            route, dose, peak = (escape(row[k]) for k in ("route", "dose", "peak"))
            if 'guide' in row:
                route = f'<a href="infusions.html#infusion-risk-{escape(row["guide"])}">{route}</a>'
            volume = (f' <small class="med-volume" translate="no">{escape(row["volume"])}</small>'
                      if "volume" in row else '')
            locked = ' translate="no"' if re.fullmatch(r'[\d.]+(?:mg|g|mcg|U)(?:/kg)?', dose) else ''
            fixed = ' translate="no"' if re.fullmatch(r'[\d.]+(?:s|mins?)', peak) else ''
            out.append(f'<div class="med-dose-row" role="row">'
                       f'<span class="med-route" role="rowheader">{route}</span>'
                       f'<span class="med-dose" role="cell"><span class="dose-caption" aria-hidden="true">Dose</span><strong class="med-amount"{locked}>{dose}</strong>{volume}</span>'
                       f'<span class="med-peak" role="cell"><span class="peak-caption" aria-hidden="true">Peak</span><span class="peak-time"{fixed}>{peak}</span></span></div>')
        out.append('</div></div>')
    out.append('</div><div class="med-briefs">')
    for field in ("effect", "caution"):
        out.append(f'<div class="med-brief med-{field}"><span class="med-label" role="heading" aria-level="3">'
                   f'{field.title()}</span><span class="med-text">{escape(card[field])}</span></div>')
    # Keep combination effects and alternate products on their own card.
    # A push is distinct from the infusion described in the main dose grid.
    if "push" in card:
        extra = card["push"]
        label, notes = extra["label"], extra["facts"]
    else:
        label, notes = "Interactions", card.get("interactions", [])
    if notes:
        text = escape(notes[0])
        if len(notes) > 1:
            points = " ".join(f"<li>{escape(note)}</li>" for note in notes)
            text = f'<ul class="fact-list">{points}</ul>'
        out.append(f'<div class="med-brief med-related"><span class="med-label" role="heading" aria-level="3">'
                   f'{escape(label)}</span><div class="med-text">{text}</div></div>')
    out.append('</div>')
    return ''.join(out)


def compact_med_cards(body):
    marker = r'<!-- MED_CARD (d-[\w-]+) -->'
    if sorted(re.findall(marker, body)) != sorted(CARDS):
        raise ValueError('Expected one indication grid per medication')
    body = re.sub(marker, lambda m: render_card(m[1]), body)

    def timing(match):
        info = match[1]
        if not info:
            return match[0]
        # A single disclosure opens the full table, push notes and every route plot.
        info = re.sub(r'<details class="dd"><summary><span class="dd-mark"></span><span class="dd-name">(.*?)</span></summary>',
                      r'<div class="med-plot" data-extra-stats><strong class="med-plot-name">\1</strong>', info)
        info = info.replace('</details>', '</div>')
        return ('<div class="med-details"><details class="med-timing"><summary>Timing</summary>'
                + info + '</details></div></div>')

    # Keep the exact menu wording on the separate settings reference.
    pieces = re.split(r'(<span class="game-action"[^>]*>[^<]+</span>)', body)
    body = ''.join(part if i % 2 else compact_units(part) for i, part in enumerate(pieces))
    return re.sub(r'<div class="med-details">((?:(?!<div class="drug").)*?</details>|)</div></div>(?=\s*(?:<div class="drug"|</div></section>))',
                  timing, body, flags=re.S)
