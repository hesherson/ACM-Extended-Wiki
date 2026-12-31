"""B456 in game clamp examples. The amount in a bag is not its delivery rate."""
from dataclasses import dataclass
from html import escape
from math import cos, log, sin
from pathlib import Path
import re

# Working examples (drop set, clamp readout). fn_clampPositionToDrops rounds
# to multiples of 5 gtt/min with a default maximum of 120. These are not
# presets in the game. Always use the final volume, including the syringe.
EXAMPLES = {
    "amiodarone": (10, 100), "calcium-chloride": (10, 110),
    "calcium-gluconate": (10, 100), "ceftriaxone": (15, 55),
    "epinephrine": (20, 10), "esmolol": (60, 20), "fentanyl": (20, 30),
    "hypertonic-saline-3": (10, 100), "ketamine": (20, 40),
    "lidocaine": (20, 40), "magnesium-sulfate": (20, 100),
    "mannitol": (10, 100), "midazolam": (20, 15), "morphine": (20, 10),
    "norepinephrine": (60, 10), "ondansetron": (20, 80),
    "propofol": (60, 20), "tranexamic-acid-txa": (10, 110),
}

# B456 config.cpp and fn_medicationKinetics. Seconds to peak, plateau,
# clinical half life, fallback duration, induction equivalent in mg at 83kg.
HYPNOTICS = {
    "ketamine": (5, 540, 750, 660, 1.75 * 83),
    "midazolam": (240, 600, 1800, 2700, 10),
    "propofol": (90, 180, 0, 480, 100),
}


def maintenance_rate(slug):
    """Estimate steady input for the default maintenance threshold in ACME."""
    onset, plateau, half, duration, induction = HYPNOTICS[slug]
    # Integrate one unit of clinical effect over time, not the serum plot.
    # fnc_getMedicationEffect: sine onset; fn_medicationKineticEffect:
    # exponential down to .001, or the native cosine tail if no half life.
    area = onset * (1 - cos(1.5565)) / 1.5565 + plateau
    area += (.999 * half / log(2) if half else
             (duration - onset - plateau) * (.5 + sin(3.1) / 6.2))
    # fn_sedationThreshold / fn_sedationActive after induction. The actual
    # game sums individual ticks, combined drugs and setting modifiers.
    return induction * (1.2 / 7) * 60 / area


def number(value):
    return f'{value:.3g}' if value < 1 else f'{value:.2f}'.rstrip('0').rstrip('.')


@dataclass(frozen=True)
class Infusion:
    slug: str
    risk: str
    amount: str
    volume: int
    quantity: float
    unit: str
    drop_set: int
    clamp: int

    @property
    def flow(self):
        return self.clamp / self.drop_set

    @property
    def rate(self):
        return number(self.quantity * self.flow / self.volume) + self.unit + '/min'

    @property
    def estimate(self):
        if self.slug in HYPNOTICS:
            return f'≈{maintenance_rate(self.slug):.3g}mg/min'
        return ''

    def guide_summary(self):
        label = 'Estimated maintenance' if self.estimate else 'Rate example'
        return f'<span>{label}</span> <b translate="no">{self.estimate or self.rate}</b>'


def load_infusions():
    # Single source for both the recipe table and the medication directory.
    source = Path(__file__).with_name('content').joinpath('infusions.html').read_text(encoding='utf8')
    rows = re.findall(r'<tr data-infusion="[^"]+" id="infusion-([^"]+)" data-art="[^"]+">(.*?)</tr>', source, re.S)
    result = {}
    for slug, row in rows:
        risk = re.search(r'href="#infusion-risk-([^"]+)"', row)[1]
        cells = re.findall(r'<td[^>]*>(.*?)</td>', row)
        amount, volume = (cells[1], cells[3]) if len(cells) == 6 else cells[:2]
        volume = int(volume.removesuffix("mL").strip())
        amount = amount.replace(' ', '')
        value, unit = re.fullmatch(r'([\d.]+)(mcg|mg|g)', amount).groups()
        mg = float(value) * {'mcg': .001, 'mg': 1, 'g': 1000}[unit]
        if risk in ('mannitol', 'hts3'):  # fn_tbiApplyOsmotherapy uses volume
            quantity, unit = volume, 'mL'
        elif risk in ('epinephrine', 'norepinephrine', 'fentanyl'):
            quantity, unit = mg * 1000, 'mcg'
        else:
            quantity, unit = mg, 'mg'
        result[slug] = Infusion(slug, risk, amount, volume, quantity, unit, *EXAMPLES[slug])
    if set(result) != set(EXAMPLES) or len(rows) != len(result):
        raise ValueError('Every supported infusion needs exactly one example')
    return result


INFUSIONS = load_infusions()
BY_RISK = {iv.risk: iv for iv in INFUSIONS.values()}

SYRINGE = 'M15 4l5 5m-2.5-2.5L14 10m-4-4 8 8M11 7l-8 8 6 6 8-8M6 18l-4 4m6-12 2 2m-5 1 2 2'
BAG = 'M9 5V3h6v2M6 5h12v12H6zM6 11h12m-6 6v3a2 2 0 0 0 4 0'


def dose_switch(slug):
    def button(name, icon, target, pressed):
        return (f'<button type="button" aria-pressed="{pressed}" aria-controls="{target}-{slug}">'
                '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
                f'stroke-width="1.8"><path d="{icon}"/></svg><span>{name}</span></button>')

    return ('<div class="med-mode">'
            + button('Single dose', SYRINGE, 'single', 'true')
            + button('Infusion', BAG, 'infusion', 'false') + '</div>')


def selector(label, name, choices, default, unit):
    options = ''.join(f'<option value="{n}"{" selected" if n == default else ""}>{n}{unit}</option>'
                      for n in choices)
    return (f'<label><span>{label}</span><select class="iv-{name}" translate="no">{options}</select>'
            f'<b class="iv-static" translate="no">{default}{unit}</b></label>')


def render_infusion(iv, purpose, effects, switchable):
    head = ''
    if switchable:
        head = (f'<div class="iv-title"><span class="iv-purpose" role="heading" aria-level="3" '
                f'data-effects="{escape(effects)}">{escape(purpose)}</span><span>IV / IO infusion</span></div>')
    estimate = feedback = ''
    if iv.estimate:
        rate = maintenance_rate(iv.slug)
        feedback = '''<div class="iv-feedback" aria-live="polite">
<div hidden><strong>Below the estimate</strong><span>The casualty may wake up if delivery slows or stops.</span></div>
<div hidden><strong>Above the estimate</strong><span>Other sedatives and opioids can deepen sedation.</span></div></div>'''
        estimate = f'''<div class="iv-estimate" data-maintenance="{rate}">
<div><span>Estimated maintenance</span> <strong translate="no">{iv.estimate}</strong> <span translate="no">≈{rate * 60:.3g}mg/h</span></div>
<p>After induction, with this drug alone at 83kg and default ACME settings.</p></div>'''
    seconds = round(60 * iv.volume / iv.flow)
    minutes, rest = divmod(seconds, 60)
    time = f'{minutes}mins' + (f' {rest}s' if rest else '')
    return f'''<div class="med-infusion" id="infusion-{iv.slug}" data-quantity="{iv.quantity:g}" data-volume="{iv.volume}" data-unit="{iv.unit}">
{head}{estimate}
<div class="iv-example">
<div class="iv-tools"><strong>ACME · <span>Game example</span></strong><button type="button" class="iv-reset" hidden>Reset</button></div>
<div class="iv-grid iv-settings"><div><span>Bag total</span><b translate="no">{iv.amount}/{iv.volume}mL</b></div>
{selector('Drop set', 'set', [10, 15, 20, 60], iv.drop_set, 'gtt/mL')}
{selector('Clamp', 'clamp', range(0, 121, 5), iv.clamp, 'gtt/min')}</div>
<div class="iv-grid iv-results" aria-live="polite" aria-atomic="true">
<div><span>Dose rate</span><strong class="iv-rate" translate="no">{iv.rate}</strong></div>
<div><span>Flow</span><b class="iv-flow" translate="no">{number(iv.flow * 60)}mL/h</b></div>
<div><span>Bag duration</span><b class="iv-duration" translate="no">{time}</b></div></div>{feedback}
</div>
<div class="iv-links"><span>These rates assume full flow.</span>
<a href="infusions.html#infusion-risk-{iv.risk}">Infusion limits</a></div></div>'''
