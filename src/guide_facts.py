"""Render author selected boundaries without guessing where a sentence ends."""


def fact_list(items, *, ordered=False, separator=" "):
    """Items contain trusted, locally authored inline HTML."""
    if isinstance(items, str):
        raise TypeError("Expected a sequence of facts, not a paragraph")
    tag = 'ol' if ordered else 'ul'
    rows = separator.join(f'<li>{item}</li>' for item in items)
    return f'<{tag} class="fact-list">{rows}</{tag}>'


def fact_block(value, *, ordered=False):
    """Render one short paragraph or an explicit list of related facts."""
    if isinstance(value, str):
        return f'<p>{value}</p>'
    return fact_list(value, ordered=ordered)
