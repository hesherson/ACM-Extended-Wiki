# Torso zones preview

This diagram uses development resources from ACM Extended commit `99fc0e0374b8fbb1d4fe9ceba0854c1f646d0f7b`. The colors distinguish the two regions on the medical menu. Wound locations and treatment effects are examples from the development build.

* `ace_body.png` is a lossless format conversion of `ace_medical_gui.pbo/data/body_image/background.paa` from ACE3 3.21.4 (Steam Workshop 463939057).
* The five `region_*.png` overlays are lossless format conversions of the corresponding `.paa` files in `addons/acme_torso/ui`. The mod's `tools/build_torso_zone_art.py` derives the fills, outlines and diaphragm from ACE3's `torso.paa` and `torso_s.paa`. The conversion uses `tools/acme_paa.py` from the same development commit.
* ACE3 copyright (C) 2015 Felix "KoffeinFlummi" Wiegand and contributors. See [the original license](ACE-LICENSE.txt) and [ACE3 medical GUI sources](https://github.com/acemod/ACE3/tree/v3.21.4/addons/medical_gui). The wiki is an independent project.

## Behavior

* `addons/acme_torso/functions/fn_tzBodyImage.sqf` and `fn_tzRegionOf.sqf` define the split, 512px body frame, 128 × 256px overlays, click bounds and selection. The two example fill colors come from ACE3's `medical_gui/initSettings.inc.sqf`. Dots, leader lines and labels belong to the wiki. The builder embeds the original PNGs in regions.svg so the zoom viewer works offline.
* `fn_tzInjuryList.sqf`, `fn_tzZone.sqf`, `fn_tzLabel.sqf`, `fn_tzRegionActions.sqf` and `addons/acme_torso/config.cpp` define the visible wound sites and action filters. Both regions still select ACE's Body.
* `addons/breathing/functions/fnc_performNCDLocal.sqf` and `addons/acme_torso/functions/fn_tzSideShare.sqf` determine the effect of a sided needle. The example assumes trapped air only on the casualty's right.
* `addons/acm_extended/config.cpp` and its functions `fn_aajtApply.sqf`, `fn_aajtOccludes.sqf`, `fn_aajtRemove.sqf` and `fn_pulsePerfusionProfile.sqf` define placement, occlusion and pulse checks.
