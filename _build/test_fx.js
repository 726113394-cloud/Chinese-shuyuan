/* 分级动效 + 分级渲染（含 WebGL2 液态玻璃）验收：无头 Edge + CDP
   用法：node _build/test_fx.js   （截图输出到 SHOT_DIR 或系统临时目录）
   覆盖：默认等级 / 设置面板两组分级 / 0-3 动效等级切换与持久化 / 涟漪 / 答对高分礼花 /
        高级渲染 CSS 磨砂 / 液态玻璃 WebGL2 初始化与站台数据形状 / 子页面顶栏与标签玻璃 /
        按需静态折射（静止 1 秒多不重绘、无逐帧循环与定时器；滚动/切页才补帧）/ 鼠标 3D 倾斜 /
        刷新后保持 / WebGL 不可用自动退回高级渲染。*/
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9650 + Math.floor(Math.random() * 60);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_fx_shots');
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
  const profile = path.join(os.tmpdir(), 'yw_fx_cdp_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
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
      if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expression.slice(0, 160));
      return r.result.value;
    };
    const shot = async function (name) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.data, 'base64'));
    };
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    const waitReady = async function () { for (let i = 0; i < 240; i++) { await sleep(60); if (await evalJS('document.readyState') === 'complete' && await evalJS('typeof ywFx !== "undefined"')) break; } await sleep(400); };
    const skipBoot = async function () { await evalJS('(function(){if(window.ywGuide)ywGuide.skip();var b=document.getElementById("bootScreen"); if(b) b.click();})()'); await sleep(800); };
    const stateOf = async function () { return await evalJS('(function(){var s=ywFx.getState();var st=null;try{st=JSON.parse(localStorage.getItem("ywState.v1")||"null");}catch(e){}return {motion:s.motion,render:s.render,eff:s.effectiveMotion,reduced:s.reduced,glass:s.glass,ambient:s.ambient,confetti:s.confetti,html:document.documentElement.className,body:document.body.className,saved:st?{motion:st.motion,render:st.render}:null};})()'); };

    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: url });
    await waitReady(); await skipBoot();
    await evalJS('(function(){window.__visLog=[];document.addEventListener("visibilitychange",function(){window.__visLog.push([Math.round(performance.now()),document.visibilityState]);});})()');

    /* ---------- 1. 默认：标准动效 + 标准渲染 ---------- */
    const init = await evalJS('(function(){var s=ywFx.getState();var card=document.querySelector("#view-home .card");var cs=getComputedStyle(card);return {motion:s.motion,render:s.render,eff:s.effectiveMotion,reduced:s.reduced,html:document.documentElement.className,body:document.body.className,glassReady:s.glass.ready,cardAnim:cs.animationName,aura:getComputedStyle(document.getElementById("fxAura")).display,ambient:getComputedStyle(document.getElementById("fxAmbient")).display,confetti:getComputedStyle(document.getElementById("fxConfetti")).display,stage:getComputedStyle(document.getElementById("lgStage")).display,appPos:getComputedStyle(document.getElementById("app")).position,appZ:getComputedStyle(document.getElementById("app")).zIndex};})()');
    check('默认：动效标准（fx-2）+ 渲染标准（rd-0），液态玻璃与背景层未启动', init.motion === 2 && init.render === 0 && init.eff === 2 && /(^| )fx-2( |$)/.test(init.html) && /(^| )rd-0( |$)/.test(init.html) && init.body.indexOf('lg-on') < 0 && init.glassReady === false && init.aura === 'none' && init.ambient === 'none' && init.stage === 'none', init);
    check('标准动效生效：首页卡片错峰入场，页面层级定位正常', init.cardAnim === 'fxCardIn' && init.appPos === 'relative' && init.appZ === '1', { cardAnim: init.cardAnim, appPos: init.appPos, appZ: init.appZ });

    /* ---------- 2. 设置面板 ---------- */
    await evalJS('openSettings()'); await sleep(250);
    const set0 = await evalJS('(function(){var m=[...document.querySelectorAll("#setMotion button")];var r=[...document.querySelectorAll("#setRender button")];var modal=document.querySelector("#setMask .modal");var mr=modal.getBoundingClientRect();return {shown:!document.getElementById("setMask").hidden,mLabels:m.map(function(b){return b.textContent;}),mOn:m.filter(function(b){return b.classList.contains("on");}).map(function(b){return b.textContent;}),rLabels:r.map(function(b){return b.textContent;}),rOn:r.filter(function(b){return b.classList.contains("on");}).map(function(b){return b.textContent;}),mNote:document.getElementById("setMotionNote").textContent,rNote:document.getElementById("setRenderNote").textContent,modalTop:Math.round(mr.top),modalBottom:Math.round(mr.bottom),vh:innerHeight,modalScroll:modal.scrollHeight>modal.clientHeight};})()');
    check('设置面板出现「动效丰富度」4 档和「渲染等级」3 档，默认选中标准', set0.shown && set0.mLabels.join(',') === '关闭,简约,标准,丰富' && set0.mOn.join(',') === '标准' && set0.rLabels.join(',') === '标准,高级,液态玻璃' && set0.rOn.join(',') === '标准', set0);
    check('设置面板两组说明文案正确，弹窗在手机屏内可滚动', /标准（默认）：卡片错峰入场/.test(set0.mNote) && /标准/.test(set0.rNote) && /原来的暖纸底色/.test(set0.rNote) && set0.modalTop >= 0 && set0.modalBottom <= set0.vh, { mNote: set0.mNote, rNote: set0.rNote, top: set0.modalTop, bottom: set0.modalBottom, vh: set0.vh });
    await shot('fx_01_settings');

    /* ---------- 3. 动效丰富度 0 / 1 / 2 / 3 ---------- */
    await evalJS('document.querySelector("#setMotion button[data-v=\\"0\\"]").click()'); await sleep(250);
    let st = await stateOf();
    const m0 = await evalJS('(function(){var c=getComputedStyle(document.querySelector("#view-home .card"));var f=getComputedStyle(document.getElementById("homeFab"));return {cardAnim:c.animationName,fabAnim:f.animationName,viewAnim:getComputedStyle(document.querySelector("#view-home")).animationName,note:document.getElementById("setMotionNote").textContent,ambient:ywFx.getState().ambient.on};})()');
    check('动效「关闭」：写入状态并停用全部动画', st.motion === 0 && st.saved.motion === 0 && /(^| )fx-0( |$)/.test(st.html) && m0.cardAnim === 'none' && m0.fabAnim === 'none' && m0.viewAnim === 'none' && m0.ambient === false && /关闭：/.test(m0.note), { st: { motion: st.motion, html: st.html, saved: st.saved }, m0: m0 });
    await shot('fx_02_motion0');

    await evalJS('document.querySelector("#setMotion button[data-v=\\"1\\"]").click()'); await sleep(250);
    st = await stateOf();
    const m1 = await evalJS('(function(){return {cardAnim:getComputedStyle(document.querySelector("#view-home .card")).animationName,viewAnim:getComputedStyle(document.querySelector("#view-home")).animationName,note:document.getElementById("setMotionNote").textContent,ambient:ywFx.getState().ambient.on};})()');
    check('动效「简约」：只保留轻淡入，无卡片入场与装饰粒子', st.motion === 1 && /(^| )fx-1( |$)/.test(st.html) && m1.cardAnim === 'none' && m1.viewAnim === 'fxFade' && m1.ambient === false && /简约：/.test(m1.note), m1);

    await evalJS('document.querySelector("#setMotion button[data-v=\\"2\\"]").click()'); await sleep(250);
    st = await stateOf();
    const m2 = await evalJS('(function(){return {cardAnim:getComputedStyle(document.querySelector("#view-home .card")).animationName,ambient:ywFx.getState().ambient.on,ambientDisplay:getComputedStyle(document.getElementById("fxAmbient")).display};})()');
    check('动效「标准」：卡片错峰入场恢复，不启用全屏氛围粒子', st.motion === 2 && m2.cardAnim === 'fxCardIn' && m2.ambient === false && m2.ambientDisplay === 'none', m2);

    await evalJS('document.querySelector("#setMotion button[data-v=\\"3\\"]").click()'); await sleep(650);
    st = await stateOf();
    const m3 = await evalJS('(function(){var c=document.getElementById("fxAmbient");var cs=getComputedStyle(c);return {cardAnim:getComputedStyle(document.querySelector("#view-home .card")).animationName,ambient:ywFx.getState().ambient,ambientDisplay:cs.display,ambientSize:[c.width,c.height],persp:getComputedStyle(document.querySelector(".cards")).perspective,note:document.getElementById("setMotionNote").textContent};})()');
    check('动效「丰富」：国风氛围粒子启动并推进，卡片容器启用 3D 透视', st.motion === 3 && st.saved.motion === 3 && /(^| )fx-3( |$)/.test(st.html) && m3.cardAnim === 'fxCardIn' && m3.ambient.on === true && m3.ambient.count >= 12 && m3.ambient.time > 0.1 && m3.ambientDisplay === 'block' && m3.ambientSize[0] > 0 && m3.persp === '900px' && /丰富：/.test(m3.note), { motion: st.motion, ambient: m3.ambient, ambientDisplay: m3.ambientDisplay, ambientSize: m3.ambientSize, persp: m3.persp });
    await shot('fx_03_motion3_mobile');

    /* 涟漪：真实鼠标按下关闭按钮（较矮的手机屏上先把弹窗底部按钮滚进视口） */
    await evalJS('document.getElementById("setClose").scrollIntoView({block:"center"})'); await sleep(180);
    const closeRect = await evalJS('(function(){var r=document.getElementById("setClose").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: closeRect.x, y: closeRect.y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: closeRect.x, y: closeRect.y, button: 'left', clickCount: 1 });
    await sleep(80);
    const rip = await evalJS('(function(){var r=document.querySelector(".fx-ripple");return {exists:!!r,parent:r&&r.parentElement?r.parentElement.id:"",anim:r?getComputedStyle(r).animationName:"",w:r?r.getBoundingClientRect().width:0};})()');
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: closeRect.x, y: closeRect.y, button: 'left', clickCount: 1 });
    await sleep(200);
    check('标准及以上动效：按下按钮出现涟漪并播放 fxRipple', rip.exists && rip.parent === 'setClose' && rip.anim === 'fxRipple' && rip.w > 0, rip);

    /* 答对高分礼花：真实做一道默写题并交卷 */
    await evalJS('document.getElementById("setClose").click()'); await sleep(150);
    await evalJS('showView("jy"); jyApp.startSession({mode:"practice",title:"动效礼花测试",ids:["wd3-u1-01"]})'); await sleep(500);
    await evalJS('(function(){var inp=document.querySelector(".jy-in");inp.value="奇观";inp.dispatchEvent(new Event("input",{bubbles:true}));document.getElementById("jySubmitBtn").click();})()');
    await sleep(750);
    st = await stateOf();
    const cel = await evalJS('(function(){var box=document.querySelector(".jy-result-box");return {score:box?box.querySelector(".jy-score").innerText:"",disp:getComputedStyle(document.getElementById("fxConfetti")).display,boxCls:box?box.className:""};})()');
    check('动效「丰富」：交卷得 100 分时触发礼花，彩屑画布显示并有粒子', /^100/.test(cel.score) && cel.boxCls.indexOf('jy-result-box') >= 0 && cel.disp === 'block' && st.confetti.bursts >= 1 && st.confetti.pieces >= 60 && st.confetti.alive > 0, { score: cel.score, disp: cel.disp, confetti: st.confetti });
    await shot('fx_04_confetti');
    await sleep(2400);

    /* ---------- 4. 渲染等级 1：高级渲染（CSS 磨砂 + 晨光流彩） ---------- */
    await evalJS('showView("home")'); await sleep(700);
    await evalJS('ywFx.setRender(1)'); await sleep(350);
    st = await stateOf();
    const rd1 = await evalJS('(function(){var c=document.querySelector("#view-home .card");var cs=getComputedStyle(c);var aura=document.getElementById("fxAura");return {aura:getComputedStyle(aura).display,auraAnim:getComputedStyle(aura.querySelector(".fxb1")).animationName,cardBg:cs.backgroundColor,backdrop:cs.backdropFilter||cs.webkitBackdropFilter,stripBackdrop:(getComputedStyle(document.querySelector(".review-strip")).backdropFilter||""),stage:getComputedStyle(document.getElementById("lgStage")).display,body:document.body.className,note:document.getElementById("setRenderNote").textContent};})()');
    check('渲染「高级」：晨光流彩背景启动、首页卡片变 CSS 磨砂玻璃，不启用 WebGL 画布', st.render === 1 && /(^| )rd-1( |$)/.test(st.html) && rd1.aura === 'block' && rd1.auraAnim === 'fxAura1' && /rgba\(255, 253, 248, 0\.56\)/.test(rd1.cardBg) && /blur\(18px\)/.test(rd1.backdrop) && /blur\(18px\)/.test(rd1.stripBackdrop) && rd1.stage === 'none' && rd1.body.indexOf('lg-on') < 0 && /高级：晨光流彩/.test(rd1.note), { render: st.render, html: st.html, rd1: rd1 });
    await shot('fx_05_render_high_mobile');

    /* ---------- 5. 渲染等级 2：液态玻璃 WebGL2 ---------- */
    await evalJS('ywFx.setRender(2)');
    let glState = null;
    for (let i = 0; i < 50; i++) { await sleep(120); glState = (await stateOf()).glass; if (glState.ready || glState.failed) break; }
    st = await stateOf();
    const lg = await evalJS('(function(){var g=ywFx.getState().glass;var c=document.getElementById("lgStage");var cs=getComputedStyle(c);var card=document.querySelector("#view-home .card");var ccs=getComputedStyle(card);return {glass:g,canvas:[c.width,c.height],canvasDisp:cs.display,canvasZ:cs.zIndex,peer:c.getContext("webgl2")?"has":"none",cardBg:ccs.backgroundColor,cardShadow:ccs.boxShadow,tint:ywFx.getState().glass.shapes.map(function(s){return s.kind;}),note:document.getElementById("setRenderNote").textContent,aura:getComputedStyle(document.getElementById("fxAura")).display};})()');
    check('液态玻璃：WebGL2 初始化成功，body.lg-on、画布显示且分辨率 = 视口×缩放', st.render === 2 && /(^| )rd-2( |$)/.test(st.html) && st.body.indexOf('lg-on') >= 0 && st.body.indexOf('lg-fallback') < 0 && lg.glass.ready === true && lg.glass.failed === false && lg.glass.active === true && lg.glass.error === '' && lg.glass.width > 0 && lg.glass.height > 0 && lg.glass.width === Math.round(lg.glass.cssW * lg.glass.scale) && lg.glass.height === Math.round(lg.glass.cssH * lg.glass.scale) && lg.canvasDisp === 'block' && lg.aura === 'none', { render: st.render, html: st.html, body: st.body, glass: lg.glass });
    const kinds = lg.tint;
    const homeCards = await evalJS('document.querySelectorAll("#view-home .card").length');
    const nCard = kinds.filter(function (k) { return k === 'card'; }).length, nChip = kinds.filter(function (k) { return k === 'chip'; }).length;
    check('首页用站台真实控件生成玻璃形状：动态模块卡片（含教材同步 / AI PK）+ 4 枚统计胶囊', homeCards >= 5 && nCard >= 5 && nCard <= homeCards && nChip === 4 && lg.glass.glErr === 0, { n: kinds.length, kinds: kinds, homeCards: homeCards });
    await sleep(450);
    const lgAfter = await evalJS('(function(){var c=document.querySelector("#view-home .card");var cs=getComputedStyle(c);return {cardBg:cs.backgroundColor,cardShadow:cs.boxShadow,aura:getComputedStyle(document.getElementById("fxAura")).display};})()');
    check('液态玻璃下卡片 DOM 背景透明、原阴影与磨砂背景层隐藏（玻璃由 WebGL 画在下面）', /rgba\(0, 0, 0, 0\)/.test(lgAfter.cardBg) && lgAfter.cardShadow === 'none' && lgAfter.aura === 'none', lgAfter);
    const g1 = (await stateOf()).glass;
    await sleep(1000);
    const g2 = (await stateOf()).glass;
    check('动效丰富 + 液态玻璃（禁止实时）：静止 1 秒不推进时间、不重绘任何一帧、无挂起 rAF、无定时器，快照标明 on-demand', g1.time === 0 && g2.time === 0 && g2.frames === g1.frames && g2.renderCount === g1.renderCount && g1.mode === 'on-demand' && g1.realtime === false && g1.timer === 0 && g1.rafPending === false && g1.frames > 0 && g2.glErr === 0, { g1: { time: g1.time, frames: g1.frames, renders: g1.renderCount, mode: g1.mode, timer: g1.timer, raf: g1.rafPending }, g2: { time: g2.time, frames: g2.frames, renders: g2.renderCount, err: g2.glErr, backend: g2.backend, software: g2.software } });
    await shot('fx_06_liquid_home_mobile');

    /* 滚到底：复习本横条与使用提示进入视口后也变成液态玻璃 */
    await evalJS('window.scrollTo(0, document.documentElement.scrollHeight)'); await sleep(1100);
    const gsBottom = (await stateOf()).glass;
    const kindsBottom = gsBottom.shapes.map(function (s) { return s.kind; });
    check('滚到首页底部：复习本横条与使用提示两块玻璃补上，共 2 条 + 卡片 + 胶囊', kindsBottom.filter(function (k) { return k === 'strip'; }).length === 1 && kindsBottom.filter(function (k) { return k === 'tip'; }).length === 1 && gsBottom.glErr === 0, { n: gsBottom.shapes.length, kinds: kindsBottom });
    await shot('fx_06b_liquid_home_bottom_mobile');
    await evalJS('window.scrollTo(0, 0)'); await sleep(900);

    /* ---------- 6. 子页面：顶栏 + 标签栏玻璃 ---------- */
    await evalJS('showView("pinyin")'); await sleep(900);
    let gs = (await stateOf()).glass;
    let subKinds = gs.shapes.map(function (s) { return s.kind; });
    check('拼音页液态玻璃：玻璃形状切换为顶栏与标签栏（首页卡片隐藏后不再绘制）', gs.ready && gs.shapes.length === 2 && subKinds.indexOf('bar') >= 0 && subKinds.indexOf('tabs') >= 0 && subKinds.indexOf('card') < 0 && gs.glErr === 0, { n: gs.shapes.length, kinds: subKinds, shapes: gs.shapes });
    await shot('fx_07_liquid_pinyin_mobile');

    await evalJS('jyEnter()'); await sleep(900);
    gs = (await stateOf()).glass;
    subKinds = gs.shapes.map(function (s) { return s.kind; });
    check('积累与运用页液态玻璃：顶栏玻璃生效，题卡保持暖纸清晰', gs.shapes.length === 1 && subKinds[0] === 'bar' && gs.glErr === 0, { kinds: subKinds });
    await shot('fx_08_liquid_jy_mobile');
    await evalJS('showView("home")'); await sleep(900);

    /* ---------- 7. 动效开关：玻璃始终是按需静态贴图，关/开动效都绝不逐帧刷新 ---------- */
    try { await send('Page.bringToFront'); } catch (e) {}
    const pBridge = (await stateOf()).glass;
    await evalJS('ywFx.setMotion(0)'); await sleep(500);
    const p1 = (await stateOf());
    await sleep(700);
    const p2 = (await stateOf());
    check('动效关闭：液态玻璃画面静止（time 恒 0、设置变化最多补 1 帧后不再重绘、无挂起 rAF），玻璃仍完整显示，氛围粒子关闭', p1.glass.time === 0 && p2.glass.time === 0 && p1.glass.time === p2.glass.time && p1.glass.frames === p2.glass.frames && p1.glass.renderCount === p2.glass.renderCount && (p1.glass.frames - pBridge.frames) <= 2 && p2.glass.active === true && p2.glass.renderCount > 0 && p2.glass.mode === 'on-demand' && p2.glass.rafPending === false && p2.ambient.on === false, { t1: p1.glass.time, t2: p2.glass.time, f1: p1.glass.frames, f2: p2.glass.frames, before: pBridge.frames, ambient: p2.ambient });
    await sleep(300);
    await evalJS('ywFx.setMotion(3)'); await sleep(900);
    const p3s = await stateOf();
    const p3 = p3s.glass;
    const p3dbg = await evalJS('(function(){var G=ywFx._internal.GL;return {raf:G.raf,hidden:document.hidden,vis:document.visibilityState,active:G.active,ready:G.ready,motion:ywFx.getState().motion,eff:ywFx.getState().effectiveMotion};})()');
    await sleep(800);
    const p4s = await stateOf();
    check('重新选回丰富动效：国风氛围粒子重新启动并推进，液态玻璃最多只补画 1 帧设置变化就继续静止（不恢复逐帧循环）', p3s.ambient.on === true && p3s.ambient.time > 0.1 && p3.active === true && p3.time === 0 && p3.frames >= p2.glass.frames && (p3.frames - p2.glass.frames) <= 2 && p4s.glass.frames === p3.frames && p4s.glass.time === 0 && p3.glErr === 0 && p4s.glass.rafPending === false, { f2: p2.glass.frames, f3: p3.frames, f4: p4s.glass.frames, t3: p3.time, dbg: p3dbg, amb: p3s.ambient });

    /* ---------- 8. 桌面视口 + 鼠标 3D 倾斜 ---------- */
    try { await send('Page.bringToFront'); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(1100);
    const dsk = await evalJS('(function(){var g=ywFx.getState().glass;var c=document.getElementById("lgStage");return {w:g.width,h:g.height,cw:g.cssW,ch:g.cssH,scale:g.scale,canvas:[c.width,c.height],inner:[innerWidth,innerHeight],client:[document.documentElement.clientWidth,document.documentElement.clientHeight],cards:document.querySelectorAll("#view-home .card").length,shapes:g.shapes.map(function(s){return s.kind;}),hover:matchMedia("(hover:hover)").matches,body:document.body.className,hidden:document.hidden,visLog:window.__visLog};})()');
    check('桌面 1280×900：画布随视口（扣除滚动条）重建，全部模块卡片与 4 枚统计胶囊都画出玻璃', dsk.cw === dsk.client[0] && dsk.ch === dsk.client[1] && dsk.cw >= 1260 && dsk.ch === 900 && dsk.w === dsk.canvas[0] && dsk.h === dsk.canvas[1] && dsk.canvas[0] === Math.round(dsk.cw * dsk.scale) && dsk.canvas[1] === Math.round(dsk.ch * dsk.scale) && dsk.cards === 6 && dsk.shapes.filter(function (k) { return k === 'card'; }).length === dsk.cards && dsk.shapes.filter(function (k) { return k === 'chip'; }).length === 4 && dsk.body.indexOf('lg-on') >= 0, dsk);
    await sleep(600);
    await shot('fx_09_liquid_home_desktop');

    /* 鼠标 3D 倾斜只在非液态玻璃时生效：先切到标准渲染（动效仍为丰富） */
    await evalJS('ywFx.setRender(0)');
    for (let i = 0; i < 40; i++) { await sleep(150); const done = await evalJS('(function(){var c=document.querySelector("#view-home .card");if(!c)return false;var as=(c.getAnimations?c.getAnimations():[]).filter(function(a){return a.animationName==="fxCardIn";});return as.every(function(a){return a.playState==="finished"||a.playState==="idle";});})()'); if (done) break; }
    await sleep(180);
    const cardR = await evalJS('(function(){var r=document.querySelector("#view-home .card").getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};})()');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cardR.x + cardR.w * 0.82, y: cardR.y + cardR.h * 0.22 });
    await sleep(220);
    const tilt = await evalJS('(function(){var c=document.querySelector("#view-home .card");var cs=getComputedStyle(c);return {rx:c.style.getPropertyValue("--fx-rx"),ry:c.style.getPropertyValue("--fx-ry"),mx:c.style.getPropertyValue("--fx-mx"),my:c.style.getPropertyValue("--fx-my"),transform:cs.transform,anim:cs.animationName};})()');
    check('丰富动效 + 标准渲染：卡片跟随鼠标 3D 倾斜并记录高光位置', parseFloat(tilt.rx) > 0.4 && parseFloat(tilt.ry) > 0.5 && parseFloat(tilt.mx) > 70 && parseFloat(tilt.my) < 30 && /matrix3d/.test(tilt.transform), tilt);
    await shot('fx_10_tilt_desktop');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
    await sleep(250);
    const tiltOff = await evalJS('(function(){var c=document.querySelector("#view-home .card");return {rx:c.style.getPropertyValue("--fx-rx"),ry:c.style.getPropertyValue("--fx-ry")};})()');
    check('鼠标移出卡片后回正', tiltOff.rx === '0deg' && tiltOff.ry === '0deg', tiltOff);

    /* ---------- 9. 刷新后保持设置并自动恢复液态玻璃 ---------- */
    await evalJS('ywFx.setRender(2)');
    for (let i = 0; i < 50; i++) { await sleep(120); const g = (await stateOf()).glass; if (g.ready || g.failed) break; }
    await sleep(500);
    st = await stateOf();
    check('刷新前已保存「丰富 + 液态玻璃」', st.motion === 3 && st.render === 2 && st.saved && st.saved.motion === 3 && st.saved.render === 2 && st.body.indexOf('lg-on') >= 0, { motion: st.motion, render: st.render, saved: st.saved, body: st.body });
    await send('Page.navigate', { url: url + '?again=1' });
    try { await send('Page.bringToFront'); } catch (e) {}
    for (let i = 0; i < 240; i++) { await sleep(80); if (await evalJS('location.search.indexOf("again=1") >= 0 && document.readyState === "complete" && typeof ywFx !== "undefined"')) break; }
    await sleep(1500);
    const re = await stateOf();
    await sleep(800);
    const re2 = await stateOf();
    check('刷新后自动恢复「丰富 + 液态玻璃」：按需静态出图（静止后不再重绘、time 恒 0）、粒子运行、设置面板选中项一致', re.motion === 3 && re.render === 2 && /(^| )fx-3( |$)/.test(re.html) && /(^| )rd-2( |$)/.test(re.html) && re.body.indexOf('lg-on') >= 0 && re.glass.ready && re.glass.active && re.glass.time === 0 && re.glass.frames > 0 && re.glass.mode === 'on-demand' && re.glass.rafPending === false && re.glass.frames === re2.glass.frames && re.ambient.on === true && re.glass.glErr === 0, { motion: re.motion, render: re.render, html: re.html, body: re.body, glass: { ready: re.glass.ready, active: re.glass.active, time: re.glass.time, frames: re.glass.frames, idleAfter: re2.glass.frames, err: re.glass.glErr }, ambient: re.ambient });
    const reSet = await evalJS('(function(){openSettings();return {m:document.querySelector("#setMotion button.on").textContent,r:document.querySelector("#setRender button.on").textContent,rNote:document.getElementById("setRenderNote").textContent};})()');
    check('重开设置面板：选中「丰富」「液态玻璃」，说明写明按需折射、不逐帧刷新、静止不耗电，绝不出现「实时」字样', reSet.m === '丰富' && reSet.r === '液态玻璃' && /按需折射/.test(reSet.rNote) && /不逐帧刷新/.test(reSet.rNote) && /静止时不耗电/.test(reSet.rNote) && reSet.rNote.indexOf('实时') < 0 && reSet.rNote.indexOf('逐帧渲染更耗电') < 0, reSet);
    await sleep(500);
    await shot('fx_11_liquid_desktop_reload');

    /* ---------- 10. WebGL2 不可用时自动退回高级渲染 ---------- */
    await send('Page.navigate', { url: url + '?fxgl=off' });
    try { await send('Page.bringToFront'); } catch (e) {}
    for (let i = 0; i < 240; i++) { await sleep(80); if (await evalJS('location.search.indexOf("fxgl=off") >= 0 && document.readyState === "complete" && typeof ywFx !== "undefined"')) break; }
    await sleep(1300);
    const fb = await evalJS('(function(){var s=ywFx.getState();var c=document.querySelector("#view-home .card");var cs=getComputedStyle(c);var c2=document.getElementById("lgStage");return {motion:s.motion,render:s.render,html:document.documentElement.className,body:document.body.className,glass:s.glass,cardBg:cs.backgroundColor,backdrop:cs.backdropFilter||cs.webkitBackdropFilter,aura:getComputedStyle(document.getElementById("fxAura")).display,stageDisp:getComputedStyle(c2).display,rNote:document.getElementById("setRenderNote").textContent,rOn:document.querySelector("#setRender button.on").textContent};})()');
    check('WebGL2 不可用（fxgl=off）：自动退回高级渲染，仍保留所选「液态玻璃」与丰富动效', fb.motion === 3 && fb.render === 2 && /(^| )rd-2( |$)/.test(fb.html) && /rd-fallback/.test(fb.html) && fb.body.indexOf('lg-on') < 0 && fb.body.indexOf('lg-fallback') >= 0 && fb.glass.failed === true && fb.glass.ready === false && fb.stageDisp === 'none' && fb.rOn === '液态玻璃', { motion: fb.motion, render: fb.render, html: fb.html, body: fb.body, glass: { failed: fb.glass.failed, ready: fb.glass.ready, error: fb.glass.error }, stageDisp: fb.stageDisp, rOn: fb.rOn });
    check('退回后界面仍完整启用高级渲染（磨砂卡片 + 晨光流彩）且说明写清原因', /rgba\(255, 253, 248, 0\.56\)/.test(fb.cardBg) && /blur\(18px\)/.test(fb.backdrop) && fb.aura === 'block' && /自动退回「高级」渲染/.test(fb.rNote) && /fxgl=off/.test(fb.rNote), { cardBg: fb.cardBg, backdrop: fb.backdrop, aura: fb.aura, rNote: fb.rNote });
    await shot('fx_12_fallback_desktop');

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'FX TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
