"""Shared guide phases. Author each boundary beside its steps, never infer it from punctuation."""
import re

LABELS = {
    "equipment": "Equipment",
    "requirements": "Requirements",
    "procedure": "Procedure",
    "confirmation": "Confirmation",
}
# Named steps are direct search destinations within an existing topic.
STEPS = {
    "burping-a-chest-seal": "Seal venting",
    "inflate-cuff": "Inflate the cuff",
    "confirm-intubation": "Confirm tube placement",
    "ventway-startup": "Ventway startup",
}
PHASE = re.compile(r'<div data-phase="([\w-]+)"(?: data-step="([\w-]+)")?></div>')


def format_procedures(slug, body):
    """Render the same compact labels for the online, offline and print guides."""
    def render(mark):
        phase, step = mark.groups()
        if phase not in LABELS or (step and step not in STEPS):
            raise ValueError(f"{slug}: unknown procedure marker {mark[0]}")
        attrs = f'class="skill-phase" data-phase="{phase}"'
        if step:
            return f'<h4 id="{step}" {attrs}>{STEPS[step]}</h4>'
        return f'<div {attrs}>{LABELS[phase]}</div>'

    # Keep the real inventory header and action row together. A label belongs
    # inside its existing inset, so it cannot add a second rule or indent.
    def equipment(match):
        if 'data-phase="requirements"' not in match[2]:
            return match[0]
        label = '<div class="skill-phase" data-phase="equipment">Equipment</div>'
        return match[1] + label + match[2]

    return re.sub(r'(<article class="item-entry" data-gear="[^"]+">\s*<div class="info-body">)'
                  r'(.*?</article>)', equipment, PHASE.sub(render, body), flags=re.S)
