import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Exercise the same offline lexer used by the viewer without a browser or game.
globalThis.window = {};
await import('../src/code-syntax.js');
const { scan } = window.WikiSourceSyntax;
const kinds = new Set(['keyword','command','macro','function','variable','number','string','comment','operator','literal']);

function inspect(text, path = 'example.sqf') {
  const { tokens, issues } = scan(path, text);
  assert.deepEqual(issues, [], path);
  const lines = text.split(/\r\n?|\n/);
  if (text && !lines.at(-1)) lines.pop();
  assert.equal(tokens.length, lines.length);
  return tokens.map((row,i) => row.map(([first,last,kind]) => [lines[i].slice(first,last),kind]));
}

const example = inspect([
  '#define RATE 1.2e-4',
  'private _rate =/* {',
  ' */ _unit getVariable ["A""B //", RATE]; // }',
  "if (true) then { ['it''s ok', 0x20, .5] call ACME_fnc_test };",
  'private _text = "one',
  'two";',
  ''
].join('\r\n'));
assert.deepEqual(example[0], [['#define','macro'],['RATE','macro'],['1.2e-4','number']]);
assert.deepEqual(example[1], [['private','keyword'],['_rate','variable'],['=','operator'],['/* {','comment']]);
assert.deepEqual(example[2], [[' */','comment'],['_unit','variable'],['getVariable','command'],
  ['"A""B //"','string'],['RATE','macro'],['// }','comment']]);
assert.deepEqual(example[3], [['if','keyword'],['true','literal'],['then','keyword'],["'it''s ok'",'string'],
  ['0x20','number'],['.5','number'],['call','keyword'],['ACME_fnc_test','function']]);
assert.deepEqual(example[4].at(-1),['"one','string']);
assert.deepEqual(example[5][0],['two"','string']);
assert.deepEqual(inspect("don't parse [", 'notes.md'), [[]]);
assert.deepEqual(inspect('', 'empty.sqf'), [[]]);
assert.deepEqual(inspect('<!-- Tag\n--><Key ID="IV">A&amp;B</Key>', 'stringtable.xml'), [
  [['<!-- Tag','comment']],
  [['-->','comment'],['<Key','keyword'],['ID','variable'],['"IV"','string'],['>','keyword'],['&amp;','literal'],['</Key','keyword'],['>','keyword']]
]);

for (const ext of ['sqf','cpp','hpp','inc','cfg','ext']) {
  const path = 'test.' + ext;
  inspect('#if FEATURE\nclass TEST { name = "x"; };\n#else\n#endif',path);
  for (const [source,line,message] of [
    ['// }\n[1,2)',2,'Expected ] instead of )'],
    ['\n  }',2,'Unexpected }'],
    ['{\n // }',1,'Missing }'],
    ['\n\n"abc',3,'Unclosed string'],
    ['\n/* {',2,'Unclosed block comment'],
    ['*/',1,'Unexpected end of block comment'],
    ['\n #ifdef EXAMPLE\n',2,'Missing #endif'],
    ['#if TEST\n#else\n#else\n#endif',3,'Unexpected #else'],
    ['#endif',1,'Unexpected #endif']
  ]) assert.deepEqual(scan(path,source).issues,[{line,message}],path);
}

// The rendering step inserts colored spans at these offsets. Offsets must
// never overlap or include a line break, even for a multi line comment.
const { files } = JSON.parse(readFileSync(new URL('../src/game-sources.json',import.meta.url),'utf8'));
let total = 0;
for (const [path,text] of Object.entries(files)) {
  const { tokens,issues } = scan(path,text);
  assert.deepEqual(issues,[],path);
  const lines = text.replace(/\r\n?/g,'\n').match(/[^\n]*\n|[^\n]+$/g) || [''];
  assert.equal(tokens.length,lines.length,path);
  for (const [line,row] of tokens.entries()) {
    let cursor = 0;
    const limit = lines[line].length - Number(lines[line].endsWith('\n'));
    for (const [first,last,kind] of row) {
      if (first < cursor || first >= last || last > limit || !kinds.has(kind)) {
        assert.fail(path + ' invalid token on line ' + (line+1));
      }
      cursor = last;
      total++;
    }
  }
}
assert(total > 0);
console.log('Checked ' + total + ' syntax spans in ' + Object.keys(files).length + ' files and all structural diagnostics.');
