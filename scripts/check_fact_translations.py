"""Check each guide point against the offline dictionaries before release."""
from html.parser import HTMLParser
import re


INLINE = set("a b strong em span i sup kbd abbr small sub code button img".split())
VOID = set("area base br col embed hr img input link meta param source track wbr".split())
SLOT = re.compile(r"\[\d+\]")


class GuideKeys(HTMLParser):
    """Read the same inline slots as languages.js without flattening nested steps."""

    def __init__(self):
        super().__init__()
        self.stack = []
        self.keys = set()

    def handle_starttag(self, tag, attrs):
        classes = set(dict(attrs).get("class", "").split())
        parent, outer, parts = self.stack[-1] if self.stack else ("", set(), None)
        row = (
            (tag == "li" and parent in ("ul", "ol") and
             not outer.intersection({"item-list", "item-places", "item-fallback"}))
            or (tag in ("dt", "dd") and "procedure-facts" in outer)
            or (tag == "p" and "info-body" in outer)
            or (tag in ("p", "h5") and (parent == "dd" or "mixture-step" in outer))
            or (tag in ("h2", "h3", "h4", "h5") and
                outer.intersection({"sec-head", "item-line", "item-entry"}))
        )
        # Same decorative links excluded from sentence slots in languages.js.
        if parts is not None and "map-mark" not in classes:
            if tag in INLINE:
                parts.append(f"[{len(parts)}]")
                if tag in ("a", "b", "em", "strong", "i", "button", "span"):
                    row = (dict(attrs).get("translate") != "no" and
                           not classes.intersection({"game-action", "mouse-key", "sec-num"}))
            elif tag not in ("ol", "ul"):
                # A container, such as a dd wrapping a paragraph, has no
                # sentence of its own. Its children are checked separately.
                self.stack[-1] = parent, outer, None
        if tag not in VOID:
            self.stack.append((tag, classes, [""] if row else None))

    def handle_data(self, text):
        if self.stack and (parts := self.stack[-1][2]) is not None:
            parts[-1] += text

    def handle_endtag(self, tag):
        if tag in VOID or not self.stack:
            return
        _, _, parts = self.stack.pop()
        if parts is not None:
            key = " ".join("".join(parts).split())
            if re.search("[A-Za-z]", key):
                self.keys.add(key)


def guide_keys(articles):
    origins = {}
    for page, article in articles.items():
        reader = GuideKeys()
        reader.feed(article)
        reader.close()
        for key in reader.keys:
            origins.setdefault(key, page)
    return origins


def numbers(text):
    # Treat 1,000 mL, 1 000 mL and 1000 mL as the same volume.
    text = re.sub(r"(?<=[1-9])[,.\s](?=\d{3}(?!\d))", "", SLOT.sub("", text))
    return re.findall(r"\d+", text)


def check_points(language, entries, origins):
    for key, page in origins.items():
        text = entries.get(key, "")
        if not text.strip():
            raise ValueError(f"{language} {page}: missing translation for {key!r}")
        if SLOT.findall(text) != SLOT.findall(key):
            raise ValueError(f"{language} {page}: changed controls in {key!r}")
        for mark in (">", "[HARDCORE]", "[BETA]", "÷", "≈"):
            if key.count(mark) != text.count(mark):
                raise ValueError(f"{language} {page}: check {mark!r} in {key!r}")
        if re.search(r"[\u007f-\u009f\u2190-\u21ff\ufffd]|&quot;|<unk>", text):
            raise ValueError(f"{language} {page}: malformed text in {key!r}")
        # Decimal separators and the position of a percent sign vary by language.
        # Ignore slot indices and keep all values with their original point.
        if (numbers(key) != numbers(text)
                or key.count("%") != text.count("%")):
            raise ValueError(f"{language} {page}: check values in {key!r} and {text!r}")
