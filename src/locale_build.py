"""Ship reviewed labels and separate article dictionaries for local use."""
from pathlib import Path
import hashlib
import json
import re


_slot = re.compile(r'\[(\d+)\]')
_break = re.compile(r'(?<=[.!?؟])\s+|(?<=[。！？])\s*')


def _relative(text):
    """Number the inline controls in a single fact starting at one."""
    first = _slot.search(text)
    if not first:
        return text
    offset = int(first[1]) - 1
    return _slot.sub(lambda m: f'[{int(m[1]) - offset}]', text)


def _reuse_facts(entries, aliases):
    """Carry over translations when an editor turns a paragraph into a list.

    Existing standalone translations take priority. Never move an inline
    action across a sentence boundary or guess at missing translations.
    """
    facts = {}

    def pair(en, translated):
        if not en or not translated or _slot.findall(en) != _slot.findall(translated):
            return
        if en.startswith('[1] ') and translated.startswith('[1] '):
            pair(en[4:].strip(), translated[4:].strip())
        if len(en) >= 6:
            facts.setdefault(_relative(en), _relative(translated))

    for key, translation in entries.items():
        if key.startswith('[1] '):
            pair(key, translation)
        if '. ' not in key:
            continue
        original = list(filter(None, _break.split(key)))
        localized = list(filter(None, _break.split(translation)))
        if len(original) == len(localized):
            for en, shown in zip(original, localized):
                pair(en, shown)
    for key, value in facts.items():
        entries.setdefault(key, value)
    for key, old in aliases.items():
        if old in entries and _slot.findall(key) == _slot.findall(old):
            entries.setdefault(key, entries[old])


def write_languages(output, languages):
    here = Path(__file__).parent / 'locales'
    target = Path(output) / 'locales'
    target.mkdir(parents=True, exist_ok=True)
    codes = [code for code, _, _ in languages]

    def read(p):
        return json.loads(p.read_text(encoding='utf-8'))

    ui = {}
    for name in ('navigation', 'interface', 'medication-cards', 'cpr', 'procedure-facts'):
        for key, translations in read(here / (name + '.json')).items():
            if len(translations) != len(codes) or not all(isinstance(v, str) and v.strip() for v in translations):
                raise ValueError(f"{name}: missing language for {key}")
            if key in ui and ui[key] != translations:
                raise ValueError(f'{name}: conflicting labels for {key}')
            ui[key] = translations

    aliases = read(here / 'fact-aliases.json')
    versions = {}
    for i, code in enumerate(codes):
        entries = read(here / 'guides' / (code + '.json'))
        edits = here / (code + '-edits.json')
        if edits.exists():
            entries.update(read(edits))
        entries.update({key: labels[i] for key, labels in ui.items()})
        _reuse_facts(entries, aliases)
        for key, text in entries.items():
            if not text.strip() or re.findall(r'\[\d+\]', key) != re.findall(r'\[\d+\]', text):
                raise ValueError(f'{code}: invalid translation for {key!r}')
        data = json.dumps(entries, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
        bundle = f'window.WikiPacks.install("{code}",{data})\n'
        (target / (code + '.js')).write_text(bundle, encoding='utf-8', newline='\n')
        versions[code] = hashlib.sha256(bundle.encode()).hexdigest()[:12]
    return json.dumps(versions, separators=(',', ':'))
