/* 把 _build 下的模板、样式、数据、逻辑合成一个离线单文件站台。
   用法：node _build/build.js  → 生成 语文练习站台.html 与 index.html（内容相同） */
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const read = function (f) { return fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, ''); };

const CSS_FILES = ['style.css'];
const DATA_FILES = ['hanzi_data.js', 'hanzi_4a.js', 'data_pinyin.js', 'data_write.js', 'data_poems.js', 'audio_tts.js', 'data_tb4a.js', 'data_tb_all.js', 'data_pk_roster.js', 'data_jy.js'];
const APP_FILES = ['app_core.js', 'app_pinyin.js', 'app_write.js', 'app_poem.js', 'app_review.js', 'app_tb.js', 'app_tb_exam.js', 'app_grid.js', 'app_tb_center.js', 'app_nav.js', 'app_pk.js', 'app_boot.js', 'app_jy.js'];

let template = read('template.html');
const css = CSS_FILES.map(read).join('\n');
const data = DATA_FILES.map(function (f) { return '/* ===== ' + f + ' ===== */\n' + read(f); }).join('\n');
const app = APP_FILES.map(function (f) { return '/* ===== ' + f + ' ===== */\n' + read(f); }).join('\n');

/* 首次进入的加载动画表情包：直接内嵌 base64，保持单文件离线可用 */
const BOOT_PIC = 'data:image/gif;base64,' + fs.readFileSync(path.join(DIR, 'boot_pig.gif')).toString('base64');

function safeScript(s) { return s.replace(/<\/script/gi, '<\\/script'); }
let html = template;
if (html.indexOf('__BOOT_PIC__') < 0) throw new Error('模板缺少 __BOOT_PIC__ 占位符');
html = html.split('__BOOT_PIC__').join(BOOT_PIC);
html = html.split('/*__CSS__*/').join(css);
html = html.split('/*__DATA__*/').join(safeScript(data));
html = html.split('/*__APP__*/').join(safeScript(app));
if (html.indexOf('/*__CSS__*/') >= 0 || html.indexOf('/*__DATA__*/') >= 0 || html.indexOf('/*__APP__*/') >= 0) throw new Error('占位符未替换完');

const out1 = path.join(ROOT, '语文练习站台.html');
const out2 = path.join(ROOT, 'index.html');
fs.writeFileSync(out1, html, 'utf8');
fs.writeFileSync(out2, html, 'utf8');
console.log('WROTE ' + out1 + '  ' + (fs.statSync(out1).size / 1024).toFixed(1) + ' KB');
console.log('WROTE ' + out2 + '  ' + (fs.statSync(out2).size / 1024).toFixed(1) + ' KB');
