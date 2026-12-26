/* 积累与运用专项端到端验收：无头 Edge + CDP。
   用法：node _build/test_jy.js   （退出码 0 = 全部通过；截图输出到 SHOT_DIR 或系统临时目录）
   覆盖：题库结构 / 首页入口 / 学生随机与判断题练习交卷判分 / 老师选课文选题组卷 / 作业码与链接 / 学生作业作答与判分 / 简答自评 / 打印试卷。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9800 + Math.floor(Math.random() * 90);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_jy_shots');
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
  const profile = path.join(os.tmpdir(), 'yw_jy_cdp_' + PORT + '_' + Date.now());
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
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
    const waitReady = async function () { for (let i = 0; i < 180; i++) { await sleep(60); if (await evalJS('document.readyState') === 'complete') break; } await sleep(350); };
    const skipBoot = async function () { await evalJS('(function(){if(window.ywGuide)ywGuide.skip();var b=document.getElementById("bootScreen"); if(b) b.click();})()'); await sleep(750); };

    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: url });
    await waitReady(); await skipBoot();

    /* ---------- 1. 题库结构与首页入口 ---------- */
    const bank = await evalJS('(function(){var B=jyApp.bank;var byCat={};B.forEach(function(q){byCat[q.cat]=(byCat[q.cat]||0)+1;});var perLesson={};B.forEach(function(q){(q.lessons||[]).forEach(function(l){perLesson[l]=(perLesson[l]||0)+1;});});return {total:B.length,byCat:byCat,perLesson:perLesson,lessons:jyApp.lessons.length,workbook:B.filter(function(q){return !q.auto && !q.paper && !q.round3;}).length,auto:B.filter(function(q){return q.auto;}).length,paper:B.filter(function(q){return q.paper;}).length,round3:B.filter(function(q){return q.round3;}).length,juMu:byCat.poem,note:byCat.note,author:byCat.author};})()');
    check('题库共 605 题 = 照片原题 37 + 课本权威拓展 152 + 老师期末卷 42 + 期末字词默写第三轮 374', bank.total === 605 && bank.workbook === 37 && bank.auto === 152 && bank.paper === 42 && bank.round3 === 374, bank);
    check('题型齐全（字词释义48、文学常识10、文言文18、理解性18、看拼音写词语383=期末卷9+默写本374、期末卷新题型）', bank.byCat.note === 48 && bank.byCat.author === 10 && bank.byCat.wenyan === 18 && bank.byCat.understand === 18 && bank.byCat.vocab === 383 && bank.byCat.reading === 12 && bank.byCat.sentence === 5 && bank.byCat.writing === 1, bank.byCat);
    const wdCounts = ['wd3_u1','wd3_u2','wd3_u3','wd3_u4','wd3_u5','wd3_u6','wd3_u7','wd3_u8'].map(function(k){return bank.perLesson[k] || 0;});
    check('每个课文/板块都有对应题目（含期末真题卷 42 题、默写本 8 个单元 30/51/44/50/33/50/65/51）', bank.lessons === 48 && Object.keys(bank.perLesson).length === 48 && bank.perLesson.paper_2026_final === 42 && bank.perLesson.tb4_mujiangyin >= 8 && wdCounts.join(',') === '30,51,44,50,33,50,65,51', { lessons: bank.lessons, used: Object.keys(bank.perLesson).length, paper: bank.perLesson.paper_2026_final, mujiangyin: bank.perLesson.tb4_mujiangyin, wdCounts: wdCounts });
    const homeCard = await evalJS('(function(){var c=document.getElementById("cardJy");return {exists:!!c,txt:c?c.innerText.replace(/\\s+/g," "):"",go:!!c&&getComputedStyle(c).display!=="none"};})()');
    check('首页出现「积累与运用专项」入口卡片', homeCard.exists && /积累与运用专项/.test(homeCard.txt), homeCard);
    await shot('jy_01_home');
    await evalJS('document.getElementById("cardJy").click()'); await sleep(350);
    const landing = await evalJS('(function(){var v=document.getElementById("view-jy");return {active:v.classList.contains("active"),hero:document.querySelector(".jy-hero h2").textContent,pills:document.querySelector(".jy-hero-pills").innerText.replace(/\\s+/g," "),quicks:[...document.querySelectorAll("#jyBody [data-jyquick]")].map(function(b){return b.dataset.jyquick+":"+b.querySelector("b").textContent+":"+b.querySelector("small").textContent;}),teacher:!!document.getElementById("jyTeacherPick"),code:!!document.getElementById("jyCodeIn")};})()');
    check('进入积累与运用首页：显示题库数量与 10 个自练入口', landing.active && /共 605 题/.test(landing.pills) && landing.quicks.length === 10 && landing.teacher && landing.code, landing);
    await shot('jy_02_landing');

    /* ---------- 2. 学生自练：判断题 4 题，3 对 1 错，交卷判分 ---------- */
    // 先试一次「随机 10 题」
    await evalJS('document.querySelector("#jyBody [data-jyquick=\\"random\\"]").click()'); await sleep(350);
    const rnd = await evalJS('(function(){var s=jyApp.state.session;return {n:s.ids.length,uniq:new Set(s.ids).size,title:s.title,mode:s.mode};})()');
    check('点「随机 10 题」从全册 605 题里抽 10 道不重复的题', rnd.n === 10 && rnd.uniq === 10 && /随机练习/.test(rnd.title) && rnd.mode === 'practice', rnd);
    await evalJS('document.querySelector(".jy-paper-foot .jy-link").click()'); await sleep(250);
    check('空卷返回后回到积累与运用首页', await evalJS('jyApp.state.screen === "landing" && jyApp.state.session === null'), null);
    await evalJS('document.querySelector("#jyBody [data-jyquick=\\"judge\\"]").click()'); await sleep(350);
    const s1 = await evalJS('(function(){var s=jyApp.state.session;return {mode:s.mode,title:s.title,ids:s.ids.slice(),n:document.querySelectorAll("#jyQuestions .jy-q").length,submitted:s.submitted};})()');
    check('点「判断题」直接生成 4 题练习卷', s1.mode === 'practice' && s1.n === 4 && /判断题/.test(s1.title), s1);
    // 前 3 题选正确答案，第 4 题故意选错
    const judgeIds = s1.ids;
    for (let i = 0; i < judgeIds.length; i++) {
      const q = bank.byCat ? await evalJS('(function(){var q=jyApp.bank.find(function(x){return x.id===' + JSON.stringify(judgeIds[i]) + ';});return {answer:q.answer,type:q.type};})()') : null;
      const pick = i < 3 ? q.answer : !q.answer;
      await evalJS('(function(){var w=document.querySelector(\'[data-jyopts="' + judgeIds[i] + '"]\');var b=w.querySelector(\'.jy-opt[data-v="' + (pick ? '1' : '0') + '"]\');b.click();})()');
    }
    await sleep(150);
    const prog = await evalJS('(function(){return {prog:document.getElementById("jyProgTxt").textContent,w:document.getElementById("jyProgFill").style.width,ans:JSON.stringify(jyApp.state.session.answers)};})()');
    check('作答后进度实时更新为 4/4', /已答 4 \/ 4 题/.test(prog.prog) && prog.w === '100%', prog);
    await shot('jy_03_judge_filled');
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(600);
    const r1 = await evalJS('(function(){var s=jyApp.state.session;var box=document.querySelector(".jy-result-box");return {submitted:s.submitted,score:box?box.querySelector(".jy-score").innerText:"",right:document.querySelectorAll("#jyQuestions .jy-q.is-right").length,wrong:document.querySelectorAll("#jyQuestions .jy-q.is-wrong").length,fb:document.querySelectorAll("#jyQuestions .jy-fb.show").length,explain:document.querySelector("#jyQuestions .jy-exp")?document.querySelector("#jyQuestions .jy-exp").textContent.slice(0,28):"",rec:(function(){try{var a=JSON.parse(localStorage.getItem("jyRecords.v1")||"[]");return a[0]?{score:a[0].score,total:a[0].total,mode:a[0].mode}:null}catch(e){return null}})()};})()');
    check('交卷后自动判分：3/4 = 75 分', r1.submitted && /^75/.test(r1.score) && r1.right === 3 && r1.wrong === 1, r1);
    check('每题都显示解析，成绩写入本地记录', r1.fb === 4 && r1.explain.length > 5 && r1.rec && r1.rec.score === 75 && r1.rec.total === 4, r1);
    await shot('jy_04_judge_result');

    /* ---------- 3. 老师出题：选课文 → 筛题型 → 勾题 → 生成作业 ---------- */
    await evalJS('document.getElementById("jyRedo").click()'); await sleep(200);
    await evalJS('(function(){var s=jyApp.state.session; if(s&&!s.submitted){/*拦一下返回*/} document.querySelector(".jy-paper-foot .jy-link").click();})()'); await sleep(200);
    // 作答为空时点返回会直接回首页
    const backHome = await evalJS('({screen:jyApp.state.screen,active:document.getElementById("view-jy").classList.contains("active")})');
    check('空卷点返回可回到积累与运用首页', backHome.screen === 'landing' && backHome.active, backHome);
    await evalJS('jyApp.unlockTeacher("2456"); document.getElementById("jyTeacherPick").click()'); await sleep(300);
    const b0 = await evalJS('(function(){return {role:jyApp.state.builder.role,rows:document.querySelectorAll("#jyQList .jy-qrow").length,lessons:document.querySelectorAll("#jyBody [data-jylesson]").length,types:document.querySelectorAll("#jyTypes [data-jytype]").length,make:!!document.getElementById("jyMakeHw")};})()');
    check('老师出题面板：不选课文时列出全部 605 题', b0.role === 'teacher' && b0.rows === 605 && b0.lessons === 48 && b0.make, b0);
    await evalJS('document.querySelector("#jyBody [data-jylesson=\\"tb4_mujiangyin\\"]").click()'); await sleep(250);
    const b1 = await evalJS('(function(){var rows=[...document.querySelectorAll("#jyQList .jy-qrow")];var cats={};rows.forEach(function(r){var b=r.querySelector(".jy-badge");if(b){var t=b.textContent.trim();cats[t]=(cats[t]||0)+1;}});return {rowCount:rows.length,info:document.getElementById("jyPoolInfo").innerText,selected:Object.keys(jyApp.state.builder.checked).length,chipOn:document.querySelector("#jyBody [data-jylesson=\\"tb4_mujiangyin\\"]").classList.contains("on"),cats:cats,expect:jyApp.bank.filter(function(q){return q.lessons.indexOf("tb4_mujiangyin")>=0;}).length};})()');
    check('点选《暮江吟》后只列出该课题（含涉及它的综合题）', b1.chipOn && b1.rowCount === b1.expect && b1.rowCount >= 8 && b1.selected === 0, { rowCount: b1.rowCount, expect: b1.expect, info: b1.info, cats: b1.cats });
    await evalJS('document.getElementById("jyQList").scrollIntoView({block:"start"})'); await sleep(250);
    await shot('jy_05_builder_lesson');
    await evalJS('window.scrollTo(0,0)'); await sleep(100);
    // 再筛「理解性默写」
    await evalJS('document.querySelector("#jyTypes [data-jytype=\\"understand\\"]").click()'); await sleep(250);
    const b2 = await evalJS('(function(){var rows=[...document.querySelectorAll("#jyQList .jy-qrow")];return {rowCount:rows.length,ids:rows.map(function(r){return r.dataset.qrow;}),expect:jyApp.bank.filter(function(q){return q.lessons.indexOf("tb4_mujiangyin")>=0&&q.cat==="understand";}).map(function(q){return q.id;})};})()');
    check('叠加题型筛选后只剩《暮江吟》的理解性默写题', b2.rowCount === b2.expect.length && b2.rowCount === 2 && b2.ids.indexOf('wb-2-1') >= 0 && b2.ids.indexOf('ex-u-01') >= 0, b2);
    await evalJS('document.getElementById("jyPickAll").click()'); await sleep(150);
    const b3 = await evalJS('({sel:document.getElementById("jySelCount").textContent,sel2:document.getElementById("jySelCount2").textContent,checked:Object.keys(jyApp.state.builder.checked),makeDisabled:document.getElementById("jyMakeHw").disabled})');
    check('全选当前后已勾选 2 题，生成作业按钮可用', b3.sel === '2' && b3.sel2 === '2' && b3.checked.length === 2 && b3.makeDisabled === false, b3);
    await shot('jy_06_builder_selected');
    await evalJS('document.getElementById("jyMakeHw").click()'); await sleep(500);
    const hw = await evalJS('(function(){var link=document.getElementById("jyHwLink"),code=document.getElementById("jyHwCode");var dec=code?jyApp.decodeCode(code.value):null;return {panel:!!document.getElementById("jyHwOutCard"),link:link?link.value:"",code:code?code.value:"",dec:dec&&dec.ids?dec.ids:dec,title:document.querySelector("#jyHwOutCard .jy-step-t b")?document.querySelector("#jyHwOutCard .jy-step-t b").textContent:""};})()');
    check('生成作业：得到作业链接 + 作业码，解码正好是勾选的 2 题', hw.panel && /^JY4A2\.[A-Za-z0-9_-]+$/.test(hw.code) && /#hw=JY4A2\./.test(hw.link) && Array.isArray(hw.dec) && hw.dec.length === 2 && hw.dec.indexOf('wb-2-1') >= 0 && hw.dec.indexOf('ex-u-01') >= 0, hw);
    await shot('jy_07_homework_out');
    // 打印试卷
    await evalJS('(function(){window.__printed=0;window.print=function(){window.__printed++;};})()');
    await evalJS('document.getElementById("jyHwPrint").click()'); await sleep(250);
    const pr = await evalJS('({printed:window.__printed,q:document.querySelectorAll("#printSheet .jy-ps-q").length,blank:document.querySelectorAll("#printSheet .jy-ps-blank").length,title:document.querySelector("#printSheet .jy-ps-head h1")?document.querySelector("#printSheet .jy-ps-head h1").textContent:""})');
    check('打印纸质试卷：2 道题与填空横线都生成并调用打印', pr.printed === 1 && pr.q === 2 && pr.blank === 6 && /积累与运用专项/.test(pr.title), pr);
    const HW_CODE = hw.code, HW_LINK = hw.link;

    /* ---------- 4. 学生打开作业链接（带 #hw= 冷启动自动进入作业） ---------- */
    await send('Page.navigate', { url: 'about:blank' }); await sleep(200);
    await send('Page.navigate', { url: url + '#hw=' + HW_CODE });
    await waitReady(); await sleep(500);
    const st1 = await evalJS('(function(){var s=jyApp.state.session;return {screen:jyApp.state.screen,viewActive:document.getElementById("view-jy").classList.contains("active"),mode:s?s.mode:null,title:s?s.title:null,code:s?s.code:null,ids:s?s.ids:null,n:document.querySelectorAll("#jyQuestions .jy-q").length,meta:document.querySelector(".jy-paper-meta")?document.querySelector(".jy-paper-meta").textContent:"",submitted:s?s.submitted:null};})()');
    check('打开作业链接自动进入老师布置的 2 题作业', st1.viewActive && st1.screen === 'exam' && st1.mode === 'homework' && st1.n === 2 && st1.code === HW_CODE && st1.ids.indexOf('wb-2-1') >= 0 && st1.ids.indexOf('ex-u-01') >= 0, st1);
    await shot('jy_08_homework_exam');
    // 填写：wb-2-1 五空（第二空故意写错），ex-u-01 一空正确且带句号（验证忽略标点）
    const ansMap = {
      'wb-2-1': ['露似真珠月似弓', '莫愁前路无敌人', '梅须逊雪三分白', '尺有所短', '寸有所长'],
      'ex-u-01': ['半江瑟瑟半江红。']
    };
    for (const qid of Object.keys(ansMap)) {
      const vals = ansMap[qid];
      for (let k = 0; k < vals.length; k++) {
        await evalJS('(function(){var inp=document.querySelector(\'.jy-in[data-qid="' + qid + '"][data-jyblank="' + k + '"]\'); inp.value=' + JSON.stringify(vals[k]) + '; inp.dispatchEvent(new Event("input",{bubbles:true}));})()');
      }
    }
    await sleep(200);
    const prog2 = await evalJS('({txt:document.getElementById("jyProgTxt").textContent,w:document.getElementById("jyProgFill").style.width})');
    check('学生作答进度 2/2', /已答 2 \/ 2 题/.test(prog2.txt) && prog2.w === '100%', prog2);
    await shot('jy_09_homework_filled');
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(700);
    const r2 = await evalJS('(function(){var s=jyApp.state.session;var box=document.querySelector(".jy-result-box");var wq=document.querySelector(\'[data-jyq="wb-2-1"]\');var eq=document.querySelector(\'[data-jyq="ex-u-01"]\');var arr=JSON.parse(localStorage.getItem("jyRecords.v1")||"[]");return {submitted:s.submitted,score:box?box.querySelector(".jy-score").innerText:"",wbOk:wq.querySelectorAll(".jy-in.ok").length,wbNo:wq.querySelectorAll(".jy-in.no").length,exOk:eq.querySelectorAll(".jy-in.ok").length,exCls:eq.className,wbCls:wq.className,wbFb:wq.querySelector(".jy-fb").innerText.slice(0,110),rec:arr[0]?{score:arr[0].score,mode:arr[0].mode,code:arr[0].code,total:arr[0].total}:null};})()');
    check('交卷判分：1 对 1 错 = 50 分，错空标红、对空标绿', r2.submitted && /^50/.test(r2.score) && r2.wbOk === 4 && r2.wbNo === 1 && r2.exOk === 1 && r2.wbCls.indexOf('is-wrong') >= 0 && r2.exCls.indexOf('is-right') >= 0, r2);
    check('错题反馈显示正确答案与解析；作业成绩记录带作业码', /正确答案/.test(r2.wbFb) && /莫愁前路无知己/.test(r2.wbFb) && r2.rec && r2.rec.score === 50 && r2.rec.mode === 'homework' && r2.rec.code === HW_CODE && r2.rec.total === 2, r2.rec);
    await shot('jy_10_homework_result');

    /* ---------- 5. 作业重新做 + 未答完提醒 ---------- */
    await evalJS('document.getElementById("jyRedo").click()'); await sleep(250);
    const redo = await evalJS('({submitted:jyApp.state.session.submitted,answers:Object.keys(jyApp.state.session.answers).length})');
    check('点「再做一遍」清空作答重新开始', redo.submitted === false && redo.answers === 0, redo);
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(250);
    const warn = await evalJS('(function(){var w=document.getElementById("jyWarn");return {hidden:w.hidden,txt:w.innerText.replace(/\\s+/g," ").slice(0,80),yes:!!document.getElementById("jyWarnYes"),no:!!document.getElementById("jyWarnNo")};})()');
    check('有题未答点交卷：出现提醒而不是直接交卷', warn.hidden === false && /还有 2 题没有作答/.test(warn.txt) && warn.yes && warn.no && !(await evalJS('jyApp.state.session.submitted')), warn);
    await evalJS('document.getElementById("jyWarnNo").click()'); await sleep(150);
    check('点「继续答题」关闭提醒且不交卷', await evalJS('document.getElementById("jyWarn").hidden && !jyApp.state.session.submitted'), null);
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(250);
    await evalJS('document.getElementById("jyWarnYes").click()'); await sleep(600);
    const z = await evalJS('({submitted:jyApp.state.session.submitted,score:document.querySelector(".jy-result-box .jy-score")?document.querySelector(".jy-result-box .jy-score").innerText:"",wrong:document.querySelectorAll("#jyQuestions .jy-q.is-wrong").length})');
    check('点「仍然交卷」以 0 分交卷，2 题都判错', z.submitted && /^0/.test(z.score) && z.wrong === 2, z);

    /* ---------- 6. 简答（开放题）对照参考答案自评，成绩自动更新 ---------- */
    await evalJS('jyApp.startSession({mode:"practice",title:"简答题自评测试",ids:["wb-3-3b"]})'); await sleep(250);
    await evalJS('(function(){var ta=document.querySelector(".jy-ta");ta.value="要善于听取别人的意见，合理安排，扬长避短。";ta.dispatchEvent(new Event("input",{bubbles:true}));})()');
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(600);
    const s0 = await evalJS('(function(){var b=document.querySelector(".jy-result-box");return {score:b.querySelector(".jy-score").innerText,title:b.querySelector("h3").textContent,pending:document.querySelector(".jy-pending-tip")?document.querySelector(".jy-pending-tip").textContent:"",ref:document.querySelector(".jy-ref")?document.querySelector(".jy-ref").textContent.slice(0,28):"",btns:document.querySelectorAll(".jy-selfcheck button").length};})()');
    check('简答题交卷后先给出参考答案与自评按钮', /^0/.test(s0.score) && s0.btns === 2 && /参考答案/.test(s0.ref) && /自评/.test(s0.pending), s0);
    await shot('jy_11_short_pending');
    await evalJS('document.querySelector(".jy-selfcheck [data-selfv=\\"1\\"]").click()'); await sleep(500);
    const s1b = await evalJS('(function(){var s=jyApp.state.session;var b=document.querySelector(".jy-result-box");var arr=JSON.parse(localStorage.getItem("jyRecords.v1")||"[]");return {score:b.querySelector(".jy-score").innerText,self:s.self["wb-3-3b"],cls:document.querySelector(\'[data-jyq="wb-3-3b"]\').className,pending:!!document.querySelector(".jy-pending-tip"),rec:arr[0]?{score:arr[0].score,pending:arr[0].pending}:null};})()');
    check('自评「我写对了」后得分更新为 100 分并保存记录', /^100/.test(s1b.score) && s1b.self === true && s1b.cls.indexOf('is-right') >= 0 && s1b.pending === false && s1b.rec.score === 100 && s1b.rec.pending === 0, s1b);
    await shot('jy_12_short_done');

    /* ---------- 7. 首页粘贴作业码也能进入同一份作业 ---------- */
    await evalJS('jyApp.landing()'); await sleep(250);
    await evalJS('(function(){var i=document.getElementById("jyCodeIn");i.value=' + JSON.stringify(HW_CODE) + ';i.dispatchEvent(new Event("input",{bubbles:true}));document.getElementById("jyCodeGo").click();})()'); await sleep(350);
    const codeOpen = await evalJS('(function(){var s=jyApp.state.session;return {mode:s.mode,code:s.code,ids:s.ids,n:document.querySelectorAll("#jyQuestions .jy-q").length};})()');
    check('在首页粘贴作业码可重新打开这份 2 题作业', codeOpen.mode === 'homework' && codeOpen.code === HW_CODE && codeOpen.n === 2, codeOpen);
    // 错误作业码提示
    await evalJS('jyApp.landing()'); await sleep(200);
    await evalJS('(function(){var i=document.getElementById("jyCodeIn");i.value="JY4A2.!!!!";document.getElementById("jyCodeGo").click();})()'); await sleep(200);
    const badCode = await evalJS('({toast:document.getElementById("toast").textContent,active:jyApp.state.screen})');
    check('错误作业码给出提示且不进入作业', /格式不对|读不出来|对不上/.test(badCode.toast) && badCode.active === 'landing', badCode);

    /* ---------- 8. 教材同步专项菜单也能进入本模块 ---------- */
    await evalJS('tbEnter()'); await sleep(250);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(300);
    const tbEntry = await evalJS('(function(){var b=document.querySelector("#tbBody [data-cmode=\\"jy\\"]");return {exists:!!b,txt:b?b.innerText.replace(/\\s+/g," "):"",modes:document.querySelectorAll("#tbBody [data-cmode]").length};})()');
    check('教材同步 · 四上专项菜单里出现「积累与运用」入口', tbEntry.exists && /积累与运用/.test(tbEntry.txt) && tbEntry.modes === 9, tbEntry);
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"jy\\"]").click()'); await sleep(350);
    check('从教材同步可进入积累与运用首页', await evalJS('document.getElementById("view-jy").classList.contains("active") && jyApp.state.screen === "landing"'), null);

    /* ---------- 9. 桌面视口外观 ---------- */
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await evalJS('jyApp.unlockTeacher("2456"); jyApp.openBuilder("teacher")'); await sleep(300);
    await evalJS('document.querySelector("#jyBody [data-jylesson=\\"tb4_mujiangyin\\"]").click()'); await sleep(350);
    await shot('jy_13_builder_desktop');
    await evalJS('jyApp.landing()'); await sleep(350);
    await shot('jy_14_landing_desktop');

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'JY TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
