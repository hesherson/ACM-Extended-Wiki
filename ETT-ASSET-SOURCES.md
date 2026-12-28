# Tube depth illustrations

`src/img/menus/tube-deep.png` and `tube-back.png` are offline renders of the ACM Extended laryngoscopy interface. All artwork comes from `addons/acm_extended/ui/laryngo` in [B456](https://github.com/hesherson/ACM-Extended/tree/624a48b78748c9e30eee500095bb3a9e189f0cb3). B455 uses the same textures, placement functions and layer order.

The previous capture fixture supplied a tube depth without the tip position saved by `fn_laryngoPassTube.sqf`. On reopening, the fallback position exposed the distal tip above the mouth. These examples place the tip at the center of the vocal cords as defined in `fn_laryngoInit.sqf`.

1. Decode the full resolution PAA textures with the mod’s `tools/acme_paa.py` from development commit `99fc0e0374b8fbb1d4fe9ceba0854c1f646d0f7b`. Use their original alpha channels.
2. In a 1920 × 1080 viewport with background `#1f2122`, position each 2048 × 2048 head layer at (−64, 0). Follow the order in `config.cpp` with `cl1_pharynx`, `cl1_larynx`, `sh_palate`, `sh_cavity`, `sh_teeth` and `sh_lips`.
3. Use `ett_f8` for the deeper tube and `ett_f6` for the corrected depth. This example assumes an ideal frame of 6. For each frame, use `depth = (frame − 1) / 7` from `fn_laryngoTubeFrames.sqf`. Apply `fn_laryngoTubePose.sqf` with zero rotation. Relative to the head, the offset is `2048 × (0.4978 − 0.5035, 0.1367 − 0.2749 − 0.010 × depth)`, rounded to whole pixels. The shared head offset cancels out in this coordinate system.
4. Draw `tongue_mp1_1` last at the head position. The resting tongue hides the tip. Capture each viewport once, using the same preview bounds for both states.
