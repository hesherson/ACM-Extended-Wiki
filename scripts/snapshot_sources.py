"""Refresh the offline source bundle from a local checkout of the documented build."""
import json
from pathlib import Path
import re
import subprocess
import sys

src = Path(__file__).resolve().parents[1] / "src"
checkout = Path(sys.argv[1])
stats = json.loads((src / 'stats_sources.json').read_text(encoding='utf8'))
commit = stats["commit"]
files = {part["file"] for part in stats["sources"].values()}
for page in (src / "content").glob("*.html"):
    files.update(re.findall(r'/blob/' + commit + r'/([^"#]+)', page.read_text(encoding="utf8")))
# These modules build the source references in the equipment and settings tables.
for module in src.glob("*.py"):
    text = module.read_text(encoding="utf8")
    files.update(re.findall(r'(?<![\w/])(addons/[A-Za-z0-9_./-]+\.(?:sqf|cpp|hpp|xml))', text))
for module in ("infusion-levels.json","infusion-ranges.json","reference-data.json"):
    text = (src / module).read_text(encoding="utf8")
    files.update(re.findall(r'(?<![\w/])(addons/[A-Za-z0-9_./-]+\.(?:sqf|cpp|hpp|xml))', text))
# Keep generated references already recorded by the previous snapshot.
dest = src / "game-sources.json"
if dest.exists():
    files.update(json.loads(dest.read_text(encoding="utf8"))["files"])
results = {}
for path in sorted(files):
    source = subprocess.check_output(["git", "-C", str(checkout), "show", commit + ":" + path])
    text = source.decode("utf-8-sig")
    if path.endswith("1.5.0-b455-full.txt"):
        # The wiki omits a product integration outside its scope.
        lines = text.splitlines(keepends=True)
        if "record for each casualty" in lines[20]:
            lines[20] = "\n"
        text = "".join(lines)
    results[path] = text
dest.write_text(json.dumps({"commit":commit, "files":results}, indent=2, ensure_ascii=False) + "\n",encoding="utf8")
print(f"Bundled {len(results)} local source files for {commit[:8]}.")
