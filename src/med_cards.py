"""Keep the source fields searchable while presenting one compact reference per drug."""
import re

# Keep the same reading order on desktop, phones and assistive technology.
FACTS = (
    ("Indications", "Use"),
    ("Dose", "Dose"),
    ("Route", "Route"),
    ("Onset", "Onset"),
    ("Peak effect", "Peak"),
    ("Contraindications", "Limits"),
    ("Side effects", "Effects"),
    ("Medication interactions", "Interactions"),
    ("Special considerations", "Notes"),
)


def compact_med_cards(body):
    def order(match):
        facts = dict(re.findall(r'<div class="med-fact"><dt>(.*?)</dt><dd>(.*?)</dd></div>', match[1], re.S))
        if set(facts) != {key for key, _ in FACTS}:
            raise ValueError("Unexpected fields in medication card")
        return '<dl class="med-facts">' + ''.join(
            f'<div class="med-fact"><dt>{short}</dt><dd>{facts[key]}</dd></div>'
            for key, short in FACTS) + '</dl>'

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

    body = re.sub(r'<dl class="med-facts">(.*?)</dl>', order, body, flags=re.S)
    return re.sub(r'<div class="med-details">((?:(?!<div class="drug").)*?</details>|)</div></div>(?=\s*(?:<div class="drug"|</div></section>))',
                  timing, body, flags=re.S)
