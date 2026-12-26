/* 🔒 老师出题密码门 + 📝 作业链接不被教学动画拦住 验收（无头 Edge + CDP）
   覆盖：老师出题入口弹出密码门且不泄露密码；错码提示并清空；取消不进入；键盘数字/⌫/清空；
        输入 2456 后进入老师出题面板；期末卷入口 / 分单元布置 / 直接 openBuilder('teacher') 都要密码；
        学生自选不需要密码；刷新后重新上锁；
        首次打开 #hw=作业链接：加载屏结束后不弹引导，直接进作业并能真实点选作答；
        引导开着时跳到作业链接会自动收起且不记「已看过」，下次普通打开仍正常自动引导。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9970 + Math.floor(Math.random() * 20), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_teacher_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_teacher_cdp_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    let list = null; for (let i = 0; i < 80 && !list; i++) { await sleep(200); try { list = await getJSON('/json/list'); } catch (e) {} }
    if (!list || !list.length) throw new Error('连不上 Edge 调试端口');
    const page = list.find(t => t.type === 'page') || list[0]; const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0; const pending = new Map(); const errors = [];
    ws.addEventListener('message', ev => { const msg = JSON.parse(ev.data); if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result); } else if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text); } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') { errors.push('console.error: ' + msg.params.args.map(a => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ')); } });
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const send = (method, params) => new Promise((res, rej) => { const my = ++id; pending.set(my, { res, rej }); ws.send(JSON.stringify({ id: my, method, params: params || {} })); });
    const evalJS = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expr.slice(0, 180)); return r.result.value; };
    const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.data, 'base64')); };
    const waitFor = async (expr, tries, gap) => { for (let i = 0; i < (tries || 100); i++) { await sleep(gap || 100); if (await evalJS(expr).catch(() => false)) return true; } return false; };
    const waitReady = async () => { await waitFor('document.readyState === "complete" && typeof ywGuide !== "undefined" && typeof jyApp !== "undefined"', 240, 80); };
    const clickAt = async (x, y) => {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    };
    const clickSel = async sel => {
      const p = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;try{e.scrollIntoView({block:"center",inline:"center"});}catch(x){}var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};})()');
      if (!p || !p.w) throw new Error('找不到 ' + sel);
      await sleep(100);
      const p2 = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()');
      await clickAt(p2.x, p2.y);
    };
    const key = async (k, code, vk) => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    };
    const pinState = async () => await evalJS('(function(){var m=document.getElementById("tPinMask");return {open:!m.hidden,display:getComputedStyle(m).display,dots:[].slice.call(document.querySelectorAll("#tPinDots i")).map(function(d){return d.classList.contains("on")?1:0;}),okDisabled:document.getElementById("tPinOk").disabled,err:document.getElementById("tPinErr").textContent,unlocked:jyApp.isTeacherUnlocked(),builder:jyApp.state.builder?jyApp.state.builder.role:null,rows:document.querySelectorAll("#jyQList .jy-qrow").length};})()');
    const padClick = async digit => { await evalJS('document.querySelector("#tPinPad [data-pinkey=\\"' + digit + '\\"]").click()'); await sleep(70); };
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitReady();
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()');
    await sleep(800);
    await evalJS('jyEnter()'); await sleep(350);

    /* ---------- 1. 点击老师出题入口：出现密码门，不直接进面板 ---------- */
    const l0 = await evalJS('(function(){var c=document.getElementById("jyTeacherPick");return {txt:c.innerText.replace(/\\s+/g," "),exists:!!document.getElementById("tPinMask")};})()');
    await evalJS('document.getElementById("jyTeacherPick").click()'); await sleep(350);
    const g0 = await evalJS('(function(){var m=document.getElementById("tPinMask");var btns=[].slice.call(document.querySelectorAll("#tPinPad button"));return {open:!m.hidden,title:document.getElementById("tPinTitle").textContent,note:document.querySelector(".tpin-note").textContent,keys:btns.map(function(b){return b.textContent.trim();}),leak:/2456/.test(m.innerText),z:getComputedStyle(m).zIndex,modalW:Math.round(document.querySelector(".tpin-modal").getBoundingClientRect().width),lockIco:!!document.querySelector(".tpin-lock"),screen:jyApp.state.screen,builder:jyApp.state.builder,rows:document.querySelectorAll("#jyQList .jy-qrow").length};})()');
    check('点「开始选课文、组卷」先弹出老师密码门：4 个密码点、数字键盘 1-0 + 清空 + ⌫，不直接进入出题面板', g0.open && /老师出题/.test(g0.title) && /4 位数字密码/.test(g0.note) && g0.keys.join(' ') === '1 2 3 4 5 6 7 8 9 清空 0 ⌫' && !g0.leak && Number(g0.z) >= 1300 && g0.modalW >= 300 && g0.lockIco && g0.screen === 'landing' && !g0.builder && g0.rows === 0, g0);
    const g0p = await pinState();
    check('密码门初始：4 点全空、确认按钮禁用、未解锁、没有错误提示', g0p.open && g0p.display === 'flex' && g0p.dots.join('') === '0000' && g0p.okDisabled === true && g0p.err === '' && g0p.unlocked === false, g0p);
    await shot('tl_01_pin_gate');

    /* ---------- 2. 错密码：提示不对、清空、留在密码门 ---------- */
    for (const d of ['1', '2', '3', '4']) await padClick(d);
    const gFull = await pinState();
    check('键盘点 1 2 3 4：四个密码点全部点亮，确认按钮变为可用', gFull.dots.join('') === '1111' && gFull.okDisabled === false, gFull);
    await evalJS('document.getElementById("tPinOk").click()'); await sleep(320);
    const gWrong = await pinState();
    check('输错密码 1234：提示「密码不对，请再试一次」，自动清空四位，仍留在密码门与首页，没有解锁', gWrong.open && /密码不对/.test(gWrong.err) && gWrong.dots.join('') === '0000' && gWrong.okDisabled === true && gWrong.unlocked === false && gWrong.builder === null && gWrong.rows === 0, gWrong);
    await shot('tl_02_pin_wrong');

    /* ---------- 3. 清空 / 退格 / 取消 ---------- */
    await padClick('9'); await padClick('8'); await padClick('7');
    await evalJS('document.querySelector("#tPinPad [data-pinact=\\"del\\"]").click()'); await sleep(120);
    const gDel = await pinState();
    await evalJS('document.querySelector("#tPinPad [data-pinact=\\"clear\\"]").click()'); await sleep(120);
    const gClr = await pinState();
    check('密码键盘：点 ⌫ 删掉一位（987→98），点「清空」四位全清', gDel.dots.join('') === '1100' && gClr.dots.join('') === '0000' && gClr.okDisabled === true, { gDel, gClr });
    await padClick('2'); await padClick('4'); await padClick('5');
    await evalJS('document.getElementById("tPinCancel").click()'); await sleep(250);
    const gCancel = await pinState();
    check('输入三位后点「取消」：密码门关闭、未解锁、仍在积累与运用首页', !gCancel.open && gCancel.unlocked === false && gCancel.builder === null && (await evalJS('jyApp.state.screen')) === 'landing', gCancel);

    /* ---------- 4. 正确密码 2456：进入老师出题面板 ---------- */
    await evalJS('document.getElementById("jyTeacherPick").click()'); await sleep(300);
    for (const d of ['2', '4', '5', '6']) await padClick(d);
    const gReady = await pinState();
    await evalJS('document.getElementById("tPinOk").click()'); await sleep(450);
    const gOk = await evalJS('(function(){var head=document.querySelector(".jy-bhead h3");return {open:!document.getElementById("tPinMask").hidden,unlocked:jyApp.isTeacherUnlocked(),screen:jyApp.state.screen,role:jyApp.state.builder?jyApp.state.builder.role:null,rows:document.querySelectorAll("#jyQList .jy-qrow").length,lessons:document.querySelectorAll("#jyBody [data-jylesson]").length,make:!!document.getElementById("jyMakeHw"),head:head?head.textContent:"",badge:document.getElementById("jyBadge").textContent,gateErr:document.getElementById("tPinErr").textContent};})()');
    check('输入正确密码 2456 并确认：密码门关闭，进入「老师出题」面板，列出全部 605 题并可生成作业', gReady.dots.join('') === '1111' && gOk.open === false && gOk.unlocked === true && gOk.screen === 'builder' && gOk.role === 'teacher' && gOk.rows === 605 && gOk.lessons === 48 && gOk.make && /老师出题/.test(gOk.head) && gOk.badge === '老师出题' && gOk.gateErr === '', { gReady, gOk });

    /* ---------- 5. 其他老师入口同样要密码；键盘数字/Enter 也能输入；学生自选不拦 ---------- */
    await evalJS('jyApp.landing(); jyApp.lockTeacher()'); await sleep(300);
    await evalJS('document.getElementById("jyFinalPick").click()'); await sleep(300);
    const gf0 = await pinState();
    check('重新上锁后点「老师选题 / 布置作业」：同样先出密码门，没有直接打开期末卷', gf0.open && gf0.unlocked === false && gf0.builder === null && gf0.rows === 0, gf0);
    await clickSel('#tPinPad [data-pinkey="2"]'); await sleep(80);
    await key('4', 'Digit4', 52); await key('5', 'Digit5', 53); await key('6', 'Digit6', 54); await sleep(150);
    const gfType = await pinState();
    await key('Enter', 'Enter', 13); await sleep(500);
    const gfOk = await evalJS('(function(){var chip=document.querySelector("#jyBody [data-jylesson=\\"paper_2026_final\\"]");return {open:!document.getElementById("tPinMask").hidden,unlocked:jyApp.isTeacherUnlocked(),role:jyApp.state.builder?jyApp.state.builder.role:null,rows:document.querySelectorAll("#jyQList .jy-qrow").length,chipOn:!!chip&&chip.classList.contains("on"),head:document.querySelector(".jy-bhead h3")?document.querySelector(".jy-bhead h3").textContent:""};})()');
    check('密码门支持实体键盘：点一下数字 2 + 键盘打 4 5 6 点亮四点，按 Enter 提交；通过后直接打开预选期末卷的 42 题', gfType.dots.join('') === '1111' && gfOk.open === false && gfOk.unlocked === true && gfOk.role === 'teacher' && gfOk.rows === 42 && gfOk.chipOn && /老师出题/.test(gfOk.head), { gfType, gfOk });

    await evalJS('jyApp.landing(); jyApp.lockTeacher()'); await sleep(300);
    await evalJS('document.getElementById("jyWordPick").click()'); await sleep(300);
    const gw0 = await pinState();
    await evalJS('document.getElementById("tPinCancel").click()'); await sleep(200);
    await evalJS('jyApp.openBuilder("teacher")'); await sleep(300);
    const gd0 = await pinState();
    await evalJS('document.getElementById("tPinCancel").click()'); await sleep(200);
    check('「老师分单元布置」和直接调用 openBuilder("teacher") 在未解锁时都被密码门拦住', gw0.open && gw0.unlocked === false && gw0.builder === null && gd0.open && gd0.unlocked === false && gd0.builder === null && (await evalJS('jyApp.state.screen')) === 'landing', { gw0, gd0 });
    await evalJS('document.getElementById("jyStudentPick").click()'); await sleep(450);
    const stu = await evalJS('(function(){return {open:!document.getElementById("tPinMask").hidden,unlocked:jyApp.isTeacherUnlocked(),role:jyApp.state.builder?jyApp.state.builder.role:null,rows:document.querySelectorAll("#jyQList .jy-qrow").length,make:!!document.getElementById("jyMakeHw"),head:document.querySelector(".jy-bhead h3")?document.querySelector(".jy-bhead h3").textContent:"",badge:document.getElementById("jyBadge").textContent};})()');
    check('学生自己练 / 自选题不需要老师密码：直接进入自选面板，没有「生成作业」按钮', stu.open === false && stu.unlocked === false && stu.role === 'student' && stu.rows === 605 && !stu.make && /自选题目练习/.test(stu.head) && stu.badge === '自选练习', stu);

    /* ---------- 6. 刷新页面：老师身份不持久，重新上锁 ---------- */
    await send('Page.reload'); await waitReady(); await sleep(800);
    const rl = await evalJS('({unlocked:jyApp.isTeacherUnlocked(),guideOpen:ywGuide.isOpen(),seen:ywGuide.getState().seen})');
    await evalJS('jyEnter()'); await sleep(300);
    await evalJS('document.getElementById("jyTeacherPick").click()'); await sleep(300);
    const rlGate = await pinState();
    check('刷新页面后老师身份不保留：重新上锁，再点老师出题仍需输入密码', rl.unlocked === false && rlGate.open && rlGate.unlocked === false && rlGate.builder === null, { rl, rlGate });
    await evalJS('document.getElementById("tPinCancel").click()'); await sleep(200);

    /* ---------- 7. 作业链接：清掉「看过引导/看过加载屏」，模拟学生第一次点开链接 ---------- */
    const code1 = await evalJS('(function(){var q=jyApp.bank.filter(function(x){return x.type==="choice";})[0];var ids=[q.id,"wd3-u1-01"];return {qid:q.id,code:jyApp.encodeIds(ids),n:ids.length};})()');
    await evalJS('localStorage.removeItem("ywGuideSeen.v1"); localStorage.removeItem("ywBootSeen.v1");');
    /* 先离开本站再回到带 #hw= 的链接，确保是一次真正的全新加载（与第一次点开链接一致） */
    await send('Page.navigate', { url: 'about:blank' }); await sleep(350);
    await send('Page.navigate', { url: url + '#hw=' + code1.code });
    await waitReady();
    await sleep(450);
    const duringBoot = await evalJS('(function(){var boot=document.getElementById("bootScreen");return {bootShowing:!!boot&&!document.documentElement.classList.contains("boot-skip"),guideOpen:ywGuide.isOpen(),htmlGuide:document.documentElement.classList.contains("guide-open"),seen:ywGuide.getState().seen,homeworkLink:ywGuide.isHomeworkLink()};})()');
    const bootGone = await waitFor('!document.getElementById("bootScreen")', 110, 100);
    await sleep(1400);
    const deep = await evalJS('(function(){var s=jyApp.state.session;var q=jyApp.state.screen==="exam"?jyApp.bank.filter(function(x){return x.id===s.ids[0];})[0]:null;return {bootGone:!document.getElementById("bootScreen"),guideOpen:ywGuide.isOpen(),htmlGuide:document.documentElement.classList.contains("guide-open"),layerOn:document.getElementById("guideLayer").classList.contains("on"),seen:ywGuide.getState().seen,homeworkLink:ywGuide.isHomeworkLink(),view:currentView,screen:jyApp.state.screen,mode:s?s.mode:null,ids:s?s.ids:null,n:document.querySelectorAll("#jyQuestions .jy-q").length,title:(document.querySelector(".jy-paper-title")||{}).textContent||"",meta:(document.querySelector(".jy-paper-meta")||{}).textContent||"",firstType:q?q.type:null};})()');
    check('学生第一次点开作业链接：加载屏正常结束后不再弹出教学动画（未标记已看过），直接进入这份 2 题作业', duringBoot.bootShowing && !duringBoot.guideOpen && !duringBoot.htmlGuide && duringBoot.homeworkLink && bootGone && deep.bootGone && deep.guideOpen === false && deep.htmlGuide === false && deep.layerOn === false && deep.seen === false && deep.homeworkLink === true && deep.view === 'jy' && deep.screen === 'exam' && deep.mode === 'homework' && deep.ids.join(',') === [code1.qid, 'wd3-u1-01'].join(',') && deep.n === 2 && /积累与运用专项作业/.test(deep.title) && /老师布置的作业/.test(deep.meta) && deep.firstType === 'choice', { duringBoot, deep });
    await shot('tl_03_homework_deeplink');

    /* 真实点选第一题选项：证明页面没有被遮罩挡住，作答真的记进会话 */
    await clickSel('#jyq-0 .jy-opt'); await sleep(350);
    const ans0 = await evalJS('(function(){var s=jyApp.state.session;var q=jyApp.bank.filter(function(x){return x.id===s.ids[0];})[0];return {ans:s.answers[q.id],sel:!!document.querySelector("#jyq-0 .jy-opt.sel"),optCount:document.querySelectorAll("#jyq-0 .jy-opt").length};})()');
    check('作业页面可直接作答：真实点击第一题选项 A，答案写入会话且选项标为已选（没有引导层拦截）', ans0.ans === 0 && ans0.sel && ans0.optCount >= 2, ans0);

    /* ---------- 8. 引导正开着时跳到作业链接：自动收起且不送回首页、不记为已看过 ---------- */
    const code2 = await evalJS('(function(){var q=jyApp.bank.filter(function(x){return x.type==="judge";})[0];var ids=[q.id,"wd3-u1-01"];return {qid:q.id,code:jyApp.encodeIds(ids)};})()');
    await evalJS('ywGuide.start()'); await sleep(350);
    const gOpenNow = await evalJS('({open:ywGuide.isOpen(),step:ywGuide.getState().step})');
    await evalJS('location.hash = "#hw=' + code2.code + '"'); await sleep(800);
    const afterHash = await evalJS('(function(){var s=jyApp.state.session;return {guideOpen:ywGuide.isOpen(),htmlGuide:document.documentElement.classList.contains("guide-open"),seen:ywGuide.getState().seen,view:currentView,screen:jyApp.state.screen,mode:s?s.mode:null,ids:s?s.ids:null,n:document.querySelectorAll("#jyQuestions .jy-q").length,sel:!!document.querySelector("#jyq-0 .jy-opt.sel")};})()');
    check('引导正开着时练习页地址跳到新作业链接：引导自动无痕收起，直接切到新作业、不记「已看过」', gOpenNow.open && afterHash.guideOpen === false && afterHash.htmlGuide === false && afterHash.seen === false && afterHash.view === 'jy' && afterHash.screen === 'exam' && afterHash.mode === 'homework' && afterHash.ids.join(',') === [code2.qid, 'wd3-u1-01'].join(',') && afterHash.n === 2, { gOpenNow, afterHash });

    /* ---------- 9. 正常打开普通地址：首次引导仍然照常自动播放 ---------- */
    await send('Page.navigate', { url: 'about:blank' }); await sleep(350);
    await send('Page.navigate', { url: url });
    await waitReady();
    const autoOpen = await waitFor('window.ywGuide && ywGuide.isOpen()', 120, 100);
    const normal = await evalJS('({guideOpen:ywGuide.isOpen(),htmlGuide:document.documentElement.classList.contains("guide-open"),step:ywGuide.getState().step,id:ywGuide.getState().id,seen:ywGuide.getState().seen,homeworkLink:ywGuide.isHomeworkLink(),view:currentView})');
    check('作业链接没有消耗首次引导：之后正常打开站台首页，小书童引导仍会照常自动弹出第 1 步', autoOpen && normal.guideOpen && normal.htmlGuide && normal.step === 0 && normal.id === 'welcome' && normal.seen === false && normal.homeworkLink === false && normal.view === 'home', { autoOpen, normal });

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  await sleep(500); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  console.log(fails ? ('TEACHER GATE & LINK TEST FAILED ' + fails) : 'TEACHER GATE & LINK ALL PASS');
  process.exit(fails ? 1 : 0);
})();
