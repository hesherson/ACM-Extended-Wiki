"""Resolve each versioned game reference to a locally bundled source file."""
import hashlib
import json
import re
from html import escape, unescape
from pathlib import Path

ROOT = Path(__file__).parent
SNAPSHOT = json.loads((ROOT / "game-sources.json").read_text(encoding="utf8"))
COMMIT = SNAPSHOT["commit"]
FILES = SNAPSHOT["files"]
REFERENCE = re.compile(
    r'<a\b(?P<attrs>[^>]*?)href="https://github.com/hesherson/ACM-Extended/blob/'
    r'(?P<commit>[a-f0-9]{40})/(?P<path>[^"#]+)(?:#L(?P<line>\d+)(?:-L\d+)?)?"[^>]*>'
    r'(?P<title>.*?)</a>', re.S)


def embed_code(body):
    def convert(m):
        path = unescape(m["path"])
        if m["commit"] != COMMIT or path not in FILES:
            raise ValueError(f"Missing pinned game source for {path}")
        line = f' data-code-line="{m["line"]}"' if m["line"] else ""
        role = ' class="stats-source"' if "stats-source" in m["attrs"] else ""
        return (f'<button type="button"{role} data-code-path="{escape(path)}"{line} '
                f'aria-haspopup="dialog">{m["title"]}</button>')

    # Source lists and inline source notes appear with optional technical detail.
    body = body.replace('<details class="source-details">', '<details class="source-details" data-extra-stats>')
    body = body.replace('<p class="source-note">', '<p class="source-note" data-extra-stats>')
    body = body.replace('<details class="dd"><summary><span class="dd-mark"></span><span class="dd-name">Game files',
                        '<details class="dd" data-extra-stats><summary><span class="dd-mark"></span><span class="dd-name">Game files')
    return REFERENCE.sub(convert,body)


def write_bundle(out):
    # Classic script loading works under file:// with no server or network.
    data = json.dumps(FILES, ensure_ascii=True, separators=(",", ":"))
    bundle = ("window.ACMESources=" + data + ";\n").encode("utf8")
    (Path(out) / "game-sources.js").write_bytes(bundle)
    return hashlib.sha256(bundle).hexdigest()[:12]
