/* 2026 四上期末综合情境卷集成验收（无头 Edge + CDP）
   覆盖：首页入口卡片 / 整卷 42 题与两篇阅读材料 / 客观题自动判分 + 主观题参考答案自评 / 习作不自动判分 /
        全部答对得 100 分 / 老师选题面板可单独选期末卷 42 题 / 作业码新版 JY4A2 / 纸质打印含阅读材料与习作。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const ROOT = path.join(DIR, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9300 + Math.floor(Math.random() * 90);
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_final_shots');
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
  const profile = path.join(os.tmpdir(), 'yw_final_cdp_' + PORT + '_' + Date.now());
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

    /* 1. 首页入口 */
    await evalJS('document.getElementById("cardJy").click()'); await sleep(350);
    const card = await evalJS('(function(){var c=document.querySelector(".jy-paper-card");return {exists:!!c,txt:c?c.innerText.replace(/\\s+/g," "):"",start:!!document.getElementById("jyFinalStart"),pick:!!document.getElementById("jyFinalPick")};})()');
    check('积累与运用首页出现「2026 期末综合情境卷」老师卷入口', card.exists && /2026 四年级上册语文期末综合情境卷/.test(card.txt) && /全卷 8 大题 42 题/.test(card.txt) && card.start && card.pick, card);
    await shot('final_01_landing');

    /* 2. 开始做整套卷：42 题、两篇阅读材料、版头说明 */
    await evalJS('document.getElementById("jyFinalStart").click()'); await sleep(500);
    const top = await evalJS('(function(){var s=jyApp.state.session;return {title:s.title,n:s.ids.length,domQ:document.querySelectorAll("#jyQuestions .jy-q").length,passages:document.querySelectorAll("#jyQuestions .jy-passage").length,passTitles:[...document.querySelectorAll("#jyQuestions .jy-passage-title")].map(function(x){return x.textContent;}),meta:document.querySelector(".jy-paper-meta").textContent,firstStem:document.querySelector("#jyq-0 .jy-stem").textContent,lastHasTa:!!document.querySelector(\'[data-jyq="fn26-42"] .jy-ta\'),lastScore:jyApp.bank.find(function(q){return q.id==="fn26-42";}).noScore};})()');
    check('整套卷 42 题，两篇阅读原文各显示一次，版头说明习作不自动判分', top.n === 42 && top.domQ === 42 && top.passages === 2 && /燧人钻木取火/.test(top.passTitles.join()) && /丝绸之路/.test(top.passTitles.join()) && /共 42 题/.test(top.meta) && /1 道习作不自动判分/.test(top.meta), top);
    check('第一题看拼音写词语、最后一题习作且标记不自动判分', /书籍凝结着无数人的/.test(top.firstStem) && top.lastHasTa && top.lastScore === true, { firstStem: top.firstStem, lastHasTa: top.lastHasTa });
    await shot('final_02_paper_top');

    // 跳到阅读材料截图
    await evalJS('var read=document.querySelector("#jyQuestions .jy-passage"); if(read) read.scrollIntoView({block:"start"});'); await sleep(250);
    await shot('final_03_reading');
    await evalJS('window.scrollTo(0,0)'); await sleep(150);

    /* 3. 用标准答案答完全部 42 题 */
    const qids = await evalJS('jyApp.state.session.ids.slice()');
    const bankMap = await evalJS('(function(){var m={};jyApp.state.session.ids.forEach(function(id){var q=jyApp.bank.find(function(x){return x.id===id;});m[id]={type:q.type,answers:q.answers||null,answer:q.answer,ref:q.ref||"",noScore:!!q.noScore};});return m;})()');
    for (const qid of qids) {
      const q = bankMap[qid];
      if (q.type === 'fill') {
        for (let k = 0; k < q.answers.length; k++) {
          await evalJS('(function(){var inp=document.querySelector(\'.jy-in[data-qid="' + qid + '"][data-jyblank="' + k + '"]\'); inp.value=' + JSON.stringify(q.answers[k][0]) + '; inp.dispatchEvent(new Event("input",{bubbles:true}));})()');
        }
      } else if (q.type === 'choice') {
        await evalJS('document.querySelector(\'[data-jyq="' + qid + '"] .jy-opt[data-v="' + q.answer + '"]\').click()');
      } else if (q.type === 'judge') {
        await evalJS('document.querySelector(\'[data-jyq="' + qid + '"] .jy-opt[data-v="' + (q.answer ? '1' : '0') + '"]\').click()');
      } else if (q.type === 'short') {
        await evalJS('(function(){var ta=document.querySelector(\'[data-jyq="' + qid + '"] .jy-ta\'); ta.value=' + JSON.stringify(q.ref) + '; ta.dispatchEvent(new Event("input",{bubbles:true}));})()');
      }
    }
    await sleep(250);
    const prog = await evalJS('({txt:document.getElementById("jyProgTxt").textContent,w:document.getElementById("jyProgFill").style.width})');
    check('答完 42 题进度显示 42 / 42', /已答 42 \/ 42 题/.test(prog.txt) && prog.w === '100%', prog);

    /* 4. 交卷：先自评全部简答，再看总分 */
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(700);
    const before = await evalJS('(function(){var b=document.querySelector(".jy-result-box");var es=document.querySelector(\'[data-jyq="fn26-42"]\');return {score:b?b.querySelector(".jy-score").innerText:"",pending:document.querySelectorAll(".jy-selfcheck").length,essayFb:es?es.querySelector(".jy-fb").innerText.slice(0,60):"",essaySelf:!!es.querySelector(".jy-selfcheck"),essayCls:es.className};})()');
    check('交卷后简答题待自评，习作题只给写作提示、没有自评按钮', before.pending === 11 && /习作题不自动判分/.test(before.essayFb) && !before.essaySelf, before);
    // 逐个点「我写对了」直到全部自评完成
    for (let i = 0; i < 30; i++) {
      const left = await evalJS('document.querySelectorAll(\'.jy-selfcheck [data-selfv="1"]:not(.on)\').length');
      if (!left) break;
      await evalJS('document.querySelector(\'.jy-selfcheck [data-selfv="1"]:not(.on)\').click()'); await sleep(140);
    }
    await sleep(350);
    const res = await evalJS('(function(){var b=document.querySelector(".jy-result-box");return {score:b.querySelector(".jy-score").innerText,txt:b.innerText.replace(/\\s+/g," "),onRight:document.querySelectorAll(\'.jy-selfcheck [data-selfv="1"].on\').length,pendingTip:!!document.querySelector(".jy-pending-tip")};})()');
    check('全部答对并自评后得 100 分，统计为答对 41 / 41（习作不计分）', /^100/.test(res.score) && /答对 41 \/ 41 题/.test(res.txt) && res.onRight === 11 && res.pendingTip === false, res);
    check('结果区说明习作不自动判分', /卷末习作题不自动判分/.test(res.txt), res.txt.slice(0, 260));
    await evalJS('document.querySelector(".jy-result-box").scrollIntoView({block:"center"})'); await sleep(300);
    await shot('final_04_result');

    /* 5. 老师选题面板：单独选「2026四上期末综合情境卷」正好 42 题，可生成新版作业码与打印整卷 */
    await evalJS('jyApp.landing()'); await sleep(250);
    await evalJS('jyApp.unlockTeacher("2456"); document.getElementById("jyFinalPick").click()'); await sleep(350);
    const bld = await evalJS('(function(){var rows=[...document.querySelectorAll("#jyQList .jy-qrow")];var chip=document.querySelector(\'#jyBody [data-jylesson="paper_2026_final"]\');return {role:jyApp.state.builder.role,chipOn:!!chip&&chip.classList.contains("on"),rows:rows.length,tags:rows.length?rows[0].querySelector(".jy-papertag")?rows[0].querySelector(".jy-papertag").textContent:"":""};})()');
    check('点「老师选题/布置作业」直接选中期末卷，列出 42 题并标注老师卷', bld.role === 'teacher' && bld.chipOn && bld.rows === 42 && bld.tags === '老师卷', bld);
    await evalJS('document.getElementById("jyPickAll").click()'); await sleep(200);
    await evalJS('document.getElementById("jyMakeHw").click()'); await sleep(400);
    const hw = await evalJS('(function(){var code=document.getElementById("jyHwCode");var dec=jyApp.decodeCode(code.value);return {code:code.value,dec:dec.ids?dec.ids.length:dec,link:document.getElementById("jyHwLink").value};})()');
    check('期末卷 42 题生成新版 JY4A2 作业码，解码正好 42 题', /^JY4A2\./.test(hw.code) && hw.dec === 42 && /#hw=JY4A2\./.test(hw.link), { codeHead: hw.code.slice(0, 16), dec: hw.dec });
    // 打印整卷：含 2 篇阅读材料、42 题、习作提示
    await evalJS('(function(){window.__printed=0;window.print=function(){window.__printed++;};})()');
    await evalJS('document.getElementById("jyHwPrint").click()'); await sleep(300);
    const pr = await evalJS('({printed:window.__printed,q:document.querySelectorAll("#printSheet .jy-ps-q").length,pass:document.querySelectorAll("#printSheet .jy-ps-passage").length,essay:document.querySelectorAll("#printSheet .jy-ps-essay").length})');
    check('打印整卷：42 题 + 2 篇阅读材料 + 习作提示', pr.printed === 1 && pr.q === 42 && pr.pass === 2 && pr.essay === 1, pr);

    /* 6. 桌面视口截图 */
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await evalJS('jyApp.landing()'); await sleep(300); await shot('final_05_landing_desktop');

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'FINAL 2026 PAPER ALL PASS');
  process.exit(fails ? 1 : 0);
})();
