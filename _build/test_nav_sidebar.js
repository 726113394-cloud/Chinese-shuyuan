/* 侧边栏 + 左上角返回键验收（无头 Edge + CDP）
   覆盖：左上角书本打开侧边栏 / 侧边栏含返回书院与设置 / 设置可打开 / 返回键与菜单同一行位于左上角 /
        教材同步层级返回：选年级 → 专项菜单 → 专项练习 → 菜单 → 选年级 → 书院；底部重复返回按钮已移除。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9700 + Math.floor(Math.random() * 90);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_nav_shots');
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
  const profile = path.join(os.tmpdir(), 'yw_nav_cdp_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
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
    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: url });
    for (let i = 0; i < 180; i++) { await sleep(60); if (await evalJS('document.readyState') === 'complete') break; }
    await sleep(350);
    await evalJS('(function(){if(window.ywGuide)ywGuide.skip();var b=document.getElementById("bootScreen"); if(b) b.click();})()'); await sleep(800);

    /* 1. 初始结构：右上角齿轮已移除，侧边栏是隐藏的 */
    const init = await evalJS('(function(){var d=document.getElementById("sideDrawer"),f=document.getElementById("homeFab");return {setFab:!!document.getElementById("setFab"),fabTxt:f.textContent.trim(),fabLabel:f.getAttribute("aria-label"),expanded:f.getAttribute("aria-expanded"),drawer:!!d,ariaHidden:d.getAttribute("aria-hidden"),open:document.body.classList.contains("side-open"),vis:getComputedStyle(d).visibility};})()');
    check('右上角设置齿轮已移除，左上角书本改成侧边栏按钮', !init.setFab && init.fabTxt === '📖' && init.fabLabel === '打开菜单' && init.drawer && init.expanded === 'false' && init.ariaHidden === 'true' && !init.open && init.vis === 'hidden', init);

    /* 2. 首页点书本：打开侧边栏，里面是「返回书院」「设置」 */
    await evalJS('document.getElementById("homeFab").click()'); await sleep(450);
    const open = await evalJS('(function(){var d=document.getElementById("sideDrawer"),r=d.getBoundingClientRect();return {open:document.body.classList.contains("side-open"),ariaHidden:d.getAttribute("aria-hidden"),expanded:document.getElementById("homeFab").getAttribute("aria-expanded"),x:Math.round(r.x),w:Math.round(r.width),home:document.getElementById("sideHome").innerText.replace(/\\s+/g," "),settings:document.getElementById("sideSettings").innerText.replace(/\\s+/g," "),items:d.querySelectorAll(".side-item").length};})()');
    check('点左上角书本从左侧滑出侧边栏（返回书院、音乐播放列表、站台设置 3 项）', open.open && open.ariaHidden === 'false' && open.expanded === 'true' && open.x === 0 && open.w > 200 && open.w < 330 && open.items === 3, open);
    check('侧边栏里有「返回书院」和「设置」', /返回书院/.test(open.home) && /设置/.test(open.settings), open);
    await shot('nav_01_sidebar_open');

    /* 3. 从侧边栏打开设置；关闭设置；再返回书院 */
    await evalJS('document.getElementById("sideSettings").click()'); await sleep(300);
    const st = await evalJS('({sideOpen:document.body.classList.contains("side-open"),setShown:!document.getElementById("setMask").hidden,title:document.querySelector("#setTitle").textContent})');
    check('点侧边栏「设置」关闭侧边栏并打开设置弹窗', !st.sideOpen && st.setShown && /设置/.test(st.title), st);
    await evalJS('document.getElementById("setClose").click()'); await sleep(200);
    await evalJS('document.getElementById("homeFab").click()'); await sleep(350);
    await evalJS('document.getElementById("sideHome").click()'); await sleep(350);
    check('点侧边栏「返回书院」关闭侧边栏回到首页', await evalJS('!document.body.classList.contains("side-open") && document.getElementById("view-home").classList.contains("active")'), null);

    /* 4. 手机端：菜单按钮与返回键同一行、返回键在左上角 */
    await evalJS('document.querySelector(".card[data-go=\\"pinyin\\"]").click()'); await sleep(400);
    const geom = await evalJS('(function(){var f=document.getElementById("homeFab").getBoundingClientRect(),b=document.querySelector("#view-pinyin .back-btn").getBoundingClientRect(),t=document.querySelector("#view-pinyin .topbar").getBoundingClientRect();return {fab:{x:Math.round(f.x),y:Math.round(f.y),r:Math.round(f.right),b:Math.round(f.bottom)},back:{x:Math.round(b.x),y:Math.round(b.y),r:Math.round(b.right),b:Math.round(b.bottom)},topbarY:Math.round(t.y),vw:innerWidth};})()');
    check('返回键移到屏幕左上角，与侧边栏按钮同一行不重叠', Math.abs(geom.back.y - geom.fab.y) <= 2 && geom.back.x > geom.fab.r && geom.back.x < 140 && geom.back.y < 40, geom);
    await shot('nav_02_pinyin_topleft');
    // 在拼音页点左上角书本：打开侧边栏而不是直接跳走；点返回书院才回首页
    await evalJS('document.getElementById("homeFab").click()'); await sleep(350);
    check('在模块页点书本只打开侧边栏，不会直接离开当前页面', await evalJS('document.body.classList.contains("side-open") && document.getElementById("view-pinyin").classList.contains("active")'), null);
    await evalJS('document.getElementById("sideHome").click()'); await sleep(350);
    check('侧边栏「返回书院」可回到首页', await evalJS('document.getElementById("view-home").classList.contains("active")'), null);

    /* 5. 教材同步返回层级：左上角返回键按层级退 */
    await evalJS('tbEnter()'); await sleep(350);
    let nav = await evalJS('(function(){return {lbl:document.querySelector("#view-tb .back-btn").textContent,view:currentView,hasBackBottom:!!document.getElementById("cBackGrade")||!!document.getElementById("cMenu")};})()');
    check('选年级页：左上角返回键显示「← 书院」', nav.lbl === '← 书院' && nav.view === 'tb', nav);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(350);
    nav = await evalJS('(function(){return {lbl:document.querySelector("#view-tb .back-btn").textContent,modes:document.querySelectorAll("#tbBody [data-cmode]").length,cBackGrade:!!document.getElementById("cBackGrade"),cMenu:!!document.getElementById("cMenu")};})()');
    check('专项菜单页：左上角返回键显示「← 选年级」，底部不再有重复的「换年级」按钮', nav.lbl === '← 选年级' && nav.modes === 9 && !nav.cBackGrade && !nav.cMenu, nav);
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"write\\"]").click()'); await sleep(450);
    nav = await evalJS('(function(){return {lbl:document.querySelector("#view-tb .back-btn").textContent,cMenu:!!document.getElementById("cMenu"),cBackGrade:!!document.getElementById("cBackGrade"),gw:!!document.querySelector("#tbBody .gw-c"),nextRow:!!document.querySelector("#tbBody .next-row")};})()');
    check('写字练习页：左上角返回键显示「← 换专项」，底部不再有「换专项」长条按钮', nav.lbl === '← 换专项' && !nav.cMenu && nav.gw, nav);
    await shot('nav_03_tb_practice');
    // 点左上角返回：回专项菜单
    await evalJS('document.querySelector("#view-tb .back-btn").click()'); await sleep(350);
    nav = await evalJS('({view:currentView,lbl:document.querySelector("#view-tb .back-btn").textContent,modes:document.querySelectorAll("#tbBody [data-cmode]").length})');
    check('练习页点左上角返回 → 专项菜单（← 选年级）', nav.view === 'tb' && nav.lbl === '← 选年级' && nav.modes === 9, nav);
    // 再点返回：回选年级
    await evalJS('document.querySelector("#view-tb .back-btn").click()'); await sleep(350);
    nav = await evalJS('({view:currentView,lbl:document.querySelector("#view-tb .back-btn").textContent,books:document.querySelectorAll("#tbBody [data-tbbook]").length})');
    check('专项菜单点左上角返回 → 选年级（← 书院）', nav.view === 'tb' && nav.lbl === '← 书院' && nav.books === 7, nav);
    // 再点返回：回书院首页
    await evalJS('document.querySelector("#view-tb .back-btn").click()'); await sleep(350);
    check('选年级点左上角返回 → 书院首页', await evalJS('document.getElementById("view-home").classList.contains("active")'), null);

    /* 6. 其他模块页左上角返回键仍在顶部左上角；桌面视口截图 */
    await evalJS('document.querySelector(".card[data-go=\\"poem\\"]").click()'); await sleep(400);
    const geom2 = await evalJS('(function(){var b=document.querySelector("#view-poem .back-btn").getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),vw:innerWidth};})()');
    check('诗词小馆返回键也在左上角', geom2.x < 140 && geom2.y < 40, geom2);
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await evalJS('showView("home"); document.getElementById("homeFab").click();'); await sleep(450);
    await shot('nav_04_sidebar_desktop');
    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'NAV SIDEBAR ALL PASS');
  process.exit(fails ? 1 : 0);
})();
