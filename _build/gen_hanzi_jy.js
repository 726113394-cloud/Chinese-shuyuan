/* 生成 _build/hanzi_jy.js：补齐积累与运用题库汉字填空所需的笔顺数据（Make Me a Hanzi / hanzi-writer-data，Arphic Public License）
   数据源默认 D:\Ollama\yw_tts_work\hanzi_pkg\node_modules\hanzi-writer-data，也可用环境变量 HANZI_SRC 指定。
   用法：node _build/gen_hanzi_jy.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = __dirname;
const SRC = process.env.HANZI_SRC || 'D:\\Ollama\\yw_tts_work\\hanzi_pkg\\node_modules\\hanzi-writer-data';
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, '');
const ctx = { window: {}, console }; vm.createContext(ctx);
for (const f of ['hanzi_data.js', 'hanzi_4a.js', 'data_final2026.js', 'data_words3.js', 'data_jy.js']) vm.runInContext(read(f), ctx);
const has = ch => vm.runInContext('!!HANZI[' + JSON.stringify(ch) + ']', ctx);
const BANK = vm.runInContext('JY_BANK', ctx), W3 = vm.runInContext('JY_WORDS3', ctx);
const need = new Set(); let pure = 0;
BANK.concat(W3).filter(q => q.type === 'fill').forEach(q => {
  q.answers.forEach(a => {
    const ans = String(a[0]);
    if (/^[\u4e00-\u9fff]+$/.test(ans)) { pure++; for (const ch of ans) if (!has(ch)) need.add(ch); }
  });
});
const out = {}, miss = [];
for (const ch of Array.from(need).sort()) {
  const fp = path.join(SRC, ch + '.json');
  if (!fs.existsSync(fp)) { miss.push(ch); continue; }
  const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
  out[ch] = { s: j.strokes, m: j.medians };
}
const js = '/* 积累与运用题库补充字的笔顺数据（Make Me a Hanzi / hanzi-writer-data，Arphic Public License）；由 _build/gen_hanzi_jy.js 生成 */\n(function(){var HJ=' + JSON.stringify(out) + ';if(typeof HANZI!=="undefined"){for(var k in HJ){if(!HANZI[k])HANZI[k]=HJ[k];}}window.__HANZIJY=HJ;})();\n';
fs.writeFileSync(path.join(DIR, 'hanzi_jy.js'), js, 'utf8');
console.log('pure blanks', pure, 'need chars', need.size, 'generated', Object.keys(out).length, 'missing', miss.length, miss.join(' '), 'bytes', js.length);
