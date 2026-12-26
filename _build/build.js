/* 把 _build 下的模板、样式、数据、逻辑合成一个离线单文件站台。
   用法：node _build/build.js  → 生成 语文练习站台.html 与 index.html（内容相同） */
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const read = function (f) { return fs.readFileSync(path.join(DIR, f), 'utf8').replace(/^\uFEFF/, ''); };

/* 构建前先做音频覆盖自检：任何会朗读的文本缺内置音频、或音频数据损坏，都不允许产出页面 */
const audioAudit = require('./check_audio.js').audit();
if (audioAudit.missing.length || audioAudit.bad.length) {
  throw new Error('音频覆盖不完整：缺 ' + audioAudit.missing.length + ' 条，损坏 ' + audioAudit.bad.length + ' 条');
}
console.log('AUDIO COVERAGE ' + audioAudit.candidateCount + ' 条朗读文本全部有内置示范音（音频库共 ' + audioAudit.bankCount + ' 条 / ' + (audioAudit.totalBytes / 1024 / 1024).toFixed(2) + ' MB）');

const CSS_FILES = ['style.css', 'style_fx.css', 'style_pkfx.css', 'style_pk.css', 'style_guide.css', 'style_music.css', 'style_motion_more.css'];
const DATA_FILES = ['hanzi_data.js', 'hanzi_4a.js', 'hanzi_jy.js', 'data_pinyin.js', 'data_write.js', 'data_poems.js', 'audio_tts.js', 'audio_real.js', 'data_tb4a.js', 'data_tb_all.js', 'data_pk_roster.js', 'data_final2026.js', 'data_words3.js', 'data_jy.js', 'data_hints.js'];
const APP_FILES = ['app_core.js', 'app_pinyin.js', 'app_write.js', 'app_poem.js', 'app_review.js', 'app_tb.js', 'app_tb_exam.js', 'stroke_match.js', 'app_grid.js', 'app_hints.js', 'app_tb_center.js', 'app_nav.js', 'pkfx.js', 'app_pk.js', 'app_boot.js', 'app_jy.js', 'app_fx.js', 'app_glass_motion.js', 'app_guide.js', 'app_uisfx.js', 'app_music.js'];

/* 背景音乐：10 首 m4a 原曲独立放在网站根目录 audio/bgm/，不内嵌进 HTML；
   网页与音乐文件夹一起部署（本地把 audio 文件夹和 html 放在一起即可）；第一首《清平乐》 */
const MUSIC_TRACKS = [
  { id: 'qingpingle', name: '清平乐', file: 'qingpingle.m4a', dur: '02:08' },
  { id: 'zhulin', name: '竹林', file: 'zhulin.m4a', dur: '03:38' },
  { id: 'beiming', name: '悲鸣', file: 'beiming.m4a', dur: '02:03' },
  { id: 'chanxin', name: '静心空灵的禅音', file: 'chanxin.m4a', dur: '02:20' },
  { id: 'guqin', name: '古琴·东方禅意音乐', file: 'guqin.m4a', dur: '02:17' },
  { id: 'taifengdian', name: '太疯癫 (Inst.)', file: 'taifengdian.m4a', dur: '03:16' },
  { id: 'dianqiuxiang', name: '点秋香 (Inst.)', file: 'dianqiuxiang.m4a', dur: '02:47' },
  { id: 'liushuitaohua', name: '流水桃花', file: 'liushuitaohua.m4a', dur: '02:17' },
  { id: 'feixueyuhua', name: '飞雪玉花', file: 'feixueyuhua.m4a', dur: '01:49' },
  { id: 'jiangshangqingfeng', name: '江上清风游', file: 'jiangshangqingfeng.m4a', dur: '04:30' }
];
const AUDIO_OUT = path.join(ROOT, 'audio', 'bgm');
fs.mkdirSync(AUDIO_OUT, { recursive: true });
const musicBank = [];
let musicBytes = 0;
for (const t of MUSIC_TRACKS) {
  const p = path.join(DIR, 'music', t.file);
  if (!fs.existsSync(p)) throw new Error('缺少背景音乐文件：_build/music/' + t.file);
  const st = fs.statSync(p);
  const head = Buffer.alloc(16);
  const fd = fs.openSync(p, 'r'); fs.readSync(fd, head, 0, 16, 0); fs.closeSync(fd);
  if (st.size < 100000 || head.slice(4, 8).toString('latin1') !== 'ftyp') throw new Error('背景音乐文件损坏或格式不对：' + t.file);
  fs.copyFileSync(p, path.join(AUDIO_OUT, t.file));
  musicBytes += st.size;
  musicBank.push({ id: t.id, name: t.name, src: 'audio/bgm/' + t.file, dur: t.dur, bytes: st.size });
}
const music = '/* ===== 背景音乐（外置 audio/bgm/*.m4a，按需加载，不内嵌） ===== */\nconst MUSIC_BANK = ' + JSON.stringify(musicBank) + ';';
console.log('MUSIC EXTERNAL ' + musicBank.length + ' 首 / ' + (musicBytes / 1024 / 1024).toFixed(2) + ' MB → audio/bgm/（不内嵌 HTML；第一首：' + musicBank[0].name + '）');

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
html = html.split('/*__MUSIC__*/').join(safeScript(music));
html = html.split('/*__APP__*/').join(safeScript(app));
if (html.indexOf('/*__CSS__*/') >= 0 || html.indexOf('/*__DATA__*/') >= 0 || html.indexOf('/*__MUSIC__*/') >= 0 || html.indexOf('/*__APP__*/') >= 0) throw new Error('占位符未替换完');

const out1 = path.join(ROOT, '语文练习站台.html');
const out2 = path.join(ROOT, 'index.html');
fs.writeFileSync(out1, html, 'utf8');
fs.writeFileSync(out2, html, 'utf8');
console.log('WROTE ' + out1 + '  ' + (fs.statSync(out1).size / 1024).toFixed(1) + ' KB');
console.log('WROTE ' + out2 + '  ' + (fs.statSync(out2).size / 1024).toFixed(1) + ' KB');
