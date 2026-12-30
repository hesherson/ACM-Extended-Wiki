"""Source-pinned game preparation walkthroughs with a static HTML fallback."""
from html import escape
import json
from guide_facts import fact_block

REVISION = "8c0955b0bd28c5fb8ce591a54eacd0e312a22f8a"
BASE = f"https://github.com/hesherson/ACM-Extended/blob/{REVISION}/addons/acm_extended/functions/"


def step(title, body, fill, contents, *, ordered=False):
    return {"title": title, "body": fact_block(body, ordered=ordered), "fill": fill, "contents": contents}


RECIPES = [
    {
        "id": "ketofol", "title": "Ketofol", "kind": "syringe",
        "subtitle": "10 mL compound syringe · ketamine + propofol",
        "intro": [
            "The named game recipe combines equal liquid volumes of two different stock concentrations.",
            "Its mass ratio is <b>5:1 ketamine to propofol</b>.",
        ],
        "stocks": [("Ketamine", "5 mL at 50 mg/mL", "250 mg"), ("Propofol", "5 mL at 10 mg/mL", "50 mg")],
        "components": [{"name": "Ketamine", "amount": 250, "unit": "mg"}, {"name": "Propofol", "amount": 50, "unit": "mg"}],
        "volume": 10, "summary": "10 mL contains 250 mg ketamine + 50 mg propofol. Each 1 mL contains 25 mg + 5 mg.",
        "tag": ["KET 25 mg/mL", "PROP 5 mg/mL", "10 mL total"],
        "steps": [
            step("Choose a 10 mL syringe", "In the Narc Box draw view, select an empty <b>10 mL</b> syringe. Draw both drugs into this syringe.", 0, "Empty 10 mL syringe"),
            step("Draw 5 mL ketamine", [
                "Select <b>ketamine 50 mg/mL</b>, pull the plunger to <b>5 mL</b>, then press <span class=\"game-action\" data-no-glossary>Draw</span>.",
                "This locks in 250 mg and leaves room for the second component.",
            ], 5, "5 mL: ketamine 250 mg"),
            step("Add 5 mL propofol", [
                "Select <b>propofol 10 mg/mL</b>.",
                "Pull from the existing 5 mL level to <b>10 mL total</b>, then press <span class=\"game-action\" data-no-glossary>Draw</span> again.",
                "The added 5 mL supplies 50 mg propofol.",
            ], 10, "10 mL: ketamine 250 mg + propofol 50 mg"),
            step("Check the label and Save", [
                "Use <span class=\"game-action\" data-no-glossary>Select Syringe Tag</span> to record both concentrations, then press <span class=\"game-action\" data-no-glossary>Save</span>.",
                "The recognized label reads <b>Ketamine 250 mg + propofol 50 mg (10 mL; 5:1 mg ratio)</b>.",
                "Confirm the selected syringe before administering a measured volume.",
            ], 10, "Saved 10 mL compound: 25 mg + 5 mg per mL"),
        ],
        "caution": [
            "This describes the full prepared container. It does not make 10 mL a single dose.",
            "Ketamine and propofol both contribute to the active hypnotic load; titrate to the game patient's response, ventilation and perfusion.",
        ],
    },
    {
        "id": "push-epinephrine", "title": "Push dose epinephrine", "kind": "syringe",
        "subtitle": "10 mL dilution · cardiac vial",
        "intro": "The recognized dilution uses the <b>0.1 mg/mL cardiac vial</b> and a prefilled saline flush. The finished syringe contains <b>10 mcg/mL</b>.",
        "stocks": [("Saline flush", "10 mL initially; waste 1 mL", "9 mL retained"), ("Epinephrine cardiac vial", "1 mL at 0.1 mg/mL", "100 mcg")],
        "components": [{"name": "Epinephrine", "amount": 100, "unit": "mcg"}],
        "volume": 10, "summary": "10 mL contains 100 mcg. Each 1 mL contains 10 mcg; 2 mL contains 20 mcg.",
        "tag": ["EPI 10 mcg/mL", "1 mL = 10 mcg", "10 mL = 100 mcg"],
        "steps": [
            step("Choose the 10 mL saline flush", "Select the prefilled <b>10 mL saline flush</b> in the syringe draw view. The flush supplies its own syringe.", 10, "10 mL saline"),
            step("Waste 1 mL", "Use the flush waste workflow to reduce the saline to <b>9 mL</b>. This creates exactly 1 mL of room for the cardiac vial.", 9, "9 mL saline retained"),
            step("Draw 1 mL from the cardiac vial", [
                "Choose <b>epinephrine 0.1 mg/mL</b> and draw <b>1 mL</b> into the retained saline.",
                "Complete the flush preparation.",
                "The exact recipe is 9 mL saline + 1 mL epinephrine from the cardiac vial.",
            ], 10, "10 mL: epinephrine 100 mcg in saline"),
            step("Read concentration before selecting a push", [
                "Check the prepared syringe label <b>10 mcg/mL</b>.",
                "Its stored administration options include <b>1 mL</b>, <b>2 mL</b> and the full remaining volume.",
                "Keep the container total distinct from the selected push volume.",
            ], 10, "Prepared concentration: epinephrine 10 mcg/mL"),
        ],
        "caution": [
            "The 1 mg/mL epinephrine stock is ten times stronger and is not the source for this named dilution.",
            "A full 10 mL syringe contains 100 mcg; it is not one 10 mcg push.",
        ],
    },
    {
        "id": "norepinephrine-bag", "title": "Norepinephrine bag", "kind": "bag",
        "subtitle": "4 mg added to 250 mL normal saline",
        "intro": "A simple game preparation example for tracking one pressor at a time. Injected medication solution adds to the carrier volume.",
        "stocks": [("Normal saline", "250 mL carrier", "250 mL"), ("Norepinephrine", "4 mL at 1 mg/mL", "4 mg")],
        "components": [{"name": "Norepinephrine", "amount": 4000, "unit": "mcg"}],
        "volume": 254, "summary": "250 mL saline + 4 mL medication = 254 mL. Concentration: 4,000 mcg ÷ 254 mL ≈ 15.748 mcg/mL.",
        "tag": ["NOREPI 4 mg", "FINAL 254 mL", "15.748 mcg/mL"],
        "steps": [
            step("Select the saline set", [
                "Choose the prepared/spiked <b>250 mL normal saline</b> set, then select <span class=\"game-action\" data-no-glossary>Prep Infusion</span>.",
                "This opens the draw view in bag preparation mode.",
            ], 0, "Empty syringe for the selected saline set"),
            step("Draw 4 mL norepinephrine", "Choose <b>norepinephrine 1 mg/mL</b> and measure <b>4 mL</b>. The syringe contains 4 mg before transfer.", 4, "4 mL: norepinephrine 4 mg"),
            step("Inject Into Bag", [
                "Press <span class=\"game-action\" data-no-glossary>Inject Into Bag</span>.",
                "The selected set now contains <b>4 mg in 254 mL</b>.",
                "Use the bag's generated label to verify the medication total and final volume.",
            ], 0, "Transferred to bag: 4 mg in 254 mL"),
            step("Set flow and reassess", [
                "Attach through a functioning access site, set the roller clamp and confirm actual drainage.",
                "Check pressure, perfusion, rhythm and the site.",
                "The flow preview below calculates solution content per minute.",
            ], 0, "Prepared bag concentration: about 15.748 mcg/mL"),
        ],
        "caution": "Check the site for leakage and the casualty’s volume. MAP support falls from full at 5.1 L to zero at 3.6 L.",
    },
    {
        "id": "epinephrine-bag", "title": "Epinephrine bag", "kind": "bag",
        "subtitle": "1 mg added to 100 mL normal saline",
        "intro": [
            "This bag example uses the <b>1 mg/mL epinephrine stock</b>.",
            "Its source and final concentration differ from the flush recipe using the cardiac vial above.",
        ],
        "stocks": [("Normal saline", "100 mL carrier", "100 mL"), ("Epinephrine", "1 mL at 1 mg/mL", "1 mg")],
        "components": [{"name": "Epinephrine", "amount": 1000, "unit": "mcg"}],
        "volume": 101, "summary": "100 mL saline + 1 mL medication = 101 mL. Concentration: 1,000 mcg ÷ 101 mL ≈ 9.901 mcg/mL.",
        "tag": ["EPI 1 mg", "FINAL 101 mL", "9.901 mcg/mL"],
        "steps": [
            step("Select the saline set", "Choose the prepared/spiked <b>100 mL normal saline</b> set, then select <span class=\"game-action\" data-no-glossary>Prep Infusion</span>.", 0, "Empty syringe for the selected saline set"),
            step("Draw 1 mL epinephrine", [
                "Choose the <b>1 mg/mL</b> stock and draw <b>1 mL</b>.",
                "If using the 0.1 mg/mL cardiac vial instead, the same 1 mg requires 10 mL and creates a different final concentration.",
            ], 1, "1 mL: epinephrine 1 mg"),
            step("Inject Into Bag", [
                "Press <span class=\"game-action\" data-no-glossary>Inject Into Bag</span>.",
                "This stock creates <b>1 mg in 101 mL</b>.",
                "Recheck the prepared set's label before attaching it.",
            ], 0, "Transferred to bag: 1 mg in 101 mL"),
            step("Set flow and reassess", [
                "Open the clamp to the intended setting and confirm actual drainage.",
                "Track rate, rhythm and perfusion along with pressure; follow the access site for leakage or irritation.",
            ], 0, "Prepared bag concentration: about 9.901 mcg/mL", ordered=True),
        ],
        "caution": [
            "Epinephrine has its own cardiac drive and rhythm risks.",
            "Check the rhythm and perfusion before increasing the rate, even if MAP and the serum reading look normal.",
        ],
    },
    {
        "id": "shared-pressors", "title": "Two pressors in one bag", "kind": "bag",
        "subtitle": "Norepinephrine + epinephrine · shared flow demonstration",
        "intro": [
            "The preparation code can retain multiple components in the same saline set.",
            "This is a demonstration of that game mechanic, with <b>one flow setting controlling both drugs</b>.",
        ],
        "stocks": [("Normal saline", "250 mL carrier", "250 mL"), ("Norepinephrine", "4 mL at 1 mg/mL", "4 mg"), ("Epinephrine", "1 mL at 1 mg/mL", "1 mg")],
        "components": [{"name": "Norepinephrine", "amount": 4000, "unit": "mcg"}, {"name": "Epinephrine", "amount": 1000, "unit": "mcg"}],
        "volume": 255, "summary": "250 + 4 + 1 = 255 mL. Norepinephrine ≈ 15.686 mcg/mL; epinephrine ≈ 3.922 mcg/mL.",
        "tag": ["NOREPI 4 mg + EPI 1 mg", "FINAL 255 mL", "ONE CLAMP: BOTH DRUGS"],
        "steps": [
            step("Select one 250 mL saline set", "Open <span class=\"game-action\" data-no-glossary>Prep Infusion</span> on the selected normal saline set. Keep this same set selected for both additions.", 0, "Empty syringe for the selected saline set"),
            step("Add norepinephrine first", "Draw <b>4 mL norepinephrine 1 mg/mL</b>, then press <span class=\"game-action\" data-no-glossary>Inject Into Bag</span>. The set now contains 4 mg in 254 mL.", 4, "Draw before transfer: norepinephrine 4 mg in 4 mL"),
            step("Add epinephrine to the same set", [
                "Reopen <span class=\"game-action\" data-no-glossary>Prep Infusion</span> for that same set.",
                "Draw <b>1 mL epinephrine 1 mg/mL</b> and press <span class=\"game-action\" data-no-glossary>Inject Into Bag</span>.",
                "Verify both components on the resulting 255 mL bag label.",
            ], 1, "Second draw before transfer: epinephrine 1 mg in 1 mL", ordered=True),
            step("Follow both rates together", [
                "The single clamp now changes both rates in a fixed <b>4:1 mass ratio</b>.",
                "Use separately controlled bags and access paths when the game situation requires independent adjustment.",
            ], 0, "Prepared bag: norepinephrine 4 mg + epinephrine 1 mg in 255 mL"),
        ],
        "caution": [
            "There is no special named combination bonus for this bag.",
            "Each component retains its own effects and risks.",
            "This example describes the game menu only. It does not establish chemical compatibility outside the game.",
        ],
    },
]


def _syringe(recipe):
    # Original game PNGs share the same 1024-pixel canvas. The window also allows
    # the full plunger to extend below that canvas at the 10 mL mark.
    return f'''<figure class="mixture-figure">
<div class="mixture-syringe-window" aria-hidden="true"><div class="mixture-syringe-canvas" style="--mixture-fill:1">
<img class="mixture-syringe-layer mixture-back" src="img/syringes/syringe_10_backbit_ca.png" alt="" width="1024" height="1024" loading="lazy"/>
<span class="mixture-liquid"></span>
<img class="mixture-syringe-layer mixture-plunger" src="img/syringes/syringe_10_plunger_ca.png" alt="" width="1024" height="1024" loading="lazy"/>
<img class="mixture-syringe-layer mixture-barrel" src="img/syringes/syringe_10_barrel_ca.png" alt="" width="1024" height="1024" loading="lazy"/>
</div></div><figcaption><b>Original game syringe</b><span data-mixture-drawing>10 mL capacity</span><small>The tint illustrates volume. Preparation steps show the measured draw.</small></figcaption></figure>'''


def _recipe(recipe):
    rid = recipe["id"]
    stocks = "".join(f'<li><b>{escape(name)}</b><span>{escape(draw)}</span><strong>{escape(amount)}</strong></li>' for name, draw, amount in recipe["stocks"])
    steps = "".join(f'''<li class="mixture-step" data-mixture-fill="{s['fill']}" data-mixture-contents="{escape(s['contents'], quote=True)}"><h4 id="{rid}-step-{i+1}"><span>{i + 1:02d}</span> {escape(s['title'])}</h4>{s['body']}</li>''' for i, s in enumerate(recipe["steps"]))
    controls = "".join(f'<button type="button" data-mixture-go="{i}" aria-labelledby="{rid}-step-{i+1}">{i + 1:02d}</button>' for i, s in enumerate(recipe["steps"]))
    tag = "".join(f'<span>{escape(line)}</span>' for line in recipe["tag"])
    kind = recipe["kind"]
    if kind == "syringe":
        preview = f'''<label for="mixture-volume-{rid}">Selected syringe volume (mL)</label><div class="mixture-volume-control"><input id="mixture-volume-{rid}" type="number" data-mixture-quantity min="0" max="10" step="0.1" value="1" inputmode="decimal"/><input type="range" data-mixture-range aria-label="Selected syringe volume in milliliters" min="0" max="10" step="0.1" value="1"/></div>'''
        static = "Each 1 mL contains " + " + ".join(f'{c["amount"] / recipe["volume"]:g} {c["unit"]} {c["name"].lower()}' for c in recipe["components"]) + "."
        note = "The preview shows how much of each drug is in the selected volume."
    else:
        preview = f'''<label for="mixture-flow-{rid}">Solution flow (mL/h)</label><input id="mixture-flow-{rid}" type="number" data-mixture-quantity min="0" max="1000" step="1" value="60" inputmode="decimal"/>'''
        static = "At 60 mL/h: " + "; ".join(f'{c["name"]} ≈ {c["amount"] / recipe["volume"]:.3f} {c["unit"]}/min' for c in recipe["components"]) + "."
        note = "Check actual flow at the site. Drugs in the same bag share one clamp."
    return f'''<article class="mixture-recipe" id="mixture-{rid}" data-mixture-recipe="{rid}" data-mixture-kind="{kind}" data-mixture-total="{recipe['volume']}" data-mixture-components="{escape(json.dumps(recipe['components']), quote=True)}">
<header class="mixture-recipe-header"><h3>{escape(recipe['title'])}</h3><p>{escape(recipe['subtitle'])}</p></header>
{fact_block(recipe['intro'])}<ul class="mixture-stocks">{stocks}</ul>
<div class="mixture-workbench">{_syringe(recipe)}<div class="mixture-instructions">
<nav class="mixture-step-picker" aria-label="{escape(recipe['title'], quote=True)} preparation steps" hidden>{controls}</nav>
<ol class="mixture-steps">{steps}</ol>
<div class="mixture-step-controls" hidden><button type="button" data-mixture-previous>&lt; Previous</button><span data-mixture-step-count aria-live="polite"></span><button type="button" data-mixture-next>Next &gt;</button></div>
<div class="mixture-total"><b>Finished contents</b><p>{escape(recipe['summary'])}</p></div>
<div class="mixture-tag"><b>{'Example syringe tag' if kind == 'syringe' else 'Bag label check'}</b><div>{tag}</div></div>
</div></div>
<div class="mixture-preview"><h4>{'Preview a measured volume' if kind == 'syringe' else 'Preview component rates'}</h4>
<div class="mixture-interactive" hidden>{preview}<p class="mixture-input-error" data-mixture-error hidden>Enter a number within the shown range.</p></div>
<div class="mixture-output" data-mixture-output aria-live="polite"><p>{escape(static)}</p></div>
<p class="mixture-preview-note">{escape(note)}</p></div>
<dl class="mixture-caution procedure-facts"><dt>Keep in view</dt><dd>{fact_block(recipe['caution'])}</dd></dl>
</article>'''


def render_mixture_guide():
    options = "".join(f'<option value="{r["id"]}">{escape(r["title"])}</option>' for r in RECIPES)
    links = [("Mixing warnings", "fn_syringeMixWarning.sqf"), ("Named syringe recipes", "fn_skCompoundLabel.sqf"), ("Draw and Save", "fn_skCompoundCommit.sqf"), ("Cardiac vial dilution", "fn_epinephrineRecipe.sqf"), ("Prepared syringe pushes", "fn_epinephrinePushStored.sqf"), ("Bag components and final volume", "fn_registerPreparedBag.sqf"), ("Combined hypnotic load", "fn_sedationComponents.sqf"), ("Sedation and reserve", "fn_sedationPhysiology.sqf"), ("Drug interactions", "fn_medicationInteractions.sqf"), ("Pressor pathways", "fn_circHandle.sqf")]
    source_links = " · ".join(f'<a href="{BASE}{path}">{name}</a>' for name, path in links)
    return f'''<section class="sec mixture-guide" id="medication-mixtures" data-mixture-guide>
<div class="sec-head"><h2>Medication mixtures and preparation</h2></div>
<ol class="fact-list"><li>In the medical menu (<kbd>H</kbd>), select a body part and open the <span class="game-action" data-no-glossary>Medication</span> tab.</li> <li>Select <span class="game-action" data-no-glossary>Narc Box: Draw + Administer</span> to draw a new dose.</li> <li>Select a recipe below to follow the draws, check the label and calculate how much each millilitre delivers.</li></ol>
<!-- photos: narc-box vial -->
<div class="infusion-mode-note"><ul class="fact-list"><li>For a mixture, the gray suggestion is the longest time among its ingredients.</li> <li>Type <b>30 seconds</b> to use the Ketofol suggestion.</li> <li>A blank timer gives 3 seconds with <a href="settings.html#hardcore-medications">Hardcore Medications</a> on or off.</li></ul>
See <a href="#slow-medication-pushes">push timing and stopping a partial syringe</a>.</div>
<details class="dd" id="syringe-mix-warnings"><summary><span class="dd-mark"></span><span class="dd-name">Mixture warnings</span></summary><div class="dd-body">
<p>The Narc Box warns during the draw but <b>still adds the drug</b>. Check the label before saving.</p>
<p>The default warnings apply in either draw order.</p>
<ul class="fact-list"><li>Ceftriaxone with calcium chloride or calcium gluconate.</li> <li>Sugammadex with ondansetron or rocuronium.</li> <li>Hyaluronidase with midazolam.</li> <li>Phentolamine with norepinephrine or either epinephrine vial.</li> <li>Ertapenem with any other medication.</li> <li>Propofol with any drug except ketamine or lidocaine.</li></ul>
<p>Missions can replace this warning list.</p>
</div></details>
<div class="mixture-picker" hidden><label for="mixture-recipe-picker">Preparation example</label><select id="mixture-recipe-picker" data-mixture-picker>{options}</select></div>
{''.join(_recipe(r) for r in RECIPES)}
<div class="mixture-interactions"><h3>Combined effects</h3>
<div class="mixture-effect-grid">
<article><h4>Ketamine + propofol</h4><ul class="fact-list"><li>Both deepen sedation.</li> <li>Severe blood loss and acidosis reduce ketamine’s pressure support.</li> <li>Check ventilation and pressure after each push.</li></ul></article>
<article><h4>Sedative + opioid</h4><ul class="fact-list"><li>Fentanyl or morphine can deepen sedation and depress breathing and pressure, even in separate syringes.</li> <li>Active naloxone can blunt a later opioid dose.</li></ul></article>
<article><h4>Propofol + midazolam</h4><ul class="fact-list"><li>Both lower pressure and breathing.</li> <li>Excess exposure to either can stop spontaneous breathing.</li> <li>Check earlier doses before repeating.</li></ul></article>
<article><h4>Norepinephrine + epinephrine</h4><ul class="fact-list"><li>Opening one clamp increases both rates.</li> <li>Check rhythm, pressure and <a href="circulation.html#pressor-volume">circulating volume</a> before adjusting.</li></ul></article>
</div><ul class="fact-list"><li>For the relevant game thresholds and serum display limits, use the <a href="#infusion-dose-ranges">infusion dose and risk guide</a>.</li> <li>For ketamine sedation assessment, see <a href="ventilator.html">Ventilator Settings &amp; Tips</a>.</li></ul></div>
<p class="source-note">B456 · {source_links}.</p>
</section>'''
