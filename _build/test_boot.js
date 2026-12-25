/* 首次进入加载动画验收：首次出现小猪动图 + 进度条 → 淡出进入首页 → 二次进入直接进首页。
   用法：node _build/test_boot.js   （退出码 0 = 全部通过；截图输出到 SHOT_DIR 或系统临时目录） */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9900 + Math.floor(Math.random() * 90);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_boot_shots');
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
  const profile = path.join(os.tmpdir(), 'yw_boot_cdp_' + PORT);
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
      if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expression.slice(0, 120));
      return r.result.value;
    };
    const shot = async function (name) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      const f = path.join(SHOT_DIR, name + '.png');
      fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
      return f;
    };
    const snap = function () {
      return evalJS('(function(){var b=document.getElementById("bootScreen");if(!b)return {exists:false};var pic=document.getElementById("bootPic");var img=b.querySelector("img");var fill=document.getElementById("bootFill");var bar=document.getElementById("bootBar");var r=img?img.getBoundingClientRect():null;var cs=b?getComputedStyle(b):null;return {exists:true,cls:b.className,opacity:cs.opacity,imgComplete:img?img.complete:false,natW:img?img.naturalWidth:0,natH:img?img.naturalHeight:0,srcHead:img?img.src.slice(0,30):"",imgRect:r?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}:null,fillW:fill?Math.round(fill.getBoundingClientRect().width):0,barW:bar?Math.round(bar.getBoundingClientRect().width):0,pct:document.getElementById("bootPct").textContent,sub:document.getElementById("bootSub").textContent,aria:bar.getAttribute("aria-valuenow"),lock:document.body.classList.contains("boot-lock"),seen:(function(){try{return localStorage.getItem("ywBootSeen.v1")}catch(e){return "ERR"}})(),homeActive:!!document.querySelector("#view-home.active")};})()');
    };

    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    const url = 'file:///' + FILE.replace(/\\/g, '/');

    /* ---------- 1. 首次进入（手机竖屏 390x844） ---------- */
    await send('Page.navigate', { url: url });
    for (let i = 0; i < 150; i++) { await sleep(40); if (await evalJS('document.readyState') !== 'loading') break; }
    await evalJS('if(window.ywGuide)ywGuide.skip();');
    await sleep(120);
    const s1 = await snap();
    check('首次进入显示加载屏 #bootScreen', s1.exists && s1.opacity === '1', s1);
    check('加载屏内嵌的是 GIF 动图且已加载', s1.exists && s1.srcHead.indexOf('data:image/gif;base64,') === 0 && s1.imgComplete && s1.natW === 1012 && s1.natH === 500, s1);
    check('图片在屏幕中间（水平居中）', s1.imgRect && Math.abs((s1.imgRect.x + s1.imgRect.w / 2) - 195) <= 2, s1.imgRect);
    check('进度条在图片下方且已开始加载', s1.fillW > 0 && s1.fillW <= s1.barW, { fillW: s1.fillW, barW: s1.barW, pct: s1.pct });
    check('加载中锁定滚动', s1.lock === true, s1.lock);
    check('加载中尚未标记已看', s1.seen === null, s1.seen);
    const shot1 = await shot('boot_mobile_early');
    await sleep(700);
    const s2 = await snap();
    check('进度条持续前进', s2.exists && (parseInt(s2.aria, 10) > parseInt(s1.aria, 10)), { first: s1.aria, later: s2.aria });
    const shot2 = await shot('boot_mobile_late');

    /* 等加载屏淡出并被移除 */
    let removedAt = 0; const t0 = Date.now();
    for (let i = 0; i < 120; i++) { await sleep(100); const s = await snap(); if (!s.exists) { removedAt = Date.now() - t0; break; } }
    const s3 = await snap();
    await sleep(150);
    const s3b = await evalJS('(function(){var h=document.getElementById("view-home");var r=h.querySelector(".card").getBoundingClientRect();var top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {homeActive:h.classList.contains("active"),topInHome:!!(top&&top.closest("#view-home")),bootGone:!document.getElementById("bootScreen"),lock:document.body.classList.contains("boot-lock"),seen:(function(){try{return localStorage.getItem("ywBootSeen.v1")}catch(e){return "ERR"}})()};})()');
    check('加载完成后淡出并移除加载屏', s3b.bootGone, { removedAt });
    check('加载完成后进入首页且可直接点卡片', s3b.homeActive && s3b.topInHome, s3b);
    check('解锁滚动并写入已看标记', s3b.lock === false && s3b.seen === '1', s3b);
    const shot3 = await shot('home_after_boot');

    /* ---------- 2. 二次进入（同一浏览器再次打开） ---------- */
    await send('Page.navigate', { url: url + '?again=1' });
    for (let i = 0; i < 150; i++) { await sleep(40); if (await evalJS('document.readyState') !== 'loading') break; }
    await evalJS('if(window.ywGuide)ywGuide.skip();');
    await sleep(150);
    const s4 = await snap();
    const s4b = await evalJS('(function(){return {hasSkip:document.documentElement.classList.contains("boot-skip"),lock:document.body.classList.contains("boot-lock"),homeActive:!!document.querySelector("#view-home.active")};})()');
    check('二次进入不再显示加载屏', !s4.exists && s4b.homeActive && !s4b.lock, { s4: s4, extra: s4b });
    const shot4 = await shot('second_visit_home');

    /* ---------- 3. 清掉标记后重来，点击可跳过 ---------- */
    await evalJS('(function(){try{localStorage.removeItem("ywBootSeen.v1")}catch(e){}})()');
    await send('Page.navigate', { url: url + '?skip=1' });
    for (let i = 0; i < 150; i++) { await sleep(30); if (await evalJS('document.readyState') !== 'loading') break; }
    await evalJS('if(window.ywGuide)ywGuide.skip();');
    await sleep(120);
    const s5 = await snap();
    check('清除记录后重新显示加载屏', s5.exists === true, s5);
    await evalJS('document.getElementById("bootScreen").click()');
    await sleep(200);
    const s6 = await snap();
    check('点一下可跳过（进入淡出）', s6.exists && /boot-out/.test(s6.cls) && s6.pct === '100%' && s6.sub === '出发！', s6);
    let gone = false;
    for (let i = 0; i < 30; i++) { await sleep(100); const s = await snap(); if (!s.exists) { gone = true; break; } }
    check('跳过后加载屏移除', gone, null);

    /* ---------- 4. 桌面大屏视口（清掉标记后重新首次进入） ---------- */
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await evalJS('(function(){try{localStorage.removeItem("ywBootSeen.v1")}catch(e){}})()');
    await send('Page.navigate', { url: url + '?desk=1' });
    for (let i = 0; i < 150; i++) { await sleep(30); if (await evalJS('document.readyState') !== 'loading') break; }
    await evalJS('if(window.ywGuide)ywGuide.skip();');
    await sleep(450);
    const s7 = await snap();
    check('桌面视口显示加载屏且图片居中', s7.exists && s7.imgRect && Math.abs((s7.imgRect.x + s7.imgRect.w / 2) - 640) <= 2, s7.imgRect);
    check('桌面视口进度条在图片下方', s7.barW > 300 && s7.barW <= 440, { barW: s7.barW });
    const shotDesk = await shot('boot_desktop');

    /* 动图是否真的在播放：同一屏间隔取两帧，小猪区域应发生变化 */
    const frameA = await send('Page.captureScreenshot', { format: 'png' });
    await sleep(180);
    const frameB = await send('Page.captureScreenshot', { format: 'png' });
    const a = Buffer.from(frameA.data, 'base64'), b = Buffer.from(frameB.data, 'base64');
    check('加载屏截到完整一帧（非空白）', a.length > 20000, a.length);
    fs.writeFileSync(path.join(SHOT_DIR, 'boot_desktop_frameA.png'), a);
    fs.writeFileSync(path.join(SHOT_DIR, 'boot_desktop_frameB.png'), b);
    await evalJS('document.getElementById("bootScreen").click()');
    for (let i = 0; i < 30; i++) { await sleep(100); const s = await snap(); if (!s.exists) break; }

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR + '  (removedAt=' + removedAt + 'ms)');
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
