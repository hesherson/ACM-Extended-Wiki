/* Offline aliases for the language picker. Use phrases the English search
   already understands so answers, equipment and cards share their ranking.
   Rows group variants by meaning. The common languages are German, Spanish,
   French, Portuguese, Italian, Polish, Ukrainian, Russian, Dutch, Turkish,
   Japanese, Korean, Simplified Chinese and Arabic. */
window.WikiLanguageSearch = (() => {
  'use strict';

  const terms = {
    'medical menu': 'medizinmenü|medizinisches menü|sanitätsmenü|menú médico|menu médical|menu médico|menu medico|menu medyczne|медичне меню|медицинское меню|medisch menu|tıbbi menü|医療メニュー|의료 메뉴|医疗菜单|القائمة الطبية',
    'addon options': 'einstellungen|spieleinstellungen|addon einstellungen|addon optionen|optionen|ajustes|configuración|opciones de complementos|paramètres|réglages|configurações|definições|impostazioni|ustawienia|налаштування|настройки|instellingen|ayarlar|設定|アドオン設定|설정|애드온 설정|设置|插件设置|إعدادات|الإعدادات',
    'items': 'gegenstände|ausrüstung|gegenstaende|ausruestung|objetos|equipo|objets|équipement|itens|equipamento|oggetti|attrezzatura|przedmioty|wyposażenie|предмети|спорядження|предметы|снаряжение|voorwerpen|uitrusting|eşyalar|ekipman|アイテム|装備|아이템|장비|物品|装备|معدات|المعدات',
    'IV access': 'zugang|iv zugang|iv zugänge|venenzugang|intravenöser zugang|venöser zugang|gefäßzugang|gefaesszugang|acceso venoso|vía intravenosa|accès veineux|voie veineuse|acesso venoso|accesso venoso|dostęp dożylny|венозний доступ|венозный доступ|veneuze toegang|damar yolu|静脈路|정맥로|静脉通路|وصول وريدي',
    'place an IV': 'iv legen|iv zugang legen|zugang legen|venenzugang legen|infusion legen|infusion anlegen|kanüle legen|wie lege ich einen zugang|wie lege ich einen iv zugang|wie lege ich eine infusion|poner una vía|colocar una vía|poser une perfusion|poser une voie veineuse|colocar um acesso venoso|inserire una flebo|założyć wenflon|поставити крапельницю|поставить капельницу|infuus aanleggen|damar yolu açma|静脈路確保|정맥로 확보|建立静脉通路|تركيب قسطرة وريدية',
    'IV catheter': 'iv katheter|venenkatheter|venenverweilkanüle|venenkanüle|kanüle|kanuele|catéter intravenoso|catéter venoso|cathéter veineux|cateter venoso|catetere venoso|wenflon|венозний катетер|венозный катетер|infuusnaald|intravenöz kateter|静脈カテーテル|정맥 카테터|静脉导管|قسطرة وريدية',
    'IO access': 'io zugang|intraossärer zugang|acceso intraóseo|voie intra osseuse|acesso intraósseo|accesso intraosseo|dostęp doszpikowy|внутрішньокістковий доступ|внутрикостный доступ|intraossale toegang|kemik içi erişim|骨髄路|골내 주사|骨内通路|وصول عظمي',
    'retract needle': 'nadel zurückziehen|nadel entfernen|iv nadel entfernen|nadel zurueckziehen|retirar la aguja|retirer l aiguille|retirar a agulha|rimuovere l ago|wyjąć igłę|витягнути голку|извлечь иглу|naald verwijderen|iğneyi çıkar|針を抜く|바늘 제거|拔针|سحب الإبرة',
    'IV gauge': 'kanülengröße|kathetergröße|iv größe|iv größen|calibre del catéter|calibre du cathéter|calibre do cateter|calibro del catetere|rozmiar wenflonu|розмір катетера|размер катетера|naalddikte|kateter boyutu|針の太さ|카테터 크기|导管规格|مقاس القسطرة',
    'drip rate': 'tropfrate|tropfgeschwindigkeit|infusionsrate|durchflussrate|velocidad de goteo|débit de perfusion|taxa de gotejamento|velocità di infusione|szybkość wlewu|швидкість інфузії|скорость инфузии|druppelsnelheid|damla hızı|点滴速度|점적 속도|滴速|معدل التنقيط',
    'no IV flow': 'infusion läuft nicht|iv läuft nicht|infusion tropft nicht|no gotea|la perfusion ne coule pas|soro não corre|flebo bloccata|kroplówka nie leci|крапельниця не капає|капельница не капает|infuus loopt niet|serum akmıyor|点滴が落ちない|수액이 안 나옴|输液不滴|المحلول لا ينزل',
    'IV fluids': 'infusionslösungen|infusionslösung|flüssigkeiten|líquidos intravenosos|solutés|fluidos intravenosos|fluidi endovenosi|płyny infuzyjne|інфузійні розчини|растворы для инфузий|infuusvloeistof|damar içi sıvılar|輸液|수액|输液|سوائل وريدية',
    'normal saline': 'kochsalzlösung|suero fisiológico|sérum physiologique|soro fisiológico|soluzione fisiologica|sól fizjologiczna|фізрозчин|физраствор|zoutoplossing|serum fizyolojik|生理食塩水|생리식염수|生理盐水|محلول ملحي',
    'blood bag': 'blutbeutel|blutkonserve|bolsa de sangre|poche de sang|bolsa de sangue|sacca di sangue|worek krwi|пакет крові|пакет крови|bloedzak|kan torbası|血液バッグ|혈액백|血袋|كيس دم',
    'blood type': 'blutgruppe|blutgruppen|grupo sanguíneo|tipo de sangre|groupe sanguin|tipo sanguíneo|gruppo sanguigno|grupa krwi|група крові|группа крови|bloedgroep|kan grubu|血液型|혈액형|血型|فصيلة الدم',
    'blood transfusion': 'bluttransfusion|blut geben|transfusión de sangre|transfusion sanguine|transfusão de sangue|trasfusione di sangue|transfuzja krwi|переливання крові|переливание крови|bloedtransfusie|kan nakli|輸血|수혈|输血|نقل الدم',
    'airway': 'atemweg|atemwege|atemweg sichern|atemwegssicherung|vía aérea|vías aéreas|voies aériennes|voie aérienne|via aérea|vias aéreas|vie aeree|drogi oddechowe|дихальні шляхи|дыхательные пути|luchtweg|luchtwegen|hava yolu|hava yolları|気道|기도|气道|مجرى الهواء|المجرى الهوائي',
    'breathing': 'atmung|respiración|respiração|respirazione|oddychanie|дихання|дыхание|ademhaling|solunum|呼吸|호흡|تنفس|التنفس',
    'intubate': 'intubieren|intubation durchführen|intubación|intuber|intubação|intubazione|intubacja|інтубація|интубация|intuberen|entübasyon|挿管|気管挿管|삽관|기관 삽관|气管插管|插管|تنبيب',
    'BVM': 'beatmungsbeutel|ambubeutel|ambú|ballon insufflateur|balão de ventilação|pallone ambu|worek ambu|мішок амбу|мешок амбу|beademingsballon|ambu balonu|バッグバルブマスク|앰부백|呼吸气囊|كيس الإنعاش',
    'ventilator tour': 'beatmungsgerät|beatmung|beatmungsgeraet|ventilator bedienen|ventilador|respirador|ventilateur|respirateur|ventilatore|respiratore|respirator medyczny|апарат швл|швл|аппарат ивл|ивл|beademingsapparaat|beademing|solunum cihazı|人工呼吸器|인공호흡기|인공 호흡기|呼吸机|جهاز التنفس|جهاز التنفس الصناعي',
    'ventilator alarms': 'ventway alarme|beatmungsalarm|alarmas del ventilador|alarmes du ventilateur|alarmes do ventilador|allarmi del ventilatore|alarm respiratora|тривога швл|тревога ивл|beademingsalarm|ventilatör alarmı|人工呼吸器アラーム|인공호흡기 알람|呼吸机报警|إنذار جهاز التنفس',
    'oxygen': 'sauerstoff|oxígeno|oxygène|oxigênio|ossigeno|tlen|кисень|кислород|zuurstof|oksijen|酸素|산소|氧气|أكسجين|الأكسجين',
    'bleeding': 'blutung|blutungen|blutverlust|sangrado|hemorragia|saignement|hémorragie|sangramento|krwawienie|krwotok|кровотеча|кровотечение|bloeding|bloedverlies|kanama|出血|출혈|نزيف|النزيف',
    'stop bleeding': 'blutstillung|blutung stoppen|blutung stillen|blutungen stoppen|detener el sangrado|arrêter le saignement|estancar sangramento|fermare emorragia|tamowanie krwawienia|зупинити кровотечу|остановить кровотечение|bloeding stoppen|kanamayı durdurma|止血|지혈|وقف النزيف',
    'tourniquet': 'abbinden|abbindesystem|torniquete|garrot|laccio emostatico|opaska uciskowa|турнікет|джгут|жгут|турникет|knevelverband|turnike|止血帯|지혈대|止血带|عاصبة|العاصبة',
    'pressure bandage': 'druckverband|vendaje compresivo|pansement compressif|curativo compressivo|bendaggio compressivo|opatrunek uciskowy|тиснуча пов’язка|давящая повязка|drukverband|basınçlı bandaj|圧迫包帯|압박 붕대|加压绷带|ضمادة ضغط',
    'clotting': 'blutgerinnung|gerinnung|gerinnsel|coagulación|coagulação|coagulazione|krzepnięcie krwi|згортання крові|свертывание крови|свёртывание крови|bloedstolling|pıhtılaşma|血液凝固|응고|혈액 응고|凝血|تخثر الدم',
    'resuscitation': 'wiederbelebung|reanimation|herzdruckmassage|hlw|reanimación|réanimation|reanimação|rianimazione|resuscytacja|реанімація|реанимация|слр|reanimatie|canlandırma|心肺蘇生|심폐소생술|心肺复苏|الإنعاش القلبي الرئوي',
    'assess pupils': 'pupillen prüfen|pupillenkontrolle|examinar pupilas|examiner les pupilles|avaliar pupilas|controllare le pupille|badanie źrenic|перевірити зіниці|проверить зрачки|pupillen controleren|göz bebeklerini kontrol et|瞳孔確認|동공 확인|检查瞳孔|فحص الحدقتين',
    'medication cards': 'medikamente|medikament|arzneimittel|medikamentenkarten|medikamentenliste|medicamentos|medicinas|médicaments|médicament|remédios|farmaci|medicinali|leki|ліки|медикаменти|лекарства|медикаменты|препараты|medicijnen|medicatie|geneesmiddelen|ilaç|ilaçlar|薬|薬剤|医薬品|약물|의약품|药物|药品|أدوية|الأدوية',
    'compare drugs': 'medikamente vergleichen|comparar medicamentos|comparer les médicaments|confronta farmaci|porównaj leki|порівняти ліки|сравнить лекарства|medicijnen vergelijken|ilaçları karşılaştır|薬の比較|약물 비교|药物对比|مقارنة الأدوية',
    'dose': 'dosis|dosierung|dosierungen|dosis de|dose de|dosage de|dose di|dosaggio|dawka|dawkowanie|доза|дозування|дозировка|dosering|doz|dozu|用量|投与量|용량|剂量|جرعة|الجرعة',
    'fentanyl': 'fentanilo|fentanil|fentanila|фентаніл|фентанил|фентанілу|фентанила|fentanilu|フェンタニル|펜타닐|芬太尼|فنتانيل|الفنتانيل',
    'morphine': 'morphin|morfina|морфін|морфин|morfin|モルヒネ|모르핀|吗啡|مورفين|المورفين',
    'ketamine': 'ketamin|ketamina|cetamina|кетамін|кетамин|ケタミン|케타민|氯胺酮|كيتامين|الكيتامين',
    'epinephrine': 'adrenaline|adrenalin|adrenalina|epinefrina|адреналін|адреналин|アドレナリン|에피네프린|肾上腺素|أدرينالين',
    'norepinephrine': 'noradrenaline',
    'acetaminophen': 'paracetamol',
    'magnesium sulfate': 'magnesium sulphate',
    'Tempus monitor': 'patientenmonitor|monitor anschließen|monitore|überwachung|monitor de paciente|monitor de signos vitales|moniteur|moniteur patient|monitor multiparamétrico|monitor paziente|kardiomonitor|монітор|монитор|patiëntmonitor|hasta monitörü|生体モニター|モニター|환자 모니터|监护仪|جهاز المراقبة',
    'pulse oximeter': 'pulsoximeter|pulsioximetro|oxymètre de pouls|oxímetro de pulso|pulsossimetro|pulsoksymetr|пульсоксиметр|saturatiemeter|nabız oksimetresi|パルスオキシメーター|산소포화도 측정기|血氧仪|مقياس التأكسج',
    'fentanyl dose': 'fentanyldosis|wie hoch ist die dosis von fentanyl|フェンタニルの用量|펜타닐 용량|芬太尼剂量',
    'ECG leads': 'ekg elektroden|ekg anschließen|ekg ableitungen|electrodos de ecg|électrodes ecg|eletrodos de ecg|elettrodi ecg|elektrody ekg|електроди екг|электроды экг|ecg elektroden|ekg elektrotları|心電図電極|심전도 전극|心电电极|أقطاب القلب',
    'blood pressure cuff': 'blutdruckmanschette|manguito de presión|brassard de tension|manguito de pressão|bracciale per la pressione|mankiet do ciśnieniomierza|манжета тонометра|bloeddrukband|tansiyon manşonu|血圧計|혈압계|血压袖带|كفة الضغط'
  };

  // Match these as complete questions. A search for CPR alone asks for the
  // action, while a longer option name such as CPR Endurance must stay intact.
  const questions = {
    'broken arm': [
      'Arm gebrochen|gebrochener Arm|Armbruch|Arm ist gebrochen',
      'brazo roto|brazo fracturado|fractura de brazo|fractura del brazo',
      'bras cassé|fracture du bras|bras fracturé',
      'braço quebrado|braço partido|fratura no braço|fratura do braço',
      'braccio rotto|frattura al braccio|braccio fratturato',
      'złamana ręka|złamanie ręki|złamane ramię',
      'зламана рука|перелом руки|зламав руку',
      'сломана рука|сломанная рука|перелом руки|сломал руку',
      'gebroken arm|arm gebroken|armbreuk',
      'kol kırığı|kırık kol|kolu kırıldı|kolum kırıldı',
      '腕の骨折|腕を骨折|腕が折れた|腕骨折',
      '팔 골절|팔이 부러짐|팔이 부러졌어요|팔 부러짐',
      '手臂骨折|胳膊骨折|胳膊断了|手臂断了',
      'كسر في الذراع|كسر الذراع|ذراع مكسورة|ذراعه مكسورة'
    ],
    'broken leg': [
      'Bein gebrochen|gebrochenes Bein|Beinbruch|Bein ist gebrochen',
      'pierna rota|pierna fracturada|fractura de pierna|fractura de la pierna',
      'jambe cassée|fracture de la jambe|jambe fracturée',
      'perna quebrada|perna partida|fratura na perna|fratura da perna',
      'gamba rotta|frattura alla gamba|gamba fratturata',
      'złamana noga|złamanie nogi',
      'зламана нога|перелом ноги|зламав ногу',
      'сломана нога|сломанная нога|перелом ноги|сломал ногу',
      'gebroken been|been gebroken|beenbreuk',
      'bacak kırığı|kırık bacak|bacağı kırıldı|bacağım kırıldı',
      '足の骨折|脚の骨折|足を骨折|足が折れた|脚が折れた|足骨折',
      '다리 골절|다리가 부러짐|다리가 부러졌어요|다리 부러짐',
      '腿骨折|腿骨折了|腿断了|小腿骨折',
      'كسر في الساق|كسر الساق|ساق مكسورة|رجله مكسورة'
    ],
    'broken arm or leg': [
      'Arm oder Bein gebrochen|Fractura de brazo o pierna|Fracture du bras ou de la jambe',
      'Frattura al braccio o alla gamba|Gebroken arm of been|Złamanie ręki lub nogi',
      'Fratura no braço ou na perna|Kol veya bacak kırığı|Перелом руки или ноги|Перелом руки або ноги',
      'كسر في الذراع أو الساق|手臂或腿部骨折|腕や脚の骨折|팔 또는 다리 골절'
    ],
    'start cpr': [
      terms.resuscitation, 'CPR|RCP',
      'Wie starte ich die CPR|Cómo inicio la RCP|Comment commencer la RCP|Come inizio la RCP',
      'Hoe start ik de reanimatie|Jak rozpocząć RKO|Como inicio a RCP|CPR’a nasıl başlarım',
      'Как начать СЛР|Як почати СЛР|كيف أبدأ الإنعاش القلبي الرئوي|如何开始心肺复苏|CPRを始めるには|CPR을 어떻게 시작하나요',
      'CPR beginnen|CPR starten|HLW starten|Herz Lungen Wiederbelebung|Wiederbeleben',
      'iniciar la RCP|hacer RCP|cómo hacer RCP|reanimación cardiopulmonar|compresiones torácicas',
      'commencer la RCP|faire un massage cardiaque|massage cardiaque|réanimation cardio pulmonaire|compressions thoraciques',
      'iniciar a RCP|fazer RCP|ressuscitação cardiopulmonar|compressões torácicas',
      'iniziare la RCP|fare la RCP|rianimazione cardiopolmonare|massaggio cardiaco|compressioni toraciche',
      'RKO|rozpoczęcie RKO|jak zrobić RKO|resuscytacja krążeniowo oddechowa|uciski klatki piersiowej',
      'початок СЛР|почати СЛР|серцево легенева реанімація|компресії грудної клітки',
      'начало СЛР|начать СЛР|как делать СЛР|сердечно легочная реанимация|сердечно лёгочная реанимация|непрямой массаж сердца|компрессии грудной клетки',
      'reanimatie starten|reanimeren|borstcompressies',
      'CPR’a başlama|CPR nasıl yapılır|kalp masajı|göğüs basıları|KPR|kardiyopulmoner resüsitasyon',
      'CPRの開始|心肺蘇生法|心肺蘇生のやり方|心臓マッサージ|胸骨圧迫',
      'CPR 시작|심폐 소생술|심폐소생술 시작|심폐소생술 방법|가슴 압박',
      '开始心肺复苏|怎么做心肺复苏|心肺复苏怎么做|胸外按压',
      'بدء الإنعاش القلبي الرئوي|إنعاش قلبي رئوي|الضغطات الصدرية'
    ],
    'CPR settings': [
      'Einstellungen zur CPR|CPR Einstellungen|HLW Einstellungen',
      'Ajustes de RCP|Configuración de RCP',
      'Réglages de la RCP|Paramètres de RCP',
      'Configurações de RCP|Definições de RCP',
      'Impostazioni della RCP|Impostazioni RCP',
      'Ustawienia RKO',
      'Налаштування СЛР',
      'Настройки СЛР',
      'Instellingen voor reanimatie|Reanimatie instellingen',
      'CPR ayarları|KPR ayarları',
      'CPR設定|心肺蘇生の設定|心肺蘇生設定',
      'CPR 설정|심폐소생술 설정',
      '心肺复苏设置|CPR设置',
      'إعدادات الإنعاش|إعدادات الإنعاش القلبي الرئوي'
    ],
    'not breathing': [
      'atmet nicht|atmet nicht mehr|Patient atmet nicht|Patient atmet nicht mehr|keine Atmung|Atemstillstand',
      'no respira|el paciente no respira|paciente no respira|no está respirando|no respira más',
      'ne respire pas|ne respire plus|il ne respire plus|le patient ne respire pas|le patient ne respire plus',
      'não respira|paciente não respira|o paciente não respira|não está respirando',
      'non respira|il paziente non respira|paziente non respira|non respira più',
      'nie oddycha|pacjent nie oddycha|poszkodowany nie oddycha|brak oddechu',
      'не дихає|пацієнт не дихає|поранений не дихає|немає дихання',
      'не дышит|пациент не дышит|раненый не дышит|нет дыхания',
      'ademt niet|patiënt ademt niet|de patiënt ademt niet|geen ademhaling',
      'nefes almıyor|hasta nefes almıyor|solunum yok',
      '呼吸していない|呼吸してない|息をしていない|息をしてない|患者が呼吸していない|呼吸なし',
      '호흡 없음|숨을 안 쉬어요|숨을 안 쉼|숨을 안 쉰다|환자가 숨을 안 쉬어요|호흡이 없어요|환자가 숨을 쉬지 않음',
      '没有呼吸|没呼吸|不呼吸|患者没有呼吸|伤员没呼吸|呼吸停止',
      'لا يتنفس|المريض لا يتنفس|المصاب لا يتنفس|توقف التنفس'
    ],
    'wont wake up': [
      'wacht nicht auf|Patient wacht nicht auf|wird nicht wach|Patient wird nicht wach',
      'no despierta|no se despierta|el paciente no despierta|el paciente no se despierta|paciente no despierta',
      'ne se réveille pas|il ne se réveille pas|le patient ne se réveille pas|ne reprend pas connaissance',
      'não acorda|o paciente não acorda|paciente não acorda|não recupera a consciência',
      'non si sveglia|il paziente non si sveglia|paziente non si sveglia|non riprende conoscenza',
      'nie budzi się|nie może się obudzić|pacjent się nie budzi|pacjent nie odzyskuje przytomności',
      'не прокидається|пацієнт не прокидається|не приходить до тями|Пацієнт не приходить до тями',
      'не просыпается|пациент не просыпается|не приходит в себя|не приходит в сознание|Пациент не приходит в сознание',
      'wordt niet wakker|patiënt wordt niet wakker|de patiënt wordt niet wakker',
      'uyanmıyor|hasta uyanmıyor|kendine gelmiyor',
      '起きない|目を覚まさない|患者が起きない|意識が戻らない|患者の意識が戻らない',
      '안 깨어남|깨어나지 않아요|환자가 안 깨어나요|의식이 안 돌아와요|안 일어나요|환자가 의식을 회복하지 못함',
      '醒不来|叫不醒|患者醒不来|病人醒不过来|伤员不醒|昏迷不醒|患者一直不醒',
      'لا يستيقظ|المريض لا يستيقظ|لا يستعيد وعيه|المصاب لا يفيق|المريض لا يستعيد وعيه'
    ],
    'iv not working': [
      terms['no IV flow'],
      'IV funktioniert nicht|Infusion funktioniert nicht|Zugang läuft nicht|Infusion läuft nicht durch',
      'la vía no funciona|vía no funciona|no pasa el suero|el suero no baja|el suero no gotea|El suero no fluye',
      'la perfusion ne marche pas|perfusion ne fonctionne pas|la perfusion ne fonctionne pas|perfusion bloquée|perfusion ne coule pas',
      'soro não desce|o soro não desce|soro não está pingando|acesso venoso não funciona|A infusão não flui',
      'flebo non funziona|la flebo non funziona|la flebo non scende|flebo non scende',
      'kroplówka nie działa|kroplówka nie kapie|wenflon nie działa|Kroplówka nie płynie',
      'крапельниця не працює|не тече крапельниця|Крапельниця не крапає',
      'капельница не работает|капельница не идёт|капельница не идет',
      'infuus werkt niet|infuus loopt niet door|het infuus werkt niet|Het infuus loopt niet',
      'serum çalışmıyor|serum gitmiyor|damar yolu çalışmıyor',
      '点滴が流れない|点滴が止まった|点滴が入らない|点滴が動かない',
      '수액이 안 들어가요|수액이 안 나와요|수액 안 들어감|수액이 안 내려가요|수액이 들어가지 않음',
      '输液不工作|输液不流|输液不滴了|点滴不滴|输液滴不下来',
      'المحلول لا يعمل|المحلول لا يتدفق|المحلول لا يقطر|المحلول الوريدي لا يتدفق'
    ],
    'ventilator alarm': [
      terms['ventilator alarms'],
      'Beatmungsgerät piept|Beatmungsgerät Alarm|Alarm am Beatmungsgerät|Beatmungsgerätealarm|Beatmungsgerät gibt ständig Alarm',
      'alarma del ventilador|alarma del respirador|el ventilador pita|La alarma del respirador no para',
      'alarme du ventilateur|alarme du respirateur|le respirateur sonne|L’alarme du respirateur se répète',
      'alarme do ventilador|alarme do respirador|ventilador apitando|O ventilador continua disparando alarmes',
      'allarme del ventilatore|allarme del respiratore|il ventilatore suona|Il ventilatore continua a dare l’allarme',
      'alarm respiratora|respirator piszczy|Respirator ciągle alarmuje',
      'сигнал тривоги ШВЛ|апарат ШВЛ пищить|Апарат ШВЛ постійно подає сигнал тривоги',
      'сигнал тревоги ИВЛ|аппарат ИВЛ пищит|пищит ИВЛ|Аппарат ИВЛ постоянно подаёт сигнал тревоги',
      'alarm beademingsapparaat|beademingsapparaat piept|Het beademingsapparaat blijft alarm geven',
      'solunum cihazı alarmı|ventilatör ötüyor|Ventilatör sürekli alarm veriyor',
      '人工呼吸器のアラーム|人工呼吸器が鳴る|人工呼吸器の警報|人工呼吸器のアラームが繰り返し鳴る',
      '인공 호흡기 알람|인공호흡기 경보|인공호흡기 알람이 울려요|인공호흡기 경보가 계속 울림',
      '呼吸机警报|呼吸机一直响|呼吸机报警了|呼吸机反复报警',
      'جهاز التنفس يصدر إنذارا|إنذار جهاز التنفس الصناعي|تنبيه جهاز التنفس|إنذار جهاز التنفس يتكرر'
    ],
    'blood pressure dropping': [
      'Blutdruck fällt|Blutdruck sinkt|fallender Blutdruck|Blutdruckabfall|Blutdruck sinkt weiter',
      'baja la presión|la presión baja|baja la presión arterial|caída de presión|la tensión está bajando|La presión arterial sigue bajando',
      'la tension baisse|tension qui baisse|tension qui chute|chute de tension|la tension chute|La tension continue de baisser',
      'pressão caindo|pressão arterial caindo|a pressão está caindo|queda de pressão|A pressão arterial continua caindo',
      'pressione in calo|la pressione scende|pressione che scende|calo di pressione|La pressione continua a scendere',
      'spada ciśnienie|ciśnienie spada|spadek ciśnienia|Ciśnienie krwi stale spada',
      'падає тиск|тиск падає|падіння тиску|Тиск продовжує падати',
      'падает давление|давление падает|падение давления|Давление продолжает падать',
      'bloeddruk daalt|dalende bloeddruk|bloeddruk zakt|De bloeddruk blijft dalen',
      'tansiyon düşüyor|tansiyonu düşüyor|kan basıncı düşüyor|Tansiyon düşmeye devam ediyor',
      '血圧が下がる|血圧が下がっている|血圧低下|血圧が低下|血圧が下がり続ける',
      '혈압 저하|혈압이 떨어져요|혈압이 떨어짐|혈압이 내려가요|혈압이 계속 떨어짐',
      '血压下降|血压在下降|血压一直掉|血压降低|血压持续下降',
      'ينخفض ضغط الدم|ضغط الدم ينخفض|هبوط ضغط الدم|الضغط ينزل|ضغط الدم يستمر في الانخفاض'
    ]
  };

  // Fold accents on Latin letters only. Removing every combining mark also
  // changes Japanese kana and Cyrillic letters. Keep doses and blood signs.
  function tokens(text) {
    return text.normalize('NFKC').toLowerCase()
      .normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
      .replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/ı/g, 'i')
      .replace(/[\u0640\u064b-\u065f]/g, '').replace(/[أإآ]/g, 'ا')
      .replace(/[-‐‑–](?=\p{L})/gu, ' ').replace(/[_’'ʼ?!؟。¿]+/g, ' ')
      .replace(/([a-z0-9])(?=[\p{Script=Han}\p{Script=Katakana}\p{Script=Hangul}])/gu, '$1 ')
      .trim().split(/\s+/);
  }

  const answers = new Map();
  for (const [english, groups] of Object.entries(questions)) {
    for (const phrase of groups.join('|').split('|')) answers.set(tokens(phrase).join(' '), english);
  }
  const aliases = new Map();
  let longest = 1;
  function add(alias,english) {
    const words = tokens(alias);
    aliases.set(words.join(' '), english);
    longest = Math.max(longest, words.length);
  }
  for (const [english, list] of Object.entries(terms)) {
    for (const alias of list.split('|')) add(alias,english);
  }
  // Share the same names with the cards. Keep distinct forms such as the
  // cardiac vial and the lozenge intact when matching a longer question.
  const translatedNames = /*MEDICATION_NAMES*/{};
  const canonicalDrugs = new Set();
  for (const [title, labels] of Object.entries(translatedNames)) {
    const name = title.toLowerCase().replace(/ \(txa\)$/,'');
    canonicalDrugs.add(name);
    for (const label of labels) {
      if (!label || label === title) continue;
      add(label,name);
      const plain = label.replace(/\s*[（(]TXA[)）]$/i,'');
      if (plain && plain !== label) add(plain,name);
    }
  }

  // Prefer complete action names over individual words. A mixed query can
  // still contain a brand name, number or unit outside the translated span.
  function translate(query) {
    const words = tokens(query);
    const answer = answers.get(words.join(' '));
    if (answer) return answer;
    const result = [];
    let translated = false;
    for (let i = 0; i < words.length;) {
      let end = Math.min(i + longest, words.length);
      let alias;
      while (end > i) {
        alias = aliases.get(words.slice(i, end).join(' '));
        if (alias) break;
        end--;
      }
      if (alias) {
        result.push(alias);
        translated = true;
        i = end;
      } else {
        result.push(words[i++]);
      }
    }
    return translated ? result.join(' ') : query;
  }
  // A glossary lookup needs an exact name, never a whole search intent.
  translate.medication = query => {
    const name = aliases.get(tokens(query).join(' '));
    return canonicalDrugs.has(name) ? name : undefined;
  };
  return translate;
})();
