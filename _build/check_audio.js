/* ============================================================
   音频覆盖自检（Node，无浏览器）：盘点站台里所有会被 speak() 朗读的文本，
   检查 TTS_BANK 是否逐条都有可用的内嵌 mp3，供 build.js 与测试调用。
   用法：node _build/check_audio.js   （退出码 0 = 全覆盖且音频数据完好）
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const DIR = __dirname;
const read = function (f) { return fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, ''); };

function collectCandidates() {
  const code = ['data_pinyin.js', 'data_write.js', 'data_poems.js', 'data_tb4a.js']
    .map(function (f) { return read(f); }).join('\n;\n') +
    '\n;globalThis.__AUDIO_DATA__={PY_GROUPS,PY_TRAIN,PY_LISTEN,PY_TONE,WRITE_META,POEMS,TB4A};';
  const sb = {};
  vm.runInNewContext(code, sb);
  const D = sb.__AUDIO_DATA__;
  const map = new Map();
  function add(text, from) {
    text = String(text == null ? '' : text);
    if (!text) return;
    if (!map.has(text)) map.set(text, []);
    if (map.get(text).indexOf(from) < 0) map.get(text).push(from);
  }
  D.PY_GROUPS.forEach(function (g) { g.items.forEach(function (it) { add(it.ex, '拼音卡片例词'); }); });
  D.PY_TRAIN.forEach(function (it) { add(it.word, '拼读小火车'); });
  D.PY_LISTEN.forEach(function (it) { add(it.say, '听音辨音'); });
  D.PY_TONE.forEach(function (it) { add(it.word, '标调小屋'); });
  D.WRITE_META.forEach(function (m) { add(m.w, '写字台例词'); });
  D.POEMS.forEach(function (p) { add(p.lines.join(''), '诗词小馆·' + p.title); });
  D.TB4A.words.forEach(function (it) { add(it.w, '四上词语表'); });
  D.TB4A.poems.forEach(function (p) { add(p.lines.join(''), '四上必背·' + p.title); });
  return map;
}

function loadBank() {
  const real = fs.existsSync(path.join(DIR, 'audio_real.js')) ? read('audio_real.js') : '';
  const code = read('audio_tts.js') + '\n' + real + '\n;globalThis.__TTS_BANK__=TTS_BANK;';
  const sb = {};
  vm.runInNewContext(code, sb);
  return sb.__TTS_BANK__ || {};
}

function isMp3Buffer(buf) {
  if (!buf || buf.length < 800) return false;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true; // ID3
  return buf[0] === 0xFF && (buf[1] & 0xE0) === 0xE0; // MPEG 帧同步
}

function audit() {
  const cands = collectCandidates();
  const bank = loadBank();
  const missing = [], bad = [];
  let totalBytes = 0;
  cands.forEach(function (froms, text) {
    if (!Object.prototype.hasOwnProperty.call(bank, text) || !bank[text]) {
      missing.push({ text: text, from: froms });
    }
  });
  Object.keys(bank).forEach(function (key) {
    const val = bank[key];
    if (typeof val !== 'string' || !val) { bad.push({ text: key, reason: '空数据' }); return; }
    let buf;
    try { buf = Buffer.from(val, 'base64'); } catch (e) { bad.push({ text: key, reason: 'base64 解码失败' }); return; }
    totalBytes += buf.length;
    if (!isMp3Buffer(buf)) bad.push({ text: key, reason: '不是有效的 mp3 数据（' + buf.length + ' 字节）' });
  });
  const unused = Object.keys(bank).filter(function (k) { return !cands.has(k); });
  // 标点/空格归一化后如果两条音频撞名，仅供提示（speak 仍优先精确匹配）
  function norm(s) { return String(s).replace(/[\s\u3000]/g, '').replace(/[，。！？；：、“”‘’（）()《》〈〉—…·,.!?;:'"\-_＿]/g, ''); }
  const seen = {}, collisions = [];
  Object.keys(bank).forEach(function (k) { const n = norm(k); if (seen[n] && seen[n] !== k) collisions.push([seen[n], k]); else seen[n] = k; });
  return { candidateCount: cands.size, bankCount: Object.keys(bank).length, missing: missing, bad: bad, unused: unused, collisions: collisions, totalBytes: totalBytes };
}

if (require.main === module) {
  const r = audit();
  console.log('朗读文本 ' + r.candidateCount + ' 条 / 音频库 ' + r.bankCount + ' 条 / 音频合计 ' + (r.totalBytes / 1024 / 1024).toFixed(2) + ' MB');
  if (r.missing.length) { console.log('缺少音频 ' + r.missing.length + ' 条：'); r.missing.forEach(function (m) { console.log('  - ' + JSON.stringify(m.text) + '  [' + m.from.join('、') + ']'); }); }
  if (r.bad.length) { console.log('损坏音频 ' + r.bad.length + ' 条：'); r.bad.forEach(function (m) { console.log('  - ' + JSON.stringify(m.text) + '：' + m.reason); }); }
  if (r.unused.length) console.log('提示：音频库中未被当前按钮直接引用的条目 ' + r.unused.length + ' 条');
  if (r.collisions.length) console.log('提示：归一化同名的音频 ' + r.collisions.length + ' 组');
  const ok = !r.missing.length && !r.bad.length;
  console.log(ok ? 'AUDIO COVERAGE OK' : 'AUDIO COVERAGE FAILED');
  process.exit(ok ? 0 : 1);
}
module.exports = { audit: audit, collectCandidates: collectCandidates };
