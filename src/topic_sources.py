"""Route a guide heading, inventory item, medicine or option to the pinned source.

An explicit citation points at its original line. A function name opens on
its first statement. Keep module names for ambiguous functions. A guide's
collection of general links is never a substitute for a topic match.
"""
from collections import defaultdict
from functools import lru_cache
from html import unescape
import json
from pathlib import Path
import re

from gear import GROUPS
from item_catalog import anchor
from source_embed import FILES


# Reviewed entry points, in reading order. Where the text already cites the
# right lines (e.g. the physics guide), use that reference directly below.
TOPICS = {
    # Assessment
    'acme-functions': 'Menu:206 Config:8470 compileMenuSelfAction:85',
    'examine': 'menuExamineGroups checkPulseLocal Config:11094 Config:11114',
    'expand-treatments-in-place': 'menuDropdownState menuActionInfo',
    'choose-colors-and-alignment': 'menuLeftAlignTick initMedicalMenuConfig',
    'diagnostic-display': 'debugMenuClinical:402 debugDumpToClipboard:62',
    'breathing-findings': 'breathingQuality respirationStop',
    'skin-findings': 'skinSigns feelSkin',
    'pupils': 'tbiAssessPupils',
    'capillary-refill': 'checkCapillaryRefillLocal:28 capillaryStop checkCapillaryRefillLocal:40 handleUnitVitals:47',
    'fracture-inspection': 'acm_extended/inspectForFracture handleFracture splintLocal:41 wrapSplintLocal:22 DisabilitySettings:74',
    'response-pulse-chest-and-airway': 'feelPulse inspectChestLocal checkAirway',
    'complete-shared-wording-catalog': 'descriptorSelfTest breathingQuality skinSigns',
    'what-the-player-experiences': 'obtundedApply obtundedInputLock obtundedVoice',
    'assessment-and-treatment': 'obtundedTick obtundedTransition',
    'automatic-entry-and-recovery': 'obtundedAuto initConsciousnessConfig',
    'ammonia-and-fracture-pressure-awakening': 'handleMed_AmmoniaInhalantLocal directPressureFracturePain',
    'start-with-the-patient': 'checkAirway breathingQuality assessBleeding',
    'follow-delivery-and-response': 'medicationTransportFlow medicationKineticEffect',
    'change-an-available-option': 'applyHardcore',
    # Bleeding
    'stroke-volume-and-resistance': 'bloodLossArrest:13 handleUnitVitals:67',
    'hemorrhage-classes': 'Treatment:308 Treatment:108 Treatment:135 tourniquetRemove',
    'direct-pressure-over-a-fracture': 'directPressureTick:189 directPressureTick:149 directPressureLimb directPressureTorso',
    'junctional-haemorrhage-amp-aajt-s': 'junctionalStartBleed:230 junctionalPackDone junctionalWrapDone aajtApply xstatApply initJunctionalConfig:9 applyHardcore:74',
    'triad-legs-at-a-glance': 'circHandle:254 coagulationTick:39 hypothermiaTick:82',
    'read-the-wound-list': 'getBleedSeverity bleedStatusRelabel setWoundState',
    'secure-a-clot': 'rebleedWatch:40 clotPopTick:27 popClots:53',
    'clotting-settings': 'initPressureAndAuscultationConfig:22 applyHardcore',
    'start-cpr': 'beginCPR useBVM',
    'cpr-fatigue': 'cprEffort cprStamina:41 handleCPR cprQuality:18',
    'temperature-and-recovery': 'hypothermiaTick:61 initHypothermiaRuntime:17 hypothermiaTick:122 hypothermiaTick:149',
    'hypothermia-amp-active-rewarming-hpmk': 'hpmkTick hpmkDress lineWarmer',
    # Airway and breathing
    'quick-assessment': 'checkAirway handleAirwayCollapse beginHeadTiltChinLift performHeadTurn setRecoveryPosition',
    'suction-controls-and-sweep': 'laryngoSuction suctionPhysiologyTick:45 handleSuctionLocal updateOxygen:31',
    'airway-adjuncts': 'insertAirwayItem removeAirwayItem airwayVomitOPA Config:9475 Config:9497 Config:9508',
    'endotracheal-tube-checks': 'laryngoClick laryngoTick laryngoCuffDeflate laryngoExtubate',
    'surgical-airway': 'canEstablishSurgicalAirway establishSurgicalAirway SurgicalAirway_action secureSurgicalAirway getAirwayState:15',
    'breathing-assessment': 'breathingQuality respirationRate useStethoscope',
    'positive-pressure-and-circulation': 'useBVM:70 canUseBVM bvmVentTick airwayConflict useBVM:564 useOxygenTankReserve:38 OxygenTanks:15 nrbApply nrbGiveBottle',
    'capnography-explorer': 'capnoMorph emmaAirwayKind',
    'chest-seals-and-thoracostomy': 'chestSealTick:399 chestSealApply chestSealEffectLocal ptxContext chestSealBurp chestSealBurpReady chestSealScroll',
    'needle-decompression': 'chestSealTick:438 chestSealMouseDown chestSealApplyNCD performNCDLocal ncdAirLeakTick',
    'thoracostomy': 'Thoracostomy_startLocal Thoracostomy_drainLocal Thoracostomy_insertChestTubeLocal ptxCanClose handleHemothorax:73 getBreathingState:23',
    'how-pneumothorax-improves': 'ptxStep:21 ptxCanClose ncdAirLeakTick ptxContext:129',
    'before-ventilation': 'getAirwayState canUseBVM',
    'match-support-to-respiratory-drive': 'breathingQuality bvmVentTick ventCanAttach',
    'use-the-available-cues': 'breathSoundsStart inspectChestLocal capnoMorph',
    'spo2-and-poor-perfusion': 'preoxygenationTick:111',
    'pulse-oximeter-game-behavior': 'getSpO2 handlePulseOximeter',
    'oxygen-delivery-do2': 'oxygenDelivery:126 oxygenDelivery:69 oxygenDelivery:105',
    'delivery-calculator': 'oxygenDelivery:126 oxygenDelivery:69 oxygenDelivery:105',
    'cardiology-and-delivery': 'oxygenDelivery:82 getCardiacOutput',
    'tissue-delivery-and-brain-injury': 'tbiHandle:129 oxygenDelivery:122',
    'read-the-measurements-together': 'getSpO2 oxygenDelivery:65',
    'choose-the-next-assessment': 'breathingQuality handlePulseOximeter inspectChestLocal',
    'transport-and-settings': 'flightExposure altitudeOxygenCeiling:22',
    # Circulation
    'choose-the-treatment-path': 'hasPulse AED_AnalyzeRhythm rhythmGet',
    'sinus': 'displayAEDMonitor_generateEKG:199 getCardiacOutput',
    'sinus-bradycardia': 'rhythmThresholdTick handleCriticalVitals',
    'sinus-tachycardia': 'rhythmThresholdTick rhythmNativeHighHRFloorCommit',
    'atrial-fibrillation': 'rhythmAFib genRhythmEKG:270',
    'afib-rvr': 'rhythmAFibRVR genRhythmEKG:271',
    'atrial-tachycardia': 'rhythmAtrialTach genRhythmEKG:292',
    'svt': 'rhythmSVT genRhythmEKG:384 adenosineTick',
    'vt-with-pulse': 'displayAEDMonitor_generateEKG:194 hasPulse syncCardiovert',
    'pulseless-vt': 'displayAEDMonitor_generateEKG:193 hasPulse AED_AdministerShock',
    'vf': 'displayAEDMonitor_generateEKG:103 AED_AdministerShock',
    'torsades': 'rhythmTorsades genRhythmEKG:310 administerMagnesium',
    'pea': 'displayAEDMonitor_generateEKG:185 hasPulse handleReversibleCardiacArrest',
    'asystole': 'displayAEDMonitor_generateEKG:100 handleCardiacArrest handleCPR:131',
    'transition-timing': 'rhythmThresholdTick initRhythmThresholdRuntime rhythmTick',
    'critical-vitals-progression': 'handleCriticalVitals handleCardiacArrest',
    'monitor-transients-and-artifacts': 'displayAEDMonitor_generateEKG:180 AED_MotionDetected',
    'cardioversion-and-defibrillation': 'syncCardiovert shockLocal:97 AED_AdministerShock resusCommit:75',
    'rosc-and-reversible-causes': 'roscEligibility handleReversibleCardiacArrest:18 attemptROSC:27',
    'addon-options-and-scenario-testing': 'initRhythmTriggerConfig megacodeSetRhythm',
    'treatment-choices': 'AED_AnalyzeRhythm syncCardiovert shockLocal',
    'medication-response': 'medicationKineticEffect getCardiacMedicationEffects',
    'scenario-options': 'megacodeSetRhythm megacodeArrest',
    'oxygen-delivery-during-resuscitation': 'oxygenDelivery:65 cprQuality roscEligibility',
    'restore-circulation': 'attemptROSC roscEligibility updateCirculationState',
    # Vascular access and blood
    'gauge-selection': 'getIVFlowRate:39 Config:2037 ivVeinCatalog',
    'what-changes-actual-flow': 'getIVFlowRate:63 getIVFlowRate:74 getIVFlowRate:86 circulation/getBloodVolumeChange:219 circulation/getBloodVolumeChange:338',
    'pressure-and-site-difficulty': 'ivSiteDifficulty ivVeinCatalog pressureLevel:6',
    'iv-catheter-slideshow': 'ivMinigameClick ivMinigameScroll ivMinigameInsertAdvance ivFinishPlan',
    'ej-access': 'selectEJTransfusionSite updateEJTransfusionMenu removeEJ',
    'field-iv': 'ivFinishPlan lineTension ivLinePulled ivLineSnap',
    'io-access': 'ioPainResponse setIVLocal:22',
    'choose-blood': 'isBloodTypeCompatible:32 fbtkHangCommit:33 circulation/getBloodVolumeChange:439 circulation/getBloodVolumeChange:501',
    'cold-chain': 'bloodColdChainTick coolerColdChainTime bloodWarmLimit bloodFridgeExpire',
    'choose-fluids': 'transfusionCardData transfusionSpikeOrAdd getIVFlowRate:39',
    'pfc-and-tfc': 'transfusionFlowToggleCommit:33 adjustDripRate',
    'drip-calculator': 'getIVFlowRate:75 infusionFlow:9 initInfusionConfig:22',
    'fluid-loss-at-a-compromised-site': 'ivInfiltrated medicationLineFraction',
    'body-map-reference': 'gui/updateBodyImage skUpdateBody',
    'topic-blood-products': 'circulation/getBloodVolumeChange:716 circulation/getBloodVolumeChange:509 isBloodTypeCompatible:32 generateFreshBloodEntry:26',
    'topic-crystalloids': 'circulation/getBloodVolumeChange:480 circulation/getBloodVolumeChange:494 salineAcidosisTrack circulation/getBloodVolumeChange:745',
    'topic-medicated-fluids': 'circulation/getBloodVolumeChange:471 infusionDeliver tbiApplyOsmotherapy administerMagnesium',
    'topic-transfusion': 'circulation/getBloodVolumeChange:509 circulation/getBloodVolumeChange:716 applyCalciumCredit handleHemolyticReaction',
    'y-set': 'ySalineSetup yFlushTick:26 yAutoWarmer',
    'hang-bag': 'hangBagStart pressureInfuserCommit:45 pressureLevel:6 getIVFlowRate:71 piggybackFlow:7 lineWarmerRate:6 circulation/getBloodVolumeChange:458 circulation/getBloodVolumeChange:684',
    'line-snag': 'lineTension ivLinePulled ivLineSnap',
    'access-and-clamp-formulas': 'getIVFlowRate:39 getIVFlowRate:74 getIVFlowRate:86',
    'fluid-conversion': 'circulation/getBloodVolumeChange:716 circulation/getBloodVolumeChange:745',
    'slow-and-incremental-medication-pushes': 'medicationSuggestedPushSec hardcorePushStart hardcorePushTick hardcoreMedicationRateEffect',
    'body-map': 'skOpenGive skInjectSite selectTransfusionAccess medicationLocal:84 tourniquetRemove:54 aajtSetLegTQ:14',
    'preparing-and-flushing-medication': 'transfusionFlushLine salineFlush medicationLineLocal:79 medicationLineLocal:143 medicationLineLocal:179 medicationLineFraction:11 medicationLocal:93 medicationTransportFlow:3 medicationTransportTick:12',
    'medication-mixtures-and-preparation': 'skOpenDraw syringeMixWarning skCompoundCommit skCompoundLabel epinephrineRecipe registerPreparedBag',
    'infusion-rates': 'infusionFlow:9 infusionDeliver',
    'infusion-dose-ranges': 'infusionDeliver medicationKinetics initDrugPhysiologyConfig',
    'full-infusion-list': 'initMedicationRegistry:17 initInfusionConfig',
    'medications-without-infusion-support': 'initMedicationRegistry:17 canMedicateBagContext',
    'find-a-medication': 'initMedicationRegistry medicationKinetics',
    'medication-cards': 'medicationKinetics medicationKineticEffect getMedicationEffect',
    'delivery-and-addon-options': 'medicationLineFraction medicationTransportFlow medicationSuggestedPushSec',
    'other-osmotherapy-presentations': 'tbiApplyOsmotherapy tbiOsmoBolus',
    'interaction-quick-reference': 'medicationInteractions medicationToxicityTick syringeMixWarning',
    # Head injuries, blast and trauma
    'assessment-priorities': 'tbiAssessPupils tbiApplyVitals',
    'pupil-findings': 'tbiAssessPupils',
    'positioning-treatment-and-transport': 'registerHeadElevationTreatmentRuntime:13 tbiApplyOsmotherapy:16 tbiVolumeFraction tbiApplyOsmotherapy:40 initDrugPhysiologyConfig:201',
    'tbi-and-junctional-bleeding': 'tbiHandle:109 junctionalStartBleed',
    'recovery-and-persistent-injury': 'tbiHandle:349 initTbiProgressionConfig',
    'icp-and-brain-perfusion': 'tbiHandle:132 tbiGetMAP',
    'acute-and-structural-injury': 'tbiHandle:44 headInjuryTBI',
    'pressure-and-recovery-gates': 'tbiHandle:349 tbiHandle:363 tbiHandle:366',
    'autoregulation-and-autonomic-tone': 'tbiHandle:61 tbiHandle:92 tbiHandle:144',
    'progression-timing': 'tbiHandle:25 tbiHandle:317 initTbiProgressionConfig',
    'recognize-deterioration': 'tbiAssessPupils tbiApplyVitals',
    'check-the-available-options': 'initTbiCoreConfig initTbiProgressionConfig',
    'choose-the-correct-product': 'tbiApplyOsmotherapy:16 tbiOsmoBolus',
    'what-is-simulated': 'blastDetonated blastCharge blastSolve:111',
    'distance-cover-and-enclosure': 'blastSolve:111 blastSolve:153 blastSolve:189',
    'default-injury-thresholds': 'initBlastOverpressureRuntime blastApply',
    'breachers-syndrome': 'blastApply:83 tbiBlast',
    'delayed-blast-lung': 'blastLungTick blastLungInflict initBlastLungConfig',
    'ards-and-evacuation': 'blastLungArdsCommit blastLungTick ventOxygenation',
    'burns': 'applyBurnWound canTreatBurnCream airwayHasFacialBurn burns/tickPatient:70 bpCompute:20 oxygenDelivery:65',
    'infection': 'getInfectionRisk:29 handleInfectionPFH:108 getAntibioticLevel getInfectionRisk:31 handleInfectionPFH:172',
    'eyes': 'effectEyeInjury treatmentAdvanced_eyeShield treatmentAdvanced_eyewash getEyeProtection:29 ophthalmology/handleExplosion:19 handleDustInjury:33',
    'cbrn': 'replaceFilter:22 detectorPFH:26 updateExposureEffects detectorPFH:39 initHazardUnit:159 initHazardUnit:224',
    # Patient movement and flight
    'load-casualty': 'strapIn canStrapIn deployInventoryLitter',
    'drag-straps': 'dragStart',
    'team-lift': 'canSideLift:16 bearerLimits srvLift',
    'carrier': 'carrierCan carrierMount carrierRoll',
    'care-in-motion': 'patientInteractionDistance:12',
    'vehicle': 'vehicleLitterActions srvVehicleLitter vehicleLitterSpot',
    'evacuate': 'pointCasualties:29',
    'body-bag': 'placeInBodyBag Treatment:26',
    'pre-flight-checks': 'flightExposure:29 altitudeTick:50 altitudeOxygenCeiling:22 flightChill:36 ptxAmbientChange:14 ventOxygenUse:7 hypothermiaTick:130 hpmkTick:38',
    'barometric-pressure-amp-pao2-at-altitude': 'pressureAtAltitude:21 altitudeOxygenCeiling:22 altitudeTick:50',
    'hemorrhage-and-flight': 'altitudeTick:79 altitudeTick:103 updatePeripheralResistance:26',
    'poiseuille': 'getIVFlowRate:41 getIVFlowRate:63',
    'altitude-derivation-amp-sea-level-datum': 'altitudeTrue:14 altitudeDatum:31',
    # Monitors and respiratory support
    'tempus-tour': 'tempusPowerKey:13 tempusPower:3 tempusUiMessage:37 tempusScreen:4 tempusLsPower:3 tempusLsKey',
    'connect': 'tempusConnect tempusCanUse tempusLsConnect tempusLsPair',
    'tempus-pro': 'tempusVitals tempusWaveforms tempusTrend tempusFeed:60 tempusHemoglobin:5 initPerfusionConfig:31',
    'records': 'tempusUiMessage:64 tempusTrend',
    'tempus-ls': 'tempusLsKey tempusLsCharge tempusLsShock:52 tempusLsPace',
    'spot-checks': 'tempusSpot tempusLsSpot feelPulse:183 hasPulse:32 pulsePerfusionProfile:41 pulsePerfusionProfile:68',
    'lifepak': 'displayAEDMonitor AED_AnalyzeRhythm AED_AdministerShock',
    'ventway-tour': 'ventBootStart:33 ventPanelOpen ventPanelNavClick ventPanelKnob ventPanelRefresh',
    'start-and-reassess': 'ventCanAttach ventConnectPatient ventEffectiveSettings ventAlarmTick',
    'battery-and-vehicle-power': 'ventBatteryTick ventBatteryCharge swapVentBattery ventOxygenUse:7 ventDriveTick:428',
    'ventilation-modes': 'ventDriveTick:130 ventEffectiveSettings ventModeTitle',
    'controls-and-measurements': 'ventPanelFieldClick ventPanelSetValue ventPanelValueFields',
    'panel-icons': 'ventPanelRefresh ventAlarmSeverity ventAlarmSilence',
    'screen-brightness-amp-night-mode': 'ventPanelListClick:171 ventPanelKnob:84 ventPanelTick:253',
    'waveform-reference': 'ventPanelLiveRefresh ventDriveTick:371',
    'lung-mechanics-and-pressure': 'ventDriveTick:194 ventDriveTick:253',
    'choosing-support-for-the-injury': 'ventCanAttach ventNivEligible ventDriveTick:173',
    'oxygenation-and-shunt': 'ventOxygenation:22 ventOxygenation:31 ventShuntCommit',
    'gas-trapping': 'ventDriveTick:376 ventDriveTick:393',
    'barotrauma-and-volume-related-injury': 'ventDriveTick:454 ventDriveTick:197',
    'ketamine-sedation-and-nystagmus': 'ketamineSedationTick sedationPhysiology',
    # Training, settings and diagnostics
    'practice-with-zeus': 'Config:8083 Config:8613 Config:8653 moduleCreateHazardZone',
    'injury-modules-junctional-obtundation-amp-tbi': 'zeusInflictEdema zeusClearEdema zeusInflictBlastLung zeusInflictJunctional zeusInduceConfusion zeusInduceObtundation zeusInflictTBI zeusClearTBI zeusInsertIV',
    'logistics-modules-blood-fridge-amp-resupply': 'bloodFridgeModuleInit bloodFridgeSpawn bloodFridgeStockTick',
    'scenario-modules': 'megacodeWatch:71 megacodeSetRhythm',
    'acm-modules': 'setBloodVolume setOxygen givePain setBloodType inflictCardiacArrest unCardiacArrest forceWakeUp inflictChestInjury togglePlotArmor assignFullHealFacility',
    'zeus-hazards': 'moduleCreateHazardZone moduleCreateChemicalDevice',
    'zeus-saves': 'persistZeusModule persistServer zeusClearTBI junctionalFullHeal',
    'eden-modules': 'moduleInitFullHealFacility_Eden moduleInitElevationOverride_Eden persistModuleInit defineEvacuationPoint pointCasualties moduleCreateHazardZone_Eden moduleCreateChemicalDevice_Eden',
    'medical-menu-options': 'initMedicalMenuConfig menuDropdownState',
    'color-vision-modes': 'a11yColor',
    'where-to-find-an-option': 'applyHardcore',
    'hardcore-settings': 'applyHardcore hardcorePushStart hcVentTick',
    'circulation-and-medication': 'initResuscitationConfig initDrugPhysiologyConfig',
    'access-and-optional-systems': 'initInfusionConfig initAirwayProcedureConfig',
    'personal-display-and-testing': 'initMedicalMenuConfig debugMenuClinical:402',
    'transport-options': 'bearerLimits flightExposure',
    'older-presets': 'applyHardcore',
    'header-and-tracking': 'debugMenuClinical:340',
    'vitals-and-fluid-compartments': 'debugMenuClinical:402 debugMenuClinical:412',
    'tbi-icp-and-infusions': 'debugMenuClinical:530 debugMenuClinical:768',
    'systems-and-perfusion': 'debugMenuClinical:431',
    'pressor-response': 'debugMenuClinical:439 circHandle:334',
    'acidosis-and-carbon-dioxide': 'debugMenuClinical:506',
    'coagulation': 'debugMenuClinical:566 coagulationTick:39',
    'rhythm-and-aed': 'debugMenuClinical:545',
    'automatic-blood-pressure': 'tempusNibpAuto:18 AED_MeasureBP',
    'network-diagnostics': 'debugMenuClinical:351 debugMenuNetwork',
    'acm-states-core-and-airway': 'debugDumpToClipboard:75 debugMenuClinical:445',
    'acm-states-breathing-and-chest': 'debugDumpToClipboard:120 debugMenuClinical:491',
    'acm-states-circulation-clotting-and-disability': 'debugMenuClinical:431 debugMenuClinical:566',
    'additional-blocks-that-appear-during-treatment': 'debugMenuClinical:633 debugMenuClinical:646 debugMenuClinical:768',
    'use-the-overlay-to-troubleshoot': 'debugDumpToClipboard debugMenuNetwork',
    'iv-no-flow': 'getIVFlowRate:75 circulation/getBloodVolumeChange:103 ivInfiltrated',
    'iv-volume-flat': 'circulation/getBloodVolumeChange:455 circulation/getBloodVolumeChange:775',
    'transfusion-reaction': 'isBloodTypeCompatible:32 circulation/getBloodVolumeChange:509 handleHemolyticReaction',
    'pressure-dropping': 'circHandle:254 pressorVolumeTell bpCompute:37',
    'tempus-signal': 'tempusConnect tempusFeed handlePulseOximeter',
    'ventway-alarms': 'ventAlarmTick ventAlarmSeverity ventAlarmSilence',
    'bleeding-restarts': 'rebleedWatch:40 clotPopTick:27',
    'no-chest-rise': 'airwayConflict getAirwayState ettObstructTick:18',
}


# Configuration overrides in acm_extended take precedence over inherited ACM
# medication classes. Treat each presentation as its own destination.
DRUG_NAMES = {
    'epinephrine-cardiac-vial': 'epinephrinecardiac',
    'fentanyl-lozenge': 'fentanyl_buc',
    'hypertonic-saline-3': 'hts3',
    'magnesium-sulfate': 'magnesium',
    'tranexamic-acid-txa': 'txa',
}
EFFECTS = {
    'adenosine': 'adenosineTick',
    'ammoniainhalant': 'handleMed_AmmoniaInhalantLocal',
    'calciumchloride': 'administerCalcium applyCalciumCredit',
    'calciumgluconate': 'administerCalcium applyCalciumCredit',
    'ceftriaxone': 'getAntibioticLevel',
    'ertapenem': 'getAntibioticLevel',
    'epinephrinecardiac': 'epinephrineRecipe epinephrinePushStored',
    'hts3': 'tbiApplyOsmotherapy:16 tbiOsmoBolus Config:1451',
    'ketamine': 'ketamineSedationTick',
    'lidocaine': 'lidoToxTick',
    'magnesium': 'administerMagnesium',
    'mannitol': 'tbiApplyOsmotherapy:16 tbiOsmoBolus Config:1546',
    'propofol': 'propofolOnBoard sedationPhysiology',
    'rocuronium': 'rocuroniumTick',
    'sugammadex': 'sugammadexTick',
    'txa': 'txaWindow:27 handleMed_TXALocal',
}
CONFIG = 'addons/acm_extended/config.cpp'
TREATMENT = 'addons/core/ACE_Medical_Treatment_Actions.hpp'
MEDICATION = 'addons/core/ACM_Medication.hpp'


def aliases():
    """Resolve abbreviated function names without relying on file order."""
    names = {'Config': CONFIG, 'Treatment': TREATMENT, 'Medication': MEDICATION,
             'Menu': 'addons/core/CfgVehicles.hpp', 'Replacements': 'addons/core/CfgReplacementItems.hpp'}
    names['DisabilitySettings'] = 'addons/disability/XEH_preInit.sqf'
    names['OxygenTanks'] = 'addons/breathing/CfgMagazines.hpp'
    functions = defaultdict(list)
    for path in FILES:
        match = re.fullmatch(r'addons/([^/]+)/.*?/fnc?_(\w+)\.sqf', path)
        if match:
            module, name = match.groups()
            names[module + '/' + name] = path
            functions[name].append(path)
    names.update({n: p[0] for n, p in functions.items() if len(p) == 1})
    return names


NAMES = aliases()


LABELS = {
    'directPressureTick:189': 'Direct pressure timer', 'directPressureLimb': 'Limb pressure', 'directPressureTorso': 'Torso pressure',
    'Menu:206': 'ACME Functions', 'Config:8470': 'Medications',
    'Config:11094': 'Narc Box: Draw + Administer', 'Config:11114': 'Give Drawn Syringe',
    'Replacements:5': 'First Aid Kit contents', 'Replacements:12': 'Medikit contents',
    'a11yColor': 'Color vision modes', 'tempusPowerKey:13': 'Power button',
    'tempusPower:3': 'Tempus Pro power', 'tempusUiMessage:37': 'Monitor controls',
    'tempusUiMessage:64': 'History', 'tempusScreen:4': 'Monitor screen',
    'tempusLsPower:3': 'Tempus LS power', 'tempusLsKey': 'Tempus LS controls',
    'ventBootStart:33': 'Startup sequence', 'ventPanelOpen': 'Open the panel',
    'ventPanelNavClick': 'Menu selection', 'ventPanelKnob': 'Rotary dial',
    'ventPanelRefresh': 'Screen and controls', 'ventDriveTick:130': 'Supported modes',
    'ventDriveTick:194': 'Lung compliance', 'ventDriveTick:253': 'Peak pressure',
    'ventDriveTick:371': 'Breathing cycle', 'ventDriveTick:376': 'Auto PEEP',
    'ventDriveTick:393': 'Air trapping', 'ventDriveTick:454': 'Pressure injury',
    'ventDriveTick:197': 'Accumulated injury', 'ventPanelListClick:171': 'Brightness control',
    'ventPanelKnob:84': 'Brightness level', 'ventPanelTick:253': 'Display brightness',
    'ventOxygenation:22': 'Shunt components', 'ventOxygenation:31': 'Combined shunt',
    'OxygenTanks:15': 'Tank capacity', 'DisabilitySettings:74': 'Splint retention',
    'pressureInfuserCommit:45': 'Pumping the cuff', 'pressureLevel:6': 'Remaining pressure',
    'getIVFlowRate:71': 'Pressure and flow', 'piggybackFlow:7': 'Secondary bag',
    'circulation/getBloodVolumeChange:219': 'Flow during CPR',
    'circulation/getBloodVolumeChange:338': 'IV and IO delivery',
    'circulation/getBloodVolumeChange:439': 'Donor volume', 'circulation/getBloodVolumeChange:501': 'Donor platelets',
    'circulation/getBloodVolumeChange:458': 'Delivered heat', 'circulation/getBloodVolumeChange:684': 'Temperature limit',
    'medicationLineLocal:143': 'Flush volume', 'medicationLineLocal:179': 'Delivered dose',
    'medicationLocal:84': 'Blocked injections', 'medicationLocal:93': 'Delayed medication',
    'pulsePerfusionProfile:41': 'Blocked pulse', 'pulsePerfusionProfile:68': 'Pulse deficit',
    'hypothermiaTick:61': 'Heat loss', 'hypothermiaTick:122': 'Ambient temperature',
    'hypothermiaTick:149': 'Temperature change',
    'circulation/getBloodVolumeChange:103': 'Flow during arrest',
    'circulation/getBloodVolumeChange:455': 'Delivered volume',
    'circulation/getBloodVolumeChange:471': 'Propofol',
    'circulation/getBloodVolumeChange:476': 'Plasma', 'circulation/getBloodVolumeChange:480': 'PlasmaLyte-A',
    'circulation/getBloodVolumeChange:494': 'Saline', 'circulation/getBloodVolumeChange:509': 'Blood compatibility',
    'circulation/getBloodVolumeChange:716': 'Fluid conversion',
    'circulation/getBloodVolumeChange:745': 'Plasma limit',
    'circulation/getBloodVolumeChange:775': 'Excess volume',
    'getIVFlowRate:39': 'Base flow by gauge', 'getIVFlowRate:41': 'Catheter sizes',
    'getIVFlowRate:63': 'Bag height', 'getIVFlowRate:74': 'Maximum flow',
    'getIVFlowRate:75': 'Roller clamp', 'getIVFlowRate:86': 'Delivered flow',
    'oxygenDelivery:65': 'Effective volume', 'oxygenDelivery:69': 'Stroke volume',
    'oxygenDelivery:82': 'Positive pressure', 'oxygenDelivery:105': 'Heart rate',
    'oxygenDelivery:122': 'Cardiac output', 'oxygenDelivery:126': 'Oxygen delivery',
    'circHandle:254': 'Calcium deficit', 'circHandle:334': 'Pressor effect',
    'getSpO2': 'Oxygen saturation', 'capnoMorph': 'Capnography waveform',
    'laryngoClick': 'Intubation controls', 'laryngoTick': 'Tube placement',
    'laryngoCuffDeflate': 'Cuff deflation', 'laryngoExtubate': 'Tube removal',
    'laryngoSuction': 'Suction controls', 'suctionPhysiologyTick': 'Suction effects',
    'ivMinigameClick': 'Mouse controls', 'ivMinigameScroll': 'Needle movement',
    'ivMinigameInsertAdvance': 'Catheter advancement', 'ivFinishPlan': 'Placement checks',
    'blastSolve:111': 'Scaled distance', 'blastSolve:153': 'Enclosure',
    'blastSolve:189': 'Repeated exposure', 'blastApply:83': 'Brain injury',
    'tbiHandle:25': 'Update interval', 'tbiHandle:44': 'Intracranial pressure',
    'tbiHandle:61': 'Autoregulation', 'tbiHandle:92': 'Autonomic tone',
    'tbiHandle:109': 'Autonomic integrity', 'tbiHandle:129': 'Mean arterial pressure',
    'tbiHandle:132': 'Cerebral perfusion pressure', 'tbiHandle:144': 'Pressure limits',
    'tbiHandle:317': 'Progression threshold', 'tbiHandle:349': 'Pressure threshold',
    'tbiHandle:363': 'Minimum MAP', 'tbiHandle:366': 'Minimum CPP',
    'tbiApplyOsmotherapy:16': 'Sodium limit', 'tbiOsmoBolus': 'Osmotherapy bolus',
    'debugMenuClinical:340': 'Patient ownership', 'debugMenuClinical:351': 'Network',
    'debugMenuClinical:402': 'Vitals', 'debugMenuClinical:412': 'Blood volume',
    'debugMenuClinical:431': 'Perfusion', 'debugMenuClinical:439': 'Pressor response',
    'debugMenuClinical:445': 'Airway state', 'debugMenuClinical:491': 'Airway and chest',
    'debugMenuClinical:506': 'Metabolism', 'debugMenuClinical:530': 'Brain injury',
    'debugMenuClinical:545': 'Rhythm', 'debugMenuClinical:566': 'Hemostasis',
    'debugMenuClinical:633': 'Medications', 'debugMenuClinical:646': 'Sedation',
    'debugMenuClinical:768': 'Infusions', 'debugDumpToClipboard:62': 'Vitals report',
    'debugDumpToClipboard:75': 'Airway report', 'debugDumpToClipboard:120': 'Chest report',
}
ACRONYMS = {'iv', 'io', 'tbi', 'ui', 'nibp', 'ls', 'rosc', 'ptx', 'cpr', 'txa',
            'bvm', 'emma', 'ett', 'ncd', 'bp', 'ards', 'nrb', 'niv', 'hc'}


def short_name(name):
    if name.startswith(('genRhythmEKG', 'displayAEDMonitor_generateEKG')):
        return 'EKG waveform'
    name = re.sub(r'^(?:get|init|handleMed_|register|srv|sk)(?=[A-Z])|(?:Tick|Local|Runtime)$', '', name)
    words = re.sub(r'(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])', ' ', name)
    words = words.replace('_', ' ').replace('A Fib', 'AFib').replace('aajt', 'AAJT-S')
    words = words.replace('hpmk', 'HPMK-I').replace('xstat', 'XStat')
    words = ' '.join(w.upper() if w.lower() in ACRONYMS else w for w in words.split())
    return words[0].upper() + words[1:]


@lru_cache(None)
def first_statement(path):
    # Skip headers and parameter housekeeping so the initial view lands
    # inside the implementation, even for functions with a long preamble.
    code = re.sub(r'/\*.*?\*/', lambda m: '\n' * m[0].count('\n'), FILES[path], flags=re.S)
    code = re.sub(r'//[^\n]*', '', code)
    code = re.sub(r'^\s*params\s*\[.*?\]\s*;', lambda m: '\n' * m[0].count('\n'), code, flags=re.S)
    return next((i for i, line in enumerate(code.splitlines(), 1)
                 if line.strip() and not line.lstrip().startswith('#')), 1)


def entry(path, line, label):
    if not label or not (0 < line <= len(FILES[path].splitlines())):
        raise ValueError(f'Invalid game source {path} at line {line}: {label}')
    return [path, line, label]


def named(references):
    for ref in references.split():
        alias, _, number = ref.partition(':')
        path = NAMES[alias]
        line = int(number) if number else first_statement(path)
        label = short_name(alias.split('/')[-1])
        if path in (CONFIG, TREATMENT, MEDICATION):
            classname = re.search(r'class\s+(\w+)', FILES[path].splitlines()[line - 1])[1]
            label = short_name(classname.removeprefix('ACME_'))
        yield entry(path, line, LABELS.get(ref, label))


def unique(records):
    seen = set()
    for path, line, label in records:
        if (path, line) not in seen:
            seen.add((path, line))
            yield [path, line, label]


def med_sources(body):
    classes = {}
    for path in (MEDICATION, CONFIG):
        for number, line in enumerate(FILES[path].splitlines(), 1):
            match = re.match(r'\s*class\s+(\w+)\s*:\s*\w+\s*\{', line)
            if match:
                classes[match[1].lower()] = (path, number)
    kinetics = NAMES['medicationKinetics']
    times = {match[1]: n for n, line in enumerate(FILES[kinetics].splitlines(), 1)
             if (match := re.search(r'^\s*\["(\w+)"\s*,', line))}
    for slug in re.findall(r'<div class="drug" id="d-([^"]+)"', body):
        name = DRUG_NAMES.get(slug, slug.replace('-', ''))
        records = []
        for suffix in ('_iv', ''):
            if not suffix and name in ('adenosine', 'amiodarone'):
                continue  # Unused IM placeholders in ACM_Medication.hpp.
            if name + suffix in classes:
                path, number = classes[name + suffix]
                label = FILES[path].splitlines()[number - 1].strip().split(':')[0].split()[-1]
                records.append(entry(path, number, short_name(label)))
        records.extend(named(EFFECTS.get(name, '')))
        if f'id="infusion-{slug}"' in body:
            if name in ('ketamine', 'propofol', 'midazolam'):
                records.extend(named('sedationThreshold sedationActive sedationComponents medicationKineticEffect circulation/getMedicationEffect'))
            records.extend(named('initMedicationRegistry infusionDrawResolve infusionRegisterCore clampPositionToDrops infusionFlow dropsToClampPosition scrollClamp placeClampWheel infusionDeliver'))
            if name in ('ketamine', 'midazolam', 'propofol'):
                records.extend(named('core/medicationLocal:152 generateTargetVitals:27'))
        if name in times:
            records.append(entry(kinetics, times[name], 'Kinetics'))
        if not records:
            raise ValueError(f'Missing medication source for {slug}')
        yield 'd-' + slug, list(unique(records))


def setting_sources():
    # CBA uses both literal keys and ACM's module scoped QGVAR macro.
    rows = {r['key'].lower(): r for group in json.loads(Path(__file__).with_name('options.json').read_text(encoding='utf8'))
            for r in group['items']}
    found = {}
    for path, text in FILES.items():
        if not path.lower().endswith(('preinit.sqf', 'xeh_settings.hpp', 'initsettings.inc.sqf')):
            continue
        module = path.split('/')[1]
        for number, line in enumerate(text.splitlines(), 1):
            match = re.match(r'\s*\[?\s*(?:"(\w+)"|QGVAR\((\w+)\))\s*,', line)
            if match:
                key = (match[1] or f'ACM_{module}_{match[2]}').lower()
                if key in rows:
                    row = rows[key]
                    found.setdefault(row['key'], [entry(path, number, row['title'].split(' (')[0])])
    for pattern, path, function in (
        ('acme_sked_offset', 'addons/acme_sked_ace/XEH_preInit.sqf', 'align'),
        ('ACM_circulation_BloodType_Ratio_', 'addons/circulation/XEH_preInit.sqf', 'generateBloodTypeList'),
    ):
        definition = next(i for i, line in enumerate(FILES[path].splitlines(), 1)
                          if 'format ["' + pattern + '%1"' in line)
        for row in rows.values():
            key = row['key']
            if key.startswith(pattern):
                value = key.removeprefix('ACM_circulation_')
                usage = next(i for i, line in enumerate(FILES[NAMES[function]].splitlines(), 1)
                             if re.search(r'\b' + re.escape(value) + r'\b', line))
                found[key] = [entry(path, definition, row['title']),
                              entry(NAMES[function], usage, 'Offset' if function == 'align' else 'Blood type frequency')]
    if set(rows) != {key.lower() for key in found}:
        raise ValueError(f'Missing source for settings {set(rows) - {key.lower() for key in found}}')
    return found


# Items inherited from the base game have no class definition in ACM:E.
# Point to their actual uses or supply entries when available.
ITEM_ACTIONS = {
    'FirstAidKit': 'Replacements:5',
    'Medikit': 'Replacements:12',
    'ACE_tourniquet': 'Treatment:308 tourniquetRemove',
    'ACE_surgicalKit': 'Treatment:265',
    'ACE_suture': 'Treatment:270',
    'Land_IntravenStand_01_empty_F': 'ivStandFlowing',
    'ACE_plasmaIV_500': 'circulation/getBloodVolumeChange:476',
    'ACE_epinephrine': 'Medication:314',
    'ACE_WaterBottle': 'treatmentAdvanced_eyewashWater',
    'ACE_Canteen': 'treatmentAdvanced_eyewashWater',
    'ACE_bodyBag': 'placeInBodyBag',
    'ChemicalDetector_01_watch_F': 'detectorPFH:26',
    'G_AirPurifyingRespirator_02_black_F': 'replaceFilter:22',
}


def item_sources():
    classes = {}
    stock = {}
    for path, text in FILES.items():
        # acm_extended/CfgWeapons.hpp is an archived copy. config.cpp
        # explicitly defines the live classes and does not include it.
        if not path.endswith(('.hpp', '.cpp')) or path == 'addons/acm_extended/CfgWeapons.hpp':
            continue
        for number, line in enumerate(text.splitlines(), 1):
            match = re.match(r'\s*(?:class\s+(\w+)\s*[:{]|ACME_MEDICAL_CHEST_RETEXTURE\((\w+),)', line)
            if match:
                key = match[1] or match[2]
                if key == 'ACME_ACCUVAC' and path == 'addons/acme_equipment/config.cpp':
                    continue  # The equipment module only overrides the model.
                classes.setdefault(key, (path, number))
            blood = re.match(r'BLOODBAG_ENTRY\((\w+),(\d+),', line)
            if blood:
                classes[f'ACME_BloodBag_{blood[1]}_{blood[2]}'] = (path, number)
            match = re.match(r'\s*ADDITEM\((\w+),', line)
            if match:
                stock.setdefault(match[1].lower(), (path, number))
    for group in GROUPS.values():
        for item in group:
            records = []
            for variant in item['variants']:
                key = variant['key']
                if key in ITEM_ACTIONS:
                    records.extend(named(ITEM_ACTIONS[key]))
                if key in classes:
                    records.append(entry(*classes[key], variant['name']))
                elif not records and key.lower() in stock:
                    records.append(entry(*stock[key.lower()], 'Supply crate'))
            if not records:
                raise ValueError(f'Missing source for {item["title"]}')
            yield anchor(item['title']), list(unique(records))


HEADING = re.compile(r'<div class="sec-head(?: [^"]*)?">(?:(?!</div>).)*?<h[23][^>]*?id="([^"]+)"', re.S)
BUTTON = re.compile(r'<button[^>]* data-code-path="([^"]+)" data-code-line="(\d+)"[^>]*>(.*?)</button>', re.S)


def citations(section):
    for match in BUTTON.finditer(section):
        path, line, label = match.groups()
        label = unescape(re.sub('<[^>]+>', '', label)).strip()
        before = section[:match.start()]
        if 'stats-source' in match[0]:
            label = before.rsplit('<summary>', 1)[-1].split('</summary>')[0]
        elif 'law-source' in before.rsplit('<h3', 1)[-1]:
            heading = re.findall(r'<h3[^>]*>(.*?)</h3>', before, re.S)
            if heading:
                label = unescape(re.sub('<[^>]+>', '', heading[-1])).strip()
        yield entry(path, int(line), label)


def build_index(pages):
    """Return offline source links keyed by guide slug and element ID."""
    result = {}
    for slug, body in pages.items():
        topics = {}
        split = HEADING.split(body)
        for heading, section in zip(split[1::2], split[2::2]):
            section = section.split('</section>', 1)[0]
            entries = list(unique([*named(TOPICS.get(heading, '')), *citations(section)]))
            if entries:
                topics[heading] = entries
        if slug == 'items':
            topics.update(item_sources())
        elif slug == 'medications':
            topics.update(med_sources(body))
        elif slug == 'settings':
            topics.update(setting_sources())
        if topics:
            result[slug] = topics
    return result
