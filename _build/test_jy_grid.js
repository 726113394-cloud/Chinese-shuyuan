/* ✍️ 积累与运用「米字格书写」作答验收（无头 Edge + CDP，真实指针笔迹 + 真实判分）
   覆盖：作答方式切换（键盘输入 / 米字格书写）、看拼音写词语在米字格里按笔顺写对后自动记入作答并判 100 分、
        连错 3 次看示范照着写 → 计入完成但不计入答对、多空题每空一个米字格且空位同步、
        字母序号题（A/B/C）没有笔顺数据仍保留键盘输入、切回键盘后答案保留。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9860 + Math.floor(Math.random() * 40), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_jy_grid_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_jygrid_cdp_' + PORT + '_' + Date.now());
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
    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof jyApp !== "undefined" && typeof GridWrite === "object" && typeof ywGuide !== "undefined"', 200, 80);
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()');
    await sleep(900);

    /* 注入按真实指针事件描红米字格的模拟器（坐标：楷书数据 (x,y) → (x/1024,(900-y)/1024)） */
    await evalJS('(function(){' +
      'window.__jygFire=function(root,pts){function c(){return document.querySelector(root+" .gw-c");}function fire(type,p){var el=c();var r=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent(type,{clientX:r.left+p[0]*r.width,clientY:r.top+p[1]*r.height,pointerId:1,bubbles:true,cancelable:true}));}fire("pointerdown",pts[0]);for(var i=1;i<pts.length;i++)fire("pointermove",pts[i]);fire("pointerup",pts[pts.length-1]);};' +
      'window.__jygTrace=function(root,word){var chars=Array.from(word).filter(function(c){return /[\\u4e00-\\u9fff]/.test(c);});var log=[];for(var ci=0;ci<chars.length;ci++){var d=HANZI[chars[ci]];if(!d)return {err:"no hanzi data "+chars[ci]};for(var si=0;si<d.m.length;si++){window.__jygFire(root,d.m[si].map(function(p){return [p[0]/1024,(900-p[1])/1024];}));}var mount=document.querySelector(root);var okB=mount.querySelector("#gwOk");if(!okB||okB.disabled)return {err:"stroke not accepted "+chars[ci]+" at "+si,log:log};okB.click();log.push(chars[ci]);}var m2=document.querySelector(root);var ck=m2.querySelector("#gwCheck");if(!ck)return {err:"no check button",log:log};ck.click();return {ok:true,log:log};};' +
      'window.__jygWrong=function(root){window.__jygFire(root,[[0.88,0.88],[0.64,0.88],[0.40,0.88],[0.15,0.88]]);};' +
      '})()');

    const start = async (ids, mode) => { await evalJS('jyApp.startSession({mode:"practice",title:"米字格输入测试",ids:' + JSON.stringify(ids) + ',sourceKey:"gridtest",inputMode:' + JSON.stringify(mode) + '})'); await sleep(600); };

    /* ---------- 1. 初始：看拼音写词语，默认键盘输入 ---------- */
    await evalJS('jyEnter()'); await sleep(300);
    await start(['wd3-u1-01'], 'keyboard');
    const k0 = await evalJS('(function(){var q=document.getElementById("jyq-0");var mb=document.querySelector(".jy-modebar");return {view:currentView,screen:jyApp.state.screen,mode:jyApp.state.session.inputMode,py:q.querySelector(".jy-word-py").textContent,blanks:q.querySelectorAll(".jy-in").length,gridMode:!!q.querySelector(".jy-gridmode"),modebar:!!mb,btns:[].slice.call(document.querySelectorAll("[data-jymode]")).map(function(b){return b.textContent.trim();}),on:[].slice.call(document.querySelectorAll("[data-jymode].on")).map(function(b){return b.dataset.jymode;}),hint:document.querySelector(".jy-modehint").textContent,prog:document.getElementById("jyProgTxt").textContent};})()');
    check('积累与运用答题页：看拼音写词语默认键盘输入，顶部出现「作答方式」切换（键盘输入 / 米字格书写）', k0.view === 'jy' && k0.screen === 'exam' && k0.mode === 'keyboard' && k0.py === 'qí guān' && k0.blanks === 1 && !k0.gridMode && k0.modebar && k0.btns.join(',') === '⌨️ 键盘输入,✍️ 米字格书写' && k0.on.join(',') === 'keyboard' && /米字格/.test(k0.hint) && k0.prog === '已答 0 / 1 题', k0);
    await shot('jyg_01_keyboard_default');

    /* ---------- 2. 切到米字格书写：看拼音写词语变成米字格 ---------- */
    await evalJS('document.querySelector("[data-jymode=\\"grid\\"]").click()'); await sleep(550);
    const g0 = await evalJS('(function(){var q=document.getElementById("jyq-0");var cv=q.querySelector(".jy-gridpad .gw-c");return {mode:jyApp.state.session.inputMode,saved:localStorage.getItem("jyInputMode.v1"),on:[].slice.call(document.querySelectorAll("[data-jymode].on")).map(function(b){return b.dataset.jymode;}),inputs:q.querySelectorAll(".jy-in").length,gridMode:!!q.querySelector(".jy-gridmode"),pads:q.querySelectorAll(".jy-gridpad").length,tip:q.querySelector(".jy-wordq-tip")?q.querySelector(".jy-wordq-tip").textContent:"",canvas:cv?[cv.width,cv.height]:null,msg:q.querySelector(".gw-msg")?q.querySelector(".gw-msg").textContent:"",ghost:!!q.querySelector(".gw-ghost"),hint:document.querySelector(".jy-modehint").textContent};})()');
    check('点「✍️ 米字格书写」：看拼音写词语变成米字格手写区（大号拼音 + 提示 + 1 个米字格画布，无文字输入框），偏好保存为 grid', g0.mode === 'grid' && g0.saved === 'grid' && g0.on.join(',') === 'grid' && g0.inputs === 0 && g0.gridMode && g0.pads === 1 && /看拼音，在下面米字格里按笔顺写词语/.test(g0.tip) && g0.canvas && g0.canvas[0] === 720 && g0.canvas[1] === 720 && /在米字格里写第 1 \/ 2 个字（已写 0 \//.test(g0.msg) && !g0.ghost && /按笔顺手写/.test(g0.hint), g0);
    await shot('jyg_02_grid_word');

    /* ---------- 3. 按笔顺在米字格里写「奇观」→ 自动记入作答 → 交卷判 100 分 ---------- */
    const tr1 = await evalJS('window.__jygTrace("#jyQuestions [data-jygridmount]", "奇观")');
    await sleep(250);
    const done1 = await evalJS('(function(){var s=jyApp.state.session;var q=document.getElementById("jyq-0");var nt=q.querySelector(".jy-gridpad-note");return {tr:' + JSON.stringify(tr1) + ',ans:s.answers["wd3-u1-01"],help:s.help,note:nt.textContent,noteCls:nt.className,prog:document.getElementById("jyProgTxt").textContent,msg:q.querySelector(".gw-msg").textContent};})()');
    check('用真实笔迹在米字格里逐字写完「奇观」并点「检验」：自动记入答案「奇观」，提示写完了，进度变为已答 1 / 1 题', done1.tr.ok && done1.tr.log.join('') === '奇观' && done1.ans && done1.ans[0] === '奇观' && /✅ 写完了：奇观/.test(done1.note) && /ok/.test(done1.noteCls) && done1.prog === '已答 1 / 1 题' && Object.keys((done1.help && done1.help['wd3-u1-01']) || {}).length === 0, done1);
    await shot('jyg_03_grid_done');
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(500);
    const res1 = await evalJS('(function(){var box=document.querySelector(".jy-result-box");var fb=document.querySelector("#jyq-0 .jy-fb");return {score:box?box.querySelector(".jy-score").innerText:"",cls:box?box.className:"",fb:fb?fb.textContent:"",fbCls:fb?fb.className:"",qcls:document.getElementById("jyq-0").className};})()');
    check('米字格写对后交卷：自动判 100 分、反馈「全对」、本题标为正确', /^100/.test(res1.score) && !/low|mid/.test(res1.cls) && /✅ 全对/.test(res1.fb) && /show/.test(res1.fbCls) && /ok/.test(res1.fbCls) && /is-right/.test(res1.qcls), res1);

    /* ---------- 4. 连错 3 次看示范照着写：能完成但看过答案不计入答对 ---------- */
    await start(['wd3-u1-01'], 'grid');
    const mountSel = '#jyQuestions [data-jygridmount]';
    for (let i = 0; i < 3; i++) { await evalJS('window.__jygWrong(' + JSON.stringify(mountSel) + ')'); await sleep(80); }
    const helped0 = await evalJS('(function(){var q=document.getElementById("jyq-0");return {ghost:!!q.querySelector(".gw-ghost"),ghostTxt:q.querySelector(".gw-ghost")?q.querySelector(".gw-ghost").textContent:"",msg:q.querySelector(".gw-msg").textContent};})()');
    const tr2 = await evalJS('window.__jygTrace(' + JSON.stringify(mountSel) + ', "奇观")');
    await sleep(250);
    const done2 = await evalJS('(function(){var s=jyApp.state.session;var q=document.getElementById("jyq-0");var nt=q.querySelector(".jy-gridpad-note");return {tr:' + JSON.stringify(tr2) + ',ans:s.answers["wd3-u1-01"],help:s.help,note:nt.textContent,noteCls:nt.className,prog:document.getElementById("jyProgTxt").textContent};})()');
    check('同一字连错 3 次：自动出示示范字「奇」并进入照着笔顺描模式', helped0.ghost && helped0.ghostTxt === '奇' && /答案已出示：照着橙色笔顺描/.test(helped0.msg), helped0);
    check('照着示范描完「奇观」：能完成并记入作答，但标记为看过答案（提示不计入答对）', done2.tr.ok && done2.ans && done2.ans[0] === '奇观' && done2.help && done2.help['wd3-u1-01'] && done2.help['wd3-u1-01'][0] === true && /看过示范写对了：奇观/.test(done2.note) && /helped/.test(done2.noteCls) && /不计入答对/.test(done2.note) && done2.prog === '已答 1 / 1 题', done2);
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(500);
    const res2 = await evalJS('(function(){var box=document.querySelector(".jy-result-box");var fb=document.querySelector("#jyq-0 .jy-fb");return {score:box?box.querySelector(".jy-score").innerText:"",cls:box?box.className:"",fb:fb?fb.textContent:"",fbCls:fb?fb.className:"",qcls:document.getElementById("jyq-0").className};})()');
    check('看过示范照着写对后交卷：本题不计入答对（0 分），反馈说明看过示范不计入答对并给出正确答案', /^0/.test(res2.score) && /low/.test(res2.cls) && /看过示范的格子不计入答对/.test(res2.fb) && /正确答案：奇观/.test(res2.fb) && /pending/.test(res2.fbCls) && /is-helped/.test(res2.qcls), res2);

    /* ---------- 5. 多空题每空一个米字格；字母序号题保留键盘 ---------- */
    await start(['wb-1-11', 'fn26-27'], 'grid');
    const mix = await evalJS('(function(){var q0=document.getElementById("jyq-0"),q1=document.getElementById("jyq-1");return {q0pads:q0.querySelectorAll(".jy-gridpad").length,q0labels:[].slice.call(q0.querySelectorAll(".jy-gridpad-label")).map(function(e){return e.textContent.replace(/\\s+/g," ").trim();}),q0slots:[].slice.call(q0.querySelectorAll(".jy-blank-slot")).map(function(e){return e.textContent;}),q0inputs:q0.querySelectorAll(".jy-in").length,q1pads:q1.querySelectorAll(".jy-gridpad").length,q1inputs:q1.querySelectorAll(".jy-in").length,q1slots:q1.querySelectorAll(".jy-blank-slot").length,totalCanvases:document.querySelectorAll("#jyQuestions .gw-c").length};})()');
    check('多空填空题「博学之，{}，慎思之，{}，笃行之」：两空各一个米字格（第1空/第2空），句中空位显示为待写横线，不再出现文字输入框', mix.q0pads === 2 && mix.q0labels.length === 2 && /第 1 空/.test(mix.q0labels[0]) && /第 2 空/.test(mix.q0labels[1]) && mix.q0slots.length === 2 && mix.q0slots.every(x => x === '＿＿＿') && mix.q0inputs === 0, mix);
    check('字母序号填空题（答案是 A/C/B，没有汉字笔顺数据）：米字格模式下仍保留 3 个键盘输入框，不生成米字格', mix.q1pads === 0 && mix.q1inputs === 3 && mix.q1slots === 0 && mix.totalCanvases === 2, mix);
    const tr3 = await evalJS('window.__jygTrace("#jyq-0 [data-jygridmount][data-jyk=\\"0\\"]", "审问之")');
    await sleep(220);
    const slotDone = await evalJS('(function(){var s=jyApp.state.session;var q=document.getElementById("jyq-0");return {ans:s.answers["wb-1-11"],slot:q.querySelector("[data-jyblank-slot=\\"0\\"]").textContent,slotCls:q.querySelector("[data-jyblank-slot=\\"0\\"]").className,note:q.querySelector("[data-jygridnote=\\"wb-1-11-0\\"]").textContent,prog:document.getElementById("jyProgTxt").textContent};})()');
    check('多空题写完第 1 空「审问之」：句中原空位同步显示答案并变绿，第 2 空未写时整题还不算答完（已答 0 / 2）', slotDone.ans && slotDone.ans[0] === '审问之' && !slotDone.ans[1] && slotDone.slot === '审问之' && /done/.test(slotDone.slotCls) && /✅ 写完了：审问之/.test(slotDone.note) && slotDone.prog === '已答 0 / 2 题', slotDone);
    await shot('jyg_04_multi_blank');

    /* ---------- 6. 切回键盘：已有答案保留在输入框，可继续修改 ---------- */
    await start(['wd3-u1-01'], 'keyboard');
    await evalJS('(function(){var inp=document.querySelector("#jyq-0 .jy-in");inp.value="奇观";inp.dispatchEvent(new Event("input",{bubbles:true}));})()');
    await sleep(150);
    await evalJS('document.querySelector("[data-jymode=\\"grid\\"]").click()'); await sleep(350);
    const midSwap = await evalJS('(function(){var q=document.getElementById("jyq-0");return {ans:jyApp.state.session.answers["wd3-u1-01"],note:q.querySelector(".jy-gridpad-note").textContent,prog:document.getElementById("jyProgTxt").textContent,ghost:!!q.querySelector(".gw-ghost")};})()');
    await evalJS('document.querySelector("[data-jymode=\\"keyboard\\"]").click()'); await sleep(500);
    const backKb = await evalJS('(function(){var inp=document.querySelector("#jyq-0 .jy-in");return {val:inp?inp.value:"",mode:jyApp.state.session.inputMode,saved:localStorage.getItem("jyInputMode.v1"),prog:document.getElementById("jyProgTxt").textContent,grid:!!document.querySelector("#jyq-0 .jy-gridmode")};})()');
    check('键盘写一半切到米字格再切回键盘：已有答案保留、进度不变，可继续修改', midSwap.ans && midSwap.ans[0] === '奇观' && /已有作答|已作答|奇观/.test(midSwap.note) && !midSwap.ghost && midSwap.prog === '已答 1 / 1 题' && backKb.val === '奇观' && backKb.mode === 'keyboard' && backKb.saved === 'keyboard' && backKb.prog === '已答 1 / 1 题' && !backKb.grid, { midSwap, backKb });

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  console.log(fails ? ('JY GRID TEST FAILED ' + fails) : 'JY GRID TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
