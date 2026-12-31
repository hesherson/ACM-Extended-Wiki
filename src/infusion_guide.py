"""Render the source-reviewed infusion guide as static, searchable article content."""
import json
from html import escape
from pathlib import Path
from guide_facts import fact_block, fact_list
from med_infusions import BY_RISK
from infusion_explorer import load_levels, level_label

SOURCES = {
    "volume": ("Circulating volume", "addons/acm_extended/functions/fn_tbiVolumeFraction.sqf"),
    "infection": ("Antibiotic course", "addons/infection/functions/fnc_getAntibioticLevel.sqf"),
    "drug": ("Drug thresholds", "addons/acm_extended/functions/fn_initDrugPhysiologyConfig.sqf"),
    "circ": ("Circulation effects", "addons/acm_extended/functions/fn_circHandle.sqf"),
    "tox": ("Active overdose burden", "addons/acm_extended/functions/fn_medicationToxicityTick.sqf"),
    "meds": ("Extended medication data", "addons/acm_extended/config.cpp"),
    "native": ("Native medication data", "addons/core/ACM_Medication.hpp"),
    "sedation": ("Sedation physiology", "addons/acm_extended/functions/fn_sedationPhysiology.sqf"),
    "components": ("Combined sedation", "addons/acm_extended/functions/fn_sedationComponents.sqf"),
    "interactions": ("Drug interactions", "addons/acm_extended/functions/fn_medicationInteractions.sqf"),
    "unstable": ("Conditional instability", "addons/circulation/functions/fnc_isOverdosed.sqf"),
    "overdose": ("Supported overdose handlers", "addons/circulation/functions/fnc_handleOverdose.sqf"),
    "lido": ("Lidocaine toxicity", "addons/acm_extended/functions/fn_lidoToxTick.sqf"),
    "options": ("Addon Options defaults", "addons/acm_extended/XEH_preInit.sqf"),
    "registry": ("Preparation amounts", "addons/acm_extended/functions/fn_initInfusionConfig.sqf"),
    "delivery": ("Admitted medication", "addons/acm_extended/functions/fn_infusionDeliver.sqf"),
    "rhythm": ("Rhythm gates", "addons/acm_extended/functions/fn_initRhythmThresholdRuntime.sqf"),
    "calcium": ("Calcium replacement credit", "addons/acm_extended/functions/fn_applyCalciumCredit.sqf"),
    "osmo": ("Osmotherapy", "addons/acm_extended/functions/fn_tbiApplyOsmotherapy.sqf"),
}

def render_infusion_guide():
    data = json.loads(Path(__file__).with_name("infusion-ranges.json").read_text(encoding="utf-8"))
    levels = {row["id"]: row for row in load_levels()["rows"]}
    cards = []
    for row in sorted(data["rows"], key=lambda item: item["name"].casefold()):
        level = levels[row["id"]]
        iv = BY_RISK[row["id"]]
        settings = [('Bag total', f'{iv.amount}/{iv.volume}mL'), ('Drop set', f'{iv.drop_set}gtt/mL'),
                    ('Clamp', f'{iv.clamp}gtt/min'), ('Dose rate', iv.rate)]
        example = ''.join(f'<div><span>{label}</span><b translate="no">{value}</b></div>'
                          for label, value in settings)
        rate_link = (f'<a class="iv-open" href="medications.html#infusion-{iv.slug}">'
                     '<span>Medications</span> &gt; <span>Infusion</span></a>')
        conditions = ('<p>After induction, with this drug alone at 83kg and default ACME settings.</p>'
                      if iv.estimate else '')
        target = escape(level_label(level))
        links = []
        for key in row["sources"]:
            label, path = SOURCES[key]
            links.append(f'<a href="https://github.com/hesherson/ACM-Extended/blob/{data["revision"]}/{path}">{label}</a>')
        mode_note = ''
        if row.get('modeNote'):
            note = row['modeNote']
            content = fact_list(escape(part) for part in note) if isinstance(note, list) else escape(note)
            mode_note = (f'<div class="infusion-mode-note">{content} '
                         f'<a href="{escape(row["modeHref"])}">Push timing &gt;</a></div>')
        # The explanatory fields contain intentional, locally authored inline markup.
        cards.append(f'''<details class="dd infusion-guide" id="infusion-risk-{escape(row['id'])}" data-infusion-name="{escape(row['name'])}">
<summary><span class="dd-mark"></span><span class="infusion-heading"><span class="dd-name">{escape(row['name'])}</span><span class="infusion-summary">{iv.guide_summary()}</span></span><span class="infusion-category">{escape(row['group'])}</span></summary>
<div class="dd-body">{conditions}<div class="iv-guide-example">
<div class="iv-tools"><strong>ACME · <span>Game example</span></strong>{rate_link}</div>
<div class="iv-grid">{example}</div></div>
<div class="infusion-bands">
<div class="infusion-band band-reference"><h3>Reference range</h3>{fact_block(row['reference'])}</div>
<div class="infusion-band band-caution"><h3>Increasing exposure</h3>{fact_block(row['caution'])}</div>
<div class="infusion-band band-danger"><h3>Danger and limits</h3>{fact_block(row['danger'])}</div>
</div><dl class="infusion-followup procedure-facts">
<dt>Reassess</dt><dd>{fact_block(row['watch'])}</dd>
<dt>Timing</dt><dd>{fact_block(row['peak'])}</dd>
</dl>
{mode_note}<span class="infusion-target"><b>Game level:</b> {target}</span><button type="button" class="infusion-level-action" data-explore-infusion="{escape(row['id'])}" hidden>Plot this infusion &gt;</button><p class="source-note">B456 · {' · '.join(links)}.</p></div></details>''')
    return '\n'.join(cards)
