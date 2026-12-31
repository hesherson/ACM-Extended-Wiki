"""Build the compact indication and route grid from the v1.5 game data."""
from html import escape
from itertools import combinations, product
from med_infusions import INFUSIONS, HYPNOTICS, dose_switch, render_infusion
import json
from pathlib import Path
import re


CARDS = json.loads(Path(__file__).with_name('medication_cards.json').read_text(encoding='utf8'))
_terms = json.loads(Path(__file__).with_name('abbreviations.json').read_text(encoding='utf8'))
ROUTE_TERMS = {key: _terms[key].capitalize() for key in ('IV', 'IO', 'IM')}


# Tag each actual indication, not the drug class. This lets the same vial
# appear under several uses without implying that every dose applies.
INDICATIONS = {
    "AFib with RVR, atrial tachycardia or SVT": "Arrhythmias",
    "Cardiac arrest": "Cardiac arrest",
    "External or internal bleeding": "Bleeding",
    "IV leak of calcium, amiodarone, magnesium, esmolol, hypertonic saline or mannitol": "IV leaks",
    "IV leak of epinephrine or norepinephrine": "IV leaks",
    "Induction at 83kg": "Sedation",
    "Induction with ketamine alone": "Sedation",
    "Low blood pressure": "Low blood pressure",
    "Low blood pressure after dilution to 10mcg/mL": "Low blood pressure",
    "Low calcium during transfusion": "Low calcium",
    "Low heart rate": "Arrhythmias",
    "Low heart rate or slow breathing": "Arrhythmias",
    "Nausea from medication": "Nausea",
    "Needle pain": "Pain relief",
    "Ongoing sedation": "Sedation",
    "Opioid reversal": "Opioid reversal",
    "Pain relief": "Pain relief",
    "Pain while awake": "Pain relief",
    "Paralysis for intubation or procedures": "Paralysis",
    "Raised ICP after a head injury": "Raised intracranial pressure",
    "Regular SVT with a pulse": "Arrhythmias",
    "Reversal of rocuronium paralysis": "Paralysis reversal",
    "Sarin exposure": "Sarin exposure",
    "Sedation": "Sedation",
    "Seizures from head injury, sarin or lidocaine toxicity": "Seizures|Sarin exposure",
    "Torsades de pointes": "Arrhythmias",
    "Unconscious with stable vital signs": "Unconsciousness",
    "VF or pulseless VT": "Cardiac arrest|Arrhythmias",
    "VT with a pulse, VF or pulseless VT": "Cardiac arrest|Arrhythmias",
    "Wound infection": "Wound infection"
}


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


# These products act on a local injury or on delivered volume. They
# have no timed plateau. Missing timing data elsewhere is a build error.
UNTIMED = {'d-hyaluronidase', 'd-phentolamine', 'd-mannitol', 'd-hypertonic-saline-3'}


def plateau_for(key, route, timings):
    if key in UNTIMED:
        return 'No plateau'
    # The same IM curve applies to the vial and the autoinjector. A
    # route label can also specify Rapid IV / IO, push or infusion.
    matches = [time for name, time in timings if name in route]
    if len(matches) != 1:
        raise ValueError(f'Expected one plateau for {key} ({route})')
    return matches[0]


def render_card(key, timings):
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
    slug = key.removeprefix('d-')
    iv = INFUSIONS.get(slug)
    switchable = iv and any(row['route'] != 'IV / IO infusion' for _, routes in regimens for row in routes)
    if switchable:
        out.append(dose_switch(slug))
        out.append(f'<div class="med-single" id="single-{slug}">')
    for index, (uses, routes) in enumerate(regimens):
        label = f'{key}-use-{index}'
        title = ' <span class="med-or">or</span> '.join(
            f'<span class="med-use" data-effects="{escape(INDICATIONS[use])}">{escape(use)}</span>' for use in uses)
        out.append(f'<div class="med-indication">'
                   f'<div class="med-caption" role="heading" aria-level="3" id="{label}">{title}</div>'
                   f'<div role="table" aria-labelledby="{label}" class="med-routes">'
                   '<div class="med-columns" role="row"><span role="columnheader">Route</span>'
                   '<span role="columnheader">Dose</span><span role="columnheader">Peak</span>'
                   '<span role="columnheader">Plateau</span></div>')
        for row in routes:
            route, dose, peak = (escape(row[k]) for k in ("route", "dose", "peak"))
            plateau = plateau_for(key, route, timings)
            duration_attr = '' if key in UNTIMED else ' translate="no"'
            if 'guide' in row:
                route = f'<a href="infusions.html#infusion-risk-{escape(row["guide"])}">{route}</a>'
            volume = (f' <small class="med-volume" translate="no">{escape(row["volume"])}</small>'
                      if "volume" in row else '')
            locked = ' translate="no"' if re.fullmatch(r'[\d.]+(?:mg|g|mcg|U)(?:/kg)?', dose) else ''
            fixed = ' translate="no"' if re.fullmatch(r'[\d.]+(?:s|mins?)', peak) else ''
            out.append(f'<div class="med-dose-row" role="row">'
                       f'<span class="med-route" role="rowheader">{route}</span>'
                       f'<span class="med-dose" role="cell"><span class="dose-caption" aria-hidden="true">Dose</span><strong class="med-amount"{locked}>{dose}</strong>{volume}</span>'
                       f'<span class="med-peak" role="cell"><span class="peak-caption" aria-hidden="true">Peak</span><span class="peak-time"{fixed}>{peak}</span></span>'
                       f'<span class="med-plateau" role="cell"><span class="plateau-caption" aria-hidden="true">Plateau</span><span class="plateau-time"{duration_attr}>{plateau}</span></span></div>')
        out.append('</div></div>')
    if switchable:
        out.append('</div>')
    if iv:
        use = {'epinephrine': 'Low blood pressure', 'amiodarone': 'Arrhythmias',
               'lidocaine': 'Arrhythmias'}.get(slug, regimens[0][0][0])
        if slug in HYPNOTICS:
            use = 'Maintain sedation'
        effects = 'Sedation' if slug in HYPNOTICS else INDICATIONS.get(use, use)
        out.append(render_infusion(iv, use, effects, switchable))
    out.append(f'</div><div class="med-briefs" id="facts-{slug}">')
    for field in ("effect", "caution"):
        note = escape(card[field])
        if alternate := card.get("infusion", {}).get(field):
            note = (f'<span class="single-note">{note}</span>'
                    f'<span class="iv-note-content">{escape(alternate)}</span>')
        out.append(f'<div class="med-brief med-{field}"><span class="med-label" role="heading" aria-level="3">'
                   f'{field.title()}</span><span class="med-text">{note}</span></div>')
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
    # The Timing table is the source for the card. Resolve every route
    # before compacting units or expanding the translated table labels.
    cards = re.split(marker, body)
    for i in range(1, len(cards), 2):
        table = cards[i+1].partition('</table>')[0]
        timings = re.findall(r'<tr><td>([^<]+)</td><td>[^<]+</td><td>[^<]+</td><td>([^<]+)</td>', table)
        cards[i] = render_card(cards[i], timings)
    body = ''.join(cards)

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


def medication_pairs():
    """Build one lookup for either selection order. Only B456 game rules go here."""
    pairs = {}

    def add(left, right, effect):
        a, b = sorted(("d-" + left, "d-" + right))
        if a == b or a not in CARDS or b not in CARDS:
            raise ValueError(f"Invalid medication pair {a}, {b}")
        pairs.setdefault(f"{a}+{b}", []).append(effect)

    opioids = ("fentanyl", "fentanyl-lozenge", "morphine")
    ketamines = ("ketamine", "esketamine")
    calcium = ("calcium-chloride", "calcium-gluconate")
    adrenaline = ("epinephrine", "epinephrine-cardiac-vial")
    pressors = (*adrenaline, "norepinephrine")

    # fn_medicationInteractions, fn_sedationComponents and fn_medicationToxicityTick.
    for a, b in [*product(opioids, ("midazolam", "propofol")), ("midazolam", "propofol")]:
        add(a, b, "Together they can deepen sedation, slow breathing and lower blood pressure.")
    for a, b in product((*opioids, "midazolam"), ketamines):
        add(a, b, "Together they can deepen sedation and slow breathing.")
    for a in ketamines:
        add(a, "propofol", "Both drugs add to the overall level of sedation.")
    for a, b in combinations(opioids, 2):
        add(a, b, "Both opioids add to the risk of overdose and slow breathing.")
    add(*ketamines, "Ketamine and esketamine share an overdose threshold.")
    add("amiodarone", "esmolol", "Together they can slow the heart and lower blood pressure.")

    # fn_circHandle, fnc_medicationLocal and fnc_getAntibioticLevel.
    add("esmolol", "lidocaine", "Esmolol slows lidocaine clearance, increasing the risk of toxicity.")
    add(*calcium, "A combined rate above 100mg/min of elemental calcium from both salts can slow the heart.")
    add(*adrenaline, "Both formulations add to the same epinephrine level.")
    add("ceftriaxone", "ertapenem", "An extra dose of ertapenem or ceftriaxone during treatment does not extend protection.")
    add("amiodarone", "magnesium-sulfate", "Magnesium can reduce the risk of recurrent torsades from amiodarone buildup.")

    # Counteracting effects and local treatment at an IV leak.
    for a in (*opioids, *ketamines, "amiodarone", "lidocaine"):
        add(a, "ondansetron", "Ondansetron reduces nausea.")
    for a in opioids:
        add(a, "naloxone", "Naloxone reverses one opioid dose or the last slow push. By default, it can weaken later doses by up to 75% for up to 6mins.")
    add("rocuronium", "sugammadex", "Sugammadex reverses rocuronium paralysis according to dose. Sedation can persist.")
    for a in pressors:
        add(a, "phentolamine", "Local phentolamine speeds recovery after an IV leak.")
    for a in (*calcium, "hypertonic-saline-3", "mannitol", "amiodarone", "magnesium-sulfate", "esmolol"):
        add(a, "hyaluronidase", "Local hyaluronidase speeds recovery after an IV leak.")

    # fn_vialCapacity and fn_syringeMixWarning. An inventory mixing warning
    # is separate from any effect of administering the drugs individually.
    vials = {
        "adenosine", "amiodarone", "atropine", *calcium, "ceftriaxone", *pressors, "ertapenem",
        "esmolol", "fentanyl", "hyaluronidase", "ketamine", "lidocaine", "midazolam", "morphine",
        "ondansetron", "phentolamine", "propofol", "rocuronium", "sugammadex", "tranexamic-acid-txa",
    }
    for a, b in combinations(sorted(vials), 2):
        pair = {a, b}
        if ("ertapenem" in pair or
                ("propofol" in pair and pair.isdisjoint(("ketamine", "lidocaine"))) or
                ("ceftriaxone" in pair and not pair.isdisjoint(calcium)) or
                ("sugammadex" in pair and not pair.isdisjoint(("ondansetron", "rocuronium"))) or
                ("phentolamine" in pair and not pair.isdisjoint(pressors)) or
                pair == {"hyaluronidase", "midazolam"}):
            add(a, b, "Drawing both into the same syringe triggers a warning by default.")
    return pairs
