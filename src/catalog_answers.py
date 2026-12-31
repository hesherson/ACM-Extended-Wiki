"""Build search answers from the same B456 records as the interactive references."""
from html import unescape
import re

from gear import GROUPS, weight, load
from hardcore_medications import PUSHES
from item_catalog import anchor
from med_cards import CARDS, compact_units, medication_pairs
from med_infusions import INFUSIONS, REFERENCES
from mixture_guide import RECIPES
from option_browser import default_text, option_groups


def _plain(value):
    return unescape(re.sub('<[^>]+>', '', value)).strip()


def _item_answers(item, record):
    variants = item['variants']
    # A packed unit and its deployed counterpart may have different sources.
    places = list(dict.fromkeys(v['where'][0] for v in variants))
    answer = {'purpose': [item['use']], 'location': places[:2]}
    masses = {weight(v['key']) for v in variants}
    if '' not in masses:
        if len(masses) == 1:
            answer['weight'] = [masses.pop()]
        else:
            # Blood groups share the mass for a given bag size. Never imply
            # that the first variant's weight applies to every other size.
            by_size = {}
            for variant in variants:
                label = re.search(r'\(([^)]+)\)', variant['name'])
                size = label[1] if label else variant['name']
                by_size[re.sub(r'\s*ml\b', 'mL', size, flags=re.I)] = weight(variant['key'])
            answer['weight'] = [' · '.join(f'{size} {mass}' for size, mass in by_size.items())]
            labels = list(by_size)
            if item['title'] in ('Normal Saline', 'PlasmaLyte-A', 'Plasma'):
                labels.append('bag')
            record['aliases'] = ' '.join([record.get('aliases', ''), *labels]).strip()
    if other := item.get('alternative'):
        answer['comparison'] = [other['title'] + ' · ' + other['difference']]
    return answer


def _medication_answers(card, html):
    # The generated dose cards already account for shared routes, different
    # plateau durations and local or volume based effects with no plateau.
    plateaus = dict(re.findall(r'class="med-route"[^>]*>([^<]+)</span>.*?'
                               r'class="plateau-time"[^>]*>([^<]+)</span>', html, re.S))
    routes = {}
    dose = []
    for indication in card['indications']:
        amounts = []
        for row in indication['routes']:
            route = row['route']
            routes[route] = row['peak']
            amounts.append(route + ' ' + row['dose'])
        dose.append(' · '.join([indication['use'], *amounts]))
    peak = ' · '.join(f'{route} {value}' for route, value in routes.items())
    duration = ' · '.join(f'{route} {plateaus[route]}' for route in routes)
    answer = {
        'purpose': [card['effect']], 'dose': dose, 'warning': [card['caution']],
        'peak': ['Peak · ' + peak],
        'duration': ['No plateau' if set(plateaus.values()) == {'No plateau'} else 'Plateau · ' + duration],
    }
    if 'interactions' in card:
        answer['interaction'] = card['interactions'][:2]
    if 'push' in card:
        answer['push'] = [card['push']['label'] + ' · ' + card['push']['facts'][0]]
    return answer


def _infusion_answers(iv, card):
    # Keep a recipe amount separate from a reference dose or a rate.
    facts = {**card, **card.get('infusion', {})}
    if iv.estimate:
        reference = ['Estimated maintenance · ' + iv.estimate + ' · 83kg · ACME defaults',
                     'After induction with this drug alone.']
    else:
        label, *values = REFERENCES[iv.risk]
        reference = [label + ' · ' + ' to '.join(values)]
    if iv.draw:
        recipe = f'Example · {iv.amount} ({iv.draw:g}mL) + {iv.volume - iv.draw:g}mL saline = {iv.volume}mL'
    else:
        container = 'Bottle' if iv.slug == 'propofol' else 'Fixed mix'
        recipe = f'{container} · {iv.amount}/{iv.volume}mL'
    return {'purpose': [facts['effect']], 'infusion': reference, 'how': [recipe], 'warning': [facts['caution']]}


def _option_answers():
    result = {}
    for group in option_groups():
        for row in group['items']:
            path = group['title'] + ' > ' + row['section']
            explanation = row['info'].splitlines()[:2]
            if len(' '.join(explanation)) > 165:
                explanation = explanation[:1]
            default = 'Default ' + compact_units(default_text(row))
            answer = {'purpose': explanation, 'location': [path], 'setting': [default, explanation[0]]}
            result[row['anchor']] = answer
            if 'detail' in row:
                result[row['detail']] = answer
    return result


def _syringe_answers():
    answers = {}
    for key, _, seconds, why, off in PUSHES:
        timing = 'Infusion only' if key == 'magnesium' else f'Suggested time · {seconds}s'
        answers['slow-push-' + key] = {'purpose': [timing, compact_units(why[0])],
                                      'warning': list(map(compact_units, why[:2])),
                                      'off': [compact_units(off)]}
    for recipe in RECIPES:
        for i, step in enumerate(recipe['steps'], 1):
            html = step['body']
            points = re.findall('<li>(.*?)</li>', html, re.S) or [html]
            answers[f"{recipe['id']}-step-{i}"] = {'purpose': [compact_units(_plain(p)) for p in points[:2]]}
    return answers


# Landing pages, comparison tables and steps that don't expose structured
# facts. Use the same menu paths and phrases as the equivalent guide.
FIND = 'Esc > Options > Addon Options'
MED_TAB = 'Medical menu > Medication'
PUSH = 'A blank timer means 3 seconds with [HARDCORE] Medications on or off.'
PREP = 'Only normal saline accepts injectable drugs.'
INDEX_NOTES = {
    'medications': {
        '': 'Peak is the time to full effect. Plateau is how long full effect lasts before it fades.',
        'find-a-medication': 'Find medication > Compare with…',
        'medication-cards': 'Find medication > Compare with…',
        'delivery-and-addon-options': 'If a dose is delayed, check Body Map for closed or leaking lines. Select Flush 10 mL for pending doses.',
        'other-osmotherapy-presentations': 'Hypertonic Saline 23.4% (30mL) > Push 23.4% Hypertonic Saline',
        'interaction-quick-reference': 'Opioid + propofol or midazolam · Greater respiratory depression, reduced CO2 response, hypotension and deeper hypnosis.',
    },
    'infusions': {
        '': MED_TAB + ' > Narc Box: Draw + Administer',
        'topic-medication-delivery': MED_TAB + ' > Give Drawn Syringe',
        'slow-and-incremental-medication-pushes': PUSH,
        'body-map': MED_TAB + ' > Give Drawn Syringe',
        'preparing-and-flushing-medication': 'Open the Narc Box body map, select that site and choose Flush 10 mL.',
        'medication-mixtures-and-preparation': MED_TAB + ' > Narc Box: Draw + Administer',
        'infusion-rates': 'Delivered dose per minute · Bag concentration × mL/min actually admitted to circulation',
        'topic-infusion-reference': PREP,
        'infusion-dose-ranges': 'These examples use ACME settings and assume full flow.',
        'full-infusion-list': PREP,
        'medications-without-infusion-support': 'Saline accepts neither esmolol nor propofol. Use the premixed esmolol bag or the separate propofol bottle.',
        'push-duration-and-dose': 'Enter 1 to 300 seconds in Seconds to Push over: or leave it blank for 3 seconds.',
        'push-default-times': 'The gray suggestion uses the longest time among the ingredients.',
        'push-stop-and-menus': 'Select Stop Push to stop delivery. The same syringe keeps the remaining mixture in its original proportions.',
        'push-leash-and-flush': 'Stay within the AED distance limit on foot or in the same vehicle.',
    },
    'settings': {
        '': FIND,
        'where-to-find-an-option': FIND,
        'hardcore-settings': 'ACME: Systems > Hardcore has 21 settings, all off by default.',
        'native-hardcore-settings': 'ACME: Systems > Hardcore',
        'circulation-and-medication': 'ACME: Circulation > Cardiac arrest & CPR · Medications · Shock & pressors',
        'blood-loss-arrest': 'Both sliders use total circulating volume, including replacement fluids.',
        'access-and-optional-systems': 'ACME: IV & Blood > IV & IO access · ACME: Systems > Systems',
        'personal-display-and-testing': 'ACME: Interface > Accessibility · ACME: Systems > Diagnostics',
        'older-presets': 'All missions use the same transfusion rules without a separate Hardcore switch.',
        'build-changes': 'Compressions now cost 25% stamina per minute by default. At 65% effectiveness, ACME prompts you to switch medics.',
    },
    'items': {'': 'Pictures, uses and locations of equipment and supplies.'},
}


def add_catalog_answers(index, bodies):
    """Attach facts by stable destination without changing existing search routes."""
    pages = {slug: {} for slug in INDEX_NOTES}
    for record in index:
        slug = record['f'].removesuffix('.html')
        if slug in pages:
            pages[slug][record['a']] = record
    for slug, notes in INDEX_NOTES.items():
        for target, fact in notes.items():
            pages[slug][target]['answers'] = {'purpose': [fact]}

    settings = pages['settings']
    for target, facts in _option_answers().items():
        settings[target]['answers'] = facts
    for target, record in settings.items():
        if target.startswith('hardcore-group-'):
            record['answers'] = {'location': ['ACME: Systems > Hardcore']}
        elif path := re.match(r'ACME: (.*?) Option Default Effect ', record['t']):
            record['answers'] = {'location': ['ACME: ' + path[1]]}

    for group in GROUPS.values():
        for item in group:
            record = pages['items'][anchor(item['title'])]
            record['answers'] = _item_answers(item, record)

    infusions = pages['infusions']
    for target, facts in _syringe_answers().items():
        infusions[target]['answers'] = facts
    infusions['body-map']['answers'].update({
        'limit': ['Blood remaining in a bag or FBTK blocks that catheter even when clamped.'],
        'effect': ['With advanced medication enabled, all trapped doses enter circulation together when the last tourniquet comes off that limb.'],
    })
    infusions['preparing-and-flushing-medication']['answers'].update({
        'effect': ['One flush releases all doses waiting in that catheter.'],
        'limit': ['A flushed dose takes 16s of continuous CPR to circulate during arrest.',
                  'Pausing compressions pauses delivery.'],
    })

    risks = {entry['id']: entry for entry in load('infusion-ranges.json')['rows']}
    medications = pages['medications']
    cards = re.split(r'<div class="drug" id="(d-[^"]+)">', bodies['medications'])
    if set(cards[1::2]) != set(CARDS):
        raise ValueError('Every medication needs a matching card for search')
    for key, html in zip(cards[1::2], cards[2::2]):
        card = CARDS[key]
        medications[key]['answers'] = _medication_answers(card, html)
        slug = key.removeprefix('d-')
        target = 'infusion-' + slug
        row = infusions[target]
        if iv := INFUSIONS.get(slug):
            facts = _infusion_answers(iv, card)
            medications[target]['answers'] = facts
            row['answers'] = {**facts, 'purpose': facts['how']}
            if panel := infusions.get('infusion-risk-' + iv.risk):
                danger = risks[iv.risk]['danger']
                limit = [danger] if isinstance(danger, str) else danger[:2 if iv.risk == 'mannitol' else 1]
                panel['answers'] = {'purpose': facts['infusion'], 'warning': facts['warning'],
                                    'limit': [compact_units(_plain(p)) for p in limit]}
        else:
            # The table names the supported alternative for each excluded drug.
            reason = row['t'].partition('Route or action ')[2]
            if not reason:
                raise ValueError('Missing alternate route for ' + target)
            row['answers'] = {'purpose': ['Products without prepared infusion support', reason]}

    # Store a pair once under the first sorted card. Use the exact same
    # interactions and separate mixing warnings as the comparison view.
    for key, messages in medication_pairs().items():
        first, second = key.split('+')
        medications[first].setdefault('pairs', {})[second] = messages
