"""Ship reviewed labels and separate article dictionaries for local use."""
from pathlib import Path
import hashlib
import json
import re


# Older prose uses synonyms even when the card already has a local name.
# Replace the ingredient stem only, retaining inflection and surrounding copy.
_LOCAL_STEMS = {
    'de': {'epinephrin': 'adrenalin', 'morphium': 'morphin'},
    'es': {'epinefrina': 'adrenalina', 'acetaminofén': 'paracetamol', 'acetaminofeno': 'paracetamol'},
    'fr': {'épinéphrine': 'adrénaline', 'acétaminophène': 'paracétamol'},
    'it': {'epinefrina': 'adrenalina', 'acetaminofene': 'paracetamolo'},
    'nl': {'epinefrine': 'adrenaline', 'acetaminofen': 'paracetamol'},
    'pl': {'epinefryn': 'adrenalin', 'acetaminofen': 'paracetamol'},
    'pt': {'epinefrina': 'adrenalina', 'acetaminofeno': 'paracetamol', 'acetaminofen': 'paracetamol'},
    'tr': {'epinefrin': 'adrenalin', 'asetaminofen': 'parasetamol'},
    'ru': {'эпинефрин': 'адреналин', 'ацетаминофен': 'парацетамол'},
    'uk': {'епінефрин': 'адреналін', 'ацетамінофен': 'парацетамол'},
    'ar': {'إبينفرين': 'أدرينالين', 'أسيتامينوفين': 'باراسيتامول'},
    'ja': {'ノレピネフリン': 'ノルアドレナリン', 'エピネフリン': 'アドレナリン'},
}


def localize_medicines(entries, medicines, code, i):
    # Limit replacements to labels whose source actually names a medicine.
    # Match whole English words before stems such as German Epinephrin.
    display = {key.lower(): names[i] for key, names in medicines.items()}
    source = re.compile(r'(?<![a-z])(?:' + '|'.join(map(re.escape, sorted(display, key=len, reverse=True))) + r')(?![a-z])', re.I)
    aliases = _LOCAL_STEMS.get(code, {})
    stems = re.compile('|'.join(map(re.escape, aliases)), re.I) if aliases else None

    def replace(match):
        word = match.group()
        value = (display if match.re is source else aliases)[word.lower()]
        if word[0].isupper() or code == 'de' and match.re is source:
            return value[0].upper() + value[1:]
        return value[0].lower() + value[1:]

    for key, text in entries.items():
        if not source.search(key):
            continue
        text = source.sub(replace, text)
        entries[key] = stems.sub(replace, text) if stems else text
    for name, labels in medicines.items():
        entries[name] = labels[i]
        entries[name.lower()] = labels[i] if code == 'de' else labels[i][:1].lower() + labels[i][1:]
    entries['Acetaminophen (paracetamol)'] = entries['Acetaminophen']


def write_languages(output, languages):
    here = Path(__file__).parent / 'locales'
    target = Path(output) / 'locales'
    target.mkdir(parents=True, exist_ok=True)
    codes = [code for code, _, _ in languages]

    def read(p):
        return json.loads(p.read_text(encoding='utf-8'))

    ui = {}
    labels = ('navigation', 'interface', 'medication-cards', 'cpr', 'pressure', 'procedure-facts',
              'device-player', 'code-view', 'step-lists', 'zone', 'photos', 'topics', 'reader', 'practice', 'procedures', 'troubleshooting', 'physics',
              'concise', 'field-air', 'field-circ', 'field-trauma', 'field-care')
    files = [here / (label + '.json') for label in labels]
    files.extend(sorted(here.glob('concise-*.json')))
    files.extend(sorted(here.glob('*-gear.json')))
    files.extend(sorted((here.parent / 'experimental').glob('*/labels.json')))
    for name in files:
        for key, translations in read(name).items():
            if len(translations) != len(codes) or not all(isinstance(v, str) and v.strip() for v in translations):
                raise ValueError(f"{name}: missing language for {key}")
            if key in ui and ui[key] != translations:
                raise ValueError(f'{name}: conflicting labels for {key}')
            ui[key] = translations

    # These are display names, never card IDs or item class names.
    medicines = read(here / 'medication-names.json')
    if any(len(values) != len(codes) or not all(values) for values in medicines.values()):
        raise ValueError('Missing local medication name')
    english = read(here.parent / 'abbreviations.json')
    vocabulary = read(here / 'abbreviations.json')
    versions = {}
    for i, code in enumerate(codes):
        entries = read(here / 'guides' / (code + '.json'))
        edits = here / (code + '-edits.json')
        if edits.exists():
            entries.update(read(edits))
        # Facts are translated individually. Sentence boundaries and the
        # placement of controls need not match those in older paragraphs.
        entries.update(read(here / 'facts' / (code + '.json')))
        entries.update({key: labels[i] for key, labels in ui.items()})
        localize_medicines(entries, medicines, code, i)
        for key, text in entries.items():
            if not text.strip() or re.findall(r'\[\d+\]', key) != re.findall(r'\[\d+\]', text):
                raise ValueError(f'{code}: invalid translation for {key!r}')
        data = json.dumps(entries, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
        words = vocabulary[code]
        if (words['terms'].keys() != english.keys() or not all(words['terms'].values())
                or not set(words['aliases'].values()) <= english.keys()):
            raise ValueError(f'{code}: incomplete first use terminology')
        names = json.dumps(words, ensure_ascii=False, separators=(',', ':'))
        bundle = f'window.WikiPacks.install("{code}",{data},{names})\n'
        (target / (code + '.js')).write_text(bundle, encoding='utf-8', newline='\n')
        versions[code] = hashlib.sha256(bundle.encode()).hexdigest()[:12]
    return json.dumps(versions, separators=(',', ':'))
