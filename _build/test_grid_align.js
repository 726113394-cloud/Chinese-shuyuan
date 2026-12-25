/* 米字格笔顺示范对齐回归（无头 Edge + CDP + 画布像素分析）
   背景：以前灰色示范字用系统楷体单独渲染、橙色笔顺中线却按 1024 当底边（正确是 900 基线），
        且米字格在窄容器里会被压扁，导致橙色笔顺与示范字错位、在底部被裁切。
   现在两者都画在同一块 720×720 画布上、共用楷书数据坐标 (x, 900 - y)，
   米字格用 padding-top:100% 固定为正方形。本测试在 5 种屏幕/窗口比例 × 宽/窄两种容器 × 3 个字上，
   从画布像素里分别量出橙色笔顺和灰色示范字的包围盒，与笔顺库数据的理论位置逐边比对。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
/* 默认测本地构建；也可传线上地址做发布后冒烟：node _build/test_grid_align.js https://.../Chinese-shuyuan/?v=xxx */
const TARGET = process.argv[2] || ('file:///' + FILE.replace(/\\/g, '/'));
const PORT = 9700 + Math.floor(Math.random() * 90);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_grid_align_shots');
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

/* 理论位置：楷书数据 → 720×720 画布：x画 = x数 × 720/1024，y画 = (900 − y数) × 720/1024 */
const BACK = 720, K = BACK / 1024, LINE_HALF = 12 * (BACK / 300) / 2;
const CHARS = ['马', '西', '林'];
const VIEWPORTS = [
  { name: '桌面横屏 1280×720', w: 1280, h: 720, dpr: 1, mobile: false },
  { name: '平板竖屏 768×1024', w: 768, h: 1024, dpr: 2, mobile: true },
  { name: '手机竖屏 390×844', w: 390, h: 844, dpr: 2, mobile: true },
  { name: '小屏手机 320×568', w: 320, h: 568, dpr: 2, mobile: true },
  { name: '手机横屏 844×390', w: 844, h: 390, dpr: 3, mobile: true }
];
const HOSTS = [
  { key: 'card', name: '自适应卡片', css: 'width:min(360px,calc(100vw - 16px))' },
  { key: 'narrow', name: '窄容器 180px', css: 'width:180px' }
];
const TOL = 36; /* 画布像素（720 制）：含起笔圆帽/箭头/抗锯齿余量；旧错位下移 87px，仍远超容差 */

function loadHanzi() {
  const ctx = { window: {}, console: console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'hanzi_data.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'hanzi_4a.js'), 'utf8'), ctx);
  return vm.runInContext('(function(cs){var o={};cs.forEach(function(c){var d=HANZI[c];o[c]=d?{s:d.s,m:d.m}:null;});return o;})', ctx)(CHARS);
}
function nums(d) { return (d.match(/-?\d+(\.\d+)?/g) || []).map(Number); }
function expectFor(d) {
  /* 刚进入描红模式时画的是第 1 笔（S.si = 0），橙色只量第 1 条中线的理论包围盒 */
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of d.m[0]) { const x = p[0] * K, y = (900 - p[1]) * K; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const o = { x0: x0 - LINE_HALF, y0: y0 - LINE_HALF, x1: x1 + LINE_HALF, y1: y1 + LINE_HALF };
  let gx0 = 1e9, gy0 = 1e9, gx1 = -1e9, gy1 = -1e9;
  for (const s of d.s) { const a = nums(s); for (let i = 0; i + 1 < a.length; i += 2) { const x = a[i] * K, y = (900 - a[i + 1]) * K; gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); gy0 = Math.min(gy0, y); gy1 = Math.max(gy1, y); } }
  const g = { x0: gx0, y0: gy0, x1: gx1, y1: gy1 };
  /* 旧的错误映射：y = (1024 − y数) × 720/1024，比正确位置整体低 87.2px */
  let oy0 = 1e9, oy1 = -1e9;
  for (const p of d.m[0]) { const y = (1024 - p[1]) * K; oy0 = Math.min(oy0, y); oy1 = Math.max(oy1, y); }
  return { orange: o, ghost: g, oldOrange: { y0: oy0 - LINE_HALF, y1: oy1 + LINE_HALF } };
}
function edgeErr(obs, exp) { return Math.max(Math.abs(obs.x0 - exp.x0), Math.abs(obs.y0 - exp.y0), Math.abs(obs.x1 - exp.x1), Math.abs(obs.y1 - exp.y1)); }

(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const DATA = loadHanzi();
  const EXP = {}; CHARS.forEach(function (c) { EXP[c] = expectFor(DATA[c]); });
  const profile = path.join(os.tmpdir(), 'yw_grid_align_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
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
      if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expression.slice(0, 200));
      return r.result.value;
    };
    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: TARGET });
    for (let i = 0; i < 900; i++) { await sleep(100); if (await evalJS('document.readyState === "complete" && typeof GridWrite === "object" && typeof HANZI === "object"').catch(() => false)) break; }
    await sleep(400);
    await evalJS('(function(){if(window.ywGuide)ywGuide.skip();var b=document.getElementById("bootScreen"); if(b) b.click();})()'); await sleep(900);

    /* 注入测试辅助：在固定定位的宿主里直接挂 GridWrite，模拟 3 次错笔触发出示答案，再从画布像素量两颗包围盒 */
    await evalJS('(function(){' +
      'var h=document.createElement("div");h.id="gwAlignHost";h.style.cssText="position:fixed;left:8px;top:8px;z-index:999999;background:#fffdf7;border-radius:8px;padding:12px;box-sizing:border-box;box-shadow:0 0 0 4px rgba(0,0,0,.06)";var b=document.createElement("div");b.id="gwAlignBox";h.appendChild(b);document.body.appendChild(h);' +
      'window.__gaFire=function(pts){function fire(type,p){var el=document.querySelector("#gwAlignHost .gw-c");var r=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent(type,{clientX:r.left+p[0]*r.width,clientY:r.top+p[1]*r.height,pointerId:1,bubbles:true,cancelable:true}));}fire("pointerdown",pts[0]);for(var i=1;i<pts.length;i++)fire("pointermove",pts[i]);fire("pointerup",pts[pts.length-1]);};' +
      'window.__gaMeasure=function(ch){var host=document.getElementById("gwAlignHost");var wrap=host.querySelector(".gw-wrap"),cv=host.querySelector(".gw-c"),gh=host.querySelector(".gw-ghost");var wr=wrap.getBoundingClientRect(),cr=cv.getBoundingClientRect();var ctx=cv.getContext("2d"),W=cv.width,H=cv.height,img=ctx.getImageData(0,0,W,H).data;var o={n:0,x0:1e9,y0:1e9,x1:-1,y1:-1},g={n:0,x0:1e9,y0:1e9,x1:-1,y1:-1};for(var y=0;y<H;y++){for(var x=0;x<W;x++){var i=(y*W+x)*4,r=img[i],gg=img[i+1],b=img[i+2],a=img[i+3];if(a<8)continue;if(a>165&&r>185&&gg>=85&&gg<=165&&b<115){if(x<o.x0)o.x0=x;if(x>o.x1)o.x1=x;if(y<o.y0)o.y0=y;if(y>o.y1)o.y1=y;o.n++;}else if(a>=12&&a<=80&&Math.abs(r-43)<=14&&Math.abs(gg-33)<=14&&Math.abs(b-22)<=14){if(x<g.x0)g.x0=x;if(x>g.x1)g.x1=x;if(y<g.y0)g.y0=y;if(y>g.y1)g.y1=y;g.n++;}}}return {orange:o,ghost:g,wrap:{x:wr.left,y:wr.top,w:wr.width,h:wr.height},canvas:{x:cr.left,y:cr.top,w:cr.width,h:cr.height,cw:W,ch:H},ghostEl:!!gh,ghostTxt:gh?gh.textContent:"",ghostOpacity:gh?getComputedStyle(gh).opacity:"",msg:host.querySelector(".gw-msg").textContent};};' +
      '})()');
    const WRONG = [[0.88, 0.88], [0.64, 0.88], [0.40, 0.88], [0.15, 0.88]];
    for (const vp of VIEWPORTS) {
      await send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: vp.dpr, mobile: vp.mobile });
      await sleep(260);
      for (const hm of HOSTS) {
        await evalJS('(function(){var h=document.getElementById("gwAlignHost");h.style.cssText="position:fixed;left:8px;top:8px;z-index:999999;background:#fffdf7;border-radius:8px;padding:12px;box-sizing:border-box;box-shadow:0 0 0 4px rgba(0,0,0,.06);' + hm.css + '";})()');
        await sleep(160);
        let worstO = 0, worstG = 0, worstSq = 0, bad = [], samples = [], wrap0 = null;
        for (const ch of CHARS) {
          await evalJS('(function(){var box=document.getElementById("gwAlignBox");box.innerHTML="";GridWrite.mount(box,' + JSON.stringify(ch) + ',{});})()');
          await sleep(140);
          for (let k = 0; k < 3; k++) { await evalJS('window.__gaFire(' + JSON.stringify(WRONG) + ')'); await sleep(100); }
          const m = await evalJS('window.__gaMeasure(' + JSON.stringify(ch) + ')');
          const exp = EXP[ch];
          const oErr = m.orange.n ? edgeErr(m.orange, exp.orange) : 9999;
          const gErr = m.ghost.n ? edgeErr(m.ghost, exp.ghost) : 9999;
          const sq = Math.max(Math.abs(m.wrap.w - m.wrap.h), Math.abs(m.canvas.w - m.canvas.h));
          worstO = Math.max(worstO, oErr); worstG = Math.max(worstG, gErr); worstSq = Math.max(worstSq, sq);
          const guided = /答案已出示：照着橙色笔顺描第 1 \/ 1 个字（第 1 \/ \d+ 笔）/.test(m.msg);
          if (!guided || !m.ghostEl || m.ghostTxt !== ch || m.ghostOpacity !== '0' || sq > 1.5 || oErr > TOL || gErr > TOL || Math.abs(m.canvas.w - (m.wrap.w - 4)) > 1.5) {
            bad.push({ ch: ch, guided: guided, ghostEl: m.ghostEl, ghostTxt: m.ghostTxt, ghostOpacity: m.ghostOpacity, square: sq, oErr: oErr, gErr: gErr, orange: m.orange, ghost: m.ghost, canvas: m.canvas, wrap: m.wrap });
          }
          samples.push(ch + ':橙线偏差' + oErr.toFixed(1) + 'px/示范字偏差' + gErr.toFixed(1) + 'px');
          if (ch === '马') {
            wrap0 = m.wrap;
            const clipShot = await send('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, m.wrap.x - 4), y: Math.max(0, m.wrap.y - 4), width: m.wrap.w + 8, height: m.wrap.h + 8, scale: 1 } });
            fs.writeFileSync(path.join(SHOT_DIR, 'align_' + vp.w + 'x' + vp.h + '_' + hm.key + '_ma.png'), Buffer.from(clipShot.data, 'base64'));
          }
        }
        check(vp.name + ' · ' + hm.name + '：米字格 ' + (wrap0 ? wrap0.w.toFixed(1) + '×' + wrap0.h.toFixed(1) + 'px 正方形' : '') + '，示范字与橙色笔顺对齐（' + samples.join('；') + '）', bad.length === 0, bad);
      }
    }
    /* 对照：旧映射下橙色笔顺会比正确位置低至少 80px，本测试的容差 28px 能明确区分 */
    const oldErr = CHARS.map(function (c) { return Math.max(Math.abs(EXP[c].oldOrange.y0 - EXP[c].orange.y0), Math.abs(EXP[c].oldOrange.y1 - EXP[c].orange.y1)); });
    check('对照：旧 1024 映射整体下移 ' + oldErr.map(function (v) { return v.toFixed(1); }).join('/') + 'px，远超容差 ' + TOL + 'px，可被本测试捕获', oldErr.every(function (v) { return v > 80; }), oldErr);
    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); }
  finally { try { child.kill(); } catch (e) {} }
  console.log(fails ? ('GRID ALIGN FAILED ' + fails) : 'GRID ALIGN ALL PASS');
  process.exit(fails ? 1 : 0);
})();
