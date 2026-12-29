"""Refresh the offline source bundle from a local checkout of the documented build."""
from io import BytesIO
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
# Capture runtime source from the documented revision, never the working tree.
# Keep the complete contents of each file so citations and copied code match.
def git(*args, data=None):
    return subprocess.check_output(["git", "-C", str(checkout), *args], input=data)


paths = git('ls-tree', '-r', '--name-only', '-z', commit, '--', 'addons').decode().split('\0')
extensions = ('.sqf', '.cpp', '.hpp', '.ext', '.inc', '.cfg', '.xml')
paths = sorted(files | {p for p in paths if p.lower().endswith(extensions)})
requests = ''.join(commit + ':' + path + '\n' for path in paths)
stream = BytesIO(git('cat-file', '--batch', data=requests.encode()))
results = {}
for path in paths:
    header = stream.readline().split()
    if len(header) != 3 or header[1] != b'blob':
        raise ValueError(f"Missing source {path} at {commit}")
    text = stream.read(int(header[2])).decode('utf-8-sig')
    if stream.read(1) != b'\n':
        raise ValueError(f"Bad git object for {path}")
    if path.endswith("1.5.0-b455-full.txt"):
        # The wiki omits a product integration outside its scope.
        lines = text.splitlines(keepends=True)
        if "record for each casualty" in lines[20]:
            lines[20] = "\n"
        text = "".join(lines)
    if not text.strip() or 'batdok' in (path + text).lower():
        if path in files:
            raise ValueError(f"Unsupported source reference {path}")
        continue
    results[path] = text
dest = src / "game-sources.json"
dest.write_text(json.dumps({"commit":commit, "files":results}, indent=2, ensure_ascii=False) + "\n",encoding="utf8")
print(f"Bundled {len(results)} local source files for {commit[:8]}.")
