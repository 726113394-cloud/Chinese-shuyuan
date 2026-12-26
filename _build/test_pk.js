/* AI 分身 PK · 重做验收（无头 Edge + CDP，真实计时器）
   覆盖：入口文案 / 学号选人（不显示任何姓名、数据已化名）/ 推荐对手、挑战自己、随机抽学号 /
        同题抢答：AI 答错不提前结束、学生答对出招（PKFX 武器 + 动作音效 + 伤害数字 + 血条受击）、
        AI 答对只扣学生 10 血、连打到淘汰出战后评级与本地战绩 / 个人题卡米字格 + 分身放慢 /
        多人个人赛 3 人 60 血 / 音效开关 / 静音持久化。 */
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
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: url });
    for (let i = 0; i < 240; i++) { await sleep(60); if (await evalJS('document.readyState') === 'complete' && await evalJS('typeof ywPk !== "undefined"')) break; }
    await sleep(350);
    await evalJS('(function(){if(window.ywGuide)ywGuide.skip();var b=document.getElementById("bootScreen"); if(b) b.click();})()'); await sleep(800);

    /* ---------- 1. 隐私：学生名单全部化名，页面不出现真实姓名 ---------- */
    const priv = await evalJS('(function(){var C=window.__AI_CLASSES__, all=[], bad=[];Object.keys(C).forEach(function(k){C[k].forEach(function(s){all.push(s.m);if(!(s.m.length===3&&s.m.charAt(1)==="小"))bad.push(s.m);});});var txt=document.body.innerText;return {n:all.length,bad:bad.slice(0,5),sample:[C["四班"][0].m,C["四班"][19].m],shown:all.filter(function(n){return txt.indexOf(n)>=0;}).length,keys:Object.keys(C).map(function(k){return k+":"+C[k].length;})};})()');
    check('名单 308 人全部改成「姓+小+名」化名（如 黄小萱、黄小鹏），没有漏改的真名', priv.n === 308 && priv.bad.length === 0 && priv.sample[0] === '黄小萱' && priv.sample[1] === '黄小鹏', priv);
    check('首页可见文本不出现任何学生姓名（连化名也不显示）', priv.shown === 0, priv.shown);

    /* 统一已知档案：正确率 75%、延迟 1.0 秒，便于控制变量（真实成绩数据不变） */
    await evalJS('(function(){var C=window.__AI_CLASSES__;Object.keys(C).forEach(function(k){C[k].forEach(function(s){s.p=0.75;s.d=1.0;});});})()');
    const pace = await evalJS('ywPk.pace()');
    check('分身略加强后的节奏配置：抢答 = 档案节奏 d × 3.0 秒 × 0.9~1.2（d=2.1 典型约 5.7~7.6 秒/题）；题卡 = (5100 + 字数 × 2550) × 0.85~1.2、最少 6 秒；准确率系数 0.74、范围 28%~68%', pace.raceFactor === 3.0 && pace.raceMin === 3200 && pace.cardBase === 5100 && pace.cardPerChar === 2550 && pace.cardMin === 6000 && pace.cardMax === 19000 && pace.accFactor === 0.74 && pace.accMin === 0.28 && pace.accMax === 0.68, pace);

    /* ---------- 2. 入口与学号选人面板 ---------- */
    const entry = await evalJS('(function(){var c=document.getElementById("cardPk");return {exists:!!c,txt:c?c.innerText.replace(/\\s+/g," "):""};})()');
    check('首页入口改名说明：输入学号选对手（不显示姓名）· 血量对战 · 剑/法杖唤雷/箭/枪特效音效', entry.exists && /输入学号选对手（不显示姓名）/.test(entry.txt) && /同题抢答 \/ 个人题卡/.test(entry.txt) && /剑 \/ 法杖唤雷 \/ 箭 \/ 枪特效音效/.test(entry.txt), entry);
    await evalJS('document.getElementById("cardPk").click()'); await sleep(350);
    const setup = await evalJS('(function(){var box=document.getElementById("pkBox"), st=document.querySelector("#pkLayer");var t=box.innerText.replace(/\\s+/g," ");var cls=[...document.querySelectorAll("#aiPkClass option")].map(function(o){return o.textContent;});var C=window.__AI_CLASSES__, names=[];Object.keys(C).forEach(function(k){C[k].forEach(function(s){names.push(s.m);});});return {layerOn:st.classList.contains("on"),cls:box.className,head:/输入学号，选择 AI 分身对手/.test(t),privacy:/不显示任何姓名/.test(t),clsOpts:cls,clsVal:document.getElementById("aiPkClass").value,me:!!document.getElementById("aiPkMeNo"),rival:!!document.getElementById("aiPkRivalNo"),quick:["aiPkRecommend","aiPkSelf","aiPkRandom"].map(function(i){return !!document.getElementById(i);}),modes:[...document.querySelectorAll("#pkMode [data-v]")].map(function(b){return b.dataset.v+":"+b.classList.contains("on");}),scales:[...document.querySelectorAll("#pkScale [data-v]")].map(function(b){return b.dataset.v+":"+b.classList.contains("on");}),startDisabled:document.getElementById("aiPkStart").disabled,rules:/你答对扣分身 20 血，分身答对只扣你 10 血/.test(t)&&/同题抢答 10 题（每题 22 秒）/.test(t)&&/个人题卡 8 题/.test(t)&&/分身已放慢速度、降低正确率/.test(t),nameShown:names.filter(function(n){return t.indexOf(n)>=0;}).slice(0,3),hasUndefined:t.indexOf("undefined")>=0};})()');
    check('选人面板：班级下拉 6 个班、两个学号输入框、推荐/挑战自己/随机三个快捷按钮', setup.layerOn && setup.head && setup.privacy && setup.cls === 'aipk-card' && setup.clsOpts.join(',') === '一班（52 人）,二班（52 人）,三班（50 人）,四班（51 人）,五班（52 人）,六班（51 人）' && setup.clsVal === '四班' && setup.me && setup.rival && setup.quick.join() === 'true,true,true', setup);
    check('面板有对战形式（同题抢答 / 个人题卡）和人数（1v1 / 多人）选项，并写明降难度规则', setup.modes.join() === 'race:true,card:false' && setup.scales.join() === '1v1:true,multi:false' && setup.rules && setup.startDisabled === true && setup.hasUndefined === false, { modes: setup.modes, scales: setup.scales, rules: setup.rules });
    check('选人面板不显示任何学生姓名（308 个化名一个都没出现）', setup.nameShown.length === 0, setup.nameShown);
    await shot('pk_new_01_setup');

    // 输入校验与档案卡
    const typeNo = async function (id, val) { await evalJS('(function(){var i=document.getElementById(' + JSON.stringify(id) + ');i.value=' + JSON.stringify(val) + ';i.dispatchEvent(new Event("input",{bubbles:true}));})()'); };
    await typeNo('aiPkMeNo', '999'); await sleep(120);
    let sel = await evalJS('(function(){return {me:document.getElementById("aiPkMeCard").innerText.replace(/\\s+/g," "),cls:document.getElementById("aiPkMeCard").className,dis:document.getElementById("aiPkStart").disabled};})()');
    check('输入不存在的学号：档案卡标红提示，开始按钮保持禁用', /四班里没有学号 999/.test(sel.me) && /err/.test(sel.cls) && sel.dis === true, sel);
    await typeNo('aiPkMeNo', '1'); await sleep(150);
    sel = await evalJS('(function(){return {me:document.getElementById("aiPkMeCard").innerText.replace(/\\s+/g," "),cls:document.getElementById("aiPkMeCard").className,status:document.getElementById("aiPkStatus").innerText.replace(/\\s+/g," "),statusDisp:getComputedStyle(document.getElementById("aiPkStatus")).display,dis:document.getElementById("aiPkStart").disabled};})()');
    check('输入我的学号 1：显示「我 · 学号 1」档案（指数/答对率/节奏）与匹配等级，不显示姓名', /我 · 学号 1/.test(sel.me) && /档案答对率 75%/.test(sel.me) && /约 1\.0 秒\/题/.test(sel.me) && /ok/.test(sel.cls) && /当前匹配等级/.test(sel.status) && sel.statusDisp === 'block' && sel.dis === true, sel);
    await evalJS('document.getElementById("aiPkRecommend").click()'); await sleep(200);
    const rec = await evalJS('(function(){return {rival:document.getElementById("aiPkRivalNo").value,card:document.getElementById("aiPkRivalCard").innerText.replace(/\\s+/g," "),hint:document.getElementById("aiPkRecHint").innerText.replace(/\\s+/g," "),hintDisp:getComputedStyle(document.getElementById("aiPkRecHint")).display,dis:document.getElementById("aiPkStart").disabled};})()');
    check('点「推荐对手」按匹配算法填入学号：对手档案只显示学号/等级/指数、档案与实战答对率，开始按钮可用', /^\d+$/.test(rec.rival) && rec.rival !== '1' && /🤖 对手 · 学号 /.test(rec.card) && /档案答对率 75%/.test(rec.card) && /PK 实战约 55%/.test(rec.card) && /推荐 学号/.test(rec.hint) && rec.hintDisp === 'block' && rec.dis === false && rec.card.indexOf('undefined') < 0, rec);
    await evalJS('document.getElementById("aiPkSelf").click()'); await sleep(150);
    let rv = await evalJS('({v:document.getElementById("aiPkRivalNo").value,card:document.getElementById("aiPkRivalCard").innerText.replace(/\\s+/g," ")})');
    check('点「挑战自己的分身」：对手学号变成自己的学号', rv.v === '1' && /学号 1/.test(rv.card), rv);
    await evalJS('document.getElementById("aiPkRandom").click()'); await sleep(150);
    rv = await evalJS('({v:document.getElementById("aiPkRivalNo").value,cls:document.getElementById("aiPkRivalCard").className})');
    check('点「随机抽学号」：抽到本班有效学号且不是自己', /^\d+$/.test(rv.v) && rv.v !== '1' && /ok/.test(rv.cls), rv);
    await typeNo('aiPkRivalNo', '2'); await sleep(180);
    const sel2 = await evalJS('(function(){var t=document.getElementById("pkBox").innerText;var C=window.__AI_CLASSES__,names=[];Object.keys(C).forEach(function(k){C[k].forEach(function(s){names.push(s.m);});});return {rival:document.getElementById("aiPkRivalCard").innerText.replace(/\\s+/g," "),nameShown:names.filter(function(n){return t.indexOf(n)>=0;}).slice(0,3)};})()');
    check('手动输入对手学号 2：显示「🤖 对手 · 学号 2」档案，整页仍无任何姓名', /学号 2/.test(sel2.rival) && sel2.nameShown.length === 0, sel2);

    /* ---------- 3. 音效与 PKFX 能力自检 ---------- */
    const sfxInfo = await evalJS('(function(){return {names:PKFX.sfxNames,quality:PKFX.quality(),note:typeof PKFX.setNote,mute:typeof PKFX.mute,strike:typeof PKFX.strike};})()');
    check('PKFX 引擎就绪：含剑/法杖唤雷/箭/枪整套动作音效，默认画质 full', sfxInfo.strike === 'function' && sfxInfo.quality === 'full' && sfxInfo.names.indexOf('whoosh') >= 0 && sfxInfo.names.indexOf('thud') >= 0 && sfxInfo.names.indexOf('shatter') >= 0 && sfxInfo.names.indexOf('spell') >= 0 && sfxInfo.names.indexOf('thunder') >= 0 && sfxInfo.names.indexOf('bow') >= 0 && sfxInfo.names.indexOf('gun') >= 0 && sfxInfo.note === 'function' && sfxInfo.mute === 'function', sfxInfo);
    const audio = await evalJS('Promise.all(["whoosh","thud","shatter","spell","thunder","bow","arrow","gun"].map(function(n){return PKFX.sfxRender(n);})).then(function(a){return a.map(function(x){return {name:x.name,peak:x.peak,dur:x.dur};});})');
    const quiet = audio.filter(function (a) { return !(a.peak > 0.03 && a.dur > 0.08); });
    check('八种动作音效都能离线渲染出非静音波形（挥砍/命中/碎裂/聚能/雷击/拉弓/箭/枪）', quiet.length === 0, audio);

    /* ---------- 4. 同题抢答：AI 答错不提前结束 → 学生出招（特效+音效）→ AI 出招 → 连打淘汰出评级 ---------- */
    await evalJS('document.getElementById("aiPkStart").click()'); await sleep(350);
    const b0 = await evalJS('(function(){var s=ywPk.getState(),box=document.getElementById("pkBox");return {cls:box.className,title:document.querySelector("#pkBox .pkb-title").textContent,hud:[...box.querySelectorAll(".pkb-hpc")].map(function(h){return h.innerText.replace(/\\s+/g," ");}),bars:box.querySelectorAll(".pkb-hpbar.pkfx-bar").length,timer:document.getElementById("pkTimer").classList.contains("run"),timerDur:document.getElementById("pkTimerFill").style.animationDuration,opts:box.querySelectorAll("[data-pkopt]").length,names:s?{me:s.players[0].name,ai:s.players[1].name}:null,q:s&&s.q?s.q.ans:"",qtext:s&&s.q?s.q.q:"",mode:s?s.mode:"",dis:box.querySelectorAll("[data-pkopt]:not([disabled])").length};})()');
    check('开始 PK：进入竞技场，标题第 1 / 10 题、倒计时 22 秒、4 个选项可点', /pkb-arena/.test(b0.cls) && /第 1 \/ 10 题/.test(b0.title) && b0.opts === 4 && b0.dis === 4 && b0.timer === true && b0.timerDur === '22000ms', b0);
    check('血条卡只显示「我」「学号 2 · 分身」与血量，不显示学生姓名；开局血条为 PKFX 可受击条', b0.hud.length === 2 && /^🙋 我 本人上场 100/.test(b0.hud[0]) && /100 \/ 100 血/.test(b0.hud[0]) && /学号 2 · 分身/.test(b0.hud[1]) && /100 \/ 100 血/.test(b0.hud[1]) && b0.bars === 2 && b0.names.me === '我' && b0.names.ai === '学号 2 · 分身', b0);
    await shot('pk_new_02_race_start');

    // 4a. 让 AI 答错（随机值 0.6 > 实际答对率 0.555）：不应提前结束这一题
    await evalJS('window.__origMR=Math.random;Math.random=function(){return 0.6;};');
    await sleep(4300);
    const aiWrong = await evalJS('(function(){var s=ywPk.getState();var box=document.getElementById("pkBox");return {title:document.querySelector("#pkBox .pkb-title").textContent,meHp:s.players[0].hp,aiHp:s.players[1].hp,aiRight:s.players[1].right,aiWrong:s.players[1].wrong,answeredMe:s.answers.me===undefined,optsEnabled:box.querySelectorAll("[data-pkopt]:not([disabled])").length,aiHud:box.querySelectorAll(".pkb-hpc")[1].innerText.replace(/\\s+/g," ")};})()');
    check('分身答错不提前结束：仍是第 1 题、学生还能作答，双方血量不变；AI 数据栏记录答错', /第 1 \/ 10 题/.test(aiWrong.title) && aiWrong.answeredMe === true && aiWrong.optsEnabled === 4 && aiWrong.meHp === 100 && aiWrong.aiHp === 100 && aiWrong.aiWrong >= 1 && aiWrong.aiRight === 0 && /答对 0/.test(aiWrong.aiHud), aiWrong);

    // 4b. 学生点正确答案：出招攻击 AI −20，PKFX 武器特效、伤害数字、血条受击、音效全部触发
    const ans1 = await evalJS('ywPk.getState().q.ans');
    const clickOpt = async function (ans) { await evalJS('(function(){var a=' + JSON.stringify(ans) + ';var b=[].slice.call(document.querySelectorAll("#pkBox [data-pkopt]")).filter(function(x){return x.dataset.pkopt===a;})[0];if(b)b.click();})()'); };
    await clickOpt(ans1);
    await sleep(120);
    const hitEarly = await evalJS('(function(){var s=ywPk.getState();var box=document.getElementById("pkBox");var ai=document.getElementById("pkHud-ai0");return {meRight:s.players[0].right,aiHp:s.players[1].hp,aiHud:ai.innerText.replace(/\\s+/g," "),barHit:!!ai.querySelector(".pkb-hpbar.pkfx-hit"),msg:box.querySelector(".pkb-msg.ok")?box.querySelector(".pkb-msg.ok").innerText.replace(/\\s+/g," "):"",optsDisabled:box.querySelectorAll("[data-pkopt][disabled]").length,log:document.getElementById("pkbLog").textContent,timerRun:document.getElementById("pkTimer").classList.contains("run")};})()');
    check('学生答对：AI 从 100 掉到 80 血，选项锁定并公布正确答案，血条挂上 PKFX 受击动画', hitEarly.meRight === 1 && hitEarly.aiHp === 80 && /80 \/ 100 血/.test(hitEarly.aiHud) && hitEarly.barHit === true && /抢先答对/.test(hitEarly.msg) && /正确答案/.test(hitEarly.msg) && hitEarly.optsDisabled === 4 && /我 答对，出招攻击 学号 2 · 分身 −20/.test(hitEarly.log) && hitEarly.timerRun === false, hitEarly);
    await sleep(260);
    const fx1 = await evalJS('(function(){var l=document.getElementById("pkfxFx");var w=PKFX.__lastWeapon;var lp=PKFX.lastPlayed();return {layer:!!l,items:l?l.children.length:0,weapon:w||"",last:lp?lp.name:"",dmg:l?l.querySelectorAll(".pkfx-dmg").length:0,cracks:l?l.querySelectorAll(".pkfx-crack").length:0,vig:document.querySelectorAll(".pkfx-vignette").length};})()');
    check('PKFX 出招：随机到剑/刀/斧/戟/锤/法杖/弓/枪之一，特效层出现武器动画，出招/命中音效已播放', fx1.layer && fx1.items > 0 && /^(sword|cleaver|axe|halberd|hammer|staff|bow|gun)$/.test(fx1.weapon) && /^(whoosh|spell|bow|arrow|gun|ak|thud|chop|shatter)$/.test(fx1.last), fx1);
    await shot('pk_new_03_race_hit');
    await sleep(650);
    const fx2 = await evalJS('(function(){var l=document.getElementById("pkfxFx");var lp=PKFX.lastPlayed();return {last:lp?lp.name:"",cracks:l?l.querySelectorAll(".pkfx-crack").length:0,dmg:l?l.querySelectorAll(".pkfx-dmg").length:0,vig:document.querySelectorAll(".pkfx-vignette").length,allText:l?l.innerText.replace(/\\s+/g," "):""};})()');
    check('命中瞬间：额外播放命中/碎裂音效，目标面板碎裂并飘出掉血数字 −20', /^(thud|chop|shatter)$/.test(fx2.last) || (fx2.cracks >= 1 && fx2.dmg >= 1), fx2);

    // 4c. 等下一题（第 2 题）后，强制 AI 答对：只扣学生 10 血
    await sleep(900);
    const q2 = await evalJS('(function(){return {title:document.querySelector("#pkBox .pkb-title").textContent,aiHp:ywPk.getState().players[1].hp,meHp:ywPk.getState().players[0].hp};})()');
    check('答对后约 1.3 秒自动进入第 2 题', /第 2 \/ 10 题/.test(q2.title) && q2.aiHp === 80 && q2.meHp === 100, q2);
    await evalJS('Math.random=function(){return 0;};');
    await sleep(3450);
    const aiHit = await evalJS('(function(){var s=ywPk.getState();var me=document.getElementById("pkHud-me");var ai=document.getElementById("pkHud-ai0");var lp=PKFX.lastPlayed();return {meHp:s.players[0].hp,aiHp:s.players[1].hp,meHud:me.innerText.replace(/\\s+/g," "),aiHud:ai.innerText.replace(/\\s+/g," "),msg:document.querySelector("#pkBox .pkb-msg")?document.querySelector("#pkBox .pkb-msg").innerText.replace(/\\s+/g," "):"",log:document.getElementById("pkbLog").textContent,last:lp?lp.name:"",weapon:PKFX.__lastWeapon||""};})()');
    check('分身抢先答对：只扣学生 10 血（90/100），分身保持 80/100，并向我方出招（特效+音效）', aiHit.meHp === 90 && aiHit.aiHp === 80 && /90 \/ 100 血/.test(aiHit.meHud) && /80 \/ 100 血/.test(aiHit.aiHud) && /学号 2 · 分身 抢先答对/.test(aiHit.msg) && /学号 2 · 分身 答对，出招攻击 我 −10/.test(aiHit.log) && /^(sword|cleaver|axe|halberd|hammer|staff|bow|gun)$/.test(aiHit.weapon) && /^(whoosh|spell|bow|arrow|gun|ak|thud|chop|shatter)$/.test(aiHit.last), aiHit);
    await shot('pk_new_04_race_ai_hit');

    // 4d. 继续答对 4 题把分身打到 0 血（80→60→40→20→0），触发战后评级
    await evalJS('Math.random=function(){return 0.6;};');
    await sleep(1700); // 进入第 3 题
    for (let k = 0; k < 4; k++) {
      const qq = await evalJS('(function(){var s=ywPk.getState();return {title:document.querySelector("#pkBox .pkb-title").textContent,q:s.q?s.q.ans:"",aiHp:s.players[1].hp,over:s.over};})()');
      if (qq.over) break;
      await clickOpt(qq.q);
      await sleep(1450);
    }
    await sleep(2400);
    const res = await evalJS('(function(){var rl=document.getElementById("aiPkResultLayer");var db=JSON.parse(localStorage.getItem("aiPkLocalYwV1")||"{}");var rec=db.students?db.students["四班|1"]:null;var t=rl.innerText.replace(/\\s+/g," ");return {on:rl.classList.contains("on"),txt:t,hasGrade:t.indexOf("战后评级")>=0&&t.indexOf("本场")>=0&&t.indexOf("分")>=0,hasOpp:t.indexOf("🤖 学号 2 · 分身")>=0,hasRating:t.indexOf("我的匹配等级")>=0&&t.indexOf("积分 ")>=0,hasStats:t.indexOf("本场战况")>=0&&t.indexOf("我：HP 90 / 100 · 答对 5 题 · 答错 0 题")>=0&&t.indexOf("学号 2 · 分身：HP 0 / 100 · 答对 1 题")>=0,hasWrong:t.indexOf("本场错题解析")>=0&&t.indexOf("本场没有答错的题")>=0,btns:["aiPkResClose","aiPkBackSel","aiPkAgain"].map(function(i){return !!document.getElementById(i);}),rec:rec?{rating:rec.rating,level:rec.level,played:rec.played,wins:rec.wins,losses:rec.losses,last:rec.history&&rec.history.length?rec.history[rec.history.length-1]:null}:null,namesInResult:["黄小萱","黄小鹏"].filter(function(n){return t.indexOf(n)>=0;})};})()');
    check('把分身打到 0 血：弹出战后评级卡（S/A/B/C/D、本场得分、我的匹配等级升降、本场战况与错题解析）', res.on && res.hasGrade && res.hasOpp && res.hasRating && res.hasStats && res.hasWrong && res.btns.join() === 'true,true,true', res);
    check('本地战绩独立保存：只记学号不记姓名，四班学号 1 记 1 战 1 胜、对手学号 2、积分上升', res.rec && res.rec.played === 1 && res.rec.wins === 1 && res.rec.losses === 0 && res.rec.rating > 86.6 && res.rec.last && res.rec.last.oppNo === '2' && res.rec.last.meNo === '1' && res.rec.last.win === true && res.rec.last.tool === 'yw' && !('meName' in res.rec.last) && !('oppName' in res.rec.last) && res.namesInResult.length === 0, res.rec);
    await shot('pk_new_05_result');

    // 再打一局 / 换对手回选人
    await evalJS('document.getElementById("aiPkAgain").click()'); await sleep(400);
    const again = await evalJS('(function(){return {resOn:document.getElementById("aiPkResultLayer").classList.contains("on"),title:document.querySelector("#pkBox .pkb-title")?document.querySelector("#pkBox .pkb-title").textContent:"",hud:document.querySelectorAll("#pkBox .pkb-hpc").length,hp:ywPk.getState().players.map(function(p){return p.hp;})};})()');
    check('点「再打一局」：收起评级卡，直接用同样设置重开一场满血对战', again.resOn === false && /第 1 \/ 10 题/.test(again.title) && again.hud === 2 && again.hp.join() === '100,100', again);

    // 音效开关：静音写入本地，图标变 🔇；再点恢复
    await evalJS('document.getElementById("pkbSndBtn").click()'); await sleep(120);
    let snd = await evalJS('(function(){var b=document.getElementById("pkbSndBtn");return {txt:b.textContent,press:b.getAttribute("aria-pressed"),saved:localStorage.getItem("ywPkSound.v1")};})()');
    check('点 🔊 可把 PK 音效静音：图标变 🔇、记忆到本地', snd.txt === '🔇' && snd.press === 'false' && snd.saved === '0', snd);
    await evalJS('document.getElementById("pkbSndBtn").click()'); await sleep(120);
    snd = await evalJS('(function(){var b=document.getElementById("pkbSndBtn");return {txt:b.textContent,press:b.getAttribute("aria-pressed"),saved:localStorage.getItem("ywPkSound.v1")};})()');
    check('再点一次恢复音效并记住', snd.txt === '🔊' && snd.press === 'true' && snd.saved === '1', snd);
    await evalJS('document.getElementById("pkQuit").click()'); await sleep(300);
    const quit = await evalJS('({layerOn:document.getElementById("pkLayer").classList.contains("on"),st:ywPk.getState(),resOn:document.getElementById("aiPkResultLayer").classList.contains("on")})');
    check('点「退出 PK」关闭弹层并清空对局', quit.layerOn === false && quit.st === null && quit.resOn === false, quit);

    /* ---------- 5. 个人题卡：米字格 + 分身大幅减速 + 音效开关 ---------- */
    await evalJS('ywPk.open()'); await sleep(300);
    await typeNo('aiPkMeNo', '1'); await typeNo('aiPkRivalNo', '2'); await sleep(150);
    await evalJS('document.querySelector("#pkMode [data-v=\\"card\\"]").click()'); await sleep(100);
    // 记录大延迟定时器
    await evalJS('(function(){window.__origST=window.setTimeout;window.__delays=[];window.setTimeout=function(fn,ms){if(ms>=3000)window.__delays.push(ms);return window.__origST.apply(window,arguments);};})()');
    await evalJS('document.getElementById("aiPkStart").click()'); await sleep(450);
    const card1 = await evalJS('(function(){var s=ywPk.getState(),box=document.getElementById("pkBox");return {title:document.querySelector("#pkBox .pkb-title").textContent,grid:!!document.querySelector("#pkGrid .gw-c"),tip:document.querySelector("#pkGrid .gw-tip")?document.querySelector("#pkGrid .gw-tip").textContent:"",hint:box.querySelector(".pkb-writehint")?box.querySelector(".pkb-writehint").textContent:"",hud:[...box.querySelectorAll(".pkb-hpc")].map(function(h){return h.innerText.replace(/\\s+/g," ");}),delays:window.__delays.slice(),mode:s.mode,qtype:s.q.type};})()');
    check('个人题卡：第 1 / 8 题，米字格渲染；连错满 5 次才出示答案、要完整描 2 遍、看答案完成攻击削弱', /第 1 \/ 8 题/.test(card1.title) && card1.grid && /写错满 5 次会出示答案/.test(card1.tip) && /要完整描 2 遍/.test(card1.tip) && /米字格/.test(card1.hint) && /连错满 5 次会出示正确笔顺/.test(card1.hint) && /完整描 2 遍/.test(card1.hint) && /攻击力会削弱到 0\.5～0\.9 倍/.test(card1.hint) && card1.mode === 'card' && card1.qtype === 'write', card1);
    check('个人题卡分身大幅减速：首张等待在 6～23 秒之间（按字数放慢约三成）', card1.delays.some(function (d) { return d >= 6000 && d <= 23000; }) && !card1.delays.some(function (d) { return d < 6000; }), card1.delays);
    check('题卡 HUD 只显示我 / 学号 2 · 分身，并显示实战答对率与已放慢', /学号 2 · 分身/.test(card1.hud[1]) && /实战 55%/.test(card1.hud[1]) && /已放慢/.test(card1.hud[1]) && /^🙋 我/.test(card1.hud[0]), card1.hud);
    await shot('pk_new_06_card');
    await evalJS('(function(){window.setTimeout=window.__origST;Math.random=window.__origMR;var b=document.getElementById("pkQuit");if(b)b.click();})()'); await sleep(300);

    /* ---------- 6. 多人个人赛：我 + 2 位分身、分身各 60 血 ---------- */
    await evalJS('ywPk.open()'); await sleep(250);
    await typeNo('aiPkMeNo', '1'); await typeNo('aiPkRivalNo', '2'); await sleep(120);
    await evalJS('document.querySelector("#pkMode [data-v=\\"race\\"]").click()'); await evalJS('document.querySelector("#pkScale [data-v=\\"multi\\"]").click()'); await sleep(120);
    await evalJS('document.getElementById("aiPkStart").click()'); await sleep(420);
    const multi = await evalJS('(function(){var s=ywPk.getState(),box=document.getElementById("pkBox");return {title:document.querySelector("#pkBox .pkb-title").textContent,n:s.players.length,names:s.players.map(function(p){return p.name;}),hp:s.players.map(function(p){return p.hp+"/"+p.maxHp;}),hud:[...box.querySelectorAll(".pkb-hpc")].map(function(h){return h.innerText.replace(/\\s+/g," ");}),alive:s.players.filter(function(p){return p.alive;}).length};})()');
    check('多人个人赛：3 张血条卡（我 100 血 + 两位不同学号分身各 60 血），只显示学号不显示姓名', multi.n === 3 && multi.title.indexOf('/ 10 题') >= 0 && multi.names[0] === '我' && /^学号 2 · 分身$/.test(multi.names[1]) && /^学号 \d+ · 分身$/.test(multi.names[2]) && multi.names[2] !== multi.names[1] && multi.hp.join() === '100/100,60/60,60/60' && multi.hud.length === 3 && /60 \/ 60 血/.test(multi.hud[1]) && /60 \/ 60 血/.test(multi.hud[2]) && multi.alive === 3, multi);
    await shot('pk_new_07_multi');

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'PK REDESIGN ALL PASS');
  process.exit(fails ? 1 : 0);
})();
