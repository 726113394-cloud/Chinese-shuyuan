/* AI 分身 PK 降难度 / 降速验收（无头 Edge + CDP，真实计时器）
   覆盖：提示文案与题量（抢答10题 / 题卡8题、AI只扣10血）；分身答对率下调（档案 75% 的对手在随机 0.55 时答错）；
        AI 答对只扣学生 10 血且不再误伤自己；个人题卡分身等待 5～23 秒且米字格正常出现。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9500 + Math.floor(Math.random() * 90);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_pk_shots');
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
  const profile = path.join(os.tmpdir(), 'yw_pk_cdp_' + PORT + '_' + Date.now());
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
    await evalJS('(function(){var b=document.getElementById("bootScreen"); if(b) b.click();})()'); await sleep(800);

    /* 统一把四班名单改成已知档案：正确率 75%、延迟 1.6 秒（便与控制变量对照） */
    await evalJS('(function(){var C=window.__AI_CLASSES__;Object.keys(C).forEach(function(k){C[k].forEach(function(s){s.p=0.75;s.d=1.6;});});})()');

    async function chooseAndOpen(mode) {
      await evalJS('document.getElementById("cardPk").click()'); await sleep(250);
      await evalJS('document.querySelector("#pkMeGrid [data-me]").click()'); await sleep(150);
      await evalJS('document.getElementById("pkRec").click()'); await sleep(150);
      if (mode) { await evalJS('(function(){var m=document.getElementById("pkMode");m.value=' + JSON.stringify(mode) + ';m.onchange({target:m});})()'); await sleep(120); }
    }
    async function startWithTimerSpy() {
      await evalJS('(function(){window.__origST=window.setTimeout;window.__delays=[];window.setTimeout=function(fn,ms){if(ms>=3000)window.__delays.push(ms);return window.__origST.apply(window,arguments);};})()');
      await evalJS('document.getElementById("pkStart").click()'); await sleep(250);
    }
    async function quitRestore() {
      await evalJS('(function(){var b=document.getElementById("pkQuit");if(b)b.click();window.setTimeout=window.__origST;window.__mathRandom=window.__origMR;})()'); await sleep(250);
    }
    const saveRandom = 'window.__origMR=Math.random;';

    /* ---------- 1. 选人界面文案与配置 ---------- */
    await evalJS('document.getElementById("cardPk").click()'); await sleep(300);
    const selTxt = await evalJS('document.getElementById("pkBox").innerText.replace(/\\s+/g," ")');
    check('选人界面写明降难度规则：学生扣 20 血、分身只扣 10 血、抢答 10 题 / 题卡 8 题、分身放慢', /你答对扣分身 20 血，分身答对只扣你 10 血/.test(selTxt) && /同题抢答 10 题（每题 22 秒）\/ 个人题卡 8 题/.test(selTxt) && /分身已放慢速度、降低正确率/.test(selTxt) && /个人题卡（米字格书写/.test(selTxt), selTxt.slice(-220));
    await evalJS('document.querySelector("#pkMeGrid [data-me]").click()'); await sleep(150);
    await evalJS('document.getElementById("pkRec").click()'); await sleep(180);
    const selTxt2 = await evalJS('document.getElementById("pkBox").innerText.replace(/\\s+/g," ")');
    const selDbg = await evalJS('(function(){var t=document.getElementById("pkBox").innerText.replace(/\\s+/g," ");var i=t.indexOf("我的档案");return t.slice(i,i+260);})()');
    check('选中后档案同时显示原正确率与 PK 实战答对率（75% → 约 53%）', /档案正确率 75%/.test(selTxt2) && /PK 实战约 5[23]%（已降难度）/.test(selTxt2), selDbg);
    await shot('pk_01_select');
    await evalJS('document.getElementById("pkClose").click()'); await sleep(200);

    /* ---------- 2. 抢答：档案 75% 的对手在随机值 0.55 下应判错（实际答对率已降到 53%），且 AI 等待变慢 ---------- */
    await chooseAndOpen('race');
    await evalJS(saveRandom + 'Math.random=function(){return 0.55;};');
    await startWithTimerSpy();
    const race1 = await evalJS('(function(){return {h3:document.querySelector("#pkBox h3").textContent,delays:window.__delays.slice(),opts:document.querySelectorAll("#pkBox [data-pkopt]").length};})()');
    check('同题抢答：第 1 / 10 题，4 个选项，每题 22 秒；AI 等待已放慢到 3.2 秒以上', /第 1 \/ 10 题/.test(race1.h3) && race1.opts === 4 && race1.delays.indexOf(22000) >= 0 && race1.delays.some(function (d) { return d >= 3200 && d < 10000; }), race1);
    await sleep(5400);
    const race1b = await evalJS('(function(){var box=document.getElementById("pkBox");var hp=box.querySelectorAll(".pk-hpc");return {h3:box.querySelector("h3").textContent,me:hp[0]?hp[0].innerText.replace(/\\s+/g," "):"",ai:hp[1]?hp[1].innerText.replace(/\\s+/g," "):"",txt:box.innerText.replace(/\\s+/g," ").slice(0,180)};})()');
    check('分身实际答对率下调：档案 75% 的对手这题答错，没抢到也没扣学生血', /第 2 \/ 10 题/.test(race1b.h3) && /100 \/ 100 血/.test(race1b.me) && /100 \/ 100 血/.test(race1b.ai) && !/抢先答对/.test(race1b.txt), race1b);
    await quitRestore();

    /* ---------- 3. 抢答：强制 AI 答对，验证只扣学生 10 血且不再误伤自己 ---------- */
    await chooseAndOpen('race');
    await evalJS('Math.random=function(){return 0;};');
    await startWithTimerSpy();
    await sleep(4300);
    const race2 = await evalJS('(function(){var box=document.getElementById("pkBox");var hp=box.querySelectorAll(".pk-hpc");return {me:hp[0]?hp[0].innerText.replace(/\\s+/g," "):"",ai:hp[1]?hp[1].innerText.replace(/\\s+/g," "):"",prog:box.querySelector(".pk-row .pk-prog")?box.querySelector(".pk-row .pk-prog").textContent:"",msg:box.querySelector(".pk-mask")?box.querySelector(".pk-mask").innerText.replace(/\\s+/g," "):"",h3:box.querySelector("h3").textContent};})()');
    check('分身抢先答对：只扣学生 10 血（90/100），分身自己保持 100/100', /90 \/ 100 血/.test(race2.me) && /100 \/ 100 血/.test(race2.ai) && /抢先答对/.test(race2.prog + race2.msg), race2);
    await shot('pk_02_race_after_ai_hit');
    await quitRestore();

    /* ---------- 4. 个人题卡：米字格渲染 + 分身按书写放慢到 5～23 秒 ---------- */
    await chooseAndOpen('card');
    await startWithTimerSpy();
    const card1 = await evalJS('(function(){return {h3:document.querySelector("#pkBox h3").textContent,grid:!!document.querySelector("#pkGrid .gw-c"),tip:document.querySelector("#pkGrid .gw-tip")?document.querySelector("#pkGrid .gw-tip").textContent:"",hud:document.querySelector("#pkBox .pk-hpc:nth-child(2)")?document.querySelector("#pkBox .pk-hpc:nth-child(2)").innerText.replace(/\\s+/g," "):"",delays:window.__delays.slice(),prog:document.querySelector("#pkBox .pk-card .pk-prog:last-of-type")?document.querySelector("#pkBox .pk-card .pk-prog:last-of-type").textContent:""};})()');
    check('个人题卡：第 1 / 8 题，米字格出现并带写错 3 次提示', /第 1 \/ 8 题/.test(card1.h3) && card1.grid && /写错满 3 次会出示答案/.test(card1.tip), { h3: card1.h3, grid: card1.grid, tip: card1.tip });
    check('个人题卡分身大幅减速：首张等待 5～23 秒（不再几秒抢一张）', card1.delays.some(function (d) { return d >= 5000 && d <= 23000; }) && !card1.delays.some(function (d) { return d < 5000; }), card1.delays);
    check('题卡 HUD 显示实战答对率与“已放慢”', /实战答对率/.test(card1.hud) && /已放慢/.test(card1.hud), card1.hud);
    await shot('pk_03_card_race');
    await quitRestore();

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'PK BALANCE ALL PASS');
  process.exit(fails ? 1 : 0);
})();
