#!/usr/bin/env python3
"""Package the published wiki, including every local asset, for offline reading."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

DOCS = Path(__file__).resolve().parents[1] / "docs"


def package(output: Path, site: Path = DOCS) -> None:
    output = output.resolve()
    if output.is_relative_to(site.resolve()) or output.suffix.lower() != ".zip":
        raise ValueError("Choose a ZIP file outside the published site.")
    files = {path.relative_to(site).as_posix(): path
             for path in sorted(site.rglob("*")) if path.is_file()}
    if "index.html" not in files:
        raise ValueError("The published site needs index.html at its root.")

    # Use the deployed files unchanged. In particular, the local frames, fonts,
    # language packs and embedded source files must also work from file URLs.
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as temp:
        archive = Path(temp) / output.name
        with ZipFile(archive, "w") as bundle:
            for name, path in files.items():
                # Stable metadata keeps the archive independent of checkout time.
                entry = ZipInfo(name)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                bundle.writestr(entry, path.read_bytes(), ZIP_DEFLATED, compresslevel=7)
        with ZipFile(archive) as bundle:
            if bundle.namelist() != list(files):
                raise ValueError("The archive and site have different file lists.")
            for name, path in files.items():
                if bundle.read(name) != path.read_bytes():
                    raise ValueError(f"Offline copy differs at {name}")
        archive.replace(output)
    print(f"Verified {len(files)} files in {output.name} ({output.stat().st_size:,} bytes).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Destination ZIP file outside docs/")
    package(parser.parse_args().output)
