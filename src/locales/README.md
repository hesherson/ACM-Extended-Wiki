# Wiki languages

Select the flag beside the current language to switch languages. The picker saves the language code in this browser under `acmWikiLanguage`. Pages load the selected dictionary from the wiki, including when opened from disk. Missing translations fall back to the original text.

## Editing a translation

* Use the original English text as the key. Preserve capitalization and replace repeated spaces with a single space.
* Put the local display name for each medication in `medication-names.json`. Keep the English key and the card ID stable. British names live in `languages.js`. Check the list, comparison, glossary, Items and search using both the local and original names.
* For shared menus, edit `navigation.json` or `interface.json`. Each row follows the order in `LANGUAGES` in `build.py`.
* Put reviewed sentences, definitions, item purposes and search questions in `facts/de.json` for German or the corresponding file for another language. These entries take precedence over older corrections in `de-edits.json` and automatic wording in `guides/de.json`. Shared labels take precedence over all three.
* Read the surrounding instructions. For instance, a lead may refer to an ECG view or a cable. Name the correct one in the target language. Check the actual menu, the search result and the inline definition together.
* Keep numbered markers such as `[1]` and `[2]` in order. They stand for existing links, controls or formatted terms. Write plain text. Preserve quantities, units and game labels.
* Run `python build.py`, `python scripts/check_wiki.py` and `node scripts/check_locale_state.mjs`. Check the affected page in both languages. Commit the source files, generated pages and `docs/locales/` together.

## Translation sources

The interface uses a shared set of translated labels. Guide text includes automatic translations produced locally with [CTranslate2](https://github.com/OpenNMT/CTranslate2) and edited entries. The language menu identifies automatic translations. Verify wording against the English guide when reporting an error.

German, Spanish, French, Italian and Portuguese use [Helsinki NLP OPUS MT](https://github.com/Helsinki-NLP/Opus-MT) models via the CTranslate2 conversions for [German](https://huggingface.co/michaelfeil/ct2fast-opus-mt-en-de), [Spanish](https://huggingface.co/michaelfeil/ct2fast-opus-mt-en-es), [French](https://huggingface.co/michaelfeil/ct2fast-opus-mt-en-fr) and [Romance languages](https://huggingface.co/michaelfeil/ct2fast-opus-mt-en-ROMANCE). See the [original model credits](https://huggingface.co/Helsinki-NLP/opus-mt-en-de) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The remaining translations use [Argos Translate](https://github.com/argosopentech/argos-translate) models from the [language package mirror](https://huggingface.co/shethjenil/argostranslate). The published wiki contains text dictionaries. Readers need no translation software.
