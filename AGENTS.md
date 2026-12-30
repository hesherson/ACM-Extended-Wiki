# ACM Extended Wiki

Read [DESIGN.md](DESIGN.md) before editing any guide, interaction, translation or layout. Follow it for every release. Preserve specific user corrections across updates.

## Editing

* Edit the source under `src/` or the generator in `build.py`. Rebuild the published files in `docs/` with `python build.py`. Never patch generated pages by hand.
* Confirm every game claim against the targeted release. Keep the guide, search destinations, real captures and offline source extracts in sync.
* Run the checks in `.github/workflows/wiki-check.yml`. Inspect the changed views on desktop and phone. Add regression coverage for each new pattern or bug.
* Deploy completed wiki updates by default once the checks pass, unless the user asks for a preview or to keep work local. Push the reviewed changes to `main`, then verify the live pages and offline download.

## Game captures

Before starting a game, check available physical memory and existing game processes. Leave existing sessions untouched. Enforce a hard memory cap from process startup, including child processes. Leave a generous reserve for the desktop and monitor it throughout. Stop only your own session if the reserve runs low. If a hard cap cannot be enforced, do not start the game.
