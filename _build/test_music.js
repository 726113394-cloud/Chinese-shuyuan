/* 🎵 背景音乐播放器验收（无头 Edge + CDP，真实音频解码/播放 + 真实点按）
   覆盖：10 首内嵌 m4a 曲目顺序（第一首清平乐）；默认自动播放、曲名/序号/提示；
        播放中左上角浮标与侧边栏「站台设置」声波（伪元素动画真的在跑）；
        设置弹窗里播放/停止、上一首/下一首（含循环）、播完自动下一首、音量与本地记忆；
        暂停后声波立即消失；刷新后恢复暂停/曲目/音量；动效关闭时改为静止光环。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 10010 + Math.floor(Math.random() * 20), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_music_shots');
const EXP_TRACKS = ['清平乐', '竹林', '悲鸣', '静心空灵的禅音', '古琴·东方禅意音乐', '太疯癫 (Inst.)', '点秋香 (Inst.)', '流水桃花', '飞雪玉花', '江上清风游'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_music_cdp_' + PORT + '_' + Date.now());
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
    const waitReady = async () => { await waitFor('document.readyState === "complete" && typeof ywMusic !== "undefined" && typeof ywGuide !== "undefined"', 300, 80); };
    const clickAt = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); };
    const clickSel = async sel => {
      const p = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;try{e.scrollIntoView({block:"center",inline:"center"});}catch(x){}var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};})()');
      if (!p || !p.w) throw new Error('找不到 ' + sel);
      await sleep(100);
      const p2 = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()');
      await clickAt(p2.x, p2.y);
    };
    const mstate = async () => await evalJS('window.ywMusic.state()');
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitReady();
    const started = await waitFor('!document.getElementById("bgm").paused && document.body.classList.contains("music-on")', 60, 100);

    /* ---------- 1. 曲库与默认第一首《清平乐》自动播放 ---------- */
    const lib = await evalJS('(function(){return {tracks:ywMusic.tracks,names:MUSIC_BANK.map(function(t){return t.name;}),ids:MUSIC_BANK.map(function(t){return t.id;}),srcs:MUSIC_BANK.map(function(t){return t.src;}),durs:MUSIC_BANK.map(function(t){return t.dur;}),bytes:MUSIC_BANK.map(function(t){return t.bytes;}),noB64:MUSIC_BANK.every(function(t){return typeof t.b64==="undefined"&&!t.mime&&/^audio\\/bgm\\/[a-z]+\\.m4a$/.test(t.src);}),title:document.title};})()');
    check('10 首外置 m4a 曲目（audio/bgm/*.m4a），第一首是《清平乐》，其余按选定顺序排列，带时长且不含内嵌 base64', lib.tracks.length === 10 && lib.tracks.join('|') === EXP_TRACKS.join('|') && lib.names.join('|') === EXP_TRACKS.join('|') && lib.ids[0] === 'qingpingle' && lib.srcs[0] === 'audio/bgm/qingpingle.m4a' && lib.noB64 && lib.bytes.every(b => b > 1200000 && b < 3500000) && lib.bytes[0] === 1579300 && lib.durs.join(',') === '02:08,03:38,02:03,02:20,02:17,03:16,02:47,02:17,01:49,04:30', { tracks: lib.tracks, ids: lib.ids, srcs: lib.srcs, durs: lib.durs, bytes: lib.bytes, noB64: lib.noB64 });
    const audioDir = path.join(ROOT, 'audio', 'bgm');
    const audioFilesOk = ['qingpingle', 'zhulin', 'beiming', 'chanxin', 'guqin', 'taifengdian', 'dianqiuxiang', 'liushuitaohua', 'feixueyuhua', 'jiangshangqingfeng'].every(f => fs.existsSync(path.join(audioDir, f + '.m4a')) && fs.statSync(path.join(audioDir, f + '.m4a')).size > 1200000);
    const htmlSize = fs.statSync(FILE).size;
    check('音频独立放在网站 audio/bgm 文件夹（10 首原曲齐全），HTML 体积回到约 15–16MB、不再内嵌音乐 base64', audioFilesOk && htmlSize > 14000000 && htmlSize < 18000000, { audioFilesOk, htmlSize, htmlMB: Math.round(htmlSize / 1048576 * 10) / 10 });
    const s0 = await mstate();
    const ui0 = await evalJS('(function(){var a=document.getElementById("bgm");return {name:document.getElementById("musicName").textContent,title:document.getElementById("musicName").title,hint:document.getElementById("musicHint").textContent,btnIco:document.querySelector("#musicBtn .mt-ico").textContent,btnOff:document.getElementById("musicBtn").classList.contains("off"),volVal:document.getElementById("musicVol").value,volLab:document.getElementById("volLab").textContent,dur:a.duration,ct:a.currentTime,rs:a.readyState};})()');
    check('首次进入自动播放第一首《清平乐》：从外置 audio/bgm/qingpingle.m4a 真实解码播放中（paused=false、时长约 128 秒、时间在推进）', started && s0.trackIdx === 0 && s0.name === '清平乐' && s0.paused === false && s0.bodyMusicOn === true && s0.srcIsExternal === true && s0.src === 'audio/bgm/qingpingle.m4a' && s0.srcAttr === 'audio/bgm/qingpingle.m4a' && s0.dur === '02:08' && s0.loadError === false && s0.duration > 120 && s0.duration < 135 && ui0.name === '清平乐 · 1/10' && ui0.title === '清平乐' && ui0.hint === '播放中' && ui0.btnOff === false && ui0.btnIco === '🎵' && s0.volume === 0.06 && ui0.volVal === '6' && ui0.volLab === '6%', { started, s0, ui0 });
    const t1 = (await mstate()).currentTime; await sleep(700); const t2 = (await mstate()).currentTime;
    check('音乐时间真的在向前走（播放 0.7 秒后 currentTime 增加）', t2 > t1 + 0.3, { t1, t2 });

    /* ---------- 2. 播放中：左上角浮标声波 ---------- */
    const rip0 = await evalJS('(function(){var f=document.getElementById("homeFab");var b=getComputedStyle(f,"::before"),a=getComputedStyle(f,"::after"),i=getComputedStyle(f.querySelector(".fab-ico"));return {body:document.body.className,beforeAnim:b.animationName,beforeDur:b.animationDuration,beforeContent:b.content,beforeTransform:b.transform,afterAnim:a.animationName,afterDelay:a.animationDelay,afterTransform:a.transform,icoAnim:i.animationName,icoT:i.transform};})()');
    await sleep(320);
    const rip1 = await evalJS('(function(){var f=document.getElementById("homeFab");var b=getComputedStyle(f,"::before"),a=getComputedStyle(f,"::after"),i=getComputedStyle(f.querySelector(".fab-ico"));return {b:b.transform,a:a.transform,i:i.transform};})()');
    check('播放中左上角浮标出现两圈声波：::before/::after 播放 musWavePigYw（错开 0.95 秒），图标轻微摇摆', /music-on/.test(rip0.body) && rip0.beforeAnim === 'musWavePigYw' && rip0.beforeDur === '1.9s' && rip0.beforeContent !== 'none' && rip0.beforeTransform !== 'none' && rip0.afterAnim === 'musWavePigYw' && rip0.afterDelay === '0.95s' && rip0.icoAnim === 'musPigBounceYw', rip0);
    check('声波真的在扩散：间隔 0.32 秒读取两圈波纹与图标的 transform 都发生了变化', rip1.b !== rip0.beforeTransform && rip1.a !== rip0.afterTransform && rip1.i !== rip0.icoT, { before: { b: rip0.beforeTransform, a: rip0.afterTransform, i: rip0.icoT }, after: rip1 });
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()'); await sleep(900);
    await shot('mus_01_home_playing');

    /* ---------- 3. 打开侧边栏：「站台设置」整行呼吸描边 + 齿轮声波 ---------- */
    await evalJS('document.getElementById("homeFab").click()'); await sleep(520);
    const side = await evalJS('(function(){var item=document.getElementById("sideSettings"),ico=item.querySelector(".side-ico"),arrow=item.querySelector(".side-arrow");var gb=getComputedStyle(ico,"::before"),ga=getComputedStyle(ico,"::after"),gi=getComputedStyle(item,"::before"),ar=getComputedStyle(arrow);return {open:document.body.classList.contains("side-open"),txt:item.innerText.replace(/\\s+/g," "),label:item.querySelector(".side-txt b").textContent,itemAnim:getComputedStyle(item).animationName,glowAnim:gi.animationName,glowDur:gi.animationDuration,glowShadow:gi.boxShadow,gearAnim:gb.animationName,gearContent:gb.content,gearTransform:gb.transform,gearAfterAnim:ga.animationName,gearAfterDelay:ga.animationDelay,gearAfterTransform:ga.transform,arrowAnim:ar.animationName,arrowT:ar.transform,icoBg:getComputedStyle(ico).backgroundColor,itemBg:getComputedStyle(item).backgroundImage};})()');
    await sleep(850);
    const side2 = await evalJS('(function(){var item=document.getElementById("sideSettings"),ico=item.querySelector(".side-ico");return {gear:getComputedStyle(ico,"::before").transform,gear2:getComputedStyle(ico,"::after").transform,arrow:getComputedStyle(item.querySelector(".side-arrow")).transform,glow:getComputedStyle(item,"::before").boxShadow};})()');
    check('侧边栏项已叫「站台设置」；播放中整行暖橙高亮并跑呼吸描边 musWaveItemYw，齿轮图标两圈声波 musWaveGearYw', side.open && side.label === '站台设置' && /背景音乐/.test(side.txt) && side.itemAnim === 'mmSideItemIn' && side.glowAnim === 'musWaveItemYw' && side.glowDur === '1.9s' && side.gearAnim === 'musWaveGearYw' && side.gearContent !== 'none' && side.gearAfterAnim === 'musWaveGearYw' && side.gearAfterDelay === '0.95s' && side.arrowAnim === 'musArrowNudgeYw' && /gradient/.test(side.itemBg), side);
    check('「站台设置」的齿轮声波（含错开 0.95 秒的第二圈）与呼吸描边真的在动：间隔约 0.85 秒后 transform / box-shadow 发生变化', side2.gear !== side.gearTransform && side2.gear2 !== 'none' && side2.gear2 !== side.gearAfterTransform && side2.arrow !== side.arrowT && side2.glow !== side.glowShadow, { before: { gear: side.gearTransform, gear2: side.gearAfterTransform, arrow: side.arrowT, glow: side.glowShadow }, after: side2 });
    await shot('mus_02_sidebar_ripple');

    /* ---------- 4. 设置弹窗里的播放器：曲名、序号、按钮、音量，不横向溢出 ---------- */
    await evalJS('document.getElementById("sideSettings").click()'); await sleep(520);
    const panel = await evalJS('(function(){var m=document.getElementById("setMask"),bar=document.getElementById("musicBar"),r=bar.getBoundingClientRect(),mr=document.querySelector("#setMask .modal").getBoundingClientRect();return {shown:!m.hidden,title:document.getElementById("setTitle").textContent,musicBtn:document.getElementById("musicBtn").innerText.replace(/\\s+/g," "),musicBtnTitle:document.getElementById("musicBtn").title,name:document.getElementById("musicName").textContent,prev:!!document.getElementById("musicPrev"),next:!!document.getElementById("musicNext"),vol:document.getElementById("musicVol").value,vlab:document.getElementById("volLab").textContent,note:document.getElementById("musicNote").textContent,barW:Math.round(r.width),barScroll:bar.scrollWidth,barClient:bar.clientWidth,modalW:Math.round(mr.width),modalTop:Math.round(mr.top),modalBottom:Math.round(mr.bottom),vh:innerHeight,mrowAnim:getComputedStyle(document.querySelector(".set-music-row")).animationName};})()');
    check('「站台设置」弹窗顶部是背景音乐：播放中按钮、上一首/下一首、曲名「清平乐 · 1/10」、默认音量 6% 与说明', panel.shown && /站台设置/.test(panel.title) && panel.musicBtn === '🎵 播放中' && panel.prev && panel.next && panel.name === '清平乐 · 1/10' && panel.vol === '6' && panel.vlab === '6%' && /第一首《清平乐》/.test(panel.note) && /播放中，点击停止/.test(panel.musicBtnTitle), panel);
    check('播放器在手机宽度下不横向溢出，设置弹窗仍在屏内可滚动', panel.barScroll <= panel.barClient + 1 && panel.modalW <= 390 && panel.modalTop >= 0 && panel.modalBottom <= panel.vh, { barW: panel.barW, barScroll: panel.barScroll, barClient: panel.barClient, modalW: panel.modalW, modalTop: panel.modalTop, modalBottom: panel.modalBottom, vh: panel.vh });
    await shot('mus_03_settings_player');

    /* ---------- 5. 播放/停止按钮：暂停后声波消失，恢复后重新出现 ---------- */
    await evalJS('document.getElementById("setClose").click()'); await sleep(200);
    await evalJS('document.getElementById("sideClose").click()'); await sleep(420);
    await evalJS('document.getElementById("sideSettings").click()'); await sleep(480);
    await clickSel('#musicBtn'); await sleep(350);
    const paused = await mstate();
    const ripPaused = await evalJS('(function(){var f=document.getElementById("homeFab"),b=getComputedStyle(f,"::before"),a=getComputedStyle(f,"::after"),ico=getComputedStyle(f.querySelector(".fab-ico"));var item=document.getElementById("sideSettings");return {beforeAnim:b.animationName,beforeContent:b.content,afterAnim:a.animationName,icoAnim:ico.animationName,itemGlow:getComputedStyle(item,"::before").animationName,gearAnim:getComputedStyle(item.querySelector(".side-ico"),"::before").animationName,icon:document.querySelector("#musicBtn .mt-ico").textContent,hint:document.getElementById("musicHint").textContent,btnOff:document.getElementById("musicBtn").classList.contains("off"),savedOff:localStorage.getItem("ywMusicOff.v1")};})()');
    check('真实点播放器按钮暂停：paused=true、文案变已停止/🔇、写入本地 ywMusicOff=1', paused.paused === true && paused.musicOff === true && paused.bodyMusicOn === false && paused.btnOff === true && paused.hint === '已停止' && ripPaused.savedOff === '1' && ripPaused.icon === '🔇' && ripPaused.btnOff && ripPaused.hint === '已停止', { paused, ripPaused });
    check('暂停后所有音乐声波立即消失：浮标两圈、图标摇摆、站台设置呼吸描边与齿轮声波都不再播放', ripPaused.beforeAnim === 'none' && ripPaused.beforeContent === 'none' && ripPaused.afterAnim === 'none' && ripPaused.icoAnim === 'none' && ripPaused.itemGlow === 'none' && ripPaused.gearAnim === 'none', ripPaused);
    await clickSel('#musicBtn'); await sleep(500);
    const resumed = await mstate();
    const ripResumed = await evalJS('(function(){var f=document.getElementById("homeFab"),item=document.getElementById("sideSettings");return {before:getComputedStyle(f,"::before").animationName,ico:getComputedStyle(f.querySelector(".fab-ico")).animationName,sideOpen:document.body.classList.contains("side-open"),item:getComputedStyle(item,"::before").animationName,gear:getComputedStyle(item.querySelector(".side-ico"),"::before").animationName,icon:document.querySelector("#musicBtn .mt-ico").textContent,hint:document.getElementById("musicHint").textContent};})()');
    check('再点一下恢复播放：从暂停处继续，body.music-on 与浮标声波重新出现，保存 ywMusicOff=0（此时抽屉收起，站台设置声波等打开抽屉再跑）', resumed.paused === false && resumed.musicOff === false && resumed.bodyMusicOn === true && resumed.currentTime >= paused.currentTime - 0.2 && ripResumed.before === 'musWavePigYw' && ripResumed.ico === 'musPigBounceYw' && ripResumed.sideOpen === false && ripResumed.item === 'none' && ripResumed.gear === 'none' && ripResumed.icon === '🎵' && ripResumed.hint === '播放中' && (await evalJS('localStorage.getItem("ywMusicOff.v1")')) === '0', { paused, resumed, ripResumed });

    /* ---------- 6. 下一首 / 上一首 / 循环 / 播完自动下一首 ---------- */
    await clickSel('#musicNext'); await sleep(600);
    const nx = await mstate();
    const nui = await evalJS('document.getElementById("musicName").textContent');
    check('真实点「下一首」：切到第 2 首《竹林》（2/10），保持播放且从头开始，记住曲目序号 1', nx.trackIdx === 1 && nx.name === '竹林' && nx.paused === false && nx.bodyMusicOn === true && nx.currentTime < 3 && nui === '竹林 · 2/10' && (await evalJS('localStorage.getItem("ywMusicTrack.v1")')) === '1', { nx, nui });
    await clickSel('#musicPrev'); await sleep(600);
    const pv = await mstate();
    check('真实点「上一首」：回到第 1 首《清平乐》（1/10），继续播放', pv.trackIdx === 0 && pv.name === '清平乐' && pv.paused === false && pv.currentTime < 3 && (await evalJS('document.getElementById("musicName").textContent')) === '清平乐 · 1/10', pv);
    await evalJS('ywMusic.prev()'); await sleep(420);
    const wrapPrev = await mstate();
    await evalJS('ywMusic.next()'); await sleep(420);
    const wrapNext = await mstate();
    check('歌单首尾循环：第 1 首再点上一首到第 10 首《江上清风游》，再下一首回到《清平乐》', wrapPrev.trackIdx === 9 && wrapPrev.name === '江上清风游' && wrapNext.trackIdx === 0 && wrapNext.name === '清平乐', { wrapPrev: { i: wrapPrev.trackIdx, n: wrapPrev.name }, wrapNext: { i: wrapNext.trackIdx, n: wrapNext.name } });
    const e0 = await mstate();
    await evalJS('document.getElementById("bgm").dispatchEvent(new Event("ended"))'); await sleep(650);
    const e1 = await mstate();
    check('一曲播完（ended）自动接着播下一首《竹林》，无需手动点', e1.ended === e0.ended + 1 && e1.trackIdx === 1 && e1.name === '竹林' && e1.paused === false && e1.bodyMusicOn === true, { e0: { ended: e0.ended, idx: e0.trackIdx }, e1: { ended: e1.ended, idx: e1.trackIdx, name: e1.name, paused: e1.paused } });

    /* ---------- 7. 音量滑块：即时生效并记住 ---------- */
    await evalJS('(function(){var v=document.getElementById("musicVol");v.value="65";v.dispatchEvent(new Event("input",{bubbles:true}));})()'); await sleep(200);
    const volState = await mstate();
    const volUi = await evalJS('({lab:document.getElementById("volLab").textContent,saved:localStorage.getItem("ywMusicVol.v1")})');
    check('拖动音量到 65%：bgm.volume 变为 0.65，标签 65%，写入本地', Math.abs(volState.volume - 0.65) < 0.01 && volUi.lab === '65%' && volUi.saved === '65', { volState: volState.volume, volUi });

    /* ---------- 8. 动效关闭：波纹改成静止光环，仍然看得出正在放音乐 ---------- */
    await evalJS('document.getElementById("setClose").click()'); await sleep(150);
    await evalJS('document.getElementById("homeFab").click()'); await sleep(450);
    await evalJS('if(window.ywFx) ywFx.setMotion(0)'); await sleep(420);
    const offLook = await evalJS('(function(){var f=document.getElementById("homeFab"),b=getComputedStyle(f,"::before"),a=getComputedStyle(f,"::after"),ico=getComputedStyle(f.querySelector(".fab-ico"));var item=document.getElementById("sideSettings"),gb=getComputedStyle(item.querySelector(".side-ico"),"::before"),ga=getComputedStyle(item.querySelector(".side-ico"),"::after");return {motion:ywFx.getState().motion,fxClass:document.documentElement.className,bAnim:b.animationName,bOpacity:b.opacity,bTransform:b.transform,bContent:b.content,aDisplay:a.display,icoAnim:ico.animationName,glowAnim:getComputedStyle(item,"::before").animationName,gearAnim:gb.animationName,gearOpacity:gb.opacity,gearDisplay:ga.display,playing:ywMusic.state().paused===false,bodyMusic:document.body.classList.contains("music-on")};})()');
    check('动效关闭时仍在放音乐：浮标保留一圈静止暖白光环（opacity≈0.9、无动画），站台设置齿轮保留静止光环', offLook.playing && offLook.bodyMusic && /fx-0/.test(offLook.fxClass) && offLook.bAnim === 'none' && Number(offLook.bOpacity) > 0.8 && offLook.bTransform !== 'none' && offLook.bContent !== 'none' && offLook.aDisplay === 'none' && offLook.icoAnim === 'none' && offLook.gearAnim === 'none' && Number(offLook.gearOpacity) > 0.7 && offLook.gearDisplay === 'none' && offLook.glowAnim === 'none', offLook);
    await evalJS('if(window.ywFx) ywFx.setMotion(2)'); await sleep(420);
    const backOn = await evalJS('(function(){var f=document.getElementById("homeFab");return {motion:ywFx.getState().motion,b:getComputedStyle(f,"::before").animationName,item:getComputedStyle(document.getElementById("sideSettings"),"::before").animationName};})()');
    check('恢复标准动效后两处声波立刻重新播放', backOn.motion === 2 && backOn.b === 'musWavePigYw' && backOn.item === 'musWaveItemYw', backOn);

    /* ---------- 9. 记住选择：刷新后仍停在第 2 首《竹林》65% 音量且保持暂停，点一下继续 ---------- */
    await evalJS('document.getElementById("sideClose").click(); document.getElementById("sideSettings").click();'); await sleep(450);
    await clickSel('#musicBtn'); await sleep(380);
    const beforeReload = await mstate();
    await send('Page.reload'); await waitReady(); await sleep(900);
    const afterReload = await mstate();
    const uiReload = await evalJS('(function(){var a=document.getElementById("bgm");return {name:document.getElementById("musicName").textContent,hint:document.getElementById("musicHint").textContent,icon:document.querySelector("#musicBtn .mt-ico").textContent,vol:document.getElementById("musicVol").value,vlab:document.getElementById("volLab").textContent,beforeAnim:getComputedStyle(document.getElementById("homeFab"),"::before").animationName,bodyMusic:document.body.classList.contains("music-on"),dur:a.duration};})()');
    check('刷新后保持学生/老师的音乐选择：第 2 首《竹林》、音量 65%、暂停状态（不自动出声）', beforeReload.paused === true && afterReload.paused === true && afterReload.trackIdx === 1 && afterReload.name === '竹林' && afterReload.musicOff === true && Math.abs(afterReload.volume - 0.65) < 0.01 && afterReload.bodyMusicOn === false && uiReload.name === '竹林 · 2/10' && uiReload.hint === '已停止' && uiReload.icon === '🔇' && uiReload.vol === '65' && uiReload.vlab === '65%' && uiReload.beforeAnim === 'none' && uiReload.bodyMusic === false && uiReload.dur > 200, { beforeReload, afterReload, uiReload });
    await evalJS('document.getElementById("homeFab").click()'); await sleep(430);
    await evalJS('document.getElementById("sideSettings").click()'); await sleep(450);
    await clickSel('#musicBtn'); await sleep(700);
    const reopened = await mstate();
    check('刷新后打开站台设置点一下播放：从《竹林》第 2 首 65% 音量继续播放，声波出现', reopened.paused === false && reopened.trackIdx === 1 && reopened.name === '竹林' && reopened.musicOff === false && Math.abs(reopened.volume - 0.65) < 0.01 && reopened.bodyMusicOn === true && (await evalJS('getComputedStyle(document.getElementById("homeFab"),"::before").animationName')) === 'musWavePigYw', reopened);

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  await sleep(500); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  console.log(fails ? ('MUSIC TEST FAILED ' + fails) : 'MUSIC TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
