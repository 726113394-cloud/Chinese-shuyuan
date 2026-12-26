/* 🤖 PK 个人题卡防捷径 + 分身攻击/小幅加强 验收（无头 Edge + CDP，真实指针事件）
   覆盖：①PK 书写连错 4 次仍不出答案，第 5 次才出示正确笔顺并从第 1 笔重新描；
        ②答案出示后必须完整描 2 遍：第 1 遍描完不能确认，第 2 遍描完才能确认；
        ③看答案描完可出招但攻击削弱：两遍都一次到位 ×0.9（−18 血），描偏 1 次 ×0.8（−16 血），描偏 4 次到下限 ×0.5（−10 血）；
        ④普通模式（非 PK）仍是连错 3 次、描一遍；
        ⑤分身答对后一定攻击学生（多人赛不再误打另一个分身），并检查略加强后的数值。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9960 + Math.floor(Math.random() * 25), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_pk_rules_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_pkrules_cdp_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    let list = null; for (let i = 0; i < 80 && !list; i++) { await sleep(200); try { list = await getJSON('/json/list'); } catch (e) {} }
    if (!list || !list.length) throw new Error('连不上 Edge 调试端口');
    const page = list.find(t => t.type === 'page') || list[0]; const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0; const pending = new Map(); const errors = [];
    ws.addEventListener('message', ev => { const msg = JSON.parse(ev.data); if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result); } else if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text); } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') { errors.push('console.error: ' + msg.params.args.map(a => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ')); } });
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const send = (method, params) => new Promise((res, rej) => { const my = ++id; pending.set(my, { res, rej }); ws.send(JSON.stringify({ id: my, method, params: params || {} })); });
    const evalJS = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expr.slice(0, 200)); return r.result.value; };
    const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.data, 'base64')); };
    const waitFor = async (expr, tries, gap) => { for (let i = 0; i < (tries || 100); i++) { await sleep(gap || 100); if (await evalJS(expr).catch(() => false)) return true; } return false; };
    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: 'file:///' + FILE.replace(/\\/g, '/') });
    await waitFor('document.readyState === "complete" && typeof ywPk === "object" && typeof ywGuide !== "undefined" && typeof HANZI === "object"', 200, 80);
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()');
    await sleep(900);

    /* 工具：读 PK 卡面、派发真实指针笔迹、写错一笔 / 按中线描一遍 */
    await evalJS('(function(){' +
      'window.__pkrFire=function(root,pts){var el=document.querySelector(root+" .gw-c");if(!el)return false;var r=el.getBoundingClientRect();function ev(type,p){el.dispatchEvent(new PointerEvent(type,{clientX:r.left+p[0]*r.width,clientY:r.top+p[1]*r.height,pointerId:11,pointerType:"touch",isPrimary:true,bubbles:true,cancelable:true,buttons:type==="pointerup"?0:1}));}ev("pointerdown",pts[0]);for(var i=1;i<pts.length;i++)ev("pointermove",pts[i]);ev("pointerup",pts[pts.length-1]);return true;};' +
      'window.__pkrWrong=function(root){return __pkrFire(root,[[0.88,0.88],[0.64,0.88],[0.40,0.88],[0.15,0.88]]);};' +
      'window.__pkrData=function(ch){return (typeof HANZI!=="undefined"&&HANZI[ch])||(window.__HANZI4A&&window.__HANZI4A[ch])||(window.__HANZIJY&&window.__HANZIJY[ch])||null;};' +
      'window.__pkrTrace=function(root,ch){var d=__pkrData(ch);if(!d)return {err:"no data"};var n=0;for(var si=0;si<d.m.length;si++){var pts=d.m[si].map(function(q){return [q[0]/1024,(900-q[1])/1024];});__pkrFire(root,pts);n++;}return {strokes:n};};' +
      'window.__pkrState=function(){var box=document.getElementById("pkBox"),g=document.getElementById("pkGrid");var pick=function(sel){var e=g?g.querySelector(sel):null;return e?e.textContent:"";};var gh=g?g.querySelector(".gw-ghost"):null;var ok=document.getElementById("gwOk");var s=ywPk.getState();return {msg:pick(".gw-msg"),err:pick(".gw-err"),tip:pick(".gw-tip"),ghost:gh?gh.textContent:"",okDisabled:ok?ok.disabled:null,check:!!document.getElementById("gwCheck"),fb:document.querySelector("#pkCardFb .pkb-msg")?document.getElementById("pkCardFb").textContent:"",cs:document.getElementById("pkGrid .gw-c")?document.getElementById("pkGrid .gw-c").toDataURL().length:0,hp:s.players.map(function(p){return p.hp;}),right:s.players.map(function(p){return p.right;}),helped:s.players[0].helped||0,log:s.log.slice(-3),qNo:s.qNo};};' +
      '})()');
    const typeNo = async (id, val) => { await evalJS('(function(){var i=document.getElementById(' + JSON.stringify(id) + ');i.value=' + JSON.stringify(val) + ';i.dispatchEvent(new Event("input",{bubbles:true}));})()'); };

    const cards = await evalJS('ywPk.getCards()');
    const idx = cards.findIndex(function (c) { return c.cat === '写字·看拼音写汉字' && c.ans === '丈'; });
    const len = cards.length;
    const startCard = async () => {
      await evalJS('(function(){ if(!window.__origMR) window.__origMR=Math.random; Math.random=function(){return ' + ((idx + 0.5) / len) + ';}; })()');
      await evalJS('ywPk.open()'); await sleep(280);
      await typeNo('aiPkMeNo', '1'); await typeNo('aiPkRivalNo', '2'); await sleep(160);
      await evalJS('document.querySelector("#pkMode [data-v=\\"card\\"]").click()'); await sleep(120);
      await evalJS('document.getElementById("aiPkStart").click()'); await sleep(520);
      /* 冻结分身计时器，单独观察学生书写这一侧；分身攻击在最后一段单独测 */
      return await evalJS('(function(){var s=ywPk.getState();(s.aiTimers||[]).forEach(clearTimeout);s.aiTimers=[];return {ans:s.q? s.q.ans:"",cat:s.q?s.q.cat:"",hp:s.players.map(function(p){return p.hp;})};})()');
    };
    const read = async () => evalJS('__pkrState()');

    /* ========== 场景 A：两遍都一次到位 → 攻击 ×0.9（−18 血） ========== */
    let st0 = await startCard();
    check('PK 题卡选中单字手写题「丈（zhàng）」：分身计时器已冻结，初始双方 100 血', st0.ans === '丈' && /写字/.test(st0.cat) && st0.hp.join() === '100,100', st0);
    /* 先写错 4 次：仍不出答案 */
    let r4 = null;
    for (let i = 1; i <= 4; i++) { await evalJS('__pkrWrong("#pkGrid")'); await sleep(110); r4 = await read(); if (i === 1) check('第 1 次写错：不出答案，提示还可以试 4 次', !r4.ghost && /已经错了 1 次/.test(r4.tip) && /还可以试 4 次/.test(r4.err) && r4.okDisabled === true, r4); if (i === 3) check('连错 3 次仍不出答案（旧版此时已直接给答案，现在门槛提高到 5 次）', !r4.ghost && /已经错了 3 次/.test(r4.tip) && /还可以试 2 次/.test(r4.err) && r4.okDisabled === true, r4); }
    check('连错 4 次仍不出答案，提示还可以试 1 次', !r4.ghost && /已经错了 4 次/.test(r4.tip) && /还可以试 1 次/.test(r4.err) && r4.okDisabled === true && r4.msg.indexOf('已写 0 / 3 笔') >= 0, r4);
    /* 第 5 次写错 → 出示答案与笔顺，要求从第 1 笔完整描 2 遍 */
    await evalJS('__pkrWrong("#pkGrid")'); await sleep(150);
    const h5 = await read();
    check('第 5 次写错才出示答案与正确笔顺，并从第 1 笔重新开始，要求完整描 2 遍', h5.ghost === '丈' && /答案已出示：照着橙色笔顺描/.test(h5.msg) && /第 1 \/ 2 遍 · 第 1 \/ 3 笔/.test(h5.msg) && /完整描 2 遍才算过/.test(h5.err) && h5.okDisabled === true, h5);
    await shot('pkrules_01_help_passes');
    /* 第 1 遍 */
    const t1 = await evalJS('__pkrTrace("#pkGrid","丈")'); await sleep(120);
    const afterPass1 = await read();
    check('照着笔顺描完第 1 遍：还不能确认，自动回到第 1 笔开始第 2 遍，并提示「第 1 遍描完啦」', t1.strokes === 3 && afterPass1.msg.indexOf('第 2 / 2 遍 · 第 1 / 3 笔') >= 0 && /第 1 遍描完啦/.test(afterPass1.err) && /再描第 2 遍/.test(afterPass1.err) && afterPass1.okDisabled === true && afterPass1.ghost === '丈' && afterPass1.hp.join() === '100,100', afterPass1);
    await shot('pkrules_02_first_pass_done');
    /* 第 2 遍 */
    const t2 = await evalJS('__pkrTrace("#pkGrid","丈")'); await sleep(120);
    const afterPass2 = await read();
    check('描完第 2 遍：提示已描完 2 遍，「确认这个字」才可点，此时尚未结算、对手血量未变', t2.strokes === 3 && /已经照着笔顺描完 2 遍了/.test(afterPass2.msg) && afterPass2.okDisabled === false && afterPass2.ghost === '丈' && afterPass2.fb === '' && afterPass2.hp.join() === '100,100' && afterPass2.right.join() === '0,0', afterPass2);
    await shot('pkrules_03_two_passes_done');
    await evalJS('document.getElementById("gwOk").click()'); await sleep(160);
    const conf = await read();
    check('确认「丈」后出现「检验」按钮（全部字已确认）', conf.check === true && /全部写完了，点「检验」对答案/.test(conf.msg) && conf.hp.join() === '100,100', conf);
    await evalJS('document.getElementById("gwCheck").click()'); await sleep(120);
    const fbClean = await read();
    check('看答案描两遍后点检验：允许出招但攻击削弱为 ×0.9 → 对手 100→82（−18 血）；提示写明削弱与「两遍都一次到位」', fbClean.hp.join() === '100,82' && fbClean.right.join() === '1,0' && fbClean.helped === 1 && /出招攻击.*−18 血/.test(fbClean.fb) && /攻击削弱为 ×0\.9（90%）/.test(fbClean.fb) && /两遍都一次到位/.test(fbClean.fb) && fbClean.log.some(function (l) { return /看了答案后完整描了 2 遍（两遍都一次到位），攻击力 ×0\.9/.test(l); }) && fbClean.log.some(function (l) { return /我 答对，出招攻击 .* −18/.test(l); }), fbClean);
    await shot('pkrules_04_weakened_hit');
    await evalJS('document.getElementById("pkQuit").click()'); await sleep(220);

    /* ========== 场景 B：描红时描偏 1 次 → 攻击 ×0.8（−16 血） ========== */
    st0 = await startCard();
    for (let i = 0; i < 5; i++) { await evalJS('__pkrWrong("#pkGrid")'); await sleep(70); }
    await evalJS('__pkrWrong("#pkGrid")'); await sleep(100); // 描红里乱描一笔 → traceMisses=1
    const miss1 = await read();
    check('描红时乱描一笔会被拒并计入描偏次数：仍停在第 1 / 2 遍第 1 笔', /还没描对/.test(miss1.err) && /当前第 1 \/ 2 遍/.test(miss1.err) && /第 1 \/ 2 遍 · 第 1 \/ 3 笔/.test(miss1.msg) && miss1.okDisabled === true, miss1);
    await evalJS('__pkrTrace("#pkGrid","丈")'); await sleep(80); await evalJS('__pkrTrace("#pkGrid","丈")'); await sleep(100);
    await evalJS('document.getElementById("gwOk").click()'); await sleep(100); await evalJS('document.getElementById("gwCheck").click()'); await sleep(120);
    const fbMiss1 = await read();
    check('描偏 1 次后两遍描完：攻击削弱为 ×0.8 → 对手 100→84（−16 血），提示写明描偏 1 次', fbMiss1.hp.join() === '100,84' && /出招攻击.*−16 血/.test(fbMiss1.fb) && /攻击削弱为 ×0\.8（80%）/.test(fbMiss1.fb) && /描偏了 1 次/.test(fbMiss1.fb) && fbMiss1.log.some(function (l) { return /描了 2 遍（描偏 1 次），攻击力 ×0\.8/.test(l); }), fbMiss1);
    await evalJS('document.getElementById("pkQuit").click()'); await sleep(220);

    /* ========== 场景 C：描红时描偏 4 次 → 到下限 ×0.5（−10 血） ========== */
    st0 = await startCard();
    for (let i = 0; i < 5; i++) { await evalJS('__pkrWrong("#pkGrid")'); await sleep(60); }
    for (let i = 0; i < 4; i++) { await evalJS('__pkrWrong("#pkGrid")'); await sleep(60); }
    await evalJS('__pkrTrace("#pkGrid","丈")'); await sleep(80); await evalJS('__pkrTrace("#pkGrid","丈")'); await sleep(100);
    await evalJS('document.getElementById("gwOk").click()'); await sleep(100); await evalJS('document.getElementById("gwCheck").click()'); await sleep(120);
    const fbMiss4 = await read();
    check('描偏 4 次后：攻击封底为 ×0.5 → 对手 100→90（−10 血，不低于 0.5 倍），提示写明描偏 4 次', fbMiss4.hp.join() === '100,90' && /出招攻击.*−10 血/.test(fbMiss4.fb) && /攻击削弱为 ×0\.5（50%）/.test(fbMiss4.fb) && /描偏了 4 次/.test(fbMiss4.fb) && fbMiss4.log.some(function (l) { return /描了 2 遍（描偏 4 次），攻击力 ×0\.5/.test(l); }), fbMiss4);
    await shot('pkrules_05_floor_hit');
    await evalJS('document.getElementById("pkQuit").click()'); await sleep(250);

    /* ========== 场景 D：普通模式（非 PK）保持原样：连错 3 次出答案、描一遍即可 ========== */
    await evalJS('(function(){var old=Math.random; Math.random=function(){return 0;}; window.__tmpOld=old;})()');
    const plain = await evalJS('(function(){var h=document.createElement("div");h.id="pkrPlain";h.style.cssText="position:fixed;left:4px;top:4px;width:380px;z-index:99999;background:#fffdf7;padding:4px";document.body.appendChild(h);window.__pkrPlainDone=null;GridWrite.mount(h,"丈",{onDone:function(ok,text,info){window.__pkrPlainDone={ok:ok,txt:text,info:info};}});for(var i=0;i<3;i++){__pkrWrong("#pkrPlain");}return {ghost:!!h.querySelector(".gw-ghost"),msg:h.querySelector(".gw-msg").textContent,tip:h.querySelector(".gw-tip")?h.querySelector(".gw-tip").textContent:""};})()');
    check('普通米字格（写字/默写/积累与运用等）不受 PK 新规影响：仍是连错 3 次就出答案（描一遍即可）', plain.ghost && /答案已出示：照着橙色笔顺描/.test(plain.msg) && /第 1 \/ 3 笔/.test(plain.msg) && plain.msg.indexOf('遍') < 0, plain);
    await evalJS('(function(){__pkrTrace("#pkrPlain","丈");var h=document.getElementById("pkrPlain");var okB=h.querySelector("#gwOk");var st={okDisabled:okB.disabled,msg:h.querySelector(".gw-msg").textContent};okB.click();var ck=h.querySelector("#gwCheck");if(ck)ck.click();window.__pkrPlainSt=st;h.remove();Math.random=window.__tmpOld;})()');
    const plainSt = await evalJS('({st:window.__pkrPlainSt,done:window.__pkrPlainDone})');
    check('普通米字格描一遍就能确认并通过，info.helped=true（默认行为不变）', plainSt.st.okDisabled === false && /这一字的笔顺全对/.test(plainSt.st.msg) && plainSt.done && plainSt.done.ok === true && plainSt.done.info && plainSt.done.info.helped === true, plainSt);

    /* ========== 场景 E：分身答对一定攻击学生 + 多人赛不再误打另一个分身 ========== */
    const pace = await evalJS('ywPk.pace()');
    check('分身略加强参数：准确率系数 0.74、范围 28%~68%；抢答 3.0 秒系数 / 题卡 5100+字数×2550；PK 题卡规则 连错 5 次·描 2 遍·攻击 0.9 起每错 −0.1 最低 0.5', pace.accFactor === 0.74 && pace.accMin === 0.28 && pace.accMax === 0.68 && pace.raceFactor === 3.0 && pace.cardBase === 5100 && pace.cardPerChar === 2550 && pace.cardHelpAfter === 5 && pace.cardTracePasses === 2 && pace.helpedBaseMult === 0.9 && pace.helpedMinMult === 0.5 && pace.helpedMissStep === 0.1, pace);
    /* 缩短分身长等待，强制随机=0（分身必答对），开一场多人个人题卡赛（我 100 血 + 两个分身各 60 血） */
    await evalJS('(function(){ if(!window.__origST) window.__origST=window.setTimeout; window.setTimeout=function(fn,ms){return window.__origST(fn, ms>=3000?170:ms);}; if(!window.__origMR) window.__origMR=Math.random; Math.random=function(){return 0;}; })()');
    await evalJS('ywPk.open()'); await sleep(300);
    await typeNo('aiPkMeNo', '1'); await typeNo('aiPkRivalNo', '2'); await sleep(160);
    await evalJS('document.querySelector("#pkMode [data-v=\\"card\\"]").click()'); await evalJS('document.querySelector("#pkScale [data-v=\\"multi\\"]").click()'); await sleep(120);
    await evalJS('document.getElementById("aiPkStart").click()');
    await sleep(350);
    const mid = await evalJS('(function(){var s=ywPk.getState();return s?{hp:s.players.map(function(p){return p.hp;}),right:s.players.map(function(p){return p.right;}),log:s.log.slice(),over:s.over}:null;})()');
    await sleep(1500);
    const fin = await evalJS('(function(){var s=ywPk.getState();return s?{hp:s.players.map(function(p){return p.hp;}),alive:s.players.map(function(p){return p.alive;}),right:s.players.map(function(p){return p.right;}),log:s.log.slice(),over:s.over,resOn:document.getElementById("aiPkResultLayer").classList.contains("on")}:null;})()');
    const aiAtkLogs = (fin ? fin.log : []).filter(function (l) { return /答对，出招攻击/.test(l) && !/^我 答对/.test(l); });
    check('多人个人题卡赛：分身答对后全部实际出手打学生（日志每一条都是「分身 答对，出招攻击 我 −10」，没有分身互打），学生血量真实下降', mid && mid.right[1] > 0 && mid.right[2] > 0 && mid.hp[0] < 100 && aiAtkLogs.length > 0 && aiAtkLogs.every(function (l) { return /^学号 \d+ · 分身 答对，出招攻击 我 −10$/.test(l); }) && aiAtkLogs.length === fin.right[1] + fin.right[2] && fin.hp[1] === 60 && fin.hp[2] === 60, { mid: mid && { hp: mid.hp, right: mid.right }, fin: fin && { hp: fin.hp, right: fin.right, over: fin.over }, aiAtkLogs: aiAtkLogs.slice(-4), totalAtkLogs: aiAtkLogs.length, aiRightSum: fin ? fin.right[1] + fin.right[2] : 0 });
    check('两个分身答对次数都换成对学生的实际伤害：学生最终被击败（0 血），两个分身 60 血都未受误伤，战后评级弹出', fin && fin.over === true && fin.alive[0] === false && fin.hp.join() === '0,60,60' && fin.right[1] + fin.right[2] === aiAtkLogs.length && fin.resOn === true, fin && { hp: fin.hp, alive: fin.alive, right: fin.right, over: fin.over, resOn: fin.resOn });
    await shot('pkrules_06_multi_ai_attack');
    await evalJS('(function(){ window.setTimeout=window.__origST; Math.random=window.__origMR; var b=document.getElementById("aiPkResClose"); if(b)b.click(); })()');

    check('全程无脚本报错', errors.length === 0, errors.slice(0, 6));
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
    await sleep(900);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'PK RULES ALL PASS');
  process.exit(fails ? 1 : 0);
})();
