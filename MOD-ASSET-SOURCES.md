# ACM Extended v1.5 game captures

The 22 WebP files in `src/img/game/` are 1920 × 1080 Arma 3 screenshots. CSS focuses some inline previews on the controls. Selecting a preview opens the full frame and shows the capture build.

| Capture | Files | Subject |
| --- | --- | --- |
| Testing Zone B451 | examination, pressure, gloves, oxygen, bagging | Exam menu, direct pressure, gloves, oxygen cylinder and BVM |
| Testing Zone B451 | iv-tray, y-set, clamp | IV placement, transfusion menu and roller clamp |
| Testing Zone B451 | lifepak, tempus, seal, scope, emma, ventway | Monitors, airway, chest and ventilation controls |
| Testing Zone B451 | wrap, card, tow, carrier, sked | HPMK-I, SKED and Talon II |
| LifeWarmer test B455 | warmer-off, warmer-on, warmer-battery | Staged and running controllers and battery |

The [v1.5.0 B455 source](https://github.com/hesherson/ACM-Extended/tree/33f73f1a6118d9eedab187add803bf29eb6632b2) defines the procedures. The IV viewer reuses the original 15 frames of the 18G catheter.

## B456 Circulation settings

The four original 1920 × 1080 captures in `src/img/options/circulation1.png` through `circulation4.png` show the Server tab in [v1.5.0.1 (B456)](https://github.com/hesherson/ACM-Extended/tree/8c0955b0bd28c5fb8ce591a54eacd0e312a22f8a). The second view contains all nine new CPR settings. Row positions, scroll offsets and defaults come from the same session. The other addon screenshots are from B455.

## B455 menu captures

The 1920 × 1080 PNG files in `src/img/menus/` show the game interface. Controlled scenarios on B455 produced these additional views.

| Files | Subject |
| --- | --- |
| `pupil_normal`, `pupil_slow`, `pupil_unequal`, `pupil_one`, `pupil_both` | Five pupil exam reports in the head injury guide |
| `vent_disconnect` | Disconnect alarm in the Ventway troubleshooting section |
| `mount-pro`, `mount-ls` | Matching Tempus devices in the field mount interaction |
| `drag-straps`, `body-bag` | Transport interactions |

The home background reuses eight inventory images from the item directory. CSS moves the images without altering the source files.

## Fluid inventory art

The whole blood, plasma and saline icons in `src/img/mod/fluid_*.png` are exports of the ACE medical treatment inventory artwork. The fresh blood and PlasmaLyte-A icons come from the B455 circulation and ACME item textures. The wiki displays the five icons in fixed size slots.

## Mod artwork and IV controls

Original game textures from [hesherson/ACM-Extended](https://github.com/hesherson/ACM-Extended/tree/abf6253d4876b4a7a5563f84a3b060de53a0290d), revision `abf6253d4876b4a7a5563f84a3b060de53a0290d`.

PAA textures were decoded to PNG without recoloring or redrawing. Transparent margins were removed; every catheter frame uses the same crop rectangle to preserve alignment. Vial artwork can show manufacturer text that differs from the configured game concentration. The written medication reference remains authoritative for the game.

The slideshow uses the 18G, 15-degree-left sequence. It represents the catheter stages, not a screenshot of the entire in-game interface. Other gauges share the described advance, thread and retract controls.

| Website image | Original repository path |
| --- | --- |
| `vial_calcium_gluconate_ca.png` | `addons/acm_extended/ui/items/vial_calcium_gluconate_ca.paa` |
| `vial_ceftriaxone_ca.png` | `addons/acm_extended/ui/items/vial_ceftriaxone_ca.paa` |
| `vial_epinephrine_1_10000_ca.png` | `addons/acm_extended/ui/items/vial_epinephrine_1_10000_ca.paa` |
| `vial_midazolam_ca.png` | `addons/acm_extended/ui/items/vial_midazolam_ca.paa` |
| `vial_norepinephrine_ca.png` | `addons/acm_extended/ui/items/vial_norepinephrine_ca.paa` |
| `vial_propofol_ca.png` | `addons/acm_extended/ui/items/vial_propofol_ca.paa` |
| `vial_rocuronium_ca.png` | `addons/acm_extended/ui/items/vial_rocuronium_ca.paa` |
| `vial_sugammadex_ca.png` | `addons/acm_extended/ui/items/vial_sugammadex_ca.paa` |
| `iv_catheter_18g_15_left_frame_00_ready_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_00_ready_ca.paa` |
| `iv_catheter_18g_15_left_frame_01_bevel_contact_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_01_bevel_contact_ca.paa` |
| `iv_catheter_18g_15_left_frame_02_bevel_half_cross_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_02_bevel_half_cross_ca.paa` |
| `iv_catheter_18g_15_left_frame_03_bevel_crossed_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_03_bevel_crossed_ca.paa` |
| `iv_catheter_18g_15_left_frame_04_catheter_tip_cross_flash_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_04_catheter_tip_cross_flash_ca.paa` |
| `iv_catheter_18g_15_left_frame_05_assembly_advance_flash_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_05_assembly_advance_flash_ca.paa` |
| `iv_catheter_18g_15_left_frame_06_insertion_endpoint_flash_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_06_insertion_endpoint_flash_ca.paa` |
| `iv_catheter_18g_15_left_frame_07_catheter_thread_20_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_07_catheter_thread_20_ca.paa` |
| `iv_catheter_18g_15_left_frame_08_catheter_thread_40_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_08_catheter_thread_40_ca.paa` |
| `iv_catheter_18g_15_left_frame_09_catheter_thread_60_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_09_catheter_thread_60_ca.paa` |
| `iv_catheter_18g_15_left_frame_10_catheter_thread_80_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_10_catheter_thread_80_ca.paa` |
| `iv_catheter_18g_15_left_frame_11_catheter_thread_100_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_11_catheter_thread_100_ca.paa` |
| `iv_catheter_18g_15_left_frame_12_button_press_retract_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_12_button_press_retract_ca.paa` |
| `iv_catheter_18g_15_left_frame_13_needle_captured_withdraw_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_13_needle_captured_withdraw_ca.paa` |
| `iv_catheter_18g_15_left_frame_14_catheter_hub_only_ca.png` | `addons/acm_extended/ui/iv/18g/15_left/iv_catheter_18g_15_left_frame_14_catheter_hub_only_ca.paa` |
| `vial_adenosine_ca.png` | `addons/circulation/ui/vial_adenosine_ca.paa` |
| `vial_amiodarone_ca.png` | `addons/circulation/ui/vial_amiodarone_ca.paa` |
| `vial_atropine_ca.png` | `addons/circulation/ui/vial_atropine_ca.paa` |
| `vial_calciumchloride_ca.png` | `addons/circulation/ui/vial_calciumchloride_ca.paa` |
| `vial_epinephrine_ca.png` | `addons/circulation/ui/vial_epinephrine_ca.paa` |
| `vial_ertapenem_ca.png` | `addons/circulation/ui/vial_ertapenem_ca.paa` |
| `vial_esmolol_ca.png` | `addons/circulation/ui/vial_esmolol_ca.paa` |
| `vial_fentanyl_ca.png` | `addons/circulation/ui/vial_fentanyl_ca.paa` |
| `vial_ketamine_ca.png` | `addons/circulation/ui/vial_ketamine_ca.paa` |
| `vial_lidocaine_ca.png` | `addons/circulation/ui/vial_lidocaine_ca.paa` |
| `vial_morphine_ca.png` | `addons/circulation/ui/vial_morphine_ca.paa` |
| `vial_ondansetron_ca.png` | `addons/circulation/ui/vial_ondansetron_ca.paa` |
| `vial_txa_ca.png` | `addons/circulation/ui/vial_txa_ca.paa` |

Controls checked in `config.cpp` and `fn_ivMinigameInit`, `Click`, `Tick`, `GrabNeedle`, `GrabPad`, `GrabBand`, `InsertStart`, `InsertAdvance`, `Scroll`, `Retract`, `StickSuccess`, `LineConnect` and `Done`. All refer to the pinned revision above. No game code was modified.


The current slideshow groups frames 01–06 as a continuous insertion scene and omits the unused LINE instruction at the site owner’s request. The original frame artwork remains unchanged.

# Suction and trauma asset provenance

Repository: hesherson/ACM-Extended

Verified source revision: 21f86948b8a03507146297742ea84983987d5be1

The 10 stock ACM icons were converted directly from the provided ACM-main archive. Their Git blob SHA-1 values were verified identical to this revision. Yankauer artwork was fetched as base64 from GitHub and decoded. All PNGs use paa2png.py without visual edits. Audio files are original bytes, with browser-native controls and no autoplay.

| Wiki asset | Source path | Git blob SHA |
|---|---|---|
| `img/trauma/accuvac.png` | `addons/airway/ui/accuvac_ca.paa` | `fc793931fe5b8bb42e0be9aff2c3e55b7cc202ce` |
| `img/trauma/suction-bag.png` | `addons/airway/ui/suctionbag_ca.paa` | `f559c8209499434979a9bb3a7817d6dcde369c14` |
| `img/trauma/chest-seal.png` | `addons/breathing/ui/chestseal_ca.paa` | `dd3cfd85cb3aeda11c30f7d20c9676c8ee5aa2bf` |
| `img/trauma/chest-tube-kit.png` | `addons/breathing/ui/chestTubeKit_ca.paa` | `5d7c9ebd56075b844323432fac6ff89e2a0e7c31` |
| `img/trauma/thoracostomy-kit.png` | `addons/breathing/ui/thoracostomyKit_ca.paa` | `8fce442b5b720503d8be2ce4e7c5ca1ebf158e62` |
| `img/trauma/pressure-bandage.png` | `addons/damage/ui/pressurebandage.paa` | `c54f6c74a00c35e827df9cef8cd0ed137aca5676` |
| `img/trauma/needle-decompression.png` | `addons/breathing/ui/ncdkit_ca.paa` | `19f57fb6472b322a36dcf7ea74509d777fea716b` |
| `img/trauma/stethoscope.png` | `addons/breathing/ui/stethoscope_ca.paa` | `37c19387c5c5d75c2a9cf593dc8837d194706daf` |
| `img/trauma/bvm.png` | `addons/breathing/ui/bvm_ca.paa` | `9c93d94350650740f0c62f1b6e5c1e608b68616c` |
| `img/trauma/igel.png` | `addons/airway/ui/igel_ca.paa` | `86359535d7dba60fb4b31104eb1d9eb448425219` |
| `img/trauma/yankauer.png` | `addons/acm_extended/ui/laryngo/suction/clear_00.paa` | `e222f265ba95e37f45eebda9f1cfbb79ba3b86cc` |
| `audio/suction.ogg` | `addons/acm_extended/sound/suction.ogg` | `71bc6ed8d48e33b82175874f1554a0cc09183738` |
| `audio/manual_suction_sfx.ogg` | `addons/acm_extended/sound/manual_suction_sfx.ogg` | `402e55548ca7280505cf27f81f772cabf4acb65c` |
| `audio/suction_off_sfx.ogg` | `addons/acm_extended/sound/suction_off_sfx.ogg` | `94aae7255d97b4d890be028d925b76a86593bacf` |

Suction audio registrations: config.cpp CfgSFX.ACM_Suction_SFX references suction.ogg; CfgSounds.ACME_ManualSuction references manual_suction_sfx.ogg; CfgSounds.ACM_Suction_Off references suction_off_sfx.ogg. fn_suctionDevice.sqf selects these classes for ACCUVAC/manual profiles; fn_suctionSfxStart.sqf starts the ACCUVAC sound source; fn_suctionBulb.sqf dispatches the manual sound on squeeze.

Controls verified in fn_laryngoClick.sqf, fn_laryngoSuction.sqf, fn_laryngoSuctionPin.sqf, fn_suctionSelectDevice.sqf and fn_suctionOpen.sqf. Added airway source-note links pin these files to the verified revision. fn_suctionPhysiologyTick.sqf supports the brief reference to oxygenation cost, without converting the game's exposure grace to real treatment guidance.

The S-path animation is an illustrative motion guide: 4.2s sweep,1s pause,.6s fade,.7s reset. It does not reproduce the game collision geometry. Tip art is anchored at the source profile UV .5703,.02539. Motion pauses offscreen or when the document is hidden; reduced-motion renders a static full path. Audio only starts from user playback controls. The original EMMA GIF remains as an instrument illustration.

Reusable trauma PNGs: pressure-bandage.png for bleeding control; chest-seal.png/needle-decompression.png/chest-tube-kit.png for chest injury; bvm.png for respiratory support; stethoscope.png for assessment. All icon assets are 256px square; Yankauer sprite is 2048x4096.


## Access decision guide review

The decision guide was checked separately against revision `21f86948b8a03507146297742ea84983987d5be1`. Its article links identify the exact functions for gauge limits, anatomical targets, vesicant leakage, upstream punctures and prepared-set occupancy. Upper IV and EJ sites are not described as immune to vesicant injury. IO is described as avoiding the peripheral IV leakage model in this delivery path, without claiming universal immunity to every complication.

## Supplied interface screenshots and expanded references

The following original user-supplied screenshots are copied unchanged:

| Site asset | Supplied file | Purpose |
| --- | --- | --- |
| `src/img/zeus/place-blood-fridge.png` | `1aa88334-b853-4d0a-a81f-8041a8e85af5.png` | Fridge placement controls |
| `src/img/zeus/blood-fridge-contents.png` | `500e0482-cc5e-4c14-9283-2dcde895fcd0.png` | Fridge stock and regeneration display |
| `src/img/debug/debug-menu.png` | `cc3cb3ba-7dc2-47f0-9b64-4b1726642876.png` | Complete debug reference |

The Zeus, debug, capnography, pulse-oximeter and repeat-blast additions were checked at `21f86948b8a03507146297742ea84983987d5be1`. Each article links the relevant source files. Capnography uses the four normalized game morphology functions, with explicitly selected example time/CO₂ values rather than a prediction of a patient's measured result. The supplied debug screenshot records v1.2.1; older article reviews retain their individual source revisions.

The IV display now combines advancing frames 01–06 and threading frames 07–11 into two continuous scenes. Six total scenes use seven-second intervals and a shared visual progress clock. The suction schematic now sweeps from bottom to top with four horizontal turns. The unchanged game artwork is combined with original website animation code.

## Chest seal burping and pneumothorax recovery

Gameplay and artwork reviewed against `hesherson/ACM-Extended` main commit `dd50edf34497588d473ffe3c70797f2eaa52f6f8` (14 September 2026).

The ten original burping textures are decoded from PAA DXT5 and exported as transparent PNG at 1024 × 1024 for the website (original mip: 2048 × 2048). No replacement artwork is generated. The flat seal reuses `src/img/trauma/chest-seal.png` from the original ACM chest seal inventory texture.

| Website PNG | Original PAA | Verified Git blob SHA |
| --- | --- | --- |
| `src/img/chest-seal/chest_seal_burp_left_frame_01_ca.png` | `addons/acm_extended/ui/chest_seal/burp_left/chest_seal_burp_left_frame_01_ca.paa` | `400e23931534f756a8c766b2239152e3cdaa2f8e` |
| `src/img/chest-seal/chest_seal_burp_left_frame_02_ca.png` | `addons/acm_extended/ui/chest_seal/burp_left/chest_seal_burp_left_frame_02_ca.paa` | `b8da50322fb26917f64df80171cc5dbaa87502d8` |
| `src/img/chest-seal/chest_seal_burp_left_frame_03_ca.png` | `addons/acm_extended/ui/chest_seal/burp_left/chest_seal_burp_left_frame_03_ca.paa` | `d291766b03e16a1bf117999a698d14ef78728497` |
| `src/img/chest-seal/chest_seal_burp_left_frame_04_ca.png` | `addons/acm_extended/ui/chest_seal/burp_left/chest_seal_burp_left_frame_04_ca.paa` | `5045b183e499e96537d7d37965db7e07facc7511` |
| `src/img/chest-seal/chest_seal_burp_left_frame_05_ca.png` | `addons/acm_extended/ui/chest_seal/burp_left/chest_seal_burp_left_frame_05_ca.paa` | `88000c84c6e76446ff3017c495f89eb59d2d1a17` |
| `src/img/chest-seal/chest_seal_burp_right_frame_01_ca.png` | `addons/acm_extended/ui/chest_seal/burp_right/chest_seal_burp_right_frame_01_ca.paa` | `56b897fe823be1d91a79ba01fb2d90540aa37ceb` |
| `src/img/chest-seal/chest_seal_burp_right_frame_02_ca.png` | `addons/acm_extended/ui/chest_seal/burp_right/chest_seal_burp_right_frame_02_ca.paa` | `675706d91bda64764363fb3ed183913b347b52de` |
| `src/img/chest-seal/chest_seal_burp_right_frame_03_ca.png` | `addons/acm_extended/ui/chest_seal/burp_right/chest_seal_burp_right_frame_03_ca.paa` | `1497d218aa816f5d3dbabdf71c4bcfc21b211a13` |
| `src/img/chest-seal/chest_seal_burp_right_frame_04_ca.png` | `addons/acm_extended/ui/chest_seal/burp_right/chest_seal_burp_right_frame_04_ca.paa` | `c0b2562ef8dbd20dd45211ac7a06c7f77877b277` |
| `src/img/chest-seal/chest_seal_burp_right_frame_05_ca.png` | `addons/acm_extended/ui/chest_seal/burp_right/chest_seal_burp_right_frame_05_ca.paa` | `3596e7ea900a466f453d467b962d71b55840ece2` |

The animation blends consecutive original frames and uses smoothstep easing for lift and reseating. It is a wiki viewing aid: the game uses one mouse wheel notch per frame and holds the selected frame until more input. Full lift at frame 5 is required to trigger the burp. Both original corner sequences are selectable.

Reference files: `fn_chestSealScroll.sqf`, `fn_chestSealRender.sqf`, `fn_chestSealTick.sqf`, `fn_chestSealOcclusionTick.sqf`, `fn_ptxContext.sqf`, `fn_ptxStep.sqf`, `fn_ptxTreat.sqf`, `fn_ptxPublish.sqf`, `fn_ptxInjury.sqf`, `XEH_preInit.sqf`, `fn_ventDriveTick.sqf`, `fn_ventOxygenation.sqf`, `fnc_updateLungState.sqf`, `fnc_fullHealLocal.sqf` and `fn_registerClinicalLifecycleRuntime.sqf`.

The documentation distinguishes leak settling from drainage, pressure relief and residual collapse. Current source preserves a residual floor after burping, needle decompression and an open finger tract; tube treatment clears this floor. Full heal is separate. A dry treated wound has no mandatory seal clog timer. The 600-second setting is a normalized leak settling scale and the 60-second stability interval does not cure PTX.

Background citation for the reason to vent and reassess a sealed chest injury: [Butler et al., CoTCCC chest seal rationale](https://pubmed.ncbi.nlm.nih.gov/24048995/). The on-page instructions and timing describe the game.

Verification: Node syntax and browser checks for lifting/lowering pause-resume without phase flips, range seek and resume, both corners, loaded assets, reduced motion and no component overflow at 390, 1905 and 5120 pixels.

## Cardiac monitor examples

All 13 rhythm strips use native and custom waveform formulas checked against `hesherson/ACM-Extended` commit `dd50edf34497588d473ffe3c70797f2eaa52f6f8`:

- `addons/circulation/functions/fnc_displayAEDMonitor_generateEKG.sqf`: native shapes and display noise
- `addons/acm_extended/functions/fn_genRhythmEKG.sqf`: active custom sampler
- `addons/circulation/functions/fnc_handleAED.sqf`: beat timing and AFib variability
- `addons/circulation/Defibrillator_defines.hpp`: `HR_COLOR {0,1,0,1}`, reproduced as `#00ff00`

Each static SVG contains 201 samples at 30 ms, extending the monitor window to six seconds. AFib uses fixed example intervals within the game scheduler bounds. Torsades shows its established appearance after the entry transition. Motion, CPR and electrode-contact artifacts are omitted for clarity. Vertical deflection is relative and positive upward, not a calibrated mV measurement. Inspection interpolates between displayed samples. Perfusing and pulseless VT share the ventricular morphology; pulse status is explained separately in each block.

## Remaining medication images and infusion dose ranges

Revision: `488a5e54efd10e5289245bcb2f7db7a40bbabcb0`. Eleven additional original PAA assets were decoded to PNG without recoloring or redrawing. Existing uploaded ACM files were verified against the current Git blob hash; the remaining files were fetched from the same pinned revision.

| Card or use | Original repository path | Git blob SHA |
| --- | --- | --- |
| Ammonia inhalant | `addons/circulation/ui/inhalant_ammonia_ca.paa` | `37b3eaa470d72ee91fee9731c8eb06fb4d06bfcc` |
| Dimercaprol, legacy only | `addons/circulation/ui/ampule_dimercaprol_ca.paa` | `bb299e81d1951c94b7eaf703e063546ee88154fe` |
| Esketamine | `addons/acm_extended/ui/items/esketamine_in_ca.paa` | `39282d3d8ac2246f06cfb3337142e7ee4d24e1c8` |
| Fentanyl lozenge | `addons/circulation/ui/lozenge_fentanyl_ca.paa` | `4d3eded935e4db6719dec7138da4818d2db12a17` |
| HTS 3% | `addons/acm_extended/ui/items/htsiv_ca.paa` | `a1878939c43a280ec21b6f2a81adc23006fe9de8` |
| Magnesium sulfate | `addons/acm_extended/ui/items/mgbag_50ml_iv_ca.paa` | `d7a8da70aa70c1fcd70d00a0babbea5dae83dbe3` |
| Mannitol | `addons/acm_extended/ui/items/mannitolbag_iv_ca.paa` | `4f9d222656c856a6e073714bb404fe201d90e944` |
| Naloxone | `addons/circulation/ui/spray_naloxone_ca.paa` | `240f1292adf975076bef8a4b01884c1994f849eb` |
| Paracetamol | `addons/circulation/ui/paracetamol_singlepack_ca.paa` | `5e36443ecdb9f96463a24a7bd3842515eb547d21` |
| Penthrox | `addons/circulation/ui/inhaler_penthrox_ca.paa` | `3c55ff02b2ffe2a9330e56e60b51b325be101a5a` |
| Esmolol premix | `addons/acm_extended/ui/items/esmololbagiv_ca.paa` | `1bd8cca892abd5dc2df3328631abb71211519474` |
| Hyaluronidase and phentolamine shared icon | `addons/acm_extended/ui/items/vial_norepinephrine_ca.paa` | `44a5632f305c9280710d2acef2c0b58b32da1e5f` |

`config.cpp` assigns the norepinephrine picture to both hyaluronidase and phentolamine. The wiki mirrors that choice and warns readers to use the card label rather than the printed art. The unavailable Dimercaprol notice follows the site owner’s instruction; retained legacy source classes and artwork are not presented as proof that the medication is available.

The B456 medication cards use the 13 saline mixes, four premixes and spiked propofol bottle from the infusion registry. The cardiac epinephrine syringe uses a separate source. For each example in `src/med_infusions.py`, divide the clamp readout in drops per minute by the drop set in drops per mL. Multiply by the drug amount divided by final volume. The calculator assumes uninterrupted delivery.

The saline editor reads the stock strength from each reference amount and syringe draw. B456 supplies normal saline in 50mL, 100mL, 250mL, 500mL and 1000mL bags. The amount field represents the total added across draws. See `fn_initMedicationRegistry`, `fn_infusionDrawResolve` and `fn_infusionRegisterCore`. Each draw contributes liquid as well as medication. Fixed premixes and the spiked bottle retain their packaged concentrations.

The norepinephrine and magnesium examples use the attainable drip steps inside their rate ranges. A bag with only a reference dose retains the original example rate as its mix changes. The wheel selects the nearest available step. Warnings distinguish examples outside the clamp limits from ranges between steps. The displayed rates are rounded only after computing flow.

The wiki suggests corrections for mixes outside the clamp range. It checks other sets and bag sizes and solves for syringe volume at each attainable drip rate. It verifies each candidate against the same concentration and wheel logic. A medication change gives the new total amount for the mix. The suggestion is a wiki calculation using B456 defaults.

Locking both supplies solves for the total syringe volume in a fresh bag. For each B456 drip step, divide the target rate times the saline volume by the difference between the stock delivery rate at that step and the target rate. Skip steps where that difference is zero or negative. Check the neighboring 0.01mL draws against the final bag volume and actual wheel position. The search favors small rate errors and amounts close to the reference mix. Maintenance estimates and rate bands allow multiple draws. A reference dose alone never warrants increasing the total just to reproduce an example rate. The locks and the proposed changes are wiki controls.

For ketamine, midazolam and propofol, the card estimates the steady rate that sustains the default game threshold after induction. At 83kg, multiply the IV induction equivalent by 1.2/7 and divide by the integrated clinical effect in minutes. See `fn_sedationThreshold`, `fn_sedationActive`, `fn_sedationComponents`, `fn_medicationKineticEffect` and `fnc_getMedicationEffect`. The game sums individual deliveries. Recent doses, other drugs and mission settings can change the result. The serum explorer models a separate quantity.

B456 scales the ketamine and propofol estimates relative to 83kg. Midazolam uses a fixed effect. The default clamp rounds 120 times the squared open fraction to 5gtt/min steps. For a target rate, round the required flow up to the next attainable step and use the inverse curve for the wheel position. See `fn_clampPositionToDrops` and `fn_dropsToClampPosition`. The matching frame and wheel in `src/img/mod/` come from `addons/acm_extended/ui/roller_clamp_bg.paa` and `roller_clamp_whl.paa` at `8c0955b0bd28c5fb8ce591a54eacd0e312a22f8a`.

Infusion ranges are authored in `src/infusion-ranges.json` and rendered into static HTML by `src/infusion_guide.py`. The renderer links the exact source for each medication. Key audits include initialized drug physiology values, the circulation loop, native medication configuration, active family toxicity, conditional instability, drug interactions, sedation components and osmotherapy. Amiodarone’s initialized fast-rate onset is 25 mg/min (not its 20 mg/min fallback); magnesium’s is 800 mg/min (not its 300 mg/min fallback). The generalized debug PK bands are display-only.

Derived steady rates use the implemented clearance: esmolol 3.5 L/min and lidocaine 0.40 L/min, with lidocaine shock ×0.6 and esmolol ×0.7 modifiers. Calcium salt rates divide the shared elemental thresholds by 0.273 for chloride or 0.093 for gluconate. These are model calculations, not clinical dosing limits. References and danger notes explicitly distinguish rate, active effect and accumulation.

## Syringe images for preparation examples

Revision: `98d18bb3f60dc9be8cdaf4a43419bb57483c3a3f`. The supplied ACM archive contains the same eight syringe PAA assets as this revision of `hesherson/ACM-Extended`; each local file was checked against its Git blob SHA before conversion. `paa2png.py` decodes the original DXT5 mipmap. The PNGs retain their original size, transparent canvas and partial barrel transparency without cropping, recoloring or replacement artwork.

All PNGs are in `src/img/syringes/`. Component images are 1024 × 1024 RGBA; assembled inventory images are 256 × 256 RGBA. Their combined size is approximately 113 KiB.

| Website PNG | Original repository path | Verified Git blob SHA |
| --- | --- | --- |
| `syringe_10_backbit_ca.png` | `addons/circulation/ui/syringe/syringe_10_backbit_ca.paa` | `e44bfe0706cabdcd2ac2378cc09b33d55e25d528` |
| `syringe_10_barrel_ca.png` | `addons/circulation/ui/syringe/syringe_10_barrel_ca.paa` | `493d1feb959687c63dd345ac09888e94745ad90b` |
| `syringe_10_plunger_ca.png` | `addons/circulation/ui/syringe/syringe_10_plunger_ca.paa` | `836b45eff6a3f53939c916e7689d4575ff4891fc` |
| `syringe_1_backbit_ca.png` | `addons/circulation/ui/syringe/syringe_1_backbit_ca.paa` | `3c005857298ad65a8bff69ebdc4a7e1efb5e55d0` |
| `syringe_1_barrel_ca.png` | `addons/circulation/ui/syringe/syringe_1_barrel_ca.paa` | `dbf9d30d6f5778217446e17ba90f40b20d2cd212` |
| `syringe_1_plunger_ca.png` | `addons/circulation/ui/syringe/syringe_1_plunger_ca.paa` | `c9245a7a752d2f322d91e380791343acc069b52f` |
| `syringe_10_ca.png` | `addons/circulation/ui/syringe_10_ca.paa` | `5e95f0a7dd5b133de43079ed45ea680c48abdc18` |
| `syringe_1_ca.png` | `addons/circulation/ui/syringe_1_ca.paa` | `8ea08b16fba2f0a1209855039add64d6b2af590d` |

Layer composition keeps the backbit fixed behind the plunger and the barrel fixed in front. Full 10 mL plunger travel is 256 pixels on the original 1024-pixel canvas, calculated from the native 10.5-unit travel divided by the 42-unit image height. The 1 mL travel is approximately 248.69 pixels, following the carousel's 10.2/10.5 scale. The plunger moves downward from the zero-volume position as the syringe fills. A viewport must allow room below the original square so the fully withdrawn thumb rest is visible.

Geometry was checked against the same revision's `SyringeDraw_Dialog.hpp`, `SyringeDraw_defines.hpp` and `fn_skCarouselRender.sqf`. The images show original game equipment; any website dose markers or fill colors are explanatory overlays. All eight decoded PNGs were inspected visually.

## Ventway Sparrow

The Ventway tour uses the [B455 panel textures](https://github.com/hesherson/ACM-Extended/tree/33f73f1a6118d9eedab187add803bf29eb6632b2/addons/acm_extended/ui/vent) for the housing, dial and screen icons. The oxygen icon comes from the breathing addon. The original PAA textures were decoded with ImageToPAA and stored as lossless WebP with transparency. The existing in game screenshot remains in the setup instructions. Values in the interactive panel are illustrative.

## Experimental Zone

The previews use [development revision 99fc0e03](https://github.com/hesherson/ACM-Extended/tree/99fc0e0374b8fbb1d4fe9ceba0854c1f646d0f7b). The [torso texture notes](src/experimental/torso/SOURCES.md) describe the source artwork and license.
The eFAST tab embeds a local copy of the [eFAST Ultrasound Simulator](https://efast.polybius.host/). The simulator scripts, rib map and fonts match the original website. The layout switches to two columns at 681px of space beside the sidebar. The wiki supplies the palette, sizing and visibility controls separately. See [the simulator credits](src/experimental/efast/simulator/CREDITS.txt) for the DBCLS BodyParts3D attribution and font licenses.
