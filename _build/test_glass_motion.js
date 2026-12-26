/* 💧 液态选片动效 + 液态玻璃「按需静态折射（禁止实时逐帧）」验收（无头 Edge + CDP）
   覆盖：
   A. 标签栏 .tabs / 设置分段 .seg 切换时：选中实心胶囊 → 浅色液态玻璃镜片（带速度拉伸、压扁、弹簧回弹）→ 到位后镜片淡出、新标签恢复实心；停稳后 rAF 归零。
   B. 动效 2 标准轻量弹簧、动效 3 丰富完整拉伸；动效 0/1 不播放（保持原静态切换）。
   C. 教材同步动态重建的标签栏同样从旧胶囊位置滑到新位置。
   D. 页面切换使用带轻微回弹的液体滑入（fxLiquidPageIn）；液态玻璃渲染下自动改为纯淡入保证静态玻璃贴合。
   E. 液态玻璃 WebGL：无逐帧循环、无定时器、time 恒为 0；静止 1.4 秒帧数/重绘数不变；滚动、切换页面才按需各补画少量帧后再次静止。
   F. 设置说明不再出现「实时」「逐帧渲染更耗电」，改为按需/不逐帧刷新。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
/* 默认测本地构建；也可传线上地址做发布后冒烟：node _build/test_glass_motion.js https://.../Chinese-shuyuan/?v=xxx */
const TARGET = process.argv[2] || ('file:///' + FILE.replace(/\\/g, '/'));
const PORT = 9750 + Math.floor(Math.random() * 60);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_glass_motion_shots');
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
function getJSON(p) {
  return new Promise(function (res, rej) {
    http.get({ host: '127.0.0.1', port: PORT, path: p }, function (r) {
      let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () { try { res(JSON.parse(b)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else { console.log('PASS ' + name); } }

(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_gm_cdp_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    let list = null;
    for (let i = 0; i < 80 && !list; i++) { await sleep(200); try { list = await getJSON('/json/list'); } catch (e) {} }
    if (!list || !list.length) throw new Error('连不上 Edge 调试端口');
    const page = list.find(function (t) { return t.type === 'page'; }) || list[0];
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0; const pending = new Map(); const errors = [];
    ws.addEventListener('message', function (ev) {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result); }
      else if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text); }
      else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') { errors.push('console.error: ' + msg.params.args.map(function (a) { return a.value !== undefined ? String(a.value) : (a.description || a.type); }).join(' ')); }
    });
    await new Promise(function (res, rej) { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const send = function (method, params) { return new Promise(function (res, rej) { const my = ++id; pending.set(my, { res: res, rej: rej }); ws.send(JSON.stringify({ id: my, method: method, params: params || {} })); }); };
    const evalJS = async function (expression) {
      const r = await send('Runtime.evaluate', { expression: expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expression.slice(0, 180));
      return r.result.value;
    };
    const shot = async function (name) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.data, 'base64')); };
    const clickSel = async function (sel) {
      const p = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()');
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
      await sleep(30);
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    };
    const installRecorder = async function () {
      await evalJS('(function(){' +
        'window.__gmStart=function(boxSel,dur){var rec=[];window.__gmRec=rec;window.__gmBox=boxSel;var t0=performance.now();function loop(){var box=document.querySelector(boxSel);var s=ywGlassMotion.getState();var lens=box?box.querySelector(".lg-pill-lens"):null;var cs=lens?getComputedStyle(lens):null;var r=lens?lens.getBoundingClientRect():null;var act=box?box.querySelector(".tab.active,button.on"):null;var acs=act?getComputedStyle(act):null;var pill=null;for(var i=0;i<s.pills.length;i++)if(box&&s.pills[i].key===box.id)pill=s.pills[i];rec.push({t:Math.round(performance.now()-t0),runs:s.runs,activeAnim:s.moving,raf:s.raf,show:!!(lens&&lens.classList.contains("show")),cmoving:!!(box&&box.classList.contains("lg-pill-moving")),w:r?Math.round(r.width*100)/100:0,h:r?Math.round(r.height*100)/100:0,x:r?Math.round(r.left*100)/100:0,y:r?Math.round(r.top*100)/100:0,op:cs?cs.opacity:"",vis:cs?cs.visibility:"",vx:pill?pill.vx:0,color:acs?acs.color:"",bg:acs?acs.backgroundImage:""});if(performance.now()-t0<dur)requestAnimationFrame(loop);}requestAnimationFrame(loop);};' +
        '})()');
    };
    const readRec = async function (waitMs) { await sleep(waitMs); return await evalJS('window.__gmRec.slice()'); };

    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: TARGET });
    for (let i = 0; i < 600; i++) { await sleep(100); if (await evalJS('document.readyState') === 'complete' && await evalJS('typeof ywFx !== "undefined" && typeof ywGlassMotion !== "undefined"').catch(() => false)) break; }
    await sleep(500);
    await evalJS('(function(){if(window.ywGuide)ywGuide.skip();var b=document.getElementById("bootScreen"); if(b) b.click();})()'); await sleep(850);
    await installRecorder();

    /* ---------- A. 动效「丰富」+ 标准渲染：拼音标签栏实心胶囊 → 液态镜片 → 到位恢复 ---------- */
    await evalJS('ywFx.setMotion(3)'); await sleep(200);
    await evalJS('showView("pinyin")'); await sleep(800);
    const rest = await evalJS('(function(){var box=document.getElementById("pyTabs");var lens=box.querySelector(".lg-pill-lens");var act=box.querySelector(".tab.active");var lr=lens?lens.getBoundingClientRect():null;var ar=act.getBoundingClientRect();var br=box.getBoundingClientRect();var lcs=lens?getComputedStyle(lens):null;var acs=getComputedStyle(act);var st=ywGlassMotion.getState();return {hasLens:!!lens,lensVis:lcs?lcs.visibility:"",lensOp:lcs?lcs.opacity:"",lensShow:!!(lens&&lens.classList.contains("show")),lensX:lr?lr.left:0,lensW:lr?lr.width:0,actX:ar.left,actRelX:ar.left-br.left,actW:ar.width,actH:ar.height,actColor:acs.color,actBg:acs.backgroundImage,actCls:act.className,moving:box.classList.contains("lg-pill-moving"),pills:st.pills,runs:st.runs,raf:st.raf,viewAnim:getComputedStyle(document.getElementById("view-pinyin")).animationName};})()');
    const pyPill = rest.pills.filter(function (p) { return p.key === 'pyTabs'; })[0];
    check('动效丰富进入拼音页：页面用带轻微回弹的液体滑入 fxLiquidPageIn', rest.viewAnim === 'fxLiquidPageIn', rest.viewAnim);
    check('静止时标签栏里已备好隐藏的液态镜片：选中「卡片认读」仍是实心墨色胶囊，镜片与按钮逐像素对位，无动画在跑', rest.hasLens && rest.lensVis === 'hidden' && rest.lensOp === '0' && !rest.lensShow && !rest.moving && /active/.test(rest.actCls) && rest.actColor === 'rgb(255, 255, 255)' && /gradient/.test(rest.actBg) && pyPill && pyPill.visible && !pyPill.anim && rest.raf === 0 && Math.abs(pyPill.x - rest.actRelX) < 1.0 && Math.abs(pyPill.w - rest.actW) < 1.0 && Math.abs(pyPill.h - rest.actH) < 1.0, { lensVis: rest.lensVis, lensOp: rest.lensOp, actColor: rest.actColor, pyPill: pyPill, actRelX: rest.actRelX, actW: rest.actW, actH: rest.actH, raf: rest.raf });
    const restW = rest.actW, restH = await evalJS('document.querySelector("#pyTabs .tab.active").getBoundingClientRect().height');
    await shot('gm_01_tabs_rest');

    await evalJS('window.__gmStart("#pyTabs", 1150)'); await sleep(40);
    await clickSel('#pyTabs .tab[data-tab="listen"]');
    await sleep(190);
    await shot('gm_02_tabs_lens_mid');
    const rec1 = await readRec(1250);
    const movingS = rec1.filter(function (s) { return s.cmoving && s.show; });
    const restS = rec1.filter(function (s) { return !s.cmoving && !s.show; });
    const maxW = Math.max.apply(null, rec1.map(function (s) { return s.w; }));
    const minH = Math.min.apply(null, movingS.map(function (s) { return s.h; }));
    const movingDark = movingS.filter(function (s) { const m = (s.color || '').match(/\d+/g) || [255, 255, 255]; return +m[0] < 140 && +m[1] < 140 && +m[2] < 140; }).length;
    const last = rec1[rec1.length - 1];
    const after = await evalJS('(function(){var box=document.getElementById("pyTabs");var lens=box.querySelector(".lg-pill-lens");var act=box.querySelector(".tab.active");var lcs=getComputedStyle(lens);var acs=getComputedStyle(act);var st=ywGlassMotion.getState();var p=null;for(var i=0;i<st.pills.length;i++)if(st.pills[i].key==="pyTabs")p=st.pills[i];var ar=act.getBoundingClientRect();return {show:lens.classList.contains("show"),moving:box.classList.contains("lg-pill-moving"),lensVis:lcs.visibility,lensOp:lcs.opacity,actTab:act.dataset.tab,actColor:acs.color,actBg:acs.backgroundImage,actCls:act.className,paneActive:document.getElementById("py-listen").classList.contains("active"),paneAnim:getComputedStyle(document.getElementById("py-listen")).animationName,p:p,runs:st.runs,activeAnim:st.moving,raf:st.raf};})()');
    const moved = movingS.map(function (s) { return s.x + s.w / 2; });
    const minX = Math.min.apply(null, moved), maxX = Math.max.apply(null, moved);
    check('点「听音辨音」：选中实心胶囊化作浅色液态镜片（.show、不透明、镜片升起），标签文字统一墨色，镜片带速度横向拉伸（' + restW.toFixed(1) + '→' + maxW.toFixed(1) + 'px）、纵向压扁（' + restH.toFixed(1) + '→' + minH.toFixed(1) + 'px）并滑过中间位置', movingS.length >= 6 && movingDark >= Math.max(4, Math.floor(movingS.length * 0.6)) && maxW > restW + 2.5 && minH < restH - 0.6 && (maxX - minX) > 40 && rec1.some(function (s) { return s.runs >= 1 && s.activeAnim >= 1 && s.raf !== 0; }), { samples: rec1.length, moving: movingS.length, restW: restW, maxW: maxW, restH: restH, minH: minH, xRange: [minX, maxX], movingDark: movingDark, t0: rec1[0], mid: movingS[2], last: last });
    check('切换到位后：镜片淡出隐藏、标签栏退出 moving、新选中「听音辨音」恢复实心墨色胶囊白字，面板切到 py-listen 并播放液体滑入', last && !last.cmoving && !last.show && after.show === false && after.moving === false && after.lensVis === 'hidden' && after.lensOp === '0' && after.actTab === 'listen' && after.actColor === 'rgb(255, 255, 255)' && /gradient/.test(after.actBg) && after.paneActive && after.paneAnim === 'fxPaneLiquidIn' && after.p && Math.abs((after.p.x + after.p.w / 2) - (await evalJS('(function(){var r=document.querySelector("#pyTabs .tab.active").getBoundingClientRect();var c=document.getElementById("pyTabs").getBoundingClientRect();return r.left + r.width/2 - c.left;})()'))) < 1.2, { last: last, after: after });
    check('切换动画停稳后：镜片 rAF 归零、无残留动画，静止 500ms 不再重绘镜片', after.raf === 0 && after.activeAnim === 0 && after.runs >= 1, { raf: after.raf, activeAnim: after.activeAnim, runs: after.runs });
    await sleep(500);
    const stillRuns = await evalJS('(function(){var st=ywGlassMotion.getState();return {runs:st.runs,raf:st.raf,moving:st.moving};})()');
    check('镜片停稳后不会自己再动（无持续循环）', stillRuns.runs === after.runs && stillRuns.raf === 0 && stillRuns.moving === 0, stillRuns);
    await shot('gm_03_tabs_settled');

    /* ---------- B. 动效「标准」：同一套液态选片、轻量弹簧（拉伸更克制） ---------- */
    await evalJS('showView("home")'); await sleep(250);
    await evalJS('ywFx.setMotion(2)'); await sleep(150);
    await evalJS('showView("pinyin")'); await sleep(750);
    await evalJS('window.__gmStart("#pyTabs", 1000)'); await sleep(40);
    await clickSel('#pyTabs .tab[data-tab="card"]');
    const rec2 = await readRec(1150);
    const moving2 = rec2.filter(function (s) { return s.cmoving && s.show; });
    const maxW2 = Math.max.apply(null, rec2.map(function (s) { return s.w; }));
    const end2 = await evalJS('(function(){var box=document.getElementById("pyTabs");var st=ywGlassMotion.getState();return {moving:box.classList.contains("lg-pill-moving"),show:box.querySelector(".lg-pill-lens").classList.contains("show"),active:box.querySelector(".tab.active").dataset.tab,raf:st.raf,anim:st.moving,runs:st.runs};})()');
    check('动效「标准」也有液态选片：轻量弹簧滑回「卡片认读」，拉伸幅度小于丰富档（仍 > 静止宽度），到位恢复、rAF 归零', moving2.length >= 5 && maxW2 > restW + 0.8 && maxW2 < maxW - 0.8 && end2.active === 'card' && !end2.moving && !end2.show && end2.raf === 0 && end2.anim === 0, { samples: rec2.length, moving: moving2.length, maxW2: maxW2, richMaxW: maxW, restW: restW, end: end2 });

    /* ---------- C. 设置面板分段控件 .seg 也用液态选片 ---------- */
    await evalJS('ywFx.setMotion(3)'); await sleep(120);
    await evalJS('openSettings()'); await sleep(420);
    const segRest = await evalJS('(function(){var seg=document.getElementById("setRender");var lens=seg.querySelector(".lg-pill-lens");var on=seg.querySelector("button.on");var lr=lens?lens.getBoundingClientRect():null;var or=on.getBoundingClientRect();var st=ywGlassMotion.getState();var p=null;for(var i=0;i<st.pills.length;i++)if(st.pills[i].key==="setRender")p=st.pills[i];return {hasLens:!!lens,show:lens?lens.classList.contains("show"):false,dx:lr?(lr.left+lr.width/2)-(or.left+or.width/2):999,on:on.textContent,radius:lens?getComputedStyle(lens).borderRadius:""};})()');
    check('设置面板「渲染等级」分段控件已装上隐藏的液态镜片，静止时对齐选中按钮、选中项保留原彩色胶囊', segRest.hasLens && !segRest.show && Math.abs(segRest.dx) < 1.2 && segRest.on === '标准', segRest);
    await evalJS('window.__gmStart("#setRender", 1100)'); await sleep(40);
    await clickSel('#setRender button[data-v="1"]');
    await sleep(190);
    await shot('gm_04_settings_lens_mid');
    const rec3 = await readRec(1200);
    await sleep(320);
    const moving3 = rec3.filter(function (s) { return s.cmoving && s.show; });
    const after3 = await evalJS('(function(){var seg=document.getElementById("setRender");var lens=seg.querySelector(".lg-pill-lens");var on=seg.querySelector("button.on");var acs=getComputedStyle(on);var st=ywGlassMotion.getState();return {moving:seg.classList.contains("lg-pill-moving"),show:lens.classList.contains("show"),on:on.textContent,color:acs.color,bg:acs.backgroundImage,render:ywFx.getState().render,raf:st.raf,anim:st.moving};})()');
    check('设置里点「高级」：液态镜片从「标准」滑到「高级」（带拉伸/墨色文字），到位后按钮恢复蓝紫渐变白字，渲染等级切到 1', moving3.length >= 5 && Math.max.apply(null, rec3.map(function (s) { return s.w; })) > segRestRadiusWidth(rec3) + 2 && after3.on === '高级' && after3.render === 1 && after3.color === 'rgb(255, 255, 255)' && /gradient/.test(after3.bg) && !after3.moving && !after3.show && after3.raf === 0 && after3.anim === 0, { moving: moving3.length, after: after3 });
    await evalJS('document.getElementById("setClose").click()'); await sleep(200);

    /* ---------- D. 诗词小馆标签栏（5 个窄标签、宽度不一）：镜片先变宽再收窄到新标签 ---------- */
    await evalJS('showView("poem")'); await sleep(950);
    const pmRest = await evalJS('(function(){var box=document.getElementById("pmTabs");var lens=box.querySelector(".lg-pill-lens");var act=box.querySelector(".tab.active");var lr=lens.getBoundingClientRect();var ar=act.getBoundingClientRect();var st=ywGlassMotion.getState();var p=null;for(var i=0;i<st.pills.length;i++)if(st.pills[i].key==="pmTabs")p=st.pills[i];return {has:!!lens,show:lens.classList.contains("show"),active:act.dataset.tab,actW:ar.width,lensW:lr.width,lensX:lr.left,actX:ar.left,pill:p};})()');
    check('诗词小馆 5 个标签也装上隐藏镜片：静止时对齐「诗词书架」实心胶囊（宽 ' + pmRest.actW.toFixed(1) + 'px）', pmRest.has && !pmRest.show && pmRest.active === 'shelf' && pmRest.pill && !pmRest.pill.anim && Math.abs(pmRest.lensW - pmRest.actW) < 1 && Math.abs(pmRest.lensX - pmRest.actX) < 1, pmRest);
    const pmRuns0 = await evalJS('ywGlassMotion.getState().runs');
    await evalJS('window.__gmStart("#pmTabs", 1150)'); await sleep(40);
    await clickSel('#pmTabs .tab[data-tab="fill"]');
    await sleep(220);
    await shot('gm_05_poem_lens_mid');
    const rec4 = await readRec(1250);
    await sleep(320);
    const moving4 = rec4.filter(function (s) { return s.cmoving && s.show; });
    const maxW4 = Math.max.apply(null, rec4.map(function (s) { return s.w; }));
    const pmAfter = await evalJS('(function(){var box=document.getElementById("pmTabs");var lens=box.querySelector(".lg-pill-lens");var act=box.querySelector(".tab.active");var st=ywGlassMotion.getState();var p=null;for(var i=0;i<st.pills.length;i++)if(st.pills[i].key==="pmTabs")p=st.pills[i];var ar=act.getBoundingClientRect();return {active:act.dataset.tab,actW:ar.width,color:getComputedStyle(act).color,bg:getComputedStyle(act).backgroundImage,moving:box.classList.contains("lg-pill-moving"),show:lens.classList.contains("show"),raf:st.raf,anim:st.moving,runs:st.runs,paneActive:document.getElementById("pm-fill").classList.contains("active"),pill:p};})()');
    check('诗词小馆点「补全诗句」：实心胶囊化作镜片沿 5 个窄标签滑过去（速度拉伸时宽 ' + maxW4.toFixed(1) + 'px > 静止 ' + pmRest.actW.toFixed(1) + 'px，到位收窄到新标签 ' + pmAfter.actW.toFixed(1) + 'px），到位恢复实心白字、rAF 归零', moving4.length >= 6 && maxW4 > pmRest.actW + 2.5 && Math.abs(pmAfter.pill.w - pmAfter.actW) < 1 && pmAfter.active === 'fill' && pmAfter.paneActive && pmAfter.color === 'rgb(255, 255, 255)' && /gradient/.test(pmAfter.bg) && !pmAfter.moving && !pmAfter.show && pmAfter.raf === 0 && pmAfter.anim === 0 && pmAfter.runs > pmRuns0, { moving: moving4.length, maxW4: maxW4, restW: pmRest.actW, newW: pmAfter.actW, after: pmAfter });

    /* ---------- E. 动效关闭 / 简约：不播放液态选片，保持原静态切换 ---------- */
    await evalJS('ywFx.setMotion(0)'); await sleep(200);
    const offRuns = await evalJS('ywGlassMotion.getState().runs');
    await clickSel('#pmTabs .tab[data-tab="order"]'); await sleep(300);
    const off = await evalJS('(function(){var b=document.getElementById("pmTabs");var st=ywGlassMotion.getState();var p=null;for(var i=0;i<st.pills.length;i++)if(st.pills[i].key==="pmTabs")p=st.pills[i];return {runs:st.runs,anim:st.moving,raf:st.raf,active:b.querySelector(".tab.active").dataset.tab,moving:b.classList.contains("lg-pill-moving"),show:b.querySelector(".lg-pill-lens").classList.contains("show"),color:getComputedStyle(b.querySelector(".tab.active")).color,pill:p};})()');
    check('动效「关闭」：点标签立即静态切换（无镜片动画、无 rAF），选中项仍按原样白字，镜片直接对位新标签', off.runs === offRuns && off.anim === 0 && off.raf === 0 && off.active === 'order' && !off.moving && !off.show && off.color === 'rgb(255, 255, 255)' && off.pill && !off.pill.anim, { runs0: offRuns, off: off });
    await evalJS('ywFx.setMotion(3)'); await sleep(200);
    await evalJS('showView("home")'); await sleep(500);

    /* ---------- F. 液态玻璃按需静态折射：无逐帧循环、无定时器、静止不重绘 ---------- */
    await evalJS('ywFx.setRender(2)');
    let gl = null;
    for (let i = 0; i < 60; i++) { await sleep(120); gl = await evalJS('ywFx.getState().glass'); if (gl.ready || gl.failed) break; }
    await sleep(900);
    const g1 = await evalJS('(function(){var G=ywFx._internal.GL;var g=ywFx.getState().glass;return {ready:g.ready,failed:g.failed,active:g.active,error:g.error,mode:g.mode,realtime:g.realtime,timer:g.timer,time:g.time,frames:g.frames,renderCount:g.renderCount,raf:G.raf,glTimer:G.timer,glErr:g.glErr,shapes:g.shapes.map(function(s){return s.kind;})};})()');
    await sleep(1400);
    const g2 = await evalJS('(function(){var G=ywFx._internal.GL;var g=ywFx.getState().glass;return {time:g.time,frames:g.frames,renderCount:g.renderCount,raf:G.raf,timer:G.timer,shapeSig:G.shapeSig};})()');
    check('液态玻璃引擎状态：WebGL2 正常、快照标明 mode=on-demand / realtime=false、无定时器、time 恒为 0', g1.ready && g1.active && !g1.failed && g1.glErr === 0 && g1.mode === 'on-demand' && g1.realtime === false && g1.timer === 0 && g1.glTimer === 0 && g1.raf === 0 && g1.time === 0, g1);
    check('静止 1.4 秒（动效丰富 + 液态玻璃）：不推进时间、不重绘任何一帧、没有挂起的 rAF —— 彻底不是实时逐帧渲染', g2.time === 0 && g2.time === g1.time && g2.frames === g1.frames && g2.renderCount === g1.renderCount && g2.raf === 0 && g2.timer === 0, { idle1: { time: g1.time, frames: g1.frames, renders: g1.renderCount }, idle2: g2 });
    await shot('gm_06_liquid_home_static');

    /* 滚动到底：按需补画少量帧让底部横条/提示变玻璃，然后再次静止 */
    await evalJS('window.scrollTo(0, document.documentElement.scrollHeight)'); await sleep(600);
    const g3 = await evalJS('(function(){var G=ywFx._internal.GL;var g=ywFx.getState().glass;return {time:g.time,frames:g.frames,renderCount:g.renderCount,raf:G.raf,kinds:g.shapes.map(function(s){return s.kind;}),glErr:g.glErr,scrollY:Math.round(scrollY)};})()');
    await sleep(1000);
    const g4 = await evalJS('(function(){var G=ywFx._internal.GL;var g=ywFx.getState().glass;return {time:g.time,frames:g.frames,renderCount:g.renderCount,raf:G.raf};})()');
    check('滚动到底触发按需重绘：帧数只增加少量（' + (g3.frames - g2.frames) + ' 帧），底部横条/提示玻璃补上，停稳 1 秒后帧数不再变化、rAF 归零', g3.frames > g2.frames && (g3.frames - g2.frames) <= 12 && g3.time === 0 && g3.kinds.filter(function (k) { return k === 'strip'; }).length === 1 && g3.kinds.filter(function (k) { return k === 'tip'; }).length === 1 && g3.glErr === 0 && g4.frames === g3.frames && g4.renderCount === g3.renderCount && g4.raf === 0, { g2: g2.frames, g3: g3, g4: g4 });

    /* 切换页面：按需补画一帧，马上再静止；子页面液体滑入让位给纯淡入 */
    await evalJS('showView("pinyin")'); await sleep(900);
    const g5 = await evalJS('(function(){var G=ywFx._internal.GL;var g=ywFx.getState().glass;return {frames:g.frames,renderCount:g.renderCount,time:g.time,raf:G.raf,kinds:g.shapes.map(function(s){return s.kind;}),viewAnim:getComputedStyle(document.getElementById("view-pinyin")).animationName,glErr:g.glErr};})()');
    await sleep(1000);
    const g6 = await evalJS('(function(){var G=ywFx._internal.GL;var g=ywFx.getState().glass;return {frames:g.frames,renderCount:g.renderCount,raf:G.raf,time:g.time};})()');
    check('切到拼音页：按需补画少量帧（+' + (g5.frames - g4.frames) + '）后立刻静止，玻璃形状切为顶栏+标签栏；液态玻璃下页面只淡入（fxGlassFadeIn）保证静态玻璃贴合', g5.frames > g4.frames && (g5.frames - g4.frames) <= 12 && g5.time === 0 && g5.kinds.length === 2 && g5.kinds.indexOf('bar') >= 0 && g5.kinds.indexOf('tabs') >= 0 && g5.viewAnim === 'fxGlassFadeIn' && g6.frames === g5.frames && g6.renderCount === g5.renderCount && g6.raf === 0 && g5.glErr === 0, { g4: g4.frames, g5: g5, g6: g6 });
    await shot('gm_07_liquid_pinyin_static');

    /* ---------- G. 设置说明文案：不再出现实时/逐帧渲染，改为按需静态 ---------- */
    const notes = await evalJS('(function(){openSettings();return {rNote:document.getElementById("setRenderNote").textContent,mNote:document.getElementById("setMotionNote").textContent,m2:(ywFx.setMotion(2),ywFx.getState().render===2?document.getElementById("setMotionNote").textContent:""),r2:(0)};})()');
    check('液态玻璃说明改成「按需折射·不逐帧刷新·静止不耗电」，不再出现「实时」或「逐帧渲染更耗电」', /按需折射/.test(notes.rNote) && /不逐帧刷新/.test(notes.rNote) && /静止时/.test(notes.rNote) && notes.rNote.indexOf('实时') < 0 && notes.rNote.indexOf('逐帧渲染更耗电') < 0, notes.rNote);
    await evalJS('document.getElementById("setClose").click()'); await sleep(150);
    const notes2 = await evalJS('(function(){ywFx.setMotion(2);var a=document.getElementById("setMotionNote").textContent;ywFx.setMotion(3);var b=document.getElementById("setMotionNote").textContent;return {std:a,rich:b};})()');
    check('动效说明写明仿照液态玻璃网页的动效：标准有「液态选片轻滑」，丰富有「拉伸成液态镜片的弹簧滑行 / 页面液体滑入」', /液态选片轻滑/.test(notes2.std) && /液态玻璃网页同款动效/.test(notes2.rich) && /液态镜片/.test(notes2.rich) && /弹簧滑行/.test(notes2.rich) && /液体滑入/.test(notes2.rich), notes2);

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); }
  finally { try { child.kill(); } catch (e) {} }
  console.log(fails ? ('GLASS MOTION FAILED ' + fails) : 'GLASS MOTION ALL PASS');
  process.exit(fails ? 1 : 0);
})();

/* 设置分段镜片静止宽度近似：按钮宽约 80px，动画时宽度 > 此值 + 拉伸量才说明真的拉伸了 */
function segRestRadiusWidth(rec) {
  let best = 1e9;
  for (const s of rec) if (!s.cmoving && s.w > 0 && s.w < best) best = s.w;
  return best;
}
