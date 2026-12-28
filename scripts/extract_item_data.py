"""Read item names and Arsenal masses from installed PBOs without launching Arma.

Run with Python 3.10+ and HEMTT on PATH. Pass the compiled ACM:E addons
directory and your Steam library's steamapps directory. Add --check to verify
the checked in JSON. B456 was built from 624a48b7 with ACE 3.21.4.117.

The inventory values stay in Arma config units. ACE Arsenal uses 0.1lb per
unit and divides pounds by 2.2046 for kg (fnc_statTextStatement_mass.sqf).
Placed equipment has no inventory mass and stays out of item-weights.json.
"""

import argparse
import json
from pathlib import Path
import re
import struct
import subprocess
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

SRC = Path(__file__).resolve().parents[1] / 'src'
# Order matters for ACME_SKED_Item. Use its CfgWeapons definition before the
# ground object in CfgVehicles. CfgVehicles.ace_cargo_size is a slot count.
CLASSES = ('CfgWeapons', 'CfgMagazines', 'CfgGlasses', 'CfgVehicles')


def read_english(data):
    """Read the keys and English values from a compiled BLMX string table."""
    def read_list(pos):
        size, = struct.unpack_from('<I', data, pos)
        pos += 4
        result = []
        for _ in range(size):
            end = data.index(b'\0', pos)
            result.append(data[pos:end].decode('utf8'))
            pos = end + 1
        return result, pos

    if data[:4] != b'BLMX':
        raise ValueError('Unexpected stringtable.bin header')
    languages, offset = read_list(4)
    count, = struct.unpack_from('<I', data, offset)
    locations = struct.unpack_from(f'<{count}I', data, offset + 4)
    keys, _ = read_list(offset + 4 + 4 * count)
    texts, _ = read_list(locations[languages.index('English')])
    return {key.lower(): value for key, value in zip(keys, texts, strict=True)}


def english_name(raw, strings):
    if raw.startswith('$'):
        return strings[raw[1:].lower()]
    if not raw.startswith('call compile'):
        return raw
    # B456 builds labels for bags and syringes from localised format strings.
    # Accept only these literals. Do not run code supplied by an addon.
    match = re.fullmatch(r'call compile "format \[(.*)\]"', raw)
    if not match:
        raise ValueError(raw)
    parts = []
    for part in re.split(r',\s*', match[1]):
        if arg := re.fullmatch(r"(localize )?'([^']+)'", part):
            parts.append(strings[arg[2].lower()] if arg[1] else arg[2])
        elif part.isdecimal():
            parts.append(part)
        else:
            raise ValueError(raw)
    return re.sub(r'%(\d+)', lambda m: parts[int(m[1])], parts[0])


def hemtt(*args):
    cmd = ['hemtt', 'utils', '-t', '2', *args]
    result = subprocess.run(cmd, capture_output=True)
    if result.returncode:
        raise RuntimeError(f'{cmd}: {(result.stdout + result.stderr).decode(errors="replace")}')


def read_addons(acme, steamapps, scratch):
    arma = steamapps / 'common/Arma 3'
    ace = steamapps / 'workshop/content/107410/463939057/addons'
    strings = {}
    classes = {name: {} for name in CLASSES}

    def unpack(pbo, file):
        # Use files so HEMTT version notices never enter a binary stream.
        dst = scratch / file.rsplit('\\', 1)[-1]
        dst.unlink(missing_ok=True)
        hemtt('pbo', 'extract', pbo, file, dst)
        return dst

    def add_config(pbo, file='config.bin'):
        config = unpack(pbo, file)
        output = config.with_suffix('.json')
        output.unlink(missing_ok=True)
        hemtt('config', 'derapify', '-f', 'json', config, output)
        data = json.loads(output.read_text(encoding='utf8'))
        patches = data.get('CfgPatches', {})
        if pbo.stem in ('ACM_acm_extended', 'ace_medical_treatment'):
            patch = next(iter(patches.values()))
            print(pbo.name, patch.get('versionStr', patch.get('version')), patch.get('acmeBuildBatch', ''))
        for category in CLASSES:
            for name, props in data.get(category, {}).items():
                if not isinstance(props, dict) or not props:
                    continue
                # Some subsequent patches only change models or textures.
                entry = classes[category].setdefault(name.lower(), {})
                for slot in ('ItemInfo', 'WeaponSlotsInfo'):
                    if isinstance(props.get(slot), dict):
                        entry.setdefault(slot, {}).update(props[slot])
                for attr in ('mass', 'displayName', '__parent'):
                    if attr in props:
                        entry[attr] = props[attr]

    for language in ('Addons/language_f', 'Enoch/Addons/language_f_enoch', 'Orange/Addons/language_f_orange'):
        table = ET.parse(unpack(arma / (language + '.pbo'), 'stringtable.xml'))
        for key in table.iter('Key'):
            strings[key.get('ID').lower()] = key.findtext('English') or key.findtext('Original')
    add_config(arma / 'Addons/weapons_f.pbo')
    add_config(arma / 'Addons/weapons_f.pbo', r'Items\config.bin')
    add_config(arma / 'Enoch/Addons/weapons_f_enoch.pbo', r'Items\config.bin')
    add_config(arma / 'Enoch/Addons/characters_f_enoch.pbo')
    add_config(arma / 'Enoch/Addons/characters_f_enoch.pbo', r'Facewear\config.bin')
    add_config(arma / 'Orange/Addons/props_f_orange.pbo', r'Humanitarian\Camps\config.bin')

    # Base game, then ACE, ACM components, Extended overrides and model patches.
    # In particular, ACE adjusts both medical kits and Extended replaces the
    # inherited fentanyl vial and acetaminophen display names.
    for folder, modules in (
        (ace, 'ace_medical_treatment ace_field_rations'),
        (acme, 'ACM_airway ACM_breathing ACM_burns ACM_cbrn ACM_circulation '
               'ACM_core ACM_damage ACM_disability ACM_infection ACM_ophthalmology'),
    ):
        for name in modules.split():
            pbo = folder / (name + '.pbo')
            add_config(pbo)
            strings.update(read_english(unpack(pbo, 'stringtable.bin').read_bytes()))
    for module in ('acme_gloves', 'acme_sked', 'acme_sked_ace', 'acme_tempus', 'acme_tempusls',
                   'acme_ventway', 'acm_extended', 'acme_equipment'):
        add_config(acme / f'ACM_{module}.pbo')
    return classes, strings


def inventory(classes, strings):
    catalog = json.loads((SRC / 'items.json').read_text(encoding='utf8'))
    keys = [v['key'] for group in catalog.values() for entry in group for v in entry['variants']]
    names, weights = {}, {}
    for key in keys:
        category = next((c for c in CLASSES if key.lower() in classes[c]), None)
        if not category:
            raise ValueError(f'Unknown class {key}')
        chain = {}
        name = key.lower()
        while name in classes[category]:
            if name in chain:
                raise ValueError(f'Circular inheritance at {key}')
            chain[name] = classes[category][name]
            name = chain[name].get('__parent', '').lower()
        raw = next((v['displayName'] for v in chain.values() if v.get('displayName')), '')
        names[key] = english_name(raw, strings)
        if not names[key]:
            raise ValueError(f'Missing English displayName for {key}')
        if category == 'CfgVehicles':
            continue
        # Follow the same field order as ACE Arsenal.
        for slot in (None, 'ItemInfo', 'WeaponSlotsInfo'):
            sources = [v.get(slot, {}) if slot else v for v in chain.values()]
            mass = next((v['mass'] for v in sources if 'mass' in v), None)
            if mass:
                weights[key] = mass
                break
        if key not in weights:
            raise ValueError(f'Missing inventory mass for {key}')
    return names, weights


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('acme_addons', type=Path, help='Compiled .hemttout/build/addons directory')
    parser.add_argument('steamapps', type=Path, help='Steam library containing Arma 3 and ACE')
    parser.add_argument('--check', action='store_true', help='Verify the files without writing')
    args = parser.parse_args()
    with TemporaryDirectory() as temp:
        names, weights = inventory(*read_addons(args.acme_addons, args.steamapps, Path(temp)))
    for path, data in ((SRC / 'item-names.json', names), (SRC / 'item-weights.json', weights)):
        if args.check:
            current = json.loads(path.read_text(encoding='utf8'))
            changed = [k for k in data.keys() | current.keys() if data.get(k) != current.get(k)]
            if changed:
                raise ValueError(f'{path.name} differs for {sorted(changed)}')
        else:
            path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    print(f'{len(names)} names, {len(weights)} inventory masses, {len(names) - len(weights)} placed objects')


if __name__ == '__main__':
    main()
