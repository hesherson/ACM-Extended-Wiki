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
    digits = 2 if value >= 0.1 or value == 0 else 1 - int(f'{value:e}'.split('e')[1])
    return f'{value:.{digits}f}'.rstrip('0').rstrip('.')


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
    draw: float

    @property
    def strength_unit(self):
        return 'mg' if self.unit == 'mL' else self.unit

    @property
    def strength(self):
        if self.unit == 'mL':
            return float(self.amount.removesuffix('g')) * 1000 / self.volume
        return self.quantity / self.volume

    @property
    def flow(self):
        return self.clamp / self.drop_set

    @property
    def rate(self):
        return number(self.quantity * self.flow / self.volume) + self.unit + '/min'

    @property
    def estimate(self):
        if self.slug in HYPNOTICS:
            return f'≈{number(maintenance_rate(self.slug))}mg/min'
        return ''

    def guide_summary(self):
        if self.estimate:
            label, text = 'Estimated maintenance', self.estimate
        else:
            label, *values = REFERENCES[self.risk]
            text = ' to '.join(values)
        return f'<span>{label}</span> <b translate="no">{text}</b>'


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
        draw = float(cells[2].removesuffix('mL')) if len(cells) == 6 else 0
        result[slug] = Infusion(slug, risk, amount, volume, quantity, unit, *EXAMPLES[slug], draw)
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


# Game effect references, distinct from the amount in the bag. The two
# analgesic dose ranges are quantities, not continuous maintenance rates.
# Pressors and magnesium use the rate bands explained in infusion-ranges.json.
REFERENCES = {
    'amiodarone': ('Reference dose', '150mg'),
    'calcium-chloride': ('Reference dose', '1g'),
    'calcium-gluconate': ('Reference dose', '3g'),
    'ceftriaxone': ('Reference dose', '1g'),
    'epinephrine': ('Heart rate effect', '0.5', '15mcg/min'),
    'esmolol': ('Dose range', '0.25', '0.5mg/kg'),
    'fentanyl': ('Dose range', '0.5', '1mcg/kg'),
    'hts3': ('Reference dose', '250mL'),
    'lidocaine': ('Reference dose', '1mg/kg'),
    'magnesium': ('Rate range', '200', '400mg/min'),
    'mannitol': ('Reference dose', '500mL'),
    'morphine': ('Dose range', '0.05', '0.1mg/kg'),
    'norepinephrine': ('Rate range', '0.05', '0.1mcg/kg/min'),
    'ondansetron': ('Reference dose', '4mg'),
    'txa': ('Reference dose', '1g'),
}


def reference(iv):
    if iv.estimate:
        return f'<div class="iv-estimate"><span>Estimated maintenance</span><strong translate="no">{iv.estimate}</strong></div>'
    label, *values = REFERENCES[iv.risk]
    amount = ' to '.join(values)
    return (f'<div class="iv-reference"><span>{label}</span>'
            f'<strong translate="no" data-range="{amount}">{amount}</strong></div>')


def math_row(label, name, value):
    return f'<div><span>{label}</span><b class="{name}" translate="no">{value}</b></div>'


def supply_picker(slug, key, label, choices, fallback=''):
    field = f'iv-{key}-{slug}'
    return f'''<div class="iv-choice">
<div class="iv-field-head"><label for="{field}"><span class="ref-label-text">{label}</span></label>
<button type="button" class="iv-lock iv-lock-{key}" aria-pressed="false" aria-controls="{field}" translate="no" aria-label="Lock {label.lower()}">
<svg viewBox="-1 -2 26 26" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
<path class="iv-shackle" d="M7 12V8a5 5 0 0 1 10 0v4"/><path d="M5 11h14v10H5zM12 14v4"/></svg></button></div>
<select class="iv-{key}" id="{field}" translate="no" autocomplete="off">{choices}</select>{fallback}</div>'''


def render_clamp(iv, link):
    position = round(100 * (iv.clamp / 120) ** .5)
    options = ''.join(f'<option value="{n}"{" selected" if n == iv.drop_set else ""}>{n}gtt/mL</option>'
                      for n in (10, 15, 20, 60))
    tubing = supply_picker(iv.slug, 'set', 'Drip set', options,
                           f'<b class="iv-static" translate="no">{iv.drop_set}gtt/mL</b>')
    estimate = bool(iv.estimate)
    per_kg = iv.slug in ('ketamine', 'propofol')
    weighted = per_kg or (not estimate and '/kg' in REFERENCES[iv.risk][-1])
    band = iv.risk in ('norepinephrine', 'magnesium')
    settings = weight = math = subtitle = mix = ''
    heading = reference(iv)
    extra = ''
    if weighted:
        weight = '''<label><span class="ref-label-text">Weight</span><span class="iv-weight-field">
<input type="number" class="iv-weight" inputmode="decimal" min="0.1" step="0.1" required value="83" autocomplete="off"><b translate="no">kg</b></span>
<b class="iv-static" translate="no">83kg</b></label>'''
    if not estimate and weighted:
        numbers = [float(re.match(r'[\d.]+', value)[0]) for value in REFERENCES[iv.risk][1:]]
        units = REFERENCES[iv.risk][-1].lstrip('0123456789.').replace('/kg', '')
        settings = f' data-per-kg="{",".join(str(n) for n in numbers)}" data-reference-unit="{units}"'
        extra = '<div class="iv-scaled"><span>At this weight</span><bdi translate="no"></bdi></div>'
        math += math_row('At this weight', 'iv-eq-weight', '83kg × ' + ' to '.join(REFERENCES[iv.risk][1:]))
    # Only game rate examples define an interval. A total dose or an effect
    # threshold cannot supply an infusion rate.
    if band:
        low, high = REFERENCES[iv.risk][1:]
        settings += f' data-band="{low},{re.match(r"[0-9.]+", high)[0]}"'
    elif estimate:
        rate = maintenance_rate(iv.slug)
        settings = f' data-maintenance="{rate}" data-weighted="{int(per_kg)}"'
        subtitle = '<span>After induction with this drug alone.</span>'
        if not per_kg:
            subtitle += '<span class="iv-fixed">Weight does not change this rate.</span>'
        math += math_row('Estimated maintenance', 'iv-eq-target', f'{iv.estimate} ≈{number(rate*60)}mg/h')
    else:
        extra += f'<div class="iv-example"><span>Rate example</span><strong translate="no">{iv.rate}</strong></div>'

    # A recipe stores the mass on the vial label, the draw and the final
    # volume. A fixed product never offers saline or an editable amount.
    if iv.draw:
        mass, label_unit = re.fullmatch(r'([\d.]+)(mcg|mg|g)', iv.amount).groups()
        stock = float(mass) / iv.draw
        settings += f' data-stock="{stock:g}" data-scale="{iv.quantity/float(mass):g}"'
        sizes = ''.join(f'<option value="{n}"{" selected" if n == iv.volume-iv.draw else ""}>{n}mL</option>'
                        for n in (50, 100, 250, 500, 1000))
        mix = supply_picker(iv.slug, 'bag', 'Saline bag', sizes)
        mix += f'''<label class="iv-manual-amount"><span class="ref-label-text">Drug added</span><span class="iv-weight-field">
<input type="number" class="iv-amount" inputmode="decimal" required min="{stock/100:g}" step="{stock/100:g}" value="{mass}" autocomplete="off"><b translate="no">{label_unit}</b></span></label>
<div class="iv-auto-amount" hidden role="status" aria-atomic="true"><span>Add to a fresh bag</span>
<div translate="no"><b class="iv-add"></b> <bdi class="iv-draw"></bdi></div></div>
<small class="iv-lock-hint">Lock both to calculate the amount.</small>'''
        math += math_row('Medication volume', 'iv-eq-draw', f'{iv.amount} ÷ {stock:g}{label_unit}/mL = {iv.draw:g}mL')
        math += math_row('Final volume', 'iv-eq-volume', f'{iv.volume-iv.draw:g}mL + {iv.draw:g}mL = {iv.volume}mL')
    if iv.unit != 'mL':
        math += math_row('Concentration', 'iv-concentration',
                         f'{iv.quantity:g}{iv.unit} ÷ {iv.volume}mL ≈ {number(iv.quantity / iv.volume)}{iv.unit}/mL')
    math += math_row('Required flow', 'iv-eq-required', f'{iv.clamp}gtt/min')
    math += math_row('Clamp setting', 'iv-eq-setting', f'√({iv.clamp} ÷ 120) ≈ {position}%')
    math += math_row('Clamp', 'iv-eq-clamp', f'{position}% ≈ {iv.clamp}gtt/min')
    math += math_row('Flow', 'iv-eq-flow', f'{iv.clamp} ÷ {iv.drop_set} = {number(iv.flow)}mL/min')
    if iv.unit != 'mL':
        math += math_row('Dose rate', 'iv-eq-dose', iv.rate)
    math += math_row('Flow at this setting', 'iv-flow', f'{number(iv.flow * 60)}mL/h')
    minutes, rest = divmod(round(60 * iv.volume / iv.flow), 60)
    math += math_row('Bag duration', 'iv-duration', f'{minutes}mins' + (f' {rest}s' if rest else ''))
    note = '<span>The clamp rounds flow to 5gtt/min steps.</span>'
    # Only two B456 examples define a bounded range. A single example
    # or maintenance estimate is compared with its attainable clamp step.
    labels = (('iv-under', 'Below range'), ('iv-within', 'Within range'), ('iv-over', 'Above range')) if band else (
        ('iv-below', 'Below the estimate' if estimate else 'Below setting'),
        ('iv-match', 'Matches setting'),
        ('iv-above', 'Above the estimate' if estimate else 'Above setting'))
    details = ''.join(f'<span class="{cls}" hidden>{text}</span>' for cls, text in labels)
    label = 'Clamp setting' if band else 'Set clamp to' if estimate else 'Closest setting'
    if iv.draw:
        # Display the unopened bag here. Med math includes the syringe in
        # the final volume, which drives the actual delivery rate.
        size = f'{iv.volume-iv.draw:g}mL'
        same = not estimate and REFERENCES[iv.risk][1:] == (iv.amount,)
        supply = (f'<b class="iv-into"{"" if same else " hidden"}>Into</b>'
                  f'<span>Saline bag</span><strong class="iv-size" translate="no">{size}</strong>'
                  f'<small class="iv-added"{" hidden" if same else ""}><span>Drug added</span> '
                  f'<bdi class="iv-mass" translate="no">{iv.amount}</bdi></small>')
        extra += f'<div class="iv-original" hidden><span>Example bag</span><bdi translate="no">{size}</bdi></div>'
    else:
        product = 'Bottle' if iv.slug == 'propofol' else 'Fixed mix'
        supply = (f'<span>{product}</span><strong class="iv-recipe" translate="no">'
                  f'{iv.amount}/<wbr>{iv.volume}mL</strong>')
    if weighted:
        heading = heading.removesuffix('</div>') + '<small class="iv-kg" translate="no">83kg</small></div>'
    example_label = '<small>Example only</small>' if not estimate and not band else ''
    return f'''<div class="iv-workspace" data-recipe="{iv.slug}" data-quantity="{iv.quantity:g}" data-volume="{iv.volume}" data-unit="{iv.unit}" data-position="{position}"{settings} data-no-glossary>
<div class="iv-stage">
<div class="iv-values">
{heading}
<div class="iv-quick-bag">{supply}</div>
<div class="iv-quick-set"><span>Drip set</span><strong translate="no">{iv.drop_set}gtt/mL</strong>{example_label}</div>
<div class="iv-quick-rate"><span>Drip rate</span><strong translate="no">{iv.clamp}gtt/min</strong>
<small><span>Clamp</span> <bdi translate="no">{position}%</bdi></small></div>
</div>
<details class="iv-editor">
<summary><span class="iv-edit-name">{"Edit mix" if iv.draw else "Adjust clamp"}</span>
<span class="iv-live"><span>Actual rate</span><strong translate="no">{iv.rate}</strong></span></summary>
<div class="iv-console">
<div class="iv-pad">
<div class="iv-settings">{weight}{tubing}{mix}</div>
<div class="iv-mix">
<div class="iv-product"><span>{"Bag total" if iv.draw else "Fixed mix"}</span><b translate="no">{iv.amount}/{iv.volume}mL</b></div>
<div class="iv-strength"><span>Concentration</span><b translate="no">{number(iv.strength)}{iv.strength_unit}/mL</b></div>
</div>
<div class="iv-extra">{extra}</div>
</div></div></details>
<div class="iv-device" title="Scroll or drag">
<div class="iv-clamp" role="slider" aria-label="Roller clamp" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="{position}" tabindex="0">
<div class="iv-track" style="--wheel-y:{84.9-.663*position:.3f}%">
<img class="iv-frame" src="img/mod/roller_clamp_bg.png" alt="" width="2048" height="2048" draggable="false">
<img class="iv-wheel" src="img/mod/roller_clamp_whl.png" alt="" width="2048" height="2048" draggable="false">
</div></div><span>Scroll or drag</span></div>
</div>
<div class="iv-error" role="alert" hidden>Enter an amount above 0.</div>
<div class="iv-unreachable" role="status" hidden>
<div class="iv-reason"><b hidden>Above the clamp maximum</b><b hidden>Below the smallest drip step</b><b hidden>No matching setting</b></div>
<button type="button" class="iv-fix" hidden>
<span class="iv-changes">
<span class="iv-fix-set"><span>Change drip set to</span> <bdi translate="no"></bdi></span>
<span class="iv-fix-bag"><span>Change saline bag to</span> <bdi translate="no"></bdi></span>
<span class="iv-fix-mass"><span>Change drug amount to</span> <bdi translate="no"></bdi></span>
<small class="iv-fix-result" translate="no"></small></span><strong>Apply</strong></button>
<span class="iv-no-fix" hidden>Outside the available settings</span>
<div class="iv-blocked" hidden><b>No match with these locks</b>
<span class="iv-alternative" hidden><span>Change drip set to</span> <bdi translate="no"></bdi></span>
<span class="iv-alternative" hidden><span>Change saline bag to</span> <bdi translate="no"></bdi></span>
<span class="iv-alternative" hidden><span>Change drug amount to</span> <bdi translate="no"></bdi></span></div>
</div>
<div class="iv-readout" aria-live="polite" aria-atomic="true">
<button type="button" class="iv-target{' iv-band' if band else ''}"><span>{label}</span><b translate="no">{position}% · {iv.clamp}gtt/min</b></button>
<div class="iv-delivery"><span>Actual rate</span><strong class="iv-rate" translate="no">{iv.rate}</strong>
<small class="iv-status">{details}</small></div>
<div class="iv-current" hidden><span>Clamp</span> <b translate="no"><span class="iv-percent">{position}%</span> · <span class="iv-drops">{iv.clamp}gtt/min</span></b></div>

</div>
<div class="iv-tools"><button class="iv-toggle" type="button"><span>Close clamp</span><span hidden>Open clamp</span></button>
<button type="button" class="iv-reset">Reset</button>{link}</div>
<details class="iv-math"><summary>Med math</summary>
<div class="iv-equations">{math}</div><div class="iv-assumptions"><b>ACME defaults</b>{subtitle}{note}<span>These rates assume full flow.</span></div></details>
</div>'''


def render_infusion(iv, purpose, effects, switchable):
    head = ''
    if switchable:
        head = (f'<div class="iv-title"><span class="iv-purpose" role="heading" aria-level="3" '
                f'data-effects="{escape(effects)}">{escape(purpose)}</span><span>IV / IO infusion</span></div>')
    link = f'<span class="iv-links"><a href="infusions.html#infusion-risk-{iv.risk}">Infusion limits</a></span>'
    return f'<div class="med-infusion" id="infusion-{iv.slug}">{head}{render_clamp(iv, link)}</div>'
