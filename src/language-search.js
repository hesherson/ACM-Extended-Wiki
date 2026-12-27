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
    'epinephrine': 'adrenalin|adrenalina|epinefrina|адреналін|адреналин|アドレナリン|에피네프린|肾上腺素|أدرينالين',
    'Tempus monitor': 'patientenmonitor|monitor anschließen|monitore|überwachung|monitor de paciente|monitor de signos vitales|moniteur|moniteur patient|monitor multiparamétrico|monitor paziente|kardiomonitor|монітор|монитор|patiëntmonitor|hasta monitörü|生体モニター|モニター|환자 모니터|监护仪|جهاز المراقبة',
    'pulse oximeter': 'pulsoximeter|pulsioximetro|oxymètre de pouls|oxímetro de pulso|pulsossimetro|pulsoksymetr|пульсоксиметр|saturatiemeter|nabız oksimetresi|パルスオキシメーター|산소포화도 측정기|血氧仪|مقياس التأكسج',
    'fentanyl dose': 'fentanyldosis|wie hoch ist die dosis von fentanyl|フェンタニルの用量|펜타닐 용량|芬太尼剂量',
    'ECG leads': 'ekg elektroden|ekg anschließen|ekg ableitungen|electrodos de ecg|électrodes ecg|eletrodos de ecg|elettrodi ecg|elektrody ekg|електроди екг|электроды экг|ecg elektroden|ekg elektrotları|心電図電極|심전도 전극|心电电极|أقطاب القلب',
    'blood pressure cuff': 'blutdruckmanschette|manguito de presión|brassard de tension|manguito de pressão|bracciale per la pressione|mankiet do ciśnieniomierza|манжета тонометра|bloeddrukband|tansiyon manşonu|血圧計|혈압계|血压袖带|كفة الضغط'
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

  const aliases = new Map();
  let longest = 1;
  for (const [english, list] of Object.entries(terms)) {
    for (const alias of list.split('|')) {
      const words = tokens(alias);
      aliases.set(words.join(' '), english);
      longest = Math.max(longest, words.length);
    }
  }

  // Prefer complete action names over individual words. A mixed query can
  // still contain a brand name, number or unit outside the translated span.
  return function translate(query) {
    const words = tokens(query);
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
  };
})();
