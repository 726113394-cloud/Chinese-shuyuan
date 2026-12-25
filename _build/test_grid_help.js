/* 米字格「多次写不出 → 出示答案照笔顺描」验收（无头 Edge + CDP，模拟 pointer 笔迹）
   覆盖：写字模式写错 3 次 → 自动出现答案字与橙色笔顺 → 不照着描会被拒绝 → 照笔顺描完并通过 →
        本题标记看过答案、不计答对；下一题一次写对仍正常计答对。
   笔迹模拟坐标：楷书数据 (x,y) 在米字格中的位置为 (x/1024, (900-y)/1024)，与写字台笔顺跟写同一 900 基线。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9600 + Math.floor(Math.random() * 90);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_grid_shots');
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
  const profile = path.join(os.tmpdir(), 'yw_grid_cdp_' + PORT + '_' + Date.now());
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

    /* 注入笔迹模拟器 & 拦截 GridWrite.mount 以拿到当前题目目标字 */
    await evalJS('(function(){window.__gwStroke=function(root,pts){function c(){return document.querySelector(root+" .gw-c");}function fire(type,p){var el=c();var r=el.getBoundingClientRect();var ev=new PointerEvent(type,{clientX:r.left+p[0]*r.width,clientY:r.top+p[1]*r.height,pointerId:1,bubbles:true,cancelable:true});el.dispatchEvent(ev);}fire("pointerdown",pts[0]);for(var i=1;i<pts.length;i++)fire("pointermove",pts[i]);fire("pointerup",pts[pts.length-1]);};window.__gwOrig=GridWrite.mount;GridWrite.mount=function(el,text,opts){window.__gwLast={text:text,opts:opts};return window.__gwOrig.call(GridWrite,el,text,opts);};window.__gwTrace=function(root,strokes){for(var i=0;i<strokes.length;i++){var pts=strokes[i].map(function(p){return [p[0]/1024,(900-p[1])/1024];});window.__gwStroke(root,pts);} };})()');
    await evalJS('tbEnter()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"write\\"]").click()'); await sleep(500);

    const t1 = await evalJS('(function(){var ch=window.__gwLast.text;var d=(typeof HANZI!=="undefined"&&HANZI[ch])||window.__HANZI4A[ch];return {ch:ch,strokes:d?d.m:null,msg:document.querySelector("#cGW .gw-msg").textContent,tip:document.querySelector("#cGW .gw-tip")?document.querySelector("#cGW .gw-tip").textContent:""};})()');
    check('写字题正常显示米字格与“错满 3 次会出示答案”提示', !!t1.strokes && t1.strokes.length >= 1 && /在米字格里写第 1 \/ 1 个字（已写 0 \//.test(t1.msg) && /写错满 3 次会出示答案/.test(t1.tip), { ch: t1.ch, strokes: t1.strokes && t1.strokes.length, msg: t1.msg, tip: t1.tip });
    await shot('grid_01_initial');

    /* 故意写 3 次错误笔画（底边横线） */
    const wrongPath = [[0.88, 0.88], [0.64, 0.88], [0.40, 0.88], [0.15, 0.88]];
    for (let i = 1; i <= 3; i++) {
      await evalJS('window.__gwStroke("#cGW", ' + JSON.stringify(wrongPath) + ')'); await sleep(160);
      const st = await evalJS('(function(){return {msg:document.querySelector("#cGW .gw-msg").textContent,err:document.querySelector("#cGW .gw-err")?document.querySelector("#cGW .gw-err").textContent:"",ghost:!!document.querySelector("#cGW .gw-ghost"),ghostTxt:document.querySelector("#cGW .gw-ghost")?document.querySelector("#cGW .gw-ghost").textContent:"",tip:document.querySelector("#cGW .gw-tip")?document.querySelector("#cGW .gw-tip").textContent:""};})()');
      if (i === 1) check('第 1 次写错：只提示还能试 2 次，不出示答案', !st.ghost && /还可以试 2 次/.test(st.err) && /已经错了 1 次/.test(st.tip || ''), st);
      if (i === 2) check('第 2 次写错：提示还能试 1 次，仍不出示答案', !st.ghost && /还可以试 1 次/.test(st.err), st);
      if (i === 3) {
        check('第 3 次写错：自动出示答案字 + 进入照着笔顺描模式', st.ghost && st.ghostTxt === t1.ch && /答案已出示：照着橙色笔顺描/.test(st.msg) && /答案和笔顺已经给你啦/.test(st.err), { msg: st.msg, err: st.err, ghost: st.ghostTxt });
        await shot('grid_02_answer_shown');
      }
    }

    /* 描红模式下乱写仍会被拒绝 */
    await evalJS('window.__gwStroke("#cGW", ' + JSON.stringify(wrongPath) + ')'); await sleep(160);
    const reject = await evalJS('({msg:document.querySelector("#cGW .gw-msg").textContent,err:document.querySelector("#cGW .gw-err")?document.querySelector("#cGW .gw-err").textContent:"",okDisabled:document.getElementById("gwOk").disabled})');
    check('出示答案后不照着橙色笔顺描仍会被拒绝', /还没描对：请从绿点开始/.test(reject.err) && /答案已出示：照着橙色笔顺描/.test(reject.msg) && reject.okDisabled, reject);

    /* 照着目标字笔顺一笔一笔描出来 */
    await evalJS('window.__gwTrace("#cGW", ' + JSON.stringify(t1.strokes) + ')'); await sleep(200);
    const traced = await evalJS('({msg:document.querySelector("#cGW .gw-msg").textContent,okDisabled:document.getElementById("gwOk").disabled,ghost:!!document.querySelector("#cGW .gw-ghost")})');
    check('照着笔顺描完所有笔画后，提示全对并可确认', /这一字的笔顺全对/.test(traced.msg) && traced.okDisabled === false, traced);
    await shot('grid_03_traced');
    await evalJS('document.getElementById("gwOk").click()'); await sleep(220);
    const fin = await evalJS('({hasCheck:!!document.getElementById("gwCheck"),msg:document.querySelector("#cGW .gw-msg").textContent})');
    check('确认这个字后出现「检验」按钮', fin.hasCheck && /全部写完了，点「检验」对答案/.test(fin.msg), fin);
    await evalJS('document.getElementById("gwCheck").click()'); await sleep(320);
    const fb1 = await evalJS('(function(){var f=document.querySelector("#tbBody .feedback");return {txt:f?f.textContent:"",cls:f?f.className:"",head:document.querySelector("#tbBody .game-head").textContent,next:!!document.getElementById("cWNext")};})()');
    check('检验后：提示看过答案、本题不计入答对（答对 0 / 1）', /照着笔顺写对/.test(fb1.txt) && /不计入答对/.test(fb1.txt) && /答对 0 \/ 1/.test(fb1.head) && fb1.next, fb1);
    await shot('grid_04_helped_feedback');

    /* 下一题：不写错，直接按笔顺写对，应正常计答对 */
    await evalJS('document.getElementById("cWNext").click()'); await sleep(420);
    const t2 = await evalJS('(function(){var ch=window.__gwLast.text;var d=(typeof HANZI!=="undefined"&&HANZI[ch])||window.__HANZI4A[ch];return {ch:ch,strokes:d?d.m:null,msg:document.querySelector("#cGW .gw-msg").textContent};})()');
    await evalJS('window.__gwTrace("#cGW", ' + JSON.stringify(t2.strokes) + ')'); await sleep(180);
    const t2b = await evalJS('({msg:document.querySelector("#cGW .gw-msg").textContent,okDisabled:document.getElementById("gwOk").disabled,ghost:!!document.querySelector("#cGW .gw-ghost")})');
    check('下一题一次按笔顺写对：不出现答案提示且可确认', !t2b.ghost && t2b.okDisabled === false && /这一字的笔顺全对/.test(t2b.msg), { ch: t2.ch, state: t2b });
    await evalJS('document.getElementById("gwOk").click()'); await sleep(180);
    await evalJS('document.getElementById("gwCheck").click()'); await sleep(320);
    const fb2 = await evalJS('(function(){var f=document.querySelector("#tbBody .feedback");return {txt:f?f.textContent:"",head:document.querySelector("#tbBody .game-head").textContent};})()');
    check('正常写对：提示笔顺和字形都写对了，累计答对 1 / 2', /✅ 笔顺和字形都写对了/.test(fb2.txt) && /答对 1 \/ 2/.test(fb2.head), fb2);

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'GRID HELP ALL PASS');
  process.exit(fails ? 1 : 0);
})();
