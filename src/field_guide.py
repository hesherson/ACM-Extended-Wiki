"""Build the reader's profile rules from the same setting descriptions as the guide."""
import json
import re


def profile_options(settings):
    options = {}
    for match in re.finditer(r'<details class="dd" id="([^"]+)" data-hardcore-setting="([^"]+)"[^>]*>(.*?)</details>', settings, re.S):
        anchor, setting, body = match.groups()
        label = re.search(r'class="dd-name">([^<]+)', body)[1]
        cards = re.findall(r'<article class="quick-card"><h4>(Off|On)</h4>(.*?)</article>', body, re.S)
        if [key for key, _ in cards] != ["Off", "On"]:
            raise ValueError(f"Missing profile states for {setting}")
        options[anchor] = dict(label=label, setting=setting, **dict(cards))
    if len(options) != settings.count('data-hardcore-setting=') or not options:
        raise ValueError('Missing Hardcore settings')
    return json.dumps(options, ensure_ascii=False, separators=(',', ':'))
