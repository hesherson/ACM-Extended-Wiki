"""Source-pinned push guidance shared by access instructions and medication cards."""
from html import escape
import re

REVISION = '33f73f1a6118d9eedab187add803bf29eb6632b2'
SOURCE = f'https://github.com/hesherson/ACM-Extended/blob/{REVISION}/addons/acm_extended/functions/'

PUSHES = [
    ('adenosine', 'Adenosine', 3, 'Keep this one rapid. Slow delivery weakens its brief SVT conversion effect.', 'The manual speed penalty is off. Check for a pending flush.'),
    ('ketamine', 'Ketamine', 30, 'Rapid IV / IO delivery can add a temporary loss of respiratory drive on top of the dose effect.', 'There is no extra penalty for a rapid push. Dose, sedation and interactions still matter.'),
    ('calcium-chloride', 'Calcium chloride', 300, 'Watch elemental delivery rate and earlier doses. Excess calcium can slow the pulse and cause arrest.', 'Normal mode spreads manual toxicity input over a reference window. Calcium replacement and excessive accumulated calcium still matter.'),
    ('calcium-gluconate', 'Calcium gluconate', 120, 'At the full 3 g replacement reference, 120 seconds delivers 139.5 mg/min elemental calcium, above the threshold of 100 mg/min for rapid delivery. Over 300 seconds the rate is 55.8 mg/min. Earlier doses still matter.', 'Normal mode spreads manual toxicity input over a reference window. This salt remains distinct from calcium chloride.'),
    ('amiodarone', 'Amiodarone', 300, 'Fast delivery can lower vascular resistance and pressure. Follow rhythm, pressure and cumulative dose.', 'Manual rate effects use at least 600 seconds. This is an internal physiology window, not the visible push timer.'),
    ('norepinephrine', 'Norepinephrine', 60, 'Check pressure, pulse and circulating volume. Low volume limits the effect.', 'Manual rate effects use at least 60 seconds. Infusions continue to use actual delivered flow.'),
    ('esmolol', 'Esmolol', 60, 'Delivery builds the concentration that controls heavy blockade, bradycardia and hypotension.', 'Manual rate effects use at least 60 seconds. High concentrations can still cause toxicity.'),
    ('lidocaine', 'Lidocaine', 60, 'Follow accumulated concentration as well as push speed. Seizures and cardiac toxicity remain possible as exposure rises.', 'Manual rate effects use at least 120 seconds. Existing concentration toxicity and clearance modifiers remain.'),
    ('magnesium', 'Magnesium sulfate', 300, 'Fast delivery can cause bradycardia and hypotension. Check the delivered mass per minute.', 'Manual rate effects use at least 300 seconds. Rapid infusions can still cause problems.'),
    ('propofol', 'Propofol', 30, 'Rapid delivery can sharply lower breathing and pressure. Overdose can stop spontaneous breathing.', 'There is no extra penalty for a rapid push. Sedation, pressure effects and overdose still apply.'),
    ('midazolam', 'Midazolam', 60, 'Rapid delivery can slow breathing and lower pressure. Both IV and IM doses count toward overdose.', 'There is no extra penalty for a rapid push. Sedation, interactions and overdose still apply.'),
    ('fentanyl', 'Fentanyl', 30, 'Rapid delivery can add temporary opioid respiratory and cardiovascular depression. Include other sedatives in the assessment.', 'There is no extra penalty for a rapid push. Opioid effects, overdose and interactions remain.'),
    ('morphine', 'Morphine', 60, 'Rapid delivery can add temporary opioid respiratory and cardiovascular depression. Allow for effects already on board.', 'There is no extra penalty for a rapid push. Opioid effects, overdose and interactions remain.'),
    ('rocuronium', 'Rocuronium', 30, 'Rapid delivery can shorten the wait for paralysis. Check sedation separately.', 'With Hardcore off, rapid delivery has no extra effect. Dose still determines paralysis.'),
]


def card_id(key):
    return 'magnesium-sulfate' if key == 'magnesium' else key


def add_push_card_notes(body):
    """Insert one separate note, preserving the existing aligned medication facts."""
    rows = {name: (key, seconds, why, off) for key, name, seconds, why, off in PUSHES}
    parts = re.split(r'(<div\b[^>]*class="[^"]*\bdrug\b[^"]*"[^>]*>)', body)
    for i in range(2, len(parts), 2):
        name = re.search(r'class="dn"[^>]*>([^<]+)</', parts[i])
        if not name or name[1] not in rows:
            continue
        key, seconds, why, off = rows[name[1]]
        note = f'''<aside class="sect push-card-note" data-push-medication="{key}"><h4>Hardcore IV / IO push</h4><p><strong>{seconds} s default</strong> for the selected volume. {escape(why)}</p><p><a href="access.html#slow-push-{key}">Push timing and stopping a dose &gt;</a></p></aside>'''
        parts[i] = parts[i].replace('<div class="med-details">', '<div class="med-details">' + note, 1)
    return ''.join(parts)


def render_slow_push_guide():
    rows = []
    for key, name, seconds, why, off in PUSHES:
        minutes = f' ({seconds // 60} min)' if seconds >= 60 and seconds % 60 == 0 else ''
        rows.append(f'''<tr id="slow-push-{key}" data-push-default="{seconds}"><th scope="row"><a href="medications.html#d-{card_id(key)}">{escape(name)}</a></th><td><strong>{seconds} s{minutes}</strong></td><td>{escape(why)}<details class="push-off-note"><summary>With Hardcore off</summary><p>{escape(off)}</p></details></td></tr>''')
    links = [('Suggested times', 'fn_medicationSuggestedPushSec.sqf'), ('Normal and incremental administration', 'fn_skConfirmInjection.sqf'), ('Push start and target volume', 'fn_hardcorePushStart.sqf'), ('Continuous flow and leash', 'fn_hardcorePushTick.sqf'), ('Stop and remaining contents', 'fn_hardcorePushStop.sqf'), ('Corner syringe', 'fn_hardcorePushOverlay.sqf'), ('Reopen the same treatment', 'fn_hardcorePushReopen.sqf'), ('Rapid medication effects', 'fn_hardcoreMedicationRateEffect.sqf'), ('Manual and infusion rate handling', 'fn_medicationDriveAdd.sqf'), ('Flush consolidation', 'fn_medicationLineLocal.sqf')]
    sources = ' · '.join(f'<a href="{SOURCE}{path}">{name}</a>' for name, path in links)
    return f'''<section class="sec slow-push-guide" id="slow-medication-pushes">
<div class="sec-head"><h2>Slow and incremental medication pushes</h2></div>
<p class="lede">With <a href="settings.html#hardcore-medications">[HARDCORE] Medications</a> enabled, IV and IO pushes deliver continuously. Choose a duration, watch the remaining volume and use <span class="game-action" data-no-glossary>Stop Push</span> when you want administration to stop.</p>
<div class="callout"><p><b>Check dose and time together.</b> The timer covers the selected amount. Doubling that amount without changing the time doubles the rate. Rapid IV / IO delivery is essential for adenosine to convert SVT.</p></div>
<div class="quick-grid push-mode-grid">
<article class="quick-card"><h3>Hardcore on</h3><p>IV / IO medication enters in measured portions. <span class="game-action" data-no-glossary>Push</span> becomes a red <span class="game-action" data-no-glossary>Stop Push</span> button. Closing or reopening either medical menu keeps the same push running at its original rate.</p><p>Each medication has a preset duration. A rapid push can cause additional effects. IM uses its original administration path.</p></article>
<article class="quick-card"><h3>Hardcore off</h3><p>The normal administration path commits the medication at completion. Closing the dialog before completion cancels that uncommitted administration. The optional IV / IO duration field remains, normally blank with a default of 3 seconds.</p><p>Normal dose effects, interactions, overdose and risks from rapid infusions still apply.</p></article>
</div>
<h3 id="push-duration-and-dose">Set the time for the actual contents</h3>
<div class="push-instructions">
<figure class="push-syringe-reference"><img src="img/syringes/syringe_10_ca.png" width="256" height="256" alt="Original 10 mL syringe inventory artwork" loading="lazy"><figcaption>Read the remaining mL and medication contents before starting.</figcaption></figure>
<ol><li>Use <b>ACME Functions &gt; Medications</b> to prepare a syringe. For the casualty, open <span class="game-action" data-no-glossary>Give Drawn Syringe</span> and select the prepared syringe and IV / IO site on <a href="iv-sets.html#body-map">Body Map</a>.</li><li>Set <b>Seconds to Push over:</b> to <b>1 to 300 seconds</b>. With Hardcore on, a blank field uses the medication's suggested time.</li><li>The timer covers the <b>current target volume</b>, ordinarily all remaining drug and saline in the syringe. Prepared measured epinephrine uses its selected 1 mL, 2 mL or all the remaining volume.</li><li>Press <span class="game-action" data-no-glossary>Push</span>. The selected syringe, duration and site are locked while it runs. Follow the actual remaining volume and patient response.</li></ol>
</div>
<div class="formula push-rate-example"><strong>Example: 5.00 mL over 30 seconds</strong><div class="math-row"><span class="math-term"><small>Selected volume</small><strong>5.00 mL</strong></span><span aria-hidden="true">÷</span><span class="math-term"><small>Selected time</small><strong>30 s</strong></span><span aria-hidden="true">=</span><span class="math-term"><small>Solution rate</small><strong>0.167 mL/s</strong></span></div><p>After 15 s, 2.50 mL has left the syringe and 2.50 mL remains. Press <span class="game-action" data-no-glossary>Stop Push</span> to keep the rest.</p></div>
<h3 id="push-default-times">Hardcore default push times</h3>
<p><b>Compounded syringes use the longest component default.</b> Ketofol uses 30 seconds because both ketamine and propofol default to 30 seconds. Unlisted drugs default to 3 seconds. The preset does not replace checking the syringe's total medication content.</p>
<div class="scroll" role="region" tabindex="0" aria-label="Hardcore medication push defaults and reasons"><table class="t push-default-table"><thead><tr><th scope="col">Medication</th><th scope="col">Default time</th><th scope="col">Why duration matters</th></tr></thead><tbody>{''.join(rows)}</tbody></table></div>
<details class="dd"><summary><span class="dd-mark"></span><span class="dd-name">Why the preset can deliver too fast</span></summary><div class="dd-body"><p><b>150 mg amiodarone over 300 seconds = 30 mg/min.</b> Above 25 mg/min, rapid delivery can lower pressure. The preset of 300 seconds still crosses that threshold. Total dose, elapsed time and response must be considered together.</p><p>Adding saline while keeping the same medication mass and total push time does not reduce the average medication mass per minute. Stopping early reduces the total amount delivered, but does not change the rate that was running before the stop.</p><p>Adenosine uses a different rule: with Hardcore on, the speed multiplier is strongest through 5 seconds per 6 mg equivalent and weakens as delivery slows. The default is 3 seconds. See its card for supported rhythms and flushing.</p><p>Each card shows a single dose after delivery. A slow push spreads the same amount across several seconds or minutes.</p></div></details>
<h3 id="push-stop-and-menus">Stop, close menus and resume</h3>
<div class="quick-grid push-state-grid">
<article class="quick-card"><h4>Close either menu</h4><p>The running push continues. When the Narc Box is closed, the syringe appears in the lower right corner with its actual artwork, moving plunger, <b>remaining mL</b> and <b>mL/s</b>.</p></article>
<article class="quick-card"><h4>Click the corner syringe</h4><p>Return to the same patient, Body Map, IV / IO site and syringe. The red <span class="game-action" data-no-glossary>Stop Push</span> button is available. Opening the menu preserves the current timer and rate.</p></article>
<article class="quick-card"><h4>Stop a push</h4><p>The remaining contents return to the same carousel syringe, tracked to <b>0.01 mL</b>. Medication already admitted stays delivered. Drug and saline components are removed in their mixture proportions.</p></article>
<article class="quick-card"><h4>Restart the partial syringe</h4><p>Select the remaining syringe and check the duration again. A new run divides its remaining target volume by that duration. It can therefore have a different mL/s from the previous run.</p></article>
</div>
<h3 id="push-leash-and-flush">Stay in range and confirm delivery</h3>
<div class="quick-grid push-mode-grid">
<article class="quick-card"><h4>AED distance limit</h4><p>Stay within the configured <b>AED distance limit</b>. Both people must be outside vehicles or in the same vehicle. The fallback distance is 5 m; use your mission's actual setting.</p><p>The push stops if you leave range, lose the selected access, start CPR, bag, drag, carry or start another procedure that requires both hands. Restraint and surrender also stop delivery. The remaining dose stays in the syringe.</p></article>
<article class="quick-card"><h4>Medications that need a flush</h4><p>With <b>Require saline flush after push</b> on, Body Map marks waiting doses of adenosine, amiodarone, calcium or standard epinephrine. Select the marked site and press <span class="game-action" data-no-glossary>Flush 10 mL</span>.</p><p>The flush preserves elapsed push time. Measured push dose epinephrine uses a separate action.</p></article>
</div>
<p class="dim">If a push gives nothing, read the refusal message and check for blood in the line, lost access or distance. With <b>Reusable Syringes</b> enabled, a completed Narc Box push returns the empty syringe.</p>
<p>For infusion concentrations and risk ranges, use the <a href="#infusion-dose-ranges">infusion reference</a>. For preparation, see <a href="#medication-mixtures">Ketofol and pressor mixtures</a>. Compare mission options in the <a href="settings.html#hardcore-settings">Hardcore settings comparison</a>.</p>
<p class="source-note">B455 · {sources}.</p>
</section>'''
