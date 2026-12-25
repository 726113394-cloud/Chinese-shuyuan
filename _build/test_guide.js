/* 🎬 引导教学动画验收（无头 Edge + CDP）
   覆盖：首次进入在加载屏之后自动出现 / 6 步内容与聚集灯对准真实入口 /
        第 3 步自动进入教材同步四上专项菜单并演示米字格书写动画 /
        第 4、5 步进入积累与运用并介绍米字格书写 / 上一步下一步 / 最后两个行动按钮 /
        跳过或完成后记住不再自动弹出 / 首页「1 分钟学习引导」可重播。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9820 + Math.floor(Math.random() * 50), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_guide_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_guide_cdp_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    let list = null; for (let i = 0; i < 80 && !list; i++) { await sleep(200); try { list = await getJSON('/json/list'); } catch (e) {} }
    if (!list || !list.length) throw new Error('连不上 Edge 调试端口');
    const page = list.find(t => t.type === 'page') || list[0]; const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0; const pending = new Map(); const errors = [];
    ws.addEventListener('message', ev => { const msg = JSON.parse(ev.data); if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result); } else if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text); } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') { errors.push('console.error: ' + msg.params.args.map(a => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ')); } });
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const send = (method, params) => new Promise((res, rej) => { const my = ++id; pending.set(my, { res, rej }); ws.send(JSON.stringify({ id: my, method, params: params || {} })); });
    const evalJS = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expr.slice(0, 160)); return r.result.value; };
    const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.data, 'base64')); };
    const waitFor = async (expr, tries, gap) => { for (let i = 0; i < (tries || 100); i++) { await sleep(gap || 100); if (await evalJS(expr).catch(() => false)) return true; } return false; };
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    const geo = async sel => await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;var r=e.getBoundingClientRect();var s=document.getElementById("guideSpot").getBoundingClientRect();return {ex:r.left+r.width/2,ey:r.top+r.height/2,el:r.left,et:r.top,er:r.right,eb:r.bottom,sw:r.width,sh:r.height,sx:s.left+s.width/2,sy:s.top+s.height/2,sw2:s.width,sh2:s.height,noTarget:document.getElementById("guideLayer").classList.contains("no-target"),hand:document.getElementById("guideHand").style.display};})()');
    const state = async () => await evalJS('(function(){var s=ywGuide.getState();return {s:s,layerOn:document.getElementById("guideLayer").classList.contains("on"),center:document.getElementById("guideCard").classList.contains("center"),title:document.getElementById("guideTitle").textContent,html:document.getElementById("guideContent").innerHTML,kicker:document.getElementById("guideKicker").textContent,nextHidden:document.getElementById("guideNext").hidden,prevHidden:document.getElementById("guidePrev").hidden,skipTxt:document.getElementById("guideSkip").textContent,dots:document.querySelectorAll("#guideDots i").length,dotsOn:[...document.querySelectorAll("#guideDots i")].findIndex(function(x){return x.classList.contains("on");}),seen:localStorage.getItem("ywGuideSeen.v1")};})()');

    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof ywGuide !== "undefined" && typeof ywFx !== "undefined"', 200, 100);
    /* 刚加载时：引导还没出现、看到的是加载屏；加载屏自然结束后自动出现 */
    const early = await evalJS('(function(){return {open:ywGuide.isOpen(),boot:!!document.getElementById("bootScreen"),hasBanner:!!document.getElementById("homeGuide")};})()');
    check('刚加载时引导尚未弹出（加载屏先走），首页已备好「1 分钟学习引导」入口', !early.open && early.boot && early.hasBanner, early);
    const opened = await waitFor('ywGuide.isOpen() === true', 160, 100);
    const s0 = await state();
    check('加载屏结束后首次自动弹出引导：第 1 步欢迎，聚光灯层打开、居中气泡、小书童、6 个进度点', opened && s0.s.open && s0.s.step === 0 && s0.s.id === 'welcome' && s0.s.total === 6 && s0.layerOn && s0.center && s0.dots === 6 && s0.dotsOn === 0 && /小书童/.test(s0.title) && /教材同步/.test(s0.html) && /积累与运用/.test(s0.html) && !s0.nextHidden && s0.prevHidden && s0.seen !== '1', { s: s0.s, title: s0.title, seen: s0.seen });
    check('欢迎页有两个板块的动画徽章', await evalJS('document.querySelectorAll("#guideExtra .guide-hello .gh-card").length') === 2);
    await shot('guide_01_welcome');

    /* 第 2 步：教材同步入口 */
    await evalJS('document.getElementById("guideNext").click()'); await sleep(950);
    const s1 = await state(); const g1 = await geo('#cardTb');
    check('第 2 步：回到首页，聚光灯对准真实的「教材同步」卡片，手势提示可见，列出 6 项教材同步内容', s1.s.id === 'tbEntry' && s1.s.target === '#cardTb' && /教材同步/.test(s1.title) && /四年级上册/.test(s1.html) && g1 && !g1.noTarget && g1.hand === 'block' && Math.abs(g1.ex - g1.sx) < 18 && Math.abs(g1.ey - g1.sy) < 18 && g1.sw2 >= g1.sw && await evalJS('document.querySelectorAll("#guideExtra .guide-tags span").length') === 6 && await evalJS('currentView') === 'home', { s: s1.s, g1, tags: await evalJS('document.querySelectorAll("#guideExtra .guide-tags span").length') });
    await shot('guide_02_tb_entry');

    /* 第 3 步：进入真实教材同步四上专项菜单，对准「写字」，并演示米字格书写动画 */
    await evalJS('document.getElementById("guideNext").click()'); await sleep(1100);
    const s2 = await state(); const g2 = await geo('#tbBody [data-cmode="write"]');
    const demo1 = await evalJS('(function(){var c=document.querySelector("#guideExtra canvas.guide-hanzi");if(!c)return null;var d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;var n=0,h=0;for(var i=0;i<d.length;i+=4){if(d[i+3]>20){n++;h=(h*31+d[i]+d[i+1]*3+d[i+2]*7+i)%1000000007;}}return {w:c.width,h:c.height,n:n,hash:h,ch:c.getAttribute("data-ch")};})()');
    await sleep(520);
    const demo2 = await evalJS('(function(){var c=document.querySelector("#guideExtra canvas.guide-hanzi");var d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;var n=0,h=0;for(var i=0;i<d.length;i+=4){if(d[i+3]>20){n++;h=(h*31+d[i]+d[i+1]*3+d[i+2]*7+i)%1000000007;}}return {n:n,hash:h};})()');
    check('第 3 步：自动进入教材同步四上专项菜单，聚光灯对准真实「写字」按钮并提示米字格手写', s2.s.id === 'tbModes' && s2.s.target === '#tbBody [data-cmode="write"]' && await evalJS('currentView') === 'tb' && await evalJS('document.querySelectorAll("#tbBody [data-cmode]").length') === 9 && /米字格/.test(s2.title) && g2 && !g2.noTarget && Math.abs(g2.ex - g2.sx) < 20 && Math.abs(g2.ey - g2.sy) < 20 && await evalJS('document.getElementById("guidePrev").hidden') === false, { s: s2.s, g2, view: await evalJS('currentView') });
    check('第 3 步气泡里的米字格教学动画真的在逐笔书写「书」：画布 264×264，前后两帧像素有变化', demo1 && demo2 && demo1.w === 264 && demo1.h === 264 && demo1.ch === '书' && demo1.n > 3000 && demo1.hash !== demo2.hash, { demo1, demo2 });
    await shot('guide_03_tb_modes');

    /* 上一步回到第 2 步，再前进两次到第 4 步 */
    await evalJS('document.getElementById("guidePrev").click()'); await sleep(700);
    const back1 = await state();
    check('点「上一步」从第 3 步回到第 2 步（教材同步入口）并自动回到首页', back1.s.id === 'tbEntry' && back1.s.step === 1 && await evalJS('currentView') === 'home', back1.s);
    await evalJS('document.getElementById("guideNext").click()'); await sleep(900);
    await evalJS('document.getElementById("guideNext").click()'); await sleep(1000);
    const s3 = await state(); const g3 = await geo('#cardJy');
    check('第 4 步：聚光灯对准首页真实的「积累与运用」卡片，列出 6 项题型/内容', s3.s.id === 'jyEntry' && s3.s.step === 3 && s3.s.target === '#cardJy' && /积累与运用/.test(s3.title) && await evalJS('currentView') === 'home' && g3 && !g3.noTarget && g3.hand === 'block' && Math.abs(g3.ex - g3.sx) < 18 && Math.abs(g3.ey - g3.sy) < 18 && await evalJS('document.querySelectorAll("#guideExtra .guide-tags span").length') === 6, { s: s3.s, g3 });
    await shot('guide_04_jy_entry');

    /* 第 5 步：进入真实积累与运用首页，对准看拼音写词语卡片，介绍米字格书写 */
    await evalJS('document.getElementById("guideNext").click()'); await sleep(1100);
    const s4 = await state(); const g4 = await geo('.jy-word-card');
    const demo3 = await evalJS('(function(){var c=document.querySelector("#guideExtra canvas.guide-hanzi");return c?{ch:c.getAttribute("data-ch"),hasToggle:!!document.querySelector("#guideExtra .guide-toggle-demo .gtd-grid.on"),note:document.querySelector("#guideExtra .guide-demo-note").textContent}:null;})()');
    check('第 5 步：自动进入积累与运用首页，聚光灯对准真实「看拼音写词语」卡片，气泡演示键盘/米字格切换与米字格手写「词」', s4.s.id === 'jyGrid' && s4.s.target === '.jy-word-card' && await evalJS('currentView') === 'jy' && await evalJS('!!document.querySelector(".jy-word-card")') && /米字格手写/.test(s4.title) && /米字格书写/.test(s4.html) && /确认这个字/.test(s4.html) && /检验/.test(s4.html) && /键盘/.test(s4.html) && g4 && !g4.noTarget && Math.abs(g4.ex - g4.sx) < 22 && Math.abs(g4.ey - g4.sy) < 22 && demo3 && demo3.ch === '词' && demo3.hasToggle && /适用：看拼音写词语/.test(demo3.note) && /字母序号题/.test(demo3.note), { s: s4.s, g4, demo3 });
    await shot('guide_05_jy_grid');

    /* 第 6 步：结束页两个行动按钮 */
    await evalJS('document.getElementById("guideNext").click()'); await sleep(600);
    const s5 = await state();
    const cta = await evalJS('(function(){return [...document.querySelectorAll("#guideExtra [data-guideaction]")].map(function(b){return {a:b.dataset.guideaction,t:b.textContent.trim()};});})()');
    check('第 6 步结束页：居中总结 + 「去练教材同步」「去积累与运用」两个大按钮，隐藏下一步、跳过改为先回首页', s5.s.id === 'final' && s5.s.step === 5 && s5.center && s5.nextHidden && /先回首页/.test(s5.skipTxt) && cta.length === 2 && cta[0].a === 'tb' && /教材同步/.test(cta[0].t) && cta[1].a === 'jy' && /积累与运用/.test(cta[1].t), { s: s5.s, cta });
    await shot('guide_06_final');

    /* 最终按钮：去练教材同步 → 直接到四上专项菜单，记住已看 */
    await evalJS('document.querySelector("#guideExtra [data-guideaction=\\"tb\\"]").click()'); await sleep(800);
    const actTb = await evalJS('(function(){return {open:ywGuide.isOpen(),layerOn:document.getElementById("guideLayer").classList.contains("on"),view:currentView,modes:document.querySelectorAll("#tbBody [data-cmode]").length,seen:localStorage.getItem("ywGuideSeen.v1"),guideOpenCls:document.documentElement.classList.contains("guide-open")};})()');
    check('点「去练教材同步」：引导关闭并直接进入四上专项菜单（9 个专项），记住已看过、不锁页面', !actTb.open && !actTb.layerOn && actTb.view === 'tb' && actTb.modes === 9 && actTb.seen === '1' && !actTb.guideOpenCls, actTb);

    /* 首页重播 + 去积累与运用按钮 */
    await evalJS('showView("home"); window.scrollTo(0,0);'); await sleep(400);
    await evalJS('document.getElementById("homeGuide").click()'); await sleep(500);
    const replay = await state();
    await evalJS('ywGuide.goTo(5)'); await sleep(400);
    await evalJS('document.querySelector("#guideExtra [data-guideaction=\\"jy\\"]").click()'); await sleep(900);
    const actJy = await evalJS('(function(){return {open:ywGuide.isOpen(),view:currentView,wordCard:!!document.querySelector(".jy-word-card"),quick:document.querySelectorAll("#jyBody [data-jyquick]").length};})()');
    check('首页点「1 分钟学习引导」可重播（从第 1 步开始）；结束页点「去积累与运用」进入积累与运用首页（10 个自练入口 + 看拼音写词语卡片）', replay.s.open && replay.s.step === 0 && actJy.open === false && actJy.view === 'jy' && actJy.wordCard && actJy.quick === 10, { replay: replay.s, actJy });

    /* 刷新后不再自动弹出；首页入口仍在；手动打开后「跳过引导」回首页 */
    await send('Page.navigate', { url: url + '?again=1' });
    await waitFor('location.search.indexOf("again=1") >= 0 && document.readyState === "complete" && typeof ywGuide !== "undefined"', 200, 100);
    await sleep(2800);
    const re = await evalJS('(function(){return {open:ywGuide.isOpen(),seen:ywGuide.getState().seen,homeBanner:!!document.getElementById("homeGuide"),bootGone:!document.getElementById("bootScreen"),homeActive:document.getElementById("view-home").classList.contains("active")};})()');
    check('看过之后再打开：不再自动弹引导、也不再显示加载屏，首页「1 分钟学习引导」入口保留', !re.open && re.seen && re.homeBanner && re.bootGone && re.homeActive, re);
    await evalJS('document.getElementById("homeGuide").click()'); await sleep(500);
    await evalJS('ywGuide.skip()'); await sleep(400);
    const sk = await evalJS('(function(){return {open:ywGuide.isOpen(),view:currentView,seen:localStorage.getItem("ywGuideSeen.v1"),layerOn:document.getElementById("guideLayer").classList.contains("on")};})()');
    check('重播时点「跳过引导」：关闭引导并回到首页', !sk.open && !sk.layerOn && sk.view === 'home' && sk.seen === '1', sk);
    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  console.log(fails ? ('GUIDE TEST FAILED ' + fails) : 'GUIDE TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
