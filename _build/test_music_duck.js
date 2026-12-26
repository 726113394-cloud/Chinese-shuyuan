/* 🔇 听单词 / 朗读 / 考试内容时背景音乐自动静音，结束后自动恢复 验收（无头 Edge + CDP）
   覆盖：真实播放诗词朗读（#ttsAudio）时音乐暂停、进度不丢、声波消失、播放器显示「朗读静音」；
        中途 stopSpeak 打断后自动从原位置恢复；短词「水」自然播完（ended）后自动恢复；
        回放录音（#recAudio）同样自动静音并恢复；朗读期间手动关掉音乐，读完不会自己再响；
        音乐本来就被手动暂停时，朗读不会把音乐偷偷打开。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 10070 + Math.floor(Math.random() * 20), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_music_duck_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_musicduck_cdp_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    let list = null; for (let i = 0; i < 80 && !list; i++) { await sleep(200); try { list = await getJSON('/json/list'); } catch (e) {} }
    if (!list || !list.length) throw new Error('连不上 Edge 调试端口');
    const page = list.find(t => t.type === 'page') || list[0]; const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0; const pending = new Map(); const errors = [];
    ws.addEventListener('message', ev => { const msg = JSON.parse(ev.data); if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result); } else if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text); } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') { errors.push('console.error: ' + msg.params.args.map(a => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ')); } });
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const send = (method, params) => new Promise((res, rej) => { const my = ++id; pending.set(my, { res, rej }); ws.send(JSON.stringify({ id: my, method, params: params || {} })); });
    const evalJS = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expr.slice(0, 180)); return r.result.value; };
    const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.data, 'base64')); };
    const waitFor = async (expr, tries, gap) => { for (let i = 0; i < (tries || 100); i++) { await sleep(gap || 100); if (await evalJS(expr).catch(() => false)) return true; } return false; };
    const mstate = async () => await evalJS('window.ywMusic.state()');
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof ywMusic !== "undefined" && typeof ywGuide !== "undefined" && typeof showView === "function"', 300, 80);
    const started = await waitFor('!document.getElementById("bgm").paused && document.body.classList.contains("music-on")', 80, 100);
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()'); await sleep(900);
    const s0 = await mstate();
    check('前置：背景音乐正在播放《清平乐》，默认音量 6%，未静音', started && s0.name === '清平乐' && s0.paused === false && s0.musicOff === false && s0.ducked === false && Math.abs(s0.volume - 0.06) < 0.01 && s0.hint === '播放中', s0);

    /* ---------- 1. 真实打开诗词小馆听范读：朗读一出声，音乐自动暂停并记住进度 ---------- */
    await evalJS('showView("poem")'); await sleep(650);
    await evalJS('document.querySelector("#pm-shelf .poem-card").click()'); await sleep(550);
    const before = await mstate();
    await evalJS('document.getElementById("pdSpeak").click()');
    const ducked1 = await waitFor('window.ywMusic.state().ducked === true && document.getElementById("bgm").paused === true', 80, 50);
    const d1 = await mstate();
    const ui1 = await evalJS('(function(){var a=document.getElementById("ttsAudio"),b=document.getElementById("bgm");var f=document.getElementById("homeFab");return {ttsPaused:a.paused,ttsEnded:a.ended,ttsTime:Math.round(a.currentTime*100)/100,ttsDur:isFinite(a.duration)?Math.round(a.duration*100)/100:null,bgmTime:Math.round(b.currentTime*100)/100,hint:document.getElementById("musicHint").textContent,btnTitle:document.getElementById("musicBtn").title,btnCls:document.getElementById("musicBtn").className,btnIco:document.querySelector("#musicBtn .mt-ico").textContent,savedOff:localStorage.getItem("ywMusicOff.v1"),bodyMusic:document.body.classList.contains("music-on"),bodyDucked:document.body.classList.contains("music-ducked"),fabAnim:getComputedStyle(f,"::before").animationName,sideAnim:getComputedStyle(document.getElementById("sideSettings"),"::before").animationName};})()');
    check('听诗词范读（真实点「听朗读」）：ttsAudio 正在播，背景音乐立即自动暂停，musicOff 仍为 false、本地偏好仍为 0', ducked1 && d1.ducked === true && d1.paused === true && d1.bodyMusicOn === false && d1.contentPlaying === true && d1.musicOff === false && d1.duckCount >= 1 && d1.resumeAfterContent === true && /^0$/.test(ui1.savedOff || '0') && ui1.ttsPaused === false && ui1.ttsEnded === false && ui1.ttsDur > 1, { d1, ui1 });
    check('静音期间播放器与界面同步：提示「朗读静音」、图标 🔇、按钮带 ducked 标记，浮标与站台设置声波消失', ui1.hint === '朗读静音' && /ducked/.test(ui1.btnCls) && /off/.test(ui1.btnCls) && ui1.btnIco === '🔇' && /自动静音/.test(ui1.btnTitle) && ui1.bodyMusic === false && ui1.bodyDucked === true && ui1.fabAnim === 'none' && ui1.sideAnim === 'none', ui1);
    const musicAtDuck = d1.currentTime;
    await sleep(550);
    const d2 = await mstate();
    const ttsNow = await evalJS('(function(){var a=document.getElementById("ttsAudio");return {paused:a.paused,ended:a.ended,time:Math.round(a.currentTime*100)/100};})()');
    check('静音期间音乐停在原位置不前进、不归零；朗读音频自己在前进', d2.ducked === true && d2.paused === true && Math.abs(d2.currentTime - musicAtDuck) < 0.08 && musicAtDuck >= before.currentTime - 0.2 && musicAtDuck > 0 && ttsNow.paused === false && !ttsNow.ended && ttsNow.time > ui1.ttsTime, { before: before.currentTime, musicAtDuck, d2: d2.currentTime, ttsBefore: ui1.ttsTime, ttsNow });
    await shot('duck_01_reading_music_muted');

    /* ---------- 2. 中途打断（stopSpeak）：约 0.3 秒后自动从原位置恢复 ---------- */
    const r0 = (await mstate()).resumeCount;
    await evalJS('stopSpeak()'); await sleep(850);
    const afterStop = await mstate();
    const ttsStopped = await evalJS('(function(){var a=document.getElementById("ttsAudio");return {paused:a.paused,hint:document.getElementById("musicHint").textContent,btnDucked:document.getElementById("musicBtn").classList.contains("ducked"),bodyMusic:document.body.classList.contains("music-on"),fabAnim:getComputedStyle(document.getElementById("homeFab"),"::before").animationName,sideAnim:getComputedStyle(document.getElementById("sideSettings"),"::before").animationName};})()');
    check('中途停下朗读（如切走页面/重新点读）：背景音乐自动恢复播放，从暂停时的位置继续，浮标声波重新出现（抽屉未开时站台设置不跑动画）', afterStop.ducked === false && afterStop.paused === false && afterStop.bodyMusicOn === true && afterStop.resumeCount === r0 + 1 && afterStop.hint === '播放中' && afterStop.currentTime >= musicAtDuck - 0.15 && afterStop.currentTime < musicAtDuck + 1.6 && ttsStopped.paused === true && ttsStopped.hint === '播放中' && ttsStopped.btnDucked === false && ttsStopped.bodyMusic === true && ttsStopped.fabAnim === 'musWavePigYw' && ttsStopped.sideAnim === 'none', { musicAtDuck, afterStop, ttsStopped, r0 });

    /* ---------- 3. 短词「水」自然播完（ended）：读完自动恢复 ---------- */
    const r1 = (await mstate()).resumeCount;
    await evalJS('speak("水")');
    const ducked2 = await waitFor('window.ywMusic.state().ducked === true', 60, 40);
    const wMid = await mstate();
    const ended = await waitFor('document.getElementById("ttsAudio").ended === true || document.getElementById("ttsAudio").paused === true', 120, 50);
    await sleep(650);
    const afterWord = await mstate();
    check('听单词「水」：出声时自动静音，自然播完后约 0.24 秒自动恢复音乐并继续前进', ducked2 && wMid.ducked === true && wMid.paused === true && ended && afterWord.ducked === false && afterWord.resumeCount === r1 + 1 && afterWord.paused === false && afterWord.bodyMusicOn === true && afterWord.hint === '播放中' && (await evalJS('document.getElementById("ttsAudio").ended === true || document.getElementById("ttsAudio").paused === true')), { ducked2, wMid: { ducked: wMid.ducked, paused: wMid.paused, hint: wMid.hint }, ended, afterWord, r1 });

    /* ---------- 4. 回放录音（#recAudio）同样自动静音并恢复 ---------- */
    const r2 = (await mstate()).resumeCount;
    await evalJS('playRecorded("data:audio/mpeg;base64," + TTS_BANK["水"])');
    const ducked3 = await waitFor('window.ywMusic.state().ducked === true', 60, 40);
    const recMid = await evalJS('(function(){var a=document.getElementById("recAudio");return {paused:a.paused,ended:a.ended,time:a.currentTime};})()');
    const recEnded = await waitFor('document.getElementById("recAudio").ended === true || document.getElementById("recAudio").paused === true', 120, 50);
    await sleep(650);
    const afterRec = await mstate();
    check('回放录音（听我的跟读/背诵）：record 音频一响音乐也自动静音，播完自动恢复', ducked3 && recMid.paused === false && recEnded && afterRec.ducked === false && afterRec.resumeCount === r2 + 1 && afterRec.paused === false && afterRec.bodyMusicOn === true, { ducked3, recMid, recEnded, afterRec: { ducked: afterRec.ducked, paused: afterRec.paused, resumeCount: afterRec.resumeCount, r2 } });

    /* ---------- 5. 朗读静音期间手动点按钮关闭音乐：读完不会自己再响 ---------- */
    const r3 = (await mstate()).resumeCount;
    await evalJS('speak("水")');
    await waitFor('window.ywMusic.state().ducked === true', 60, 40);
    await evalJS('document.getElementById("musicBtn").click()'); await sleep(200);
    const manualOff = await mstate();
    const manualUi = await evalJS('(function(){return {hint:document.getElementById("musicHint").textContent,saved:localStorage.getItem("ywMusicOff.v1"),duckedCls:document.getElementById("musicBtn").classList.contains("ducked"),bodyDucked:document.body.classList.contains("music-ducked")};})()');
    await waitFor('document.getElementById("ttsAudio").ended === true || document.getElementById("ttsAudio").paused === true', 120, 50);
    await sleep(700);
    const afterManualOff = await mstate();
    check('朗读静音时手动点音乐按钮 = 彻底关闭：提示回到「已停止」、写入 ywMusicOff=1，读完不会自动恢复', manualOff.ducked === false && manualOff.musicOff === true && manualOff.paused === true && manualOff.resumeAfterContent === false && manualUi.hint === '已停止' && manualUi.saved === '1' && manualUi.duckedCls === false && manualUi.bodyDucked === false && afterManualOff.paused === true && afterManualOff.musicOff === true && afterManualOff.ducked === false && afterManualOff.resumeCount === r3, { manualOff, manualUi, afterManualOff: { paused: afterManualOff.paused, musicOff: afterManualOff.musicOff, ducked: afterManualOff.ducked, resumeCount: afterManualOff.resumeCount, r3 } });

    /* ---------- 6. 音乐本来就被手动暂停：朗读时保持静音、读完不会偷偷自动播放 ---------- */
    const sPaused = await mstate();
    const dc0 = sPaused.duckCount;
    await evalJS('speak("水")'); await sleep(300);
    const midManualPaused = await mstate();
    await waitFor('document.getElementById("ttsAudio").ended === true || document.getElementById("ttsAudio").paused === true', 120, 50);
    await sleep(700);
    const afterManualPaused = await mstate();
    check('音乐已手动暂停时听单词：朗读照常播放，但不会把音乐偷偷打开（duckCount 不增加、读完仍暂停）', midManualPaused.paused === true && midManualPaused.ducked === false && afterManualPaused.paused === true && afterManualPaused.musicOff === true && afterManualPaused.bodyMusicOn === false && afterManualPaused.duckCount === dc0, { dc0, midManualPaused: { paused: midManualPaused.paused, ducked: midManualPaused.ducked, contentPlaying: midManualPaused.contentPlaying, duckCount: midManualPaused.duckCount }, afterManualPaused: { paused: afterManualPaused.paused, musicOff: afterManualPaused.musicOff, duckCount: afterManualPaused.duckCount } });
    await evalJS('ywMusic.play()'); await sleep(500);
    const restored = await mstate();
    check('再次打开音乐恢复正常播放与声波', restored.paused === false && restored.musicOff === false && restored.bodyMusicOn === true && restored.hint === '播放中' && (await evalJS('getComputedStyle(document.getElementById("homeFab"),"::before").animationName')) === 'musWavePigYw', restored);

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  await sleep(500); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  console.log(fails ? ('MUSIC DUCK TEST FAILED ' + fails) : 'MUSIC DUCK TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
