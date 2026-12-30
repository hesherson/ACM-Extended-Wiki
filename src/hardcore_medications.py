"""Source-pinned push guidance shared by access instructions and medication cards."""
from html import escape
import re
from guide_facts import fact_list

REVISION = '8c0955b0bd28c5fb8ce591a54eacd0e312a22f8a'
SOURCE = f'https://github.com/hesherson/ACM-Extended/blob/{REVISION}/addons/acm_extended/functions/'

PUSHES = [
    ('adenosine', 'Adenosine', 3, ['Slow delivery can prevent SVT conversion.', 'A 6 mg dose retains full strength through 5 s.'], 'The manual speed penalty is off. Check for a pending flush.'),
    ('ketamine', 'Ketamine', 30, ['A rapid IV or IO push can further suppress breathing for a short time.'], 'There is no extra penalty for a rapid push. Dose, sedation and interactions still matter.'),
    ('calcium-chloride', 'Calcium chloride', 300, ['Watch elemental delivery rate and earlier doses.', 'Excess calcium can slow the pulse and cause arrest.'], 'The game calculates rate effects over at least 300 s. Excess calcium can still accumulate.'),
    ('calcium-gluconate', 'Calcium gluconate', 120, ['Giving 3 g over 120 s delivers 139.5 mg/min of elemental calcium, above the 100 mg/min threshold.', 'Over 300 s it delivers 55.8 mg/min.', 'Earlier doses still count.'], 'The game calculates rate effects over at least 180 s. Both calcium salts count toward toxicity.'),
    ('amiodarone', 'Amiodarone', 300, ['Fast delivery can lower vascular resistance and pressure.', 'Follow rhythm, pressure and cumulative dose.'], 'The game calculates rate effects over at least 600 s, regardless of the shorter push timer.'),
    ('norepinephrine', 'Norepinephrine', 60, ['Check pressure, pulse and circulating volume.', 'Low volume limits the effect.'], 'Manual rate effects use at least 60 seconds. Infusions continue to use actual delivered flow.'),
    ('esmolol', 'Esmolol', 60, ['As esmolol builds up, heart rate and pressure can fall too far.'], 'Manual rate effects use at least 60 seconds. High concentrations can still cause toxicity.'),
    ('lidocaine', 'Lidocaine', 60, ['Follow accumulated concentration as well as push speed.', 'Seizures and cardiac toxicity remain possible as exposure rises.'], 'Manual rate effects use at least 120 seconds. Existing concentration toxicity and clearance modifiers remain.'),
    ('magnesium', 'Magnesium sulfate', 300, ['Only the premixed bag is available.', 'High infusion rates can slow HR and lower pressure.'], 'The same infusion rate effects apply in both modes.'),
    ('propofol', 'Propofol', 30, ['Rapid delivery can sharply lower breathing and pressure.', 'Overdose can stop spontaneous breathing.'], 'There is no extra penalty for a rapid push. Sedation, pressure effects and overdose still apply.'),
    ('midazolam', 'Midazolam', 60, ['Rapid delivery can slow breathing and lower pressure.', 'Both IV and IM doses count toward overdose.'], 'There is no extra penalty for a rapid push. Sedation, interactions and overdose still apply.'),
    ('fentanyl', 'Fentanyl', 30, ['A rapid push can further slow breathing and lower pressure, especially with sedatives.'], 'There is no extra penalty for a rapid push. Opioid effects, overdose and interactions remain.'),
    ('morphine', 'Morphine', 60, ['A rapid push can further slow breathing and lower pressure.', 'Check earlier opioid doses.'], 'There is no extra penalty for a rapid push. Opioid effects, overdose and interactions remain.'),
    ('rocuronium', 'Rocuronium', 30, ['Rapid delivery can shorten the wait for paralysis.', 'Check sedation separately.'], 'With Hardcore off, rapid delivery has no extra effect. Dose still determines paralysis.'),
]


def card_id(key):
    return 'magnesium-sulfate' if key == 'magnesium' else key


def add_push_card_notes(body):
    """Insert one separate note, preserving the existing aligned medication facts."""
    rows = {name: (key, seconds, why, off) for key, name, seconds, why, off in PUSHES}
    parts = re.split(r'(<div\b[^>]*class="[^"]*\bdrug\b[^"]*"[^>]*>)', body)
    for i in range(2, len(parts), 2):
        name = re.search(r'class="dn"[^>]*>([^<]+)</', parts[i])
        if not name or name[1] not in rows or name[1] == "Magnesium sulfate":
            continue
        key, seconds, why, off = rows[name[1]]
        timer = f'The gray suggestion is <strong>{seconds} s</strong>. Leave it blank for 3 s.'
        tips = fact_list([timer, *map(escape, why)])
        note = (f'<aside class="sect push-card-note" data-push-medication="{key}">'
                f'<h4>Hardcore IV / IO push</h4>{tips}'
                f'<p><a href="infusions.html#slow-push-{key}">Push timing and stopping a dose &gt;</a></p></aside>')
        parts[i] = parts[i].replace('<div class="med-details">', '<div class="med-details">' + note, 1)
    return ''.join(parts)


def render_slow_push_guide():
    rows = []
    for key, name, seconds, why, off in PUSHES:
        minutes = f' ({seconds // 60} min)' if seconds >= 60 and seconds % 60 == 0 else ''
        time_label = 'Infusion only' if key == 'magnesium' else f'{seconds} s{minutes}'
        guide = fact_list(map(escape, why)) if len(why) > 1 else escape(why[0])
        rows.append(f'''<tr id="slow-push-{key}" data-push-default="{seconds}"><th scope="row"><a href="medications.html#d-{card_id(key)}">{escape(name)}</a></th><td><strong>{time_label}</strong></td><td>{guide}<details class="push-off-note"><summary>With Hardcore off</summary><p>{escape(off)}</p></details></td></tr>''')
    links = [('Suggested times', 'fn_medicationSuggestedPushSec.sqf'), ('Normal and incremental administration', 'fn_skConfirmInjection.sqf'), ('Push start and target volume', 'fn_hardcorePushStart.sqf'), ('Continuous flow and leash', 'fn_hardcorePushTick.sqf'), ('Stop and remaining contents', 'fn_hardcorePushStop.sqf'), ('Corner syringe', 'fn_hardcorePushOverlay.sqf'), ('Reopen the same treatment', 'fn_hardcorePushReopen.sqf'), ('Rapid medication effects', 'fn_hardcoreMedicationRateEffect.sqf'), ('Manual and infusion rate handling', 'fn_medicationDriveAdd.sqf'), ('Flush consolidation', 'fn_medicationLineLocal.sqf')]
    sources = ' · '.join(f'<a href="{SOURCE}{path}">{name}</a>' for name, path in links)
    return f'''<section class="sec slow-push-guide" id="slow-medication-pushes">
<div class="sec-head"><h2>Slow and incremental medication pushes</h2></div>
<div class="lede"><ul class="fact-list"><li><b>A blank timer means 3 seconds</b> with <a href="settings.html#hardcore-medications">[HARDCORE] Medications</a> on or off.</li> <li>Type a duration to use the gray suggestion or choose another time.</li></ul></div>
<div class="callout"><ul class="fact-list"><li><b>Check dose and time together.</b></li> <li>Doubling the selected volume at the same duration doubles the rate.</li> <li>A slow adenosine push can fail to convert SVT.</li></ul></div>
<div class="quick-grid push-mode-grid">
<article class="quick-card"><h3>Hardcore on</h3><ul class="fact-list"><li>All IV and IO pushes deliver in stages.</li> <li><span class="game-action" data-no-glossary>Push</span> changes to <span class="game-action" data-no-glossary>Stop Push</span>.</li> <li>Delivery continues when you close the menu.</li> <li>Rapid pushes can cause extra effects.</li> <li>IM delivery stays the same.</li></ul></article>
<article class="quick-card"><h3>Hardcore off</h3><ul class="fact-list"><li>IV and IO pushes over 3 s also continue with the menu closed, except measured epinephrine.</li> <li>Shorter pushes and measured epinephrine deliver at completion. Closing the menu early cancels them.</li> <li>Drug interactions, overdose and rapid infusion effects still apply.</li></ul></article>
</div>
<h3 id="push-duration-and-dose">Set the time for the actual contents</h3>
<div class="push-instructions">
<figure class="push-syringe-reference"><img src="img/syringes/syringe_10_ca.png" width="256" height="256" alt="Original 10 mL syringe inventory artwork" loading="lazy"><figcaption>Read the remaining mL and medication contents before starting.</figcaption></figure>
<ol class="fact-list"><li>In the medical menu (<kbd>H</kbd>), select a body part and open the <span class="game-action" data-no-glossary>Medication</span> tab.</li> <li>Select <span class="game-action" data-no-glossary>Narc Box: Draw + Administer</span> for a new dose or <span class="game-action" data-no-glossary>Give Drawn Syringe</span> for a prepared syringe.</li> <li><a href="infusions.html#body-map">Choose the syringe and IV or IO site on the body map.</a></li> <li>Enter <b>1 to 300 seconds</b> in <b>Seconds to Push over:</b> or leave it blank for 3 seconds.</li> <li>The timer covers the remaining drug and saline. For measured epinephrine, select 1 mL, 2 mL or the full remaining volume.</li> <li>Press <span class="game-action" data-no-glossary>Push</span>. The syringe, timer and site lock during delivery. Watch the remaining volume.</li></ol>
</div>
<!-- photos: epi -->
<div class="formula push-rate-example"><strong>Example: 5.00 mL over 30 seconds</strong><div class="math-row"><span class="math-term"><small>Selected volume</small><strong>5.00 mL</strong></span><span aria-hidden="true">÷</span><span class="math-term"><small>Selected time</small><strong>30 s</strong></span><span aria-hidden="true">=</span><span class="math-term"><small>Solution rate</small><strong>0.167 mL/s</strong></span></div><p>After 15 s, 2.50 mL has left the syringe and 2.50 mL remains. Press <span class="game-action" data-no-glossary>Stop Push</span> to keep the rest.</p></div>
<h3 id="push-default-times">Suggested push times</h3>
<ul class="fact-list"><li>The gray suggestion uses the longest time among the ingredients.</li> <li>Ketamine and propofol both show 30 seconds, so Ketofol also shows 30 seconds.</li> <li>Unlisted drugs show 3 seconds.</li></ul>
<div class="scroll" role="region" tabindex="0" aria-label="Suggested medication push times and effects"><table class="t push-default-table"><thead><tr><th scope="col">Medication</th><th scope="col">Suggested time</th><th scope="col">Why duration matters</th></tr></thead><tbody>{''.join(rows)}</tbody></table></div>
<details class="dd"><summary><span class="dd-mark"></span><span class="dd-name">When the suggested time is too short</span></summary><div class="dd-body"><ul class="fact-list"><li><b>150 mg amiodarone over 300 seconds = 30 mg/min.</b></li> <li>Above 25 mg/min, rapid delivery can lower pressure.</li> <li>The suggested 300 seconds still crosses that threshold for this dose.</li></ul><p>Adding saline to the same dose over the same time leaves mg/min unchanged. Stopping early reduces the total delivered.</p><p>With Hardcore on, a 6 mg adenosine push retains full strength through 5 seconds. At 30 seconds it falls to 10%.</p><p>Each card shows a single dose after delivery. A slow push spreads the same amount across several seconds or minutes.</p></div></details>
<h3 id="push-stop-and-menus">Stop, close menus and resume</h3>
<div class="quick-grid push-state-grid">
<article class="quick-card"><h4>Close either menu</h4><p>For a push that delivers in stages, the syringe in the lower right shows the moving plunger, <b>remaining mL</b> and <b>mL/s</b>.</p></article>
<article class="quick-card"><h4>Reopen the body map</h4><ol class="fact-list"><li>Use <kbd>LMB</kbd> on the corner syringe to return to the same casualty, site and syringe. The timer and rate stay the same.</li> <li>Select <span class="game-action" data-no-glossary>Stop Push</span> to stop delivery.</li></ol></article>
<article class="quick-card"><h4>Stop a push</h4><ul class="fact-list"><li>The same syringe keeps the remaining mixture in its original proportions.</li> <li>The game tracks volume to <b>0.01 mL</b>.</li> <li>Delivered doses stay active.</li></ul></article>
<article class="quick-card"><h4>Restart the partial syringe</h4><p>Check the timer again. The new rate is the remaining volume divided by the new duration.</p></article>
</div>
<h3 id="push-leash-and-flush">Stay in range and confirm delivery</h3>
<div class="quick-grid push-mode-grid">
<article class="quick-card"><h4>AED distance limit</h4><ul class="fact-list"><li>Stay within the <b>AED distance limit</b> on foot or in the same vehicle. This includes a seat beside a litter in the cabin.</li> <li>The fallback distance is 5 m.</li> <li>Leaving range, losing access, starting CPR, bagging, dragging, carrying or using both hands stops a push.</li> <li>Restraint and surrender also stop delivery.</li> <li>The syringe keeps the remainder.</li></ul></article>
<article class="quick-card"><h4>Medications that need a flush</h4><ul class="fact-list"><li>With <b>Require saline flush after push</b> on, Body Map marks waiting doses of adenosine, amiodarone, calcium or standard epinephrine.</li> <li>Select the marked site and press <span class="game-action" data-no-glossary>Flush 10 mL</span>.</li> <li>Flushing preserves the original push duration.</li> <li>Measured epinephrine needs no flush.</li></ul></article>
</div>
<div class="dim"><ul class="fact-list"><li>A bag containing blood blocks pushes on that catheter even if clamped.</li> <li>With <b>Reusable Syringes</b> enabled, a completed Narc Box push returns the empty syringe.</li></ul></div>
<ul class="fact-list"><li>For infusion concentrations and risk ranges, use the <a href="#infusion-dose-ranges">infusion reference</a>.</li> <li>For preparation, see <a href="#medication-mixtures">Ketofol and pressor mixtures</a>.</li> <li>Compare mission options in the <a href="settings.html#hardcore-settings">Hardcore settings comparison</a>.</li></ul>
<p class="source-note">B456 · {sources}.</p>
</section>'''
