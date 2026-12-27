"""Expandable technical notes for individual mechanics, using the local B456 snapshot."""
from html import escape
import json
from pathlib import Path
import re

SOURCE = json.loads(Path(__file__).with_name('stats_sources.json').read_text(encoding='utf8'))
NOTES = {
    'conversion': ('How the game calculates volume', ['effective', 'convert', 'capacity', 'fluid-inputs']),
    'blood-loss': ('Blood loss and oxygen delivery', ['volume', 'heart', 'arrest']),
    'pressure': ('Pressure and bleeding rate', ['factor', 'bleed', 'map']),
    'fluids': ('Blood loss and replacement fluids', ['fluids', 'volume', 'heart']),
    'ventilation': ('Blood loss and positive pressure', ['vent', 'volume', 'heart']),
}
LABELS = {
    'effective': 'Circulating and effective volume',
    'convert': 'Plasma and saline conversion',
    'capacity': 'Which fluid stays at the 6 L limit',
    'fluid-inputs': 'Fluid types and exceptions',
    'volume': 'Stroke volume',
    'heart': 'Heart rate and oxygen delivery',
    'arrest': 'Arrest checks',
    'factor': 'Bleeding multiplier',
    'bleed': 'External and internal bleeding',
    'map': 'Mean arterial pressure',
    'fluids': 'Volume and dilution',
    'vent': 'Positive pressure and PEEP',
}


def highlight(text):
    """Escape source first, then mark variable names and numerical constants."""
    safe = escape(text, quote=False)
    return re.sub(r'\b(_[A-Za-z]\w*|\d+(?:\.\d+)?)\b',
                  lambda m: '<span class="sqf-' + ('name' if m[0].startswith('_') else 'value')
                  + '">' + m[0] + '</span>', safe)


def source_block(name):
    record = SOURCE['sources'][name]
    url = 'https://github.com/hesherson/ACM-Extended/blob/' + SOURCE['commit'] + '/' + record['file']
    fragments = []
    for part in record['blocks']:
        first, last = part['first'], part['last']
        file = record['file'].split('/')[-1]
        fragments.append(
            f'<a class="stats-source" href="{url}#L{first}-L{last}" target="_blank" rel="noopener">'
            f'{file} · L{first} to {last}</a>'
            '<pre tabindex="0" translate="no"><code>' + highlight(part['code']) + '</code></pre>'
        )
    return (f'<details class="nerd-code"><summary>{LABELS[name]}</summary>'
            '<div>' + ''.join(fragments) + '</div></details>')


def render_stats(body):
    def panel(match):
        name, content = match.groups()
        title, fields = NOTES[name]
        code = ''.join(source_block(k) for k in fields)
        return (
            f'<details class="nerd-stats" id="stats-{name}" data-stats-title="{escape(title)}">'
            f'<summary><span>{escape(title)}</span></summary>'
            f'<div class="stats-body">{content}'
            '<div class="stats-sqf" data-no-glossary><h4>Game code</h4><small>SQF · B456</small>'
            f'{code}</div></div></details><!-- end stats -->'
        )
    return re.sub(r'<!-- STATS ([a-z-]+) -->(.*?)<!-- /STATS -->', panel, body, flags=re.S)
