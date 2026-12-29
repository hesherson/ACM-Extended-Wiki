// Read only, offline lexer for the shipped SQF and Arma configs. Inspect the
// original text, without resolving includes, expanding macros or running code.
(() => {
  'use strict';

  const keywords = new Set('if then else exitwith switch do case default for from to step while foreach foreachreversed waituntil break breakout breakto continue scopename try catch throw private params param call spawn class enum delete'.split(' '));
  const literals = new Set('true false nil objnull displaynull controlnull locationnull scriptnull grpnull tasknull confignull pi'.split(' '));
  const commands = new Set(`
    abs addEventHandler addGoggles addItemCargoGlobal addMagazineAmmoCargo addMissionEventHandler alive
    allowDamage allPlayers allUnits and animateSource animationState append apply arrayIntersect
    ASLToAGL attachedObjects attachedTo attachTo backpackContainer backpackItems boundingBoxReal
    callExtension canAdd canSuspend ceil clientOwner closeDialog closeDisplay compile configClasses
    configFile configName configOf configProperties controlsGroupCtrl cos count createDialog
    createHashMap createHashMapFromArray createSimpleObject createSoundSource createVehicle
    createVehicleLocal ctrlAddEventHandler ctrlCommit ctrlCreate ctrlDelete ctrlEnable ctrlIDC
    ctrlParent ctrlPosition ctrlSetAngle ctrlSetBackgroundColor ctrlSetFade ctrlSetFont
    ctrlSetFontHeight ctrlSetPosition ctrlSetStructuredText ctrlSetText ctrlSetTextColor ctrlSetTooltip
    ctrlShow ctrlShown ctrlText ctrlWebBrowserAction currentWeapon cutRsc cutText damage deg deleteAt
    deleteRange deleteVehicle detach diag_log diag_tickTime dialog disableCollisionWith
    disableSerialization displayAddEventHandler displayCtrl displayRemoveEventHandler distance
    distance2D exp eyePos find findDisplay findIf finite floor format gestureState get getArray getDir
    getFatigue getMousePosition getNumber getOrDefault getPlayerUID getPos getPosASL getPosASLVisual
    getPosATL getPosWorld getPosWorldVisual getTerrainHeightASL getText getUnitLoadout getUnitMovesInfo
    getVariable goggles group hashValue hasInterface hideObject hideObjectGlobal in inputAction isClass
    isEngineOn isEqualTo isEqualType isEqualTypeAll isKindOf isMultiplayer isNil isNotEqualTo isNull
    isNumber isObjectHidden isPlayer isRemoteExecuted isServer isText itemCargo joinString keys lbAdd
    lbClear lbCurSel lbData lbDelete lbSetColor lbSetCurSel lbSetData lbSetPicture lbSetPictureRight
    lbSetText lbSetTooltip lbSetValue lbSize lbText lbValue lifeState linearConversion
    lineIntersectsSurfaces ln local localize magazinesAmmoCargo max min missionNamespace mod
    modelToWorld modelToWorldVisual modelToWorldVisualWorld modelToWorldWorld name nearEntities
    nearestObjects netId not objectParent or owner parseNumber parseText pixelH pixelW player playSound
    playSound3D positionCameraToWorld ppEffectAdjust ppEffectCommit ppEffectEnable
    preprocessFileLineNumbers profileNamespace pushBack pushBackUnique random remoteExec remoteExecCall
    remoteExecutedOwner removeEventHandler removeGoggles resize round safeZoneH safeZoneW safeZoneWAbs
    safeZoneX safeZoneXAbs safeZoneY secondaryWeapon select selectionPosition selectMax selectMin
    selectWeapon serverTime set setAnimSpeedCoef setDir setObjectTexture setPosASL setPosWorld
    setUnitPos setVariable setVectorDirAndUp sin sleep sliderPosition sort splitString sqrt stance str
    switchGesture switchMove time toArray toFixed toLower toLowerANSI toString toUpper toUpperANSI
    typeName typeOf uiNamespace uiSleep uniformContainer uniformItems values vectorAdd
    vectorCrossProduct vectorDiff vectorDir vectorDirVisual vectorDistance vectorDotProduct
    vectorLinearConversion vectorMagnitude vectorModelToWorldVisual vectorMultiply vectorNormalized
    vectorUp vectorUpVisual vehicle velocity vest vestContainer vestItems worldName worldToModel
    worldToModelVisual
  `.trim().toLowerCase().split(/\s+/));

  function wordKind(word, config) {
    if (word[0] === '#') return 'macro';
    if (word[0] === '_') return 'variable';
    const lower = word.toLowerCase();
    if (keywords.has(lower)) return 'keyword';
    if (literals.has(lower)) return 'literal';
    if (lower.includes('_fnc_')) return 'function';
    if (!config && commands.has(lower)) return 'command';
    if (/^[A-Z][A-Z\d_]+$/.test(word)) return 'macro';
    // Leave unrecognized identifiers in the base color.
  }

  const pairs = {'(':')', '[':']', '{':'}'};
  const lexeme = /#[ \t]*(?:include|define|undef|ifdef|ifndef|if|elif|else|endif|pragma|line|error)\b|[a-z_]\w*|0x[\da-f]+|\$[\da-f]+|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|==|!=|>=|<=|&&|\|\||[=<>!&|+*/%#^:-]/iy;

  function scanXml(lines,tokens) {
    const xml = /<!--|-->|<\??\/?[\w:.-]+|"[^"<>]*"|'[^'<>]*'|[\w:.-]+(?=\s*=)|\??\/?>|&[\w#]+;/g;
    let inTag = false, comment = false;
    for (const [index,line] of lines.entries()) {
      let start = 0;
      while (start < line.length) {
        if (comment || line.startsWith('<!--',start)) {
          const at = line.indexOf('-->',start);
          comment = at === -1;
          const end = comment ? line.trimEnd().length : at + 3;
          if (end > start) tokens[index].push([start,end,'comment']);
          if (comment) break;
          start = end;
          continue;
        }
        xml.lastIndex = start;
        const match = xml.exec(line);
        if (!match) break;
        const part = match[0];
        if (part === '<!--') { start = match.index; continue; }
        start = xml.lastIndex;
        let kind;
        if (part.startsWith('<')) { inTag = true; kind = 'keyword'; }
        else if (part.endsWith('>')) { inTag = false; kind = 'keyword'; }
        else if (part[0] === '&') kind = 'literal';
        else if (inTag) kind = /^["']/.test(part) ? 'string' : 'variable';
        if (kind) tokens[index].push([match.index,start,kind]);
      }
    }
  }

  function scan(path, text) {
    const lines = text.replace(/\r\n?/g, '\n').match(/[^\n]*\n|[^\n]+$/g) || [''];
    const tokens = lines.map(() => []), issues = [];
    if (/\.xml$/i.test(path)) scanXml(lines,tokens);
    if (!/\.(?:sqf|hpp|cpp|inc|ext|cfg)$/i.test(path)) return {tokens,issues};

    const config = !/\.sqf$/i.test(path);
    const stack = [], conditions = [];
    let quoted = '', opened = 0;
    for (const [index, line] of lines.entries()) {
      const end = line.length - Number(line.endsWith('\n'));
      let i = 0;
      while (i < end) {
        const start = i, ch = line[i];
        if (!quoted && /\s/.test(ch)) { i++; continue; }
        if (!quoted && line.startsWith('//',i)) {
          tokens[index].push([start,end,'comment']);
          break;
        }
        if (!quoted && (ch === '"' || ch === "'" || line.startsWith('/*',i))) {
          quoted = ch === '/' ? '*/' : ch;
          opened = index + 1;
          i += quoted.length;
        }
        if (quoted) {
          const kind = quoted === '*/' ? 'comment' : 'string';
          while (i < end) {
            const close = line.indexOf(quoted,i);
            if (close < 0) { i = end; break; }
            i = close + quoted.length;
            // SQF escapes a quote by doubling it, including in single quoted text.
            if (kind === 'string' && line[i] === quoted) { i++; continue; }
            quoted = '';
            break;
          }
          tokens[index].push([start,i,kind]);
          continue;
        }
        if (ch === '*' && line[i+1] === '/') {
          issues.push({line:index+1,message:'Unexpected end of block comment'});
          i += 2;
          continue;
        }
        if (pairs[ch]) stack.push({line:index+1, expected:pairs[ch]});
        if (')]}'.includes(ch)) {
          const open = stack.pop();
          if (!open) issues.push({line:index+1,message:'Unexpected ' + ch});
          else if (ch !== open.expected) issues.push({line:index+1,message:'Expected ' + open.expected + ' instead of ' + ch});
        }
        lexeme.lastIndex = i;
        const match = lexeme.exec(line);
        if (!match) { i++; continue; }
        const value = match[0];
        i = lexeme.lastIndex;
        if (value.length > 1 && ch === '#' && !line.slice(0,start).trim()) {
          const directive = value.slice(1).trim().toLowerCase();
          if (directive.startsWith('if')) conditions.push({line:index+1});
          else if (directive === 'endif') {
            if (!conditions.pop()) issues.push({line:index+1,message:'Unexpected #endif'});
          } else if (directive === 'else' || directive === 'elif') {
            const branch = conditions.at(-1);
            if (!branch || branch.hasElse) issues.push({line:index+1,message:'Unexpected ' + value});
            else if (directive === 'else') branch.hasElse = true;
          }
        }
        const kind = /^[\d.$]/.test(value) ? 'number' : /^[a-z_]|^#./i.test(value) ? wordKind(value,config) : 'operator';
        if (kind) tokens[index].push([start,i,kind]);
      }
    }
    if (quoted) issues.push({line:opened,message:quoted === '*/' ? 'Unclosed block comment' : 'Unclosed string'});
    for (const open of conditions) issues.push({line:open.line,message:'Missing #endif'});
    for (const open of stack) issues.push({line:open.line,message:'Missing ' + open.expected});
    return {tokens,issues:issues.sort((a,b) => a.line-b.line)};
  }

  window.WikiSourceSyntax = {scan};
})();
