/* 🎵 音乐播放列表验收（无头 Edge + CDP，真实点歌 + 外置 audio/bgm 音频）
   覆盖：音频不内嵌、10 首外置 m4a；侧边栏「音乐播放列表」打开弹窗，列出全部歌名/时长/当前高亮；
        点哪首播哪首并从开头播；点正在播的当前歌不重来；播放中弹窗保持打开方便连续切歌；
        设置里「📋 歌单」也能打开（叠在设置上，关闭回设置）；暂停时歌单显示已暂停、点当前行恢复；
        朗读自动静音时歌单显示朗读静音，点别的歌会停下朗读直接播新歌。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 10100 + Math.floor(Math.random() * 20), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_playlist_shots');
const EXP_TRACKS = ['清平乐', '竹林', '悲鸣', '静心空灵的禅音', '古琴·东方禅意音乐', '太疯癫 (Inst.)', '点秋香 (Inst.)', '流水桃花', '飞雪玉花', '江上清风游'];
const EXP_SRC = ['qingpingle', 'zhulin', 'beiming', 'chanxin', 'guqin', 'taifengdian', 'dianqiuxiang', 'liushuitaohua', 'feixueyuhua', 'jiangshangqingfeng'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_playlist_cdp_' + PORT + '_' + Date.now());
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
    const clickAt = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); };
    const clickSel = async sel => {
      const p = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;try{e.scrollIntoView({block:"center",inline:"center"});}catch(x){}var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};})()');
      if (!p || !p.w) throw new Error('找不到 ' + sel);
      await sleep(110);
      const p2 = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()');
      await clickAt(p2.x, p2.y);
    };
    const key = async (k, code, vk) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); };
    const mstate = async () => await evalJS('window.ywMusic.state()');
    const plState = async () => await evalJS('(function(){var m=document.getElementById("plMask");var rows=[].slice.call(document.querySelectorAll("#plList .pl-item"));return {open:!m.hidden,display:getComputedStyle(m).display,bodyOpen:document.body.classList.contains("pl-open"),title:document.getElementById("plTitle").textContent,sub:document.getElementById("plSub").textContent,now:document.getElementById("plNow").textContent,count:rows.length,names:rows.map(function(r){return r.querySelector(".pl-name").textContent;}),metas:rows.map(function(r){return r.querySelector(".pl-meta").textContent;}),on:rows.map(function(r,i){return r.classList.contains("on")?i:-1;}).filter(function(i){return i>=0;}),playing:rows.map(function(r,i){return r.classList.contains("playing")?i:-1;}).filter(function(i){return i>=0;}),go:rows.map(function(r){return r.querySelector(".pl-go").textContent;}),eqDisplay:rows.map(function(r){return getComputedStyle(r.querySelector(".pl-eq")).display;}),actions:rows.map(function(r){return r.querySelector(".pl-go").textContent;}),modalW:Math.round(document.querySelector(".pl-modal").getBoundingClientRect().width),modalTop:Math.round(document.querySelector(".pl-modal").getBoundingClientRect().top),modalBottom:Math.round(document.querySelector(".pl-modal").getBoundingClientRect().bottom),vh:innerHeight,listScrollable:document.getElementById("plList").scrollHeight>=document.getElementById("plList").clientHeight};})()');
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof ywMusic !== "undefined" && typeof ywGuide !== "undefined"', 300, 80);
    const started = await waitFor('!document.getElementById("bgm").paused && document.body.classList.contains("music-on")', 80, 100);
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()'); await sleep(900);
    const meta = await evalJS('(function(){return {meta:ywMusic.trackMeta,noData:MUSIC_BANK.every(function(t){return !/^data:/i.test(t.src)&&typeof t.b64==="undefined";}),htmlHasBgmBase64:document.documentElement.innerHTML.indexOf("data:audio/mp4;base64")>=0};})()');
    check('背景音乐为外置文件：MUSIC_BANK 指向 audio/bgm/*.m4a，页面 DOM 里没有内嵌 m4a base64', started && meta.noData && !meta.htmlHasBgmBase64 && meta.meta.length === 10 && meta.meta.every((t, i) => t.src === 'audio/bgm/' + EXP_SRC[i] + '.m4a' && t.name === EXP_TRACKS[i] && /^\d{2}:\d{2}$/.test(t.dur)), { noData: meta.noData, htmlHasBgmBase64: meta.htmlHasBgmBase64, first: meta.meta[0], last: meta.meta[9] });

    /* ---------- 1. 侧边栏入口打开播放列表：10 首全部列出，当前清平乐高亮 ---------- */
    await evalJS('document.getElementById("homeFab").click()'); await sleep(620);
    const side = await evalJS('(function(){var b=document.getElementById("sidePlaylist");return {has:!!b,label:b?b.querySelector(".side-txt b").textContent:"",now:document.getElementById("sideMusicNow").textContent,ico:b?b.querySelector(".side-ico").textContent:"",items:document.querySelectorAll("#sideDrawer .side-item").length};})()');
    check('侧边栏新增「音乐播放列表」入口：显示当前播放《清平乐》，点开即可选歌', side.has && side.label === '音乐播放列表' && side.ico === '🎵' && side.now === '正在播放：清平乐 · 点开切歌' && side.items === 3, side);
    await clickSel('#sidePlaylist'); await sleep(650);
    const p0 = await plState();
    const zinfo = await evalJS('(function(){var m=document.getElementById("plMask"),s=document.getElementById("setMask");return {plZ:Number(getComputedStyle(m).zIndex),sideOpen:document.body.classList.contains("side-open"),bgmAttr:document.getElementById("bgm").getAttribute("src"),firstDelay:getComputedStyle(document.querySelector("#plList .pl-item:nth-child(1)")).animationDelay,lastDelay:getComputedStyle(document.querySelector("#plList .pl-item:nth-child(10)")).animationDelay,firstAnim:getComputedStyle(document.querySelector("#plList .pl-item:nth-child(1)")).animationName};})()');
    check('点侧边栏「音乐播放列表」：侧边栏收起并打开播放列表弹窗，标题/副标题/正在播放条正确', !zinfo.sideOpen && p0.open && p0.display === 'flex' && p0.bodyOpen && /音乐播放列表/.test(p0.title) && p0.sub === '点一首歌就马上播放 · 共 10 首' && p0.now === '正在播放：清平乐 · 1/10（02:08）' && zinfo.bgmAttr === 'audio/bgm/qingpingle.m4a', { p0, zinfo });
    check('播放列表完整列出 10 首：歌名和时长按序排列，第 1 首《清平乐》带「第一首」标记', p0.count === 10 && p0.names.join('|') === EXP_TRACKS.join('|') && /^02:08 · 第一首$/.test(p0.metas[0]) && /^03:38$/.test(p0.metas[1]) && /^04:30$/.test(p0.metas[9]), { names: p0.names, metas: p0.metas });
    check('当前正在播的《清平乐》整行高亮（on + playing），等化器动效显示、尾部是 ♪；其余行显示 ▶ 且无高亮', p0.on.join(',') === '0' && p0.playing.join(',') === '0' && p0.go[0] === '♪' && p0.go.slice(1).every(x => x === '▶') && p0.eqDisplay[0] !== 'none' && p0.eqDisplay[1] === 'none' && p0.actions[0] === '♪', { on: p0.on, playing: p0.playing, go: p0.go, eq: p0.eqDisplay });
    check('播放列表在手机屏内完整显示/可滚动，不超出视口；新入场动效逐项错开（0.05s → 0.185s）', p0.modalW <= 390 && p0.modalTop >= 0 && p0.modalBottom <= p0.vh && p0.listScrollable && zinfo.firstAnim === 'mmRiseSm' && zinfo.firstDelay === '0.05s' && zinfo.lastDelay === '0.185s', { modalW: p0.modalW, top: p0.modalTop, bottom: p0.modalBottom, vh: p0.vh, listScrollable: p0.listScrollable, zinfo });
    await shot('pl_01_playlist_playing');

    /* ---------- 2. 点第 5 首《古琴·东方禅意音乐》：马上切歌并从开头播放，弹窗保持打开 ---------- */
    await clickSel('#plList .pl-item[data-track="4"]'); await sleep(750);
    const s4 = await mstate(); const p4 = await plState();
    check('点第 5 首《古琴·东方禅意音乐》：立刻切歌并从头播放，仍是播放状态，记住曲目', s4.trackIdx === 4 && s4.name === '古琴·东方禅意音乐' && s4.paused === false && !s4.ended && s4.bodyMusicOn === true && s4.srcIsExternal === true && s4.src === 'audio/bgm/guqin.m4a' && s4.currentTime < 3 && s4.duration > 130 && s4.duration < 145 && (await evalJS('localStorage.getItem("ywMusicTrack.v1")')) === '4', s4);
    check('点歌后列表立即同步：只有第 5 行变为 on + playing（♪ 与等化器），正在播放条和侧边栏副标题更新为古琴', p4.open && p4.on.join(',') === '4' && p4.playing.join(',') === '4' && p4.now === '正在播放：古琴·东方禅意音乐 · 5/10（02:17）' && p4.go[4] === '♪' && p4.go[0] === '▶' && p4.eqDisplay[4] !== 'none' && p4.eqDisplay[0] === 'none' && (await evalJS('document.getElementById("sideMusicNow").textContent')) === '正在播放：古琴·东方禅意音乐 · 点开切歌' && (await evalJS('document.getElementById("musicName").textContent')) === '古琴·东方禅意音乐 · 5/10', { p4: { on: p4.on, playing: p4.playing, now: p4.now, go: p4.go, eq: p4.eqDisplay } });
    check('弹窗保持打开（方便连续切歌），未打断播放', p4.open && p4.bodyOpen && s4.paused === false, { open: p4.open });
    await shot('pl_02_playlist_switched');

    /* ---------- 3. 再点当前正在播的那一行：不从头重来 ---------- */
    const beforeSame = await mstate(); await sleep(900);
    const midSame = await mstate();
    await clickSel('#plList .pl-item[data-track="4"]'); await sleep(350);
    const afterSame = await mstate();
    check('再点正在播放的当前歌《古琴》：继续接着放，不会从头重来（currentTime 没有回到 0）', midSame.currentTime >= beforeSame.currentTime + 0.4 && afterSame.trackIdx === 4 && afterSame.paused === false && afterSame.currentTime >= midSame.currentTime - 0.15 && afterSame.currentTime > 1, { beforeSame: beforeSame.currentTime, midSame: midSame.currentTime, afterSame: afterSame.currentTime });

    /* ---------- 4. 连续切到第 9 首《飞雪玉花》、再切回第 1 首《清平乐》 ---------- */
    await clickSel('#plList .pl-item[data-track="8"]'); await sleep(750);
    const s8 = await mstate(); const p8 = await plState();
    check('再点第 9 首《飞雪玉花》：无需关闭列表，连续切歌成功并从头播放，外置路径与时长正确', s8.trackIdx === 8 && s8.name === '飞雪玉花' && s8.paused === false && s8.src === 'audio/bgm/feixueyuhua.m4a' && s8.currentTime < 3 && s8.duration > 100 && s8.duration < 115 && p8.on.join(',') === '8' && p8.playing.join(',') === '8' && p8.now === '正在播放：飞雪玉花 · 9/10（01:49）', { s8, now: p8.now, on: p8.on });
    await clickSel('#plList .pl-item[data-track="0"]'); await sleep(750);
    const sBack = await mstate(); const pBack = await plState();
    check('点回第 1 首《清平乐》：重新从开头播放，列表高亮回到第 1 行', sBack.trackIdx === 0 && sBack.name === '清平乐' && sBack.paused === false && sBack.src === 'audio/bgm/qingpingle.m4a' && sBack.currentTime < 3 && pBack.on.join(',') === '0' && pBack.playing.join(',') === '0' && pBack.now === '正在播放：清平乐 · 1/10（02:08）', { sBack: { idx: sBack.trackIdx, name: sBack.name, paused: sBack.paused, ct: sBack.currentTime }, now: pBack.now, on: pBack.on });

    /* ---------- 5. Esc 关闭；设置里「📋 歌单」也能打开，关闭后回到设置 ---------- */
    await key('Escape', 'Escape', 27); await sleep(350);
    const esc = await plState(); const afterEsc = await mstate();
    check('按 Esc 关闭播放列表：弹窗收起、页面恢复可滚动，音乐继续播放不中断', !esc.open && !esc.bodyOpen && afterEsc.paused === false && afterEsc.bodyMusicOn === true, { esc: { open: esc.open, bodyOpen: esc.bodyOpen }, afterEsc: { paused: afterEsc.paused } });
    await evalJS('document.getElementById("homeFab").click()'); await sleep(620);
    await clickSel('#sideSettings'); await sleep(520);
    const setOpen = await evalJS('({set:!document.getElementById("setMask").hidden,side:document.body.classList.contains("side-open"),btn:!!document.getElementById("musicListBtn"),btnTxt:document.getElementById("musicListBtn")?document.getElementById("musicListBtn").textContent.trim():"",btnTitle:document.getElementById("musicListBtn")?document.getElementById("musicListBtn").title:"",plHidden:document.getElementById("plMask").hidden})');
    await clickSel('#musicListBtn'); await sleep(520);
    const pFromSet = await plState(); const setStill = await evalJS('({set:!document.getElementById("setMask").hidden,pl:!document.getElementById("plMask").hidden})');
    check('站台设置里新增「📋 歌单」按钮：点开播放列表叠在设置上方，设置弹窗仍在后面；列表显示当前《清平乐》', setOpen.set && !setOpen.side && setOpen.btn && /📋 歌单/.test(setOpen.btnTxt) && setOpen.plHidden && setStill.set && setStill.pl && pFromSet.open && pFromSet.now === '正在播放：清平乐 · 1/10（02:08）', { setOpen, setStill, now: pFromSet.now });
    await clickSel('#plList .pl-item[data-track="2"]'); await sleep(750);
    const s2 = await mstate(); const p2 = await plState();
    check('从设置打开的歌单点第 3 首《悲鸣》：马上切歌播放，歌单和设置弹窗都还在', s2.trackIdx === 2 && s2.name === '悲鸣' && s2.paused === false && s2.src === 'audio/bgm/beiming.m4a' && p2.on.join(',') === '2' && p2.playing.join(',') === '2' && p2.now === '正在播放：悲鸣 · 3/10（02:03）' && (await evalJS('!document.getElementById("setMask").hidden && !document.getElementById("plMask").hidden')), { s2: { idx: s2.trackIdx, name: s2.name, paused: s2.paused }, now: p2.now, on: p2.on });
    await clickSel('#plClose'); await sleep(350);
    const closed = await evalJS('({plHidden:document.getElementById("plMask").hidden,bodyOpen:document.body.classList.contains("pl-open"),setShown:!document.getElementById("setMask").hidden,paused:ywMusic.state().paused})');
    check('点播放列表右上角 ✕：歌单关闭，回到「站台设置」弹窗，音乐继续播放', closed.plHidden && !closed.bodyOpen && closed.setShown && closed.paused === false, closed);
    await shot('pl_03_from_settings');

    /* ---------- 6. 暂停状态下的歌单：当前行不显示 playing，点当前行恢复播放 ---------- */
    await clickSel('#musicBtn'); await sleep(380);
    const paused = await mstate();
    await clickSel('#musicListBtn'); await sleep(520);
    const pPaused = await plState();
    check('点音乐按钮暂停后打开歌单：当前《悲鸣》仍是 on 行但去掉 playing，尾部显示 ▶，正在播放条写「已暂停」', paused.paused === true && paused.musicOff === true && paused.bodyMusicOn === false && pPaused.open && pPaused.on.join(',') === '2' && pPaused.playing.length === 0 && pPaused.go[2] === '▶' && pPaused.eqDisplay[2] === 'none' && pPaused.now === '已暂停：悲鸣 · 3/10（02:03）（点歌名继续播放）', { paused: { paused: paused.paused, musicOff: paused.musicOff, ct: paused.currentTime }, pPaused: { on: pPaused.on, playing: pPaused.playing, go: pPaused.go[2], eq: pPaused.eqDisplay[2], now: pPaused.now } });
    await shot('pl_04_paused');
    const pausedAt = paused.currentTime;
    await clickSel('#plList .pl-item[data-track="2"]'); await sleep(800);
    const resumed = await mstate(); const pResumed = await plState();
    check('暂停时点当前歌《悲鸣》这一行：恢复播放（从暂停位置继续），高亮重新带 playing，本地偏好恢复为开', resumed.paused === false && resumed.musicOff === false && resumed.bodyMusicOn === true && resumed.trackIdx === 2 && resumed.currentTime >= pausedAt - 0.2 && pResumed.playing.join(',') === '2' && pResumed.go[2] === '♪' && pResumed.now === '正在播放：悲鸣 · 3/10（02:03）' && (await evalJS('localStorage.getItem("ywMusicOff.v1")')) === '0', { pausedAt, resumed: { paused: resumed.paused, musicOff: resumed.musicOff, ct: resumed.currentTime }, pResumed: { playing: pResumed.playing, go: pResumed.go[2], now: pResumed.now } });

    /* ---------- 7. 朗读自动静音时歌单同步显示；点别的歌会停下朗读直接播新歌 ---------- */
    await evalJS('speak("水")');
    const ducked = await waitFor('window.ywMusic.state().ducked === true', 80, 40);
    const pDuck = await plState(); const sDuck = await mstate();
    check('听单词自动静音背景音乐时：歌单当前行不显示 playing，正在播放条写「朗读静音中：悲鸣（读完自动恢复）」，侧边栏副标题同步', ducked && sDuck.ducked === true && sDuck.paused === true && pDuck.open && pDuck.on.join(',') === '2' && pDuck.playing.length === 0 && pDuck.go[2] === '▶' && pDuck.now === '朗读静音中：悲鸣（读完自动恢复）' && (await evalJS('document.getElementById("sideMusicNow").textContent')) === '朗读静音中：悲鸣', { sDuck: { ducked: sDuck.ducked, paused: sDuck.paused }, pDuck: { on: pDuck.on, playing: pDuck.playing, now: pDuck.now } });
    await clickSel('#plList .pl-item[data-track="6"]'); await sleep(850);
    const sPick = await mstate(); const pPick = await plState();
    const ttsNow = await evalJS('(function(){var a=document.getElementById("ttsAudio");return {paused:a.paused,ended:a.ended};})()');
    check('朗读静音中点第 7 首《点秋香 (Inst.)》：先停下朗读，直接切歌播放；歌单高亮与提示同步，不再被静音卡住', sPick.trackIdx === 6 && sPick.name === '点秋香 (Inst.)' && sPick.paused === false && sPick.ducked === false && sPick.musicOff === false && sPick.bodyMusicOn === true && sPick.src === 'audio/bgm/dianqiuxiang.m4a' && pPick.on.join(',') === '6' && pPick.playing.join(',') === '6' && pPick.now === '正在播放：点秋香 (Inst.) · 7/10（02:47）' && ttsNow.paused === true, { sPick: { idx: sPick.trackIdx, name: sPick.name, paused: sPick.paused, ducked: sPick.ducked, src: sPick.src }, pPick: { on: pPick.on, playing: pPick.playing, now: pPick.now }, ttsNow });
    await clickSel('#plClose'); await sleep(300);
    const finalState = await mstate();
    check('关闭歌单后《点秋香 (Inst.)》继续播放，入口副标题保留当前歌名', finalState.paused === false && finalState.trackIdx === 6 && (await evalJS('document.getElementById("sideMusicNow").textContent')) === '正在播放：点秋香 (Inst.) · 点开切歌', { finalState: { idx: finalState.trackIdx, paused: finalState.paused, name: finalState.name }, side: await evalJS('document.getElementById("sideMusicNow").textContent') });

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  await sleep(500); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  console.log(fails ? ('PLAYLIST TEST FAILED ' + fails) : 'PLAYLIST TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
