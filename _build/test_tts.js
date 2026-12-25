/* 朗读音频专项验收：内嵌音频完整性 + 无头 Edge 里真实播放。
   用法：node _build/test_tts.js   （退出码 0 = 全部通过） */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9900 + Math.floor(Math.random() * 90);
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
function getJSON(p) {
  return new Promise(function (res, rej) {
    http.get({ host: '127.0.0.1', port: PORT, path: p }, function (r) {
      let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () { try { res(JSON.parse(b)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}
const phrases = JSON.parse(fs.readFileSync(path.join(DIR, 'tts_phrases.json'), 'utf8'));
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra ? ' :: ' + JSON.stringify(extra) : '')); } else { console.log('PASS ' + name); } }

(async function () {
  const profile = path.join(process.env.TEMP, 'yw_tts_cdp_' + PORT);
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  try {
    let list = null;
    for (let i = 0; i < 80 && !list; i++) { await sleep(200); try { list = await getJSON('/json/list'); } catch (e) {} }
    if (!list || !list.length) throw new Error('连不上 Edge 调试端口');
    const page = list.find(function (t) { return t.type === 'page'; }) || list[0];
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0; const pending = new Map(); const errors = [];
    ws.addEventListener('message', function (ev) {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id); pending.delete(msg.id);
        if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errors.push('console.error: ' + msg.params.args.map(function (a) { return a.value !== undefined ? String(a.value) : (a.description || a.type); }).join(' '));
      }
    });
    await new Promise(function (res, rej) { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const send = function (method, params) { return new Promise(function (res, rej) { const my = ++id; pending.set(my, { res: res, rej: rej }); ws.send(JSON.stringify({ id: my, method: method, params: params || {} })); }); };
    const evalJS = async function (expression) {
      const r = await send('Runtime.evaluate', { expression: expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expression.slice(0, 120));
      return r.result.value;
    };
    const audioState = function () {
      return evalJS('(function(){var a=document.getElementById("ttsAudio");return {hasSrc:!!a&&a.src.indexOf("data:audio/mpeg;base64,")===0,srcLen:a?a.src.length:0,readyState:a?a.readyState:-1,duration:a?a.duration:0,currentTime:a?a.currentTime:0,paused:a?a.paused:true,ended:a?a.ended:false,ssUsed:window.__ssUsed||0};})()');
    };
    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: 'file:///' + FILE.replace(/\\/g, '/') });
    for (let i = 0; i < 150; i++) { await sleep(100); if (await evalJS('document.readyState') === 'complete') break; }
    await sleep(600);

    /* 1. 内嵌音频库完整性：全站 412 条会朗读的文本全部有内置音频（旧 183 + 四上 232），且数据完好 */
    const audit = require('./check_audio.js').audit();
    const bankInfo = await evalJS('(function(){var ks=Object.keys(TTS_BANK);var bad=[];return {count:ks.length,keys:ks};})()');
    check('音频库 412 条 = 412 条可朗读文本，无遗漏', bankInfo.count === 412 && audit.candidateCount === 412 && audit.missing.length === 0 && audit.bad.length === 0, { bank: bankInfo.count, candidates: audit.candidateCount, missing: audit.missing.length, bad: audit.bad.length });
    const missing = phrases.filter(function (p) { return bankInfo.keys.indexOf(p.text) < 0; });
    check('every phrase present in TTS_BANK', missing.length === 0, missing.map(function (p) { return p.id + ':' + p.text; }));
    let bytesOk = 0;
    for (const p of phrases) {
      const b64 = await evalJS('TTS_BANK[' + JSON.stringify(p.text) + ']');
      const file = fs.readFileSync(path.join(DIR, 'tts_mp3', p.id + '.mp3'));
      if (Buffer.from(b64, 'base64').equals(file)) bytesOk++;
    }
    check('all embedded mp3 bytes identical to source files (old 183)', bytesOk === phrases.length, { bytesOk: bytesOk });
    // 四上 232 条：解码后应与 tts_mp3_4a/t000..t231.mp3 逐字节相同
    let f4Ok = 0, f4Total = 0;
    const tbSrc = fs.readFileSync(path.join(DIR, 'data_tb4a.js'), 'utf8').replace(/^\uFEFF/, '');
    const tbD = JSON.parse(tbSrc.slice(tbSrc.indexOf('const TB4A = ') + 'const TB4A = '.length, tbSrc.lastIndexOf(';')));
    const seq = [];
    tbD.words.forEach(function (w) { if (seq.indexOf(w.w) < 0) seq.push(w.w); });
    tbD.poems.forEach(function (p) { const t = p.lines.join(''); if (seq.indexOf(t) < 0) seq.push(t); });
    for (let i = 0; i < seq.length; i++) {
      f4Total++;
      const b64 = await evalJS('TTS_BANK[' + JSON.stringify(seq[i]) + ']');
      const file = fs.readFileSync(path.join(DIR, 'tts_mp3_4a', 't' + String(i).padStart(3, '0') + '.mp3'));
      if (Buffer.from(b64, 'base64').equals(file)) f4Ok++;
    }
    check('all 四上 232 embedded mp3 bytes identical to source files', f4Ok === 232 && f4Total === 232, { f4Ok: f4Ok, f4Total: f4Total });

    /* 2. 安装探针：统计是否走了旧的系统语音（speechSynthesis） */
    await evalJS('window.__ssUsed=0; if(window.speechSynthesis){var __orig=window.speechSynthesis.speak.bind(window.speechSynthesis); window.speechSynthesis.speak=function(u){window.__ssUsed++; try{__orig(u);}catch(e){}};}');

    /* 3. 拼音卡片「听例词」：点按钮 → ttsAudio 播放 → 播完 → 再点可重播 → 离开页面自动停 */
    await evalJS('document.querySelector(".card[data-go=\\"pinyin\\"]").click()'); await sleep(400);
    const ex = await evalJS('PY_GROUPS[0].items[0].ex');
    await evalJS('document.getElementById("pySpeak").click()'); await sleep(450);
    const s1 = await audioState();
    check('pinyin card example uses TTS_BANK (' + ex + ')', s1.hasSrc && s1.ssUsed === 0, s1);
    check('audio decoded and playing', s1.readyState >= 2 && s1.duration > 0.6 && !s1.paused && s1.currentTime > 0.1, s1);
    await sleep(600);
    const s2 = await audioState();
    check('playhead advances', s2.currentTime > s1.currentTime + 0.3, { before: s1.currentTime, after: s2.currentTime });
    await sleep(1200);
    const s3 = await audioState();
    check('plays to the end', s3.ended === true || s3.currentTime >= s3.duration - 0.08, s3);
    await evalJS('document.getElementById("pySpeak").click()'); await sleep(350);
    const s4 = await audioState();
    check('replay from the beginning', !s4.paused && s4.currentTime > 0.05 && s4.currentTime < s2.currentTime + 0.6, s4);
    await evalJS('showView("home")'); await sleep(150);
    const s5 = await audioState();
    check('navigation stops narration', s5.paused === true, s5);

    /* 4. 诗词详情「朗读」：整首诗播放 */
    await evalJS('showView("poem")'); await sleep(400);
    await evalJS('document.querySelector(".poem-card").click()'); await sleep(300);
    const poemLen = await evalJS('(function(){var a=document.getElementById("ttsAudio");document.getElementById("pdSpeak").click();return true;})()');
    await sleep(500);
    const sp = await audioState();
    check('poem narration playing', sp.hasSrc && sp.ssUsed === 0 && sp.duration > 5 && !sp.paused && sp.currentTime > 0.1, sp);
    await evalJS('showView("home")'); await sleep(150);

    /* 5. 听音辨音按钮：应播放对应词语 */
    await evalJS('showView("pinyin"); document.querySelector("#pyTabs .tab[data-tab=\\"listen\\"]").click()'); await sleep(500);
    await evalJS('document.getElementById("listenSpeak").click()'); await sleep(450);
    const say = await evalJS('pyListenRound.queue[0].say');
    const expectPrefix = 'data:audio/mpeg;base64,' + (await evalJS('TTS_BANK[pyListenRound.queue[0].say].slice(0,40)'));
    const srcHead = await evalJS('document.getElementById("ttsAudio").src.slice(0,60+40)');
    const sl = await audioState();
    check('listen quiz plays its word (' + say + ')', sl.hasSrc && sl.ssUsed === 0 && sl.duration > 0.6 && !sl.paused && srcHead.indexOf(expectPrefix) === 0, sl);
    await evalJS('showView("home")'); await sleep(120);

    /* 6. 写字台例词：grid 里点一个字 → 描红面板的喇叭 */
    const wrSel = await evalJS('(function(){showView("write"); return document.querySelector("#wrGrid .char-card, #wrGrid [data-c]") ? "ok" : document.getElementById("wrGrid").innerHTML.slice(0,120);})()');
    check('write grid rendered', wrSel === 'ok', wrSel);
    if (wrSel === 'ok') {
      await sleep(300);
      await evalJS('document.querySelector("#wrGrid .char-card, #wrGrid [data-c]").click()'); await sleep(400);
      const hasTrace = await evalJS('!!document.getElementById("traceSpeak")');
      if (hasTrace) {
        await evalJS('document.getElementById("traceSpeak").click()'); await sleep(450);
        const sw = await audioState();
        check('write example word playing', sw.hasSrc && sw.ssUsed === 0 && sw.duration > 0.6 && !sw.paused, sw);
        await evalJS('showView("home")'); await sleep(100);
      }
    }

    /* 7. 四上教材同步：跟读/听写/背记的喇叭也走内置音频，不走浏览器 TTS */
    await evalJS('tbEnter()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"read\\"]").click()'); await sleep(400);
    await evalJS('document.getElementById("cReadPlay").click()'); await sleep(500);
    const tbRead = await audioState();
    check('四上跟读「听范读」播放内置音频', tbRead.hasSrc && tbRead.ssUsed === 0 && tbRead.duration > 0.6 && !tbRead.paused && tbRead.currentTime > 0.05, tbRead);
    await evalJS('document.querySelector("#view-tb .back-btn").click()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"mem\\"]").click()'); await sleep(400);
    await evalJS('document.getElementById("cMemSpeak").click()'); await sleep(550);
    const tbMem = await audioState();
    check('四上背记「听示范」整篇播放内置音频', tbMem.hasSrc && tbMem.ssUsed === 0 && tbMem.duration > 4 && !tbMem.paused && tbMem.currentTime > 0.05, tbMem);
    await evalJS('showView("home")'); await sleep(150);

    /* 8. 标点/空格变体（例如旧复习记录里的文本）也能命中内置音频库 */
    await evalJS('speak(" 爸爸。 ")'); await sleep(350);
    const alias = await audioState();
    check('punctuation/space variant hits bank via alias (爸爸。)', alias.hasSrc && alias.ssUsed === 0 && alias.duration > 0.4 && !alias.paused, alias);
    await evalJS('showView("home")'); await sleep(120);

    /* 9. 不在库里的文本：只提示请老师带读，绝不回退浏览器 TTS */
    await evalJS('window.__ttsMissing=[]; speak("这条文本不在音频库里")'); await sleep(250);
    const fb = await audioState();
    const fbExtra = await evalJS('({missing:window.__ttsMissing.slice(),toast:document.getElementById("toast").textContent})');
    check('unknown text never uses browser TTS (toast only)', fb.ssUsed === 0 && fbExtra.missing.length === 1 && /暂无内置示范音/.test(fbExtra.toast), { ssUsed: fb.ssUsed, missing: fbExtra.missing, toast: fbExtra.toast });
    // 全页所有朗读走完后，speechSynthesis 一次都没有被调用
    check('speechSynthesis was never called during the whole audio regression', (await evalJS('window.__ssUsed')) === 0, await evalJS('window.__ssUsed'));

    check('no page errors', errors.length === 0, errors);
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('TTS TEST FAILED: ' + fails) : 'TTS TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(function (e) { console.error('FATAL', e); process.exit(2); });
