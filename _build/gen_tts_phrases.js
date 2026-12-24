/* 盘点站台里所有会送去朗读的文本 → tts_phrases.json
   用法：node _build/gen_tts_phrases.js
   规则与 speak() 调用点一一对应：
   - 拼音卡片例词 it.ex、拼读小火车答对后的 it.word、标调小屋 it.word、听音辨音 it.say
   - 写字台例词 meta.w
   - 古诗全文 p.lines.join('') */
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const read = function (f) { return fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, ''); };
const src = ['data_pinyin.js', 'data_write.js', 'data_poems.js'].map(read).join('\n');
const D = new Function(src + '\nreturn {POEMS, PY_GROUPS, PY_TRAIN, PY_LISTEN, PY_TONE, WRITE_META};')();

const words = [];
const seen = new Set();
function add(t) { t = String(t || ''); if (!t || seen.has(t)) return; seen.add(t); words.push(t); }
D.PY_GROUPS.forEach(function (g) { g.items.forEach(function (it) { add(it.ex); }); });
D.PY_TRAIN.forEach(function (it) { add(it.word); });
D.PY_LISTEN.forEach(function (it) { add(it.say); });
D.PY_TONE.forEach(function (it) { add(it.word); });
D.WRITE_META.forEach(function (m) { add(m.w); });

const poems = D.POEMS.map(function (p) { return p.lines.join(''); });

const list = [];
poems.forEach(function (t, i) { list.push({ id: 'p' + String(i + 1).padStart(3, '0'), kind: 'poem', rate: '-15%', text: t }); });
words.forEach(function (t, i) { list.push({ id: 'w' + String(i + 1).padStart(3, '0'), kind: 'word', rate: '-12%', text: t }); });

fs.writeFileSync(path.join(DIR, 'tts_phrases.json'), JSON.stringify(list, null, 1), 'utf8');
console.log('poems=' + poems.length + ' words=' + words.length + ' total=' + list.length);
