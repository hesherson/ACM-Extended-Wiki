"""Compact, static reference sheets. Browser printing needs no service or plugin."""
from pathlib import Path
from html import escape
import json
from med_cards import compact_units
from guide_facts import fact_list
import re

ROOT = Path(__file__).parent
TERMS = json.loads((ROOT / 'abbreviations.json').read_text(encoding='utf-8'))
# Keep the original labels in translated cells. Plural IVs and device labels
# with ordinary digits share their canonical entries. Skip mod names.
SHEET_ALIASES = {'IVs': 'IV', 'FiO2': 'FiO₂', 'SpO2': 'SpO₂', 'EtCO2': 'EtCO₂'}
SHEET_CODES = (TERMS.keys() | SHEET_ALIASES.keys()) - {'ACM', 'ACME', 'ACE', 'CBA'}
TERM_PATTERN = re.compile(r'\b(?:' + '|'.join(map(re.escape, sorted(SHEET_CODES))) + r')\b')


def text(value):
    return '<br>'.join(escape(line) for line in value.split('\n'))


def table(headings, rows, widths=None, css=''):
    cols = ''.join(f'<col style="width:{w}%">' for w in widths) if widths else ''
    return (f'<div class="scroll"><table class="t print-table {css}">'
            + (f'<colgroup>{cols}</colgroup>' if cols else '')
            + '<thead><tr>' + ''.join(f'<th scope="col">{h}</th>' for h in headings)
            + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join(f'<td>{v}</td>' for v in row) + '</tr>' for row in rows)
            + '</tbody></table></div>')


def sheet_terms(content):
    """Collect the terms a reader encounters on this sheet, even when printed alone."""
    # The monitor figures print as traces only. Their hidden captions, SVG
    # labels and inspection controls must not add entries to the key.
    visible = re.sub(r'<figure\b.*?</figure>|</?[a-zA-Z][^>]*>', ' ', content, flags=re.S)
    first_use = {}
    for match in TERM_PATTERN.finditer(visible):
        code = SHEET_ALIASES.get(match[0], match[0])
        # Medication names such as Tranexamic acid (TXA) already introduce the term.
        if code not in first_use:
            first_use[code] = not visible[:match.start()].lower().endswith(TERMS[code].lower() + ' (')
    codes = sorted((k for k, needed in first_use.items() if needed), key=str.casefold)
    if not codes:
        return ''
    key = ' · '.join(f'{TERMS[k][0].upper()}{TERMS[k][1:]} ({k})' for k in codes)
    return (f'<span class="print-terms" data-terms="{escape(" ".join(codes))}" '
            f'data-no-glossary translate="no">{escape(key)}</span>')


def sheet(title, code, body, footer):
    terms = sheet_terms(body + ' ' + footer)
    return (f'<article class="print-sheet" data-sheet="{code}">'
            f'<header class="print-sheet-header"><div><p>ACM EXTENDED</p><h3>{title}</h3></div>'
            f'<span class="sheet-code">{code}</span></header>{terms}{body}'
            f'<footer class="print-sheet-footer">{footer}<span>ACM Extended Wiki · v1.5.0.1 (B456)</span></footer></article>')


def pack(key, title, description, contents):
    return (f'<section class="print-pack" id="{key}-chart" data-print-pack="{key}">'
            f'<div class="print-pack-heading"><div><h2 id="{key}-print-heading">{title}</h2><p>{description}</p></div>'
            f'<button type="button" class="print-button" data-print-chart="{key}" hidden>Print {title.lower()}</button></div>'
            + contents + '</section>')


def render_print_reference():
    out = ['<div class="eyebrow">ACM EXTENDED / QUICK REFERENCE</div><h1>Charts</h1>',
           '<p class="lede">Open a chart on a second screen or print the sheets you need.</p>',
           '<div class="print-toolbar"><button class="print-button" type="button" data-print-chart="all" hidden>Print all charts</button>'
           '<ol class="fact-list"><li>Choose a chart below.</li> <li>Print in <b>landscape</b> on A4 or US Letter, or choose <b>Save as PDF</b>.</li></ol>'
           '<p>Site navigation and interactive controls are removed automatically. Background printing is optional.</p>'
           '<noscript>Use your browser’s Print command. All seven sheets remain available without JavaScript.</noscript></div>',
           '<nav class="print-jump" aria-label="Printable charts"><a href="#medications-chart">Medications · 3 sheets</a>'
           '<a href="medications.html#interaction-quick-reference">Drug Interaction Chart</a>'
           '<a href="#ventilator-chart">Ventilator · 1 sheet</a><a href="#access-chart">IV / IO · 1 sheet</a>'
           '<a href="#rhythms-chart">Rhythms · 1 sheet</a><a href="#tbi-chart">TBI · 1 sheet</a></nav>']
    medication_sheets = []
    data = json.loads((ROOT / 'print-medications.json').read_text(encoding='utf-8'))
    for index, group in enumerate(data['groups'], 1):
        rows = []
        for row in group['rows']:
            name = f'<a href="medications.html#d-{row["id"]}">{escape(row["name"])}</a>'
            rows.append([name] + [text(row[k]) for k in ('use','route','stock','dose','watch')])
        legend = ('<div class="print-legend">'
                  '<ul class="fact-list"><li><b>Game reference only. Check the selected dose and route.</b></li> '
                  '<li>Weight examples use 83 kg.</li> '
                  '<li>Check <a href="infusions.html#slow-medication-pushes">Hardcore push timing</a>, breathing and pressure before repeating.</li></ul></div>')
        content = legend + table(['Medication','Use','Route','Stock / concentration','Game reference / action','Key cautions'], rows, [12,15,7,14,26,26], 'medication-print-table')
        if group['id'] == 'adjuncts':
            content += ('<div class="print-note"><b>Dedicated osmotherapy pushes</b> '
                        '<ul class="fact-list"><li>23.4% HTS, 30 mL: about 0.96 mmHg ICP reduction and +0.36 mEq/L sodium.</li> '
                        '<li>Mannitol 20%, 50 g push item: about 0.8 mmHg ICP reduction, no sodium rise.</li> '
                        '<li>Both complete in 6 s and share the sodium ceiling gate; 160 mEq/L by default, 155 with Hardcore TBI.</li></ul></div>')
        footer = ('Read the <a href="medications.html">full medication cards</a> and '
                  '<a href="infusions.html#infusion-dose-ranges">infusion rate / accumulation limits</a>.')
        medication_sheets.append(sheet(group['title'], f'M{index} / 3', compact_units(content), footer))
    out.append(pack('medications','Medication chart','Select any of the 32 medication names to open its full card.', ''.join(medication_sheets)))

    vent_rows = [
        ['Healthy lung needing support','SIMV VC PS','5','21 to 40%','VTi 6 to 8 mL/kg\nI:E 1:2','Supports reduced drive. Follow delivered VTe, MV and patient effort.'],
        ['Pulmonary edema','SIMV VC PS; supported spontaneous path may use CPAP','10 to 15','40 to 60%','VTi 6 to 8 mL/kg\nI:E 1:2 to 1:1.5','PEEP recruits lung units. Watch perfusion, PIP and VTe; treat the fluid problem.'],
        ['Blast lung / ARDS','SIMV PC starting option','5 to 8','60 to 95%','VTe 5 to 6 mL/kg reference\nI:E 1:1.5','Adjust PInsp to delivered volume. Healing depends on support, FiO2 and pressure, not the mode name alone.'],
        ['Pneumothorax','Chest assessment / drainage first; then support as indicated','5 reference after effective drainage','As needed','VTi 6 mL/kg reference\nI:E 1:2','PEEP cannot remove pleural air. Positive pressure can increase leakage; follow chest findings and perfusion.'],
        ['Hemothorax','Assess drainage AND circulating volume','5 reference','As needed','VTi 6 mL/kg reference\nI:E 1:2','Pleural blood and lost blood volume are separate problems. PEEP does not drain the chest.'],
        ['Active CPR','IMV VC (CPR)','0','Per available support','10 breaths/min\nVTi 6 mL/kg, bounded 300 to 500 mL','Triggering off; unsynchronized breaths. These are configurable defaults. Reassess after ROSC.'],
    ]
    vent = '<p class="print-legend">Use the <a href="ventilator.html">ventilator controls</a> to set support, then compare delivered breaths with the target.</p>'
    vent += table(['Pattern','Mode / priority','PEEP\ncmH2O','FiO2','Volume / timing','Why / reassess'], [[text(c) for c in row] for row in vent_rows], [15,19,10,9,20,27])
    vent += '<div class="print-callouts">'
    for title, facts in [
        ('Read delivered ventilation', [
            'VTi = target inspiratory tidal volume; VTe = delivered exhaled volume.',
            'Example: 0.5 L × 12 breaths/min = 6 L/min before delivery limitations.',
        ]),
        ('Sedation before paralysis', [
            'Check sedation before and during rocuronium.',
            'Paralysis hides movement without providing pain relief.',
            'Excess midazolam or propofol can stop spontaneous breaths.',
        ]),
        ('SpO2 is only part of the picture', [
            'Oxygen delivery can fall during blood loss while saturation stays high.',
            'Poor perfusion also weakens the signal.',
            'Compare pulse, pressure, chest findings, EtCO2 and volume.',
        ]),
    ]:
        vent += f'<div><h4>{title}</h4>{fact_list(facts)}</div>'
    vent += '</div>'
    out.append(pack('ventilator','Ventilator chart','Six common situations with starting references and what to reassess.', sheet('Ventilator settings & reassessment','V1 / 1',vent,'Game defaults can be changed by mission settings. VTi targets do not guarantee delivered VTe.')))

    access = ('<div class="print-legend"><ul class="fact-list"><li><b>Before opening the clamp</b> check the selected site.</li> '
              '<li>A constricting band blocks IV flow only.</li> '
              '<li>A tourniquet blocks IV and tibial IO flow on that limb.</li> '
              '<li>Humeral IO is unaffected.</li></ul></div>')
    access += table(['Access','Base capacity / margin','Site or use','What changes in game'], [
        ['14G IV','375 mL/min · 0.65× target','Upper arm, basilic vein.','Smallest target. Other limb sites add a penalty for the large bore.'],
        ['16G IV','250 mL/min · 0.85× target','Elbow, forearm, thigh or foot.','The vein behind the knee has a smaller margin with 16G.'],
        ['18G IV','137.5 mL/min · 1.15× target','Larger target, including behind the knee.','55% of 16G capacity before line and pressure limits.'],
        ['20G IV','87.5 mL/min · 1.35× target','Largest target for a difficult puncture.','Lowest IV capacity. Cannot serve as the primary catheter for a field IV.'],
        ['IO','FAST1 162.5 mL/min · EZ IO 137.5 mL/min','FAST1 on the sternum. EZ IO on an upper arm or lower leg.','A snag can disconnect tubing while leaving IO access in place.'],
    ], [13,23,30,34])
    access += '<div class="print-callouts">'
    for title, facts in [
        ('Choose the site', [
            'Palpate a usable vein.',
            'Low pressure narrows peripheral targets.',
            'After a missed or removed IV, move above the damaged site, use another limb, or choose IO.',
            'Check the actual insertion point.',
        ]),
        ('Vesicants change the plan', [
            'Pressors, calcium and other irritants can damage tissue if they leak.',
            'IO is useful for urgent pushes.',
            'Upper IVs and EJ are not immune.',
            'Reassess pain, bruising and delivery at the exact site.',
        ]),
        ('Check what reaches the patient', [
            'Open the clamp.',
            'Inspect the site for leakage.',
            'On Body Map, select <span class="game-action" data-no-glossary>Flush 10 mL</span> for waiting doses.',
            'The LifeWarmer lights green only while warming a running line.',
        ]),
    ]:
        access += f'<div><h4>{title}</h4>{fact_list(facts)}</div>'
    access += ('</div><div class="print-note"><ul class="fact-list"><li><b>Drip calculation:</b> mL/min = gtt/min ÷ gtt/mL.</li> '
               '<li>Drug/min = concentration × actual admitted mL/min.</li> '
               '<li><b>Example:</b> 30 gtt/min ÷ 60 gtt/mL = 0.5 mL/min. At 10 mcg/mL, this is 5 mcg/min before delivery losses.</li></ul></div>')
    out.append(pack('access','IV / IO chart','Gauge choice, site selection, vesicants and a compact delivery check.',sheet('Vascular access & delivery','A1 / 1',access,'Base capacity is not guaranteed flow. See <a href="access.html">IV access &amp; infusions</a> for controls, site limits and calculations.')))

    rhythm_notes = {
        'sinus': ('Sinus rhythm','Confirm a pulse; assess perfusion and cause.'),
        'sinus-bradycardia': ('Sinus bradycardia','Slow sinus rate. Assess perfusion and reversible causes.'),
        'sinus-tachycardia': ('Sinus tachycardia','Treat the cause; do not equate all fast rates with SVT.'),
        'atrial-fibrillation': ('Atrial fibrillation','Irregular rhythm. Assess rate, stability and perfusion.'),
        'afib-rvr': ('AFib with RVR','Assess stability; rate control or appropriate synchronized treatment.'),
        'atrial-tachycardia': ('Atrial tachycardia','Organized tachyarrhythmia. Confirm pulse; assess SYNC treatment.'),
        'svt': ('SVT','With a pulse, rapid IV / IO adenosine. Check for a waiting flush.'),
        'vt-with-pulse': ('VT with a pulse','Pulse separates this from arrest. Assess SYNC treatment.'),
        'pulseless-vt': ('Pulseless VT','Shockable arrest: CPR, ventilation, defibrillation; SYNC off.'),
        'vf': ('Ventricular fibrillation','Shockable arrest: CPR, ventilation, defibrillation; SYNC off.'),
        'torsades': ('Torsades','Pulseless from onset. CPR, SYNC off and magnesium.'),
        'pea': ('PEA','Electrical activity without a pulse. CPR; no defibrillation.'),
        'asystole': ('Asystole','Nonshockable arrest. CPR, ventilation and correct causes.'),
    }
    article = (ROOT / 'content/circulation.html').read_text(encoding="utf-8")
    figures = dict(re.findall(r'<figure class="rhythm-monitor"[^>]*data-rhythm="([^"]+)"[^>]*>(.*?)</figure>',article,re.S))
    rhythms = ('<div class="print-legend"><ul class="fact-list"><li><b>Check the pulse:</b> a monitor trace cannot prove perfusion.</li> '
               '<li>Each game example covers six seconds. The traces are uncalibrated.</li> '
               '<li>Synchronized cardioversion (SYNC).</li></ul></div><div class="print-rhythm-grid">')
    for key, (name, note) in rhythm_notes.items():
        figure = figures[key]
        figure = re.sub(r'\b(id|for|aria-labelledby|aria-describedby)="([^"]+)"', lambda m: f'{m[1]}="'+ ' '.join('print-'+v for v in m[2].split())+'"',figure)
        rhythms += f'<div class="print-rhythm"><h4>{name}</h4><figure class="rhythm-monitor" data-no-glossary data-rhythm="{key}">{figure}</figure><p>{note}</p></div>'
    rhythms += '<div class="print-rhythm print-rhythm-key"><h4>Before choosing a treatment</h4><p>On Tempus LS hold the shock key for SYNC. CPR cancels pending SYNC or analysis. Check the log for energy.</p></div></div>'
    out.append(pack('rhythms','Cardiac rhythm chart','All 13 monitor examples alongside the treatment category.',sheet('Rhythm recognition & pulse check','R1 / 1',rhythms,'See <a href="circulation.html">Cardiac rhythms</a> for reversible causes. ROSC requires total volume above 4.2 L and at least 2.75 L of blood.')))

    tbi = ('<div class="print-legend"><ul class="fact-list"><li>Structural severity records injury history. Acute severity changes with the casualty.</li> '
           '<li>Below the default progression threshold of 0.50, concussion recovers without progressing to herniation.</li> '
           '<li>At or above 0.50, watch ICP and perfusion.</li> '
           '<li>Resting ICP returns toward 10 mmHg.</li></ul></div>')
    tbi += table(['Structural grade (S)','Direct hypotension floor','Recovery MAP minimum','Recovery CPP minimum'], [
        ['Mild · S ≤ 0.35','60 mmHg','65 mmHg','No added minimum'],
        ['Moderate · 0.35 < S ≤ 0.60','60 to 65 mmHg','65 mmHg','No added minimum'],
        ['Severe · 0.60 < S ≤ 0.80','65 to 75 mmHg','65 to 75 mmHg','55 mmHg'],
        ['Critical · 0.80 < S ≤ 1.00','75 to 85 mmHg','75 to 85 mmHg','60 mmHg'],
    ], [29,23,25,23])
    tbi += ('<div class="print-note"><ul class="fact-list"><li><b>Read the ranges:</b> thresholds rise continuously with structural severity inside each band.</li> '
            '<li>Recovery MAP minimum = the greater of <b>65</b> and the hypotension floor.</li> '
            '<li>Below the recovery gate, low CPP can still add injury.</li> '
            '<li><b>Brain CPP = effective brain MAP − ICP.</b></li> '
            '<li>Head elevation subtracts 6 mmHg from MAP in this check; the debug CPP display uses unadjusted MAP.</li> '
            '<li>These are game defaults, not universal MAP 85 / CPP 70 requirements.</li></ul></div>')
    tbi += '<div class="print-callouts">'
    for title, facts in [
        ('Recovery needs every gate', [
            'Meet the grade’s MAP and CPP gates, ICP ≤ 25 mmHg, SpO2 ≥ 90%, ventilation ratio ≥ 0.9, and no active deficit in oxygen delivery.',
            'New insults can still add burden; Perfusion OK alone does not prove recovery.',
        ]),
        ('Normal SpO2 is not enough', [
            'The deficit in oxygen delivery starts below 70% and clears at 78% or higher.',
            'Hemorrhage can prevent brain recovery despite normal saturation.',
            'Restore delivery and assess volume, pressure and ventilation together.',
        ]),
        ('Pressure and time', [
            'Cushing signs can appear at ICP 25 mmHg.',
            'Sustained ICP of 30 mmHg arms herniation after 600 s, then 240 s per stage.',
            'Hardcore TBI shortens those to 450 s and 180 s and reduces compensation from 10 min to 8 min.',
        ]),
    ]:
        tbi += f'<div><h4>{title}</h4>{fact_list(facts)}</div>'
    tbi += '</div>'
    tbi += table(['Autonomic state','Systemic effect','Junctional bleeding'], [
        ['Stable injury','TBI tone near neutral.','No fixed TBI bleeding multiplier. Treat the wound and assess delivery.'],
        ['Rising ICP / compensation','Positive tone supports vasoconstriction, resistance and MAP.','Higher peripheral resistance reduces junctional flow, other factors equal.'],
        ['Reserve failing','Tone becomes labile; constriction and dilation can alternate.','Compensatory vessel spasm weakens as autonomic integrity falls. Full Cushing vitals are not required.'],
        ['Advanced / terminal failure','Negative tone and dominant vasodilation can lower resistance and MAP.','Lower resistance permits more junctional flow; reassess bleeding and perfusion together.'],
    ], [22,35,43])
    tbi += ('<div class="print-note"><ul class="fact-list"><li><b>Pressor response</b> includes blood, plasma and saline.</li> '
            '<li>Pressure support scales linearly from zero at 3.6 L to full at 5.1 L.</li> '
            '<li>At 4.35 L the game allows half the effect.</li> '
            '<li>Low calcium, cold and acidosis can reduce it further.</li></ul></div>')
    out.append(pack('tbi','TBI chart','Structural injury, recovery gates and the link between autonomic failure and hemorrhage.',
                    sheet('Head injury','T1 / 1',tbi,
                          'ACM Extended v1.5 · <a href="tbi.html">Head injury</a> · <a href="circulation.html#pressor-volume">Pressors</a> · <a href="debug.html">Debug fields</a>.')))
    return '\n'.join(out)
