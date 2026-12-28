# ACM Extended Wiki design and writing standard

A player should be able to recognize an item, find its control and understand the result in one visit. These rules apply to every guide and release.

## Write for the player

* Start with the fact the player came for. Name the item, its purpose and the outcome. Give the exact control and location when the player needs to act.
* Explain what the player can see or hear, how to check it and what to do next. Name the body part, device, reading and condition. Replace “check depth” with the full name of the tube, where its marking appears and which action opens that view.
* Keep each sentence or caption to one complete thought. Write “Active LifeWarmer with controller lights on.” Cut introductions, repeats, filler, rhetorical questions and labels that merely restate a title. Reserve questions for search.
* Use short bullets for separate effects, exceptions and limits. Give each bullet one point. For example, separate the action slowdown, interruptions and distance limits under Direct Pressure. For ordered steps use small triangles and preserve the sequence in an ordered list. Keep a single short explanation as plain text.
* Write lists in the source using `ul.fact-list` or `ol.fact-list`. Keep the label in `dt` and put the list inside its `dd`. In option descriptions and glossary definitions use a newline between separate points.
* Match English headings, labels, bullets, nested lists and ordered steps in every language. Translate each point separately in `src/locales/facts` when the guide dictionary lacks it. Keep each condition, exception, number, unit and control with its original point. Preserve the order of numbered placeholders for links and actions. Never infer list boundaries from punctuation or merge steps to reuse an older paragraph.
* Teach the prerequisite first. For vascular access cover sizes, flow and tradeoffs, placement, verification, then fluids.
* Separate a fluid’s purpose, its contribution to the game’s volume and any conditions that change it. Explain delivery in the procedure guide. Link directly to it.
* Match the release, including exceptions, settings and failure conditions. Never infer game behavior from real medicine or from base ACM. Confirm the actual function and test unusual cases against it. Move internal variable names, equations, optional plots and embedded source into **Stats for Nerds**.
* Use natural words without discretionary hyphens. Preserve exact names such as AAJT-S, HPMK-I and PlasmaLyte-A, literal game text, code and signs in blood types. Use `>` between menu levels. No arrow characters.
* State one consequence at a time. Keep the value and its unit together. Distinguish the game default from a server override, a sample value or a training scenario.

## Find a skill

* Use the same title in the sidebar, article and search. Retain previous names as search aliases. A general skill query opens the playable action first. An exact option name opens that control.
* Include common descriptions players use for each symptom in all supported languages. Test the first result, Enter, returning with Back, and recovery after no match. Keep search history within its browser entry.
* Keep at least two complete shortcuts visible on a 390 × 844 phone. Show the search button in the phone header when the main search field scrolls away. Keep Start here in learning order, with the matching game image and a direct link to each skill. Show the next lesson only to readers following this path.
* Place the matching screenshot beside the steps it illustrates or directly after them at narrow widths. Keep text alternatives for small controls at least 44px tall. Balance short captions.

## Build for scanning

* Use Barlow Extra Bold for titles, Roboto for body text and Roboto Condensed for labels and controls. Let the shared styles handle title capitalization.
* Show one large page title, then one heading per section. Keep topic group names in the contents. Put procedure names and actions together in `item-line` inside the content indent. Let controls wrap below the name on phones.
* Use a `procedure-facts` definition list for labels such as Limit and Release. Give the labels their own accent colored column and align the explanations. On small screens put each label above its indented explanation. Keep labels free of trailing punctuation.
* Use the standard section heading with a thin vertical rule beside its content. Reset the line at the next title. Indent subordinate entries and align their wrapped lines. No horizontal strokes beside headings, separator lines between facts, rounded corners or visible anchor marks.
* Use a single vertical list as the default. Put the label on the left and align values to one column. Let the label sit above an indented value on small screens. Reserve columns for direct comparisons. Only use tables when readers benefit from comparing the same fields. Never break a short word to fit a column.
* Give nested lists a thin tree in the marker gutter. Attach each branch to the first line and stop at the last visible child. Keep parent lines continuous through open groups. Align wrapped text, allow room for reading checks and highlight the active branch on hover or keyboard focus. Keep the same grouping in the compact sidebar and the full outline. Preserve ordinary bullets for independent facts and triangles for steps.
* Reserve the Experimental Zone for features verified in a public development revision. Keep the release number on the regular guide and label the preview separately. Provide a direct link, translated instructions and a diagram or working example for each feature. Place the construction stripes outside the reading area and keep device colors intact. Exit restores the reader’s previous palette. Load expensive animations only when visible and respect reduced motion.
* Use one sidebar switch to enter and leave the Experimental Zone. Keep the title and subtitle optically aligned. Keep the eFAST simulator local, preserve the original controls and suspend rendering when the scan is hidden.
* Offer click, tap and keyboard zoom on pictures. Reveal the magnifier on hover or focus without moving the text. Open a menu capture on its original detail and allow zooming out to see the full screenshot. Keep navigation thumbnails and device controls independent of the picture viewer.
* Show medications immediately in one alphabetical list. Place the matching game icon in a fixed column beside each name. Use the same order in comparison menus. Search filters this list directly. Keep drug classes on the cards and searchable without grouping the list.
* Use a separate square panel for each medication. Keep the artwork to the left of the name, with the class and the labeled supply strength below the name. Make all comparison pickers searchable with the same names, icons, aliases and order as the medication list.
* Make the indication a heading. Place Route, Dose and Peak directly above their indented values. List shared indications as bullets above one grid only when every value and reference matches. On narrow screens, put each dose and peak under its route with visible labels. Keep the amount alone in bold with the exact volume in smaller muted text when known. Never infer a dose from vial size. Keep weight based amounts separate from fixed products and distinguish infusion rates from bag contents. Stack Effect and Caution in separate rows below the grid and align those rows across both cards. Leave control names and menu paths in procedure guides.
* Join quantities to abbreviated units. Write `5g/10mL`, `1mg/kg`, `120s`, `1min` and `10mins`. Preserve rate denominators such as `mg/min`, exact game labels and code. Make titles larger than body text. Compare cards side by side, with matching sections aligned and both selectors visible.
* Start Items with collapsed categories and counts. Alphabetize category names in the selected language and item names within each category. Use the same order in the filters and comparison menus. Sort sizes numerically and keep the best search matches first. Search and filters open the matching categories. Clearing them restores the reader’s choices. Direct item links reveal the category and the item.
* Exclude dressings supplied only by ACE from the catalog, search and menu previews. Keep ACM:E dressings, including Combat Gauze and Elastic Wrap.
* Preview each item category with up to four distinct inventory pictures. Keep a fixed width for the fan so titles stay aligned. Show only matching pictures while filtering. Keep the count on one line and the whole heading clickable.
* In Items put the picture and exact inventory name in the summary. Expand the purpose, variants, guide and locations directly below. Reserve the dialog for comparisons. Preserve filters, selections and open rows on Back.
* Use the same leading triangle on expandable rows, topics and option lists. Rotate it from right to down when open. Let readers open several rows at once. Support the keyboard and reduced motion. Move the device outline, leader and dot together. Fade in briefly and glide from the current position when the pointer changes targets.
* Show the highlighted setting, default, scope and explanation together. Keep the screenshot and explanation side by side on desktop. Stack them on phones. Preserve zoom and a text alternative. Test long names, selection changes and the shortest supported phone.
* Start Tempus and Ventway with their interactive tours. Allow touch, keyboard and generous hover targets. Outline each guided stop. In Explore keep controls neutral until the reader points at one. Play must follow the startup sequence and wait for each screen. Manual input pauses playback and opens Explore. Keep Play visible with the saved position. Return to the same step, screen and outline with the remaining reading time. Start the volume at 15% and keep mute reversible. Keep waveform proportions accurate when resizing.
* Link every main section title directly in the guide contents. Start with all groups expanded on the right. When the right column folds, put the same section links under the current guide on the left. Keep Contents accessible above the article on phones. Highlight the current skill as the reader scrolls.
* Keep the topic list at the screen edge. Place the build under the brand and above search. Allow multiple topics to stay open. Use stable gutters, leading rotating triangles and visible reading progress. Give every guide its full section tree on desktop and mobile. Use the arrow to show its sections and the name to open it. Keep every subentry continuous with named anchors.
* Use the existing slate and teal palette and black and red night theme. Keep link text at full contrast. Use a 1px dotted underline at 42% opacity, then a solid 2px underline on hover or keyboard focus. Preserve high contrast, visible keyboard focus and readable tap targets. Respect reduced motion. Home motion must pause during search and on request.

## Show the real game

* Name the action exactly. Use `<span class="game-action" data-no-glossary>Open Airway View</span>`. Omit brackets. Set actions in bold white Roboto Condensed on black at 108.5% of the surrounding text size. Mark keys with `kbd`. Use LMB, RMB and MMB with the corresponding mouse icon.
* Pair instructions with the matching game menu close up. Show the selected row and enough context to locate it. Keep the original available for enlargement. Capture missing views in a memory capped session. Record the source build and verify reused images still match the control.
* Set real image dimensions before first paint. Show the final selected content on entry with a subtle fade. Never reveal a previous selection while preparing the next one.
* The globe changes language in place and remembers the choice in this browser. Use native language names. Keep the same section, filters, open rows and comparisons. Bundle translations for offline use and identify automatic wording in the picker. Preserve exact game labels, code, values and units.

## Translate the meaning

* Read each instruction with its heading, control and result. Write the phrase a player would actually use in that language. Check who acts, what changes, the conditions, and whether the effect is possible or certain.
* Translate the whole thought around a link or button. A litter carries a casualty. A pupil is part of the eye. Drawing a dose fills a syringe. Match terms to the procedure and check the translated item description, search question and glossary entry together.
* Use the same translated points in the glossary and its popups. Keep the game text players must recognize intact. Check number agreement, units, negation and the order of steps in the rendered page.

## Before publishing

1. Review the targeted release and update the build label, source extracts, screenshots, search aliases and related guides together. Preserve existing anchors.
2. Run `python build.py`, `python scripts/check_wiki.py` and `python scripts/check_standards.py`. Run the browser checks listed in [the workflow](.github/workflows/wiki-check.yml).
3. Verify the modified views at 320, 390, 820, 1200, 1440 and 1920 pixel widths. Check a short phone, normal zoom, night mode, reduced motion, keyboard use, touch, print and the offline build. Test search, links, Back, default selections, both sides of a comparison and long values.
4. Check each new screen for split words, horizontal overflow, clipped controls, mismatched labels, flashing content and movement after load. Add a regression test for every fix. Treat a correct result with an unclear path as unfinished.
