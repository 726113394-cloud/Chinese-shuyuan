/* 期末生字词三轮默写（第三轮「单元小通关」1-8 单元）集成验收：无头 Edge + CDP
   用法：node _build/test_words3.js   （截图输出到 SHOT_DIR 或系统临时目录）
   覆盖：首页卡片 8 个单元与词数 / 按单元开练显示拼音 / 填写交卷自动判分 / 8 单元连做 374 词 /
        老师分单元选题并生成 JY4A2 作业码 / 作业码刷新后仍能打开 / 打印纸质默写卷（拼音+横线）。 */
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
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_words3_shots');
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
  const profile = path.join(os.tmpdir(), 'yw_words3_cdp_' + PORT + '_' + Date.now());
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

    /* ---------- 1. 数据与首页卡片 ---------- */
    const data = await evalJS('(function(){var ALL=jyApp.bank;var W=ALL.filter(function(q){return q.round3;});var badPy=[],badWord=[],ids={},dupId=0;W.forEach(function(q){if(!/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹ ]+$/.test(q.py))badPy.push(q.id+":"+q.py);if(!/^[\u4e00-\u9fff]+$/.test(q.answers[0][0]))badWord.push(q.id);if(ids[q.id])dupId++;ids[q.id]=1;});var units=jyApp.wordUnits();return {n:W.length,units:units,badPy:badPy,badWord:badWord,dupId:dupId,allFill:W.every(function(q){return q.type==="fill"&&q.cat==="vocab"&&q.stem==="{0}"&&q.answers.length===1&&q.answers[0].length===1&&q.auto===false&&q.paper===false;}),vocab:ALL.filter(function(q){return q.cat==="vocab";}).length,sample:W[0]};})()');
    check('第三轮词库 374 条，全部是「看拼音写词语」填空题且无重复', data.n === 374 && data.allFill && data.dupId === 0 && data.badPy.length === 0 && data.badWord.length === 0, { n: data.n, allFill: data.allFill, dupId: data.dupId, badPy: data.badPy.slice(0, 3), badWord: data.badWord.slice(0, 3) });
    check('8 个单元词数 30/51/44/50/33/50/65/51', data.units.map(function (u) { return u.n; }).join(',') === '30,51,44,50,33,50,65,51' && data.units.length === 8, data.units);

    await evalJS('document.getElementById("cardJy").click()'); await sleep(350);
    const landing = await evalJS('(function(){var c=document.querySelector(".jy-word-card");return {active:document.getElementById("view-jy").classList.contains("active"),exists:!!c,txt:c?c.innerText.replace(/\\s+/g," "):"",chips:[...document.querySelectorAll("#jyBody [data-jywordunit]")].map(function(b){return b.dataset.jywordunit+":"+b.innerText.replace(/\\s+/g," ");}),all:document.getElementById("jyWordAll")?document.getElementById("jyWordAll").innerText:"",pick:!!document.getElementById("jyWordPick"),pills:document.querySelector(".jy-hero-pills").innerText.replace(/\\s+/g," ")};})()');
    check('积累与运用首页出现「期末生字词三轮默写」卡片：8 个单元按钮 + 连做 + 老师布置', landing.exists && /期末生字词三轮默写 · 单元小通关/.test(landing.txt) && /第三轮「看拼音写词语」/.test(landing.txt) && /共 374 词/.test(landing.txt) && landing.chips.length === 8 && landing.chips[0].indexOf('u1:第一单元 30 词') >= 0 && landing.chips[6].indexOf('u7:第七单元 65 词') >= 0 && /8 个单元连做（374 词）/.test(landing.all) && landing.pick, landing);
    check('首页题库统计同步更新：605 题 / 48 个板块 / 看拼音写词语 383 题', /共 605 题/.test(landing.pills) && /48 个课文\/板块/.test(landing.pills) && data.vocab === 383, { pills: landing.pills, vocab: data.vocab });
    await evalJS('document.querySelector(".jy-word-card").scrollIntoView({block:"center"})'); await sleep(250);
    await shot('w3_01_landing_card');

    /* ---------- 2. 点第一单元：30 题，看拼音写词语 ---------- */
    await evalJS('document.querySelector("#jyBody [data-jywordunit=\\"u1\\"]").click()'); await sleep(500);
    const unit1 = await evalJS('(function(){var s=jyApp.state.session;var qs=[...document.querySelectorAll("#jyQuestions .jy-q")];var first=qs[0],last=qs[qs.length-1];var overs=[];qs.forEach(function(q,i){var box=q.getBoundingClientRect();if(box.right>innerWidth+0.5)overs.push(i);});var inputs=[...document.querySelectorAll("#jyQuestions .jy-in")];var inOver=inputs.filter(function(inp){var b=inp.getBoundingClientRect();return b.right>innerWidth+0.5;}).length;return {title:s.title,mode:s.mode,src:s.sourceKey,ids:s.ids.length,uniq:new Set(s.ids).size,dom:qs.length,wordq:document.querySelectorAll("#jyQuestions .jy-wordq").length,py:document.querySelectorAll("#jyQuestions .jy-word-py").length,firstPy:first.querySelector(".jy-word-py").textContent,firstHead:first.querySelector(".jy-qhead").innerText.replace(/\\s+/g," "),firstInputW:inputs[0].getBoundingClientRect().width,lastPy:last.querySelector(".jy-word-py").textContent,firstFb:!!first.querySelector(".jy-fb"),inputCount:inputs.length,overs:overs,inOver:inOver,scrollW:document.documentElement.scrollWidth,innerW:innerWidth};})()');
    check('点第一单元直接生成 30 题练习卷（第三轮·第一单元）', unit1.mode === 'practice' && unit1.src === 'word3_u1' && unit1.ids === 30 && unit1.uniq === 30 && unit1.dom === 30 && /第三轮 · 第一单元（30 词）/.test(unit1.title), unit1);
    check('每题都显示拼音提示与一个输入框，题头标注默写本', unit1.wordq === 30 && unit1.py === 30 && unit1.firstPy === 'qí guān' && unit1.lastPy === 'tǎng xià' && /期末字词三轮默写·第三轮/.test(unit1.firstHead) && /默写本/.test(unit1.firstHead) && unit1.inputCount === 30 && unit1.firstFb === false, { firstPy: unit1.firstPy, lastPy: unit1.lastPy, firstHead: unit1.firstHead, firstInputW: unit1.firstInputW });
    check('手机 390px 宽无横向溢出，输入框都在屏幕内', unit1.overs.length === 0 && unit1.inOver === 0 && unit1.scrollW <= unit1.innerW, { overs: unit1.overs, inOver: unit1.inOver, scrollW: unit1.scrollW, innerW: unit1.innerW });
    await shot('w3_02_unit1_top');
    // 滚动看中间几题（含长词）
    await evalJS('document.getElementById("jyq-4").scrollIntoView({block:"start"})'); await sleep(250);
    await shot('w3_03_unit1_mid');

    /* ---------- 3. 作答：29 对 + 1 错，交卷自动判分 ---------- */
    const u1 = await evalJS('(function(){return jyApp.state.session.ids.map(function(id){var q=jyApp.bank.find(function(x){return x.id===id;});return {id:id,py:q.py,ans:q.answers[0][0]};});})()');
    for (let i = 0; i < u1.length; i++) {
      const val = i === u1.length - 1 ? '错词' : u1[i].ans;
      await evalJS('(function(){var inp=document.querySelector(\'.jy-in[data-qid="' + u1[i].id + '"]\');inp.value=' + JSON.stringify(val) + ';inp.dispatchEvent(new Event("input",{bubbles:true}));})()');
    }
    await sleep(200);
    const prog = await evalJS('({txt:document.getElementById("jyProgTxt").textContent,w:document.getElementById("jyProgFill").style.width})');
    check('作答 30 题后进度显示 30 / 30、100%', /已答 30 \/ 30 题/.test(prog.txt) && prog.w === '100%', prog);
    await evalJS('window.scrollTo(0,0)'); await sleep(100);
    await evalJS('document.getElementById("jySubmitBtn").click()'); await sleep(700);
    const r1 = await evalJS('(function(){var s=jyApp.state.session;var box=document.querySelector(".jy-result-box");var wrong=document.querySelector("#jyQuestions .jy-q.is-wrong");var okInputs=document.querySelectorAll("#jyQuestions .jy-in.ok").length;var noInputs=document.querySelectorAll("#jyQuestions .jy-in.no").length;var rec=JSON.parse(localStorage.getItem("jyRecords.v1")||"[]")[0];return {submitted:s.submitted,score:box?box.querySelector(".jy-score").innerText:"",right:document.querySelectorAll("#jyQuestions .jy-q.is-right").length,wrong:document.querySelectorAll("#jyQuestions .jy-q.is-wrong").length,okInputs:okInputs,noInputs:noInputs,wrongFb:wrong?wrong.querySelector(".jy-fb").innerText.replace(/\\s+/g," "):"",wrongPy:wrong?wrong.querySelector(".jy-word-py").textContent:"",wrongVal:wrong?wrong.querySelector(".jy-in").value:"",wrongDisabled:wrong?wrong.querySelector(".jy-in").disabled:null,rec:rec?{score:rec.score,total:rec.total,correct:rec.correct,title:rec.title}:null};})()');
    check('交卷自动判分：29 对 1 错 = 97 分，对题标绿、错题标红', r1.submitted && /^97/.test(r1.score) && r1.right === 29 && r1.wrong === 1 && r1.okInputs === 29 && r1.noInputs === 1, r1);
    check('错题反馈给出正确答案「躺下」和读音讲解，成绩写入本地记录', /正确答案：躺下/.test(r1.wrongFb) && /「躺下」读作 tǎng xià/.test(r1.wrongFb) && r1.wrongPy === 'tǎng xià' && r1.wrongVal === '错词' && r1.wrongDisabled === true && r1.rec && r1.rec.score === 97 && r1.rec.total === 30 && r1.rec.correct === 29, { wrongFb: r1.wrongFb, rec: r1.rec });
    await evalJS('document.querySelector(".jy-result-box").scrollIntoView({block:"center"})'); await sleep(250);
    await shot('w3_04_result');
    await evalJS('document.querySelector("#jyQuestions .jy-q.is-wrong").scrollIntoView({block:"center"})'); await sleep(250);
    await shot('w3_05_wrong_detail');

    /* ---------- 4. 8 个单元连做 374 词 ---------- */
    await evalJS('jyApp.landing()'); await sleep(250);
    await evalJS('document.getElementById("jyWordAll").click()'); await sleep(900);
    const all = await evalJS('(function(){var s=jyApp.state.session;var ids=s.ids;var uniq={};ids.forEach(function(i){uniq[i]=1;});var py=document.querySelectorAll("#jyQuestions .jy-word-py");return {title:s.title,src:s.sourceKey,n:ids.length,uniq:Object.keys(uniq).length,dom:document.querySelectorAll("#jyQuestions .jy-q").length,py:py.length,firstPy:py[0].textContent,lastPy:py[py.length-1].textContent,prog:document.getElementById("jyProgTxt").textContent};})()');
    check('点「8 个单元连做」生成 374 词整卷，顺序从第一单元到第八单元', /8 个单元连做（374 词）/.test(all.title) && all.src === 'word3_all' && all.n === 374 && all.uniq === 374 && all.dom === 374 && all.py === 374 && all.firstPy === 'qí guān' && all.lastPy === 'háo bù yóu yù' && /已答 0 \/ 374 题/.test(all.prog), all);
    await evalJS('window.scrollTo(0,0)'); await sleep(150);
    await shot('w3_06_all_top');

    /* ---------- 5. 老师分单元布置：预选 8 个默写单元 → 374 题 → 生成作业码 ---------- */
    await evalJS('jyApp.landing()'); await sleep(250);
    await evalJS('jyApp.unlockTeacher("2456"); document.getElementById("jyWordPick").click()'); await sleep(400);
    const bld = await evalJS('(function(){var rows=[...document.querySelectorAll("#jyQList .jy-qrow")];var wchips=[...document.querySelectorAll("#jyBody [data-jylesson^=\\"wd3_\\"]")];return {role:jyApp.state.builder.role,on:wchips.filter(function(c){return c.classList.contains("on");}).length,wdChips:wchips.length,rows:rows.length,roundTags:rows.filter(function(r){return !!r.querySelector(".jy-roundtag");}).length,tagTxt:rows[0]&&rows[0].querySelector(".jy-roundtag")?rows[0].querySelector(".jy-roundtag").textContent:"",firstStem:rows[0]?rows[0].querySelector(".jy-qrow-stem").textContent:"",firstMeta:rows[0]?rows[0].querySelector(".jy-qrow-meta").innerText.replace(/\\s+/g," "):"",groupName:[...document.querySelectorAll("#jyBody .jy-lgroup-name")].pop().textContent,poolInfo:document.getElementById("jyPoolInfo").innerText.replace(/\\s+/g," "),typeAll:document.querySelector("#jyTypes [data-jytype=\\"all\\"] i").textContent,typeVocab:document.querySelector("#jyTypes [data-jytype=\\"vocab\\"] i").textContent};})()');
    check('点「老师分单元布置」进入出题面板：8 个默写单元全部预选，正好列出 374 题', bld.role === 'teacher' && bld.wdChips === 8 && bld.on === 8 && bld.rows === 374 && /期末字词三轮默写/.test(bld.groupName) && /当前列出 374 题/.test(bld.poolInfo), bld);
    check('题目列表标注「默写本」，题干显示拼音和空格，不混入其他题型', bld.roundTags === 374 && bld.tagTxt === '默写本' && bld.firstStem === 'qí guān → ＿＿＿＿' && /第三轮·第一单元/.test(bld.firstMeta) && bld.typeAll === '605' && bld.typeVocab === '383', { tagTxt: bld.tagTxt, firstStem: bld.firstStem, firstMeta: bld.firstMeta, typeAll: bld.typeAll, typeVocab: bld.typeVocab });
    await evalJS('document.querySelector("#jyQList").scrollIntoView({block:"start"})'); await sleep(250);
    await shot('w3_07_builder_words');
    await evalJS('window.scrollTo(0,0)'); await sleep(100);

    // 单独一个单元也可布：清空后只选第二单元
    await evalJS('document.getElementById("jyNoLessons").click()'); await sleep(300);
    const cleared = await evalJS('document.querySelectorAll("#jyQList .jy-qrow").length');
    check('清空选课后回到全部 605 题', cleared === 605, cleared);
    await evalJS('document.querySelector("#jyBody [data-jylesson=\\"wd3_u2\\"]").click()'); await sleep(300);
    const u2b = await evalJS('({rows:document.querySelectorAll("#jyQList .jy-qrow").length,first:document.querySelector("#jyQList .jy-qrow .jy-qrow-stem").textContent})');
    check('只选「第三轮·第二单元」时正好 51 题，第一题是「暖洋洋」', u2b.rows === 51 && u2b.first === 'nuǎn yáng yáng → ＿＿＿＿', u2b);

    // 再全选 8 个默写单元 → 全选当前 → 生成作业
    await evalJS('document.getElementById("jyNoLessons").click()'); await sleep(200);
    await evalJS('["wd3_u1","wd3_u2","wd3_u3","wd3_u4","wd3_u5","wd3_u6","wd3_u7","wd3_u8"].forEach(function(k){document.querySelector(\'#jyBody [data-jylesson="\'+k+\'"]\').click();})'); await sleep(400);
    await evalJS('document.getElementById("jyPickAll").click()'); await sleep(250);
    const sel = await evalJS('({sel:document.getElementById("jySelCount").textContent,rows:document.querySelectorAll("#jyQList .jy-qrow").length,makeDisabled:document.getElementById("jyMakeHw").disabled})');
    check('老师全选当前后可生成 374 题的默写作业', sel.rows === 374 && sel.sel === '374' && sel.makeDisabled === false, sel);
    await evalJS('document.getElementById("jyMakeHw").click()'); await sleep(600);
    const hw = await evalJS('(function(){var code=document.getElementById("jyHwCode"),link=document.getElementById("jyHwLink");var dec=jyApp.decodeCode(code.value);var ids=dec.ids||[];var allWord=ids.length&&ids.every(function(id){var q=jyApp.bank.find(function(x){return x.id===id;});return q&&q.round3;});return {code:code.value,link:link.value,dec:ids.length,allWord:allWord,head:document.querySelector("#jyHwOutCard .jy-step-t b").textContent};})()');
    check('生成新版作业码：解码正好 374 道默写题且全部属于第三轮', /^JY4A2\./.test(hw.code) && hw.dec === 374 && hw.allWord && /作业已生成（374 题）/.test(hw.head) && /#hw=JY4A2\./.test(hw.link), { codeHead: hw.code.slice(0, 18), dec: hw.dec, allWord: hw.allWord, head: hw.head });
    await shot('w3_08_hw_out');
    const HW_CODE = hw.code, HW_LINK = hw.link;

    // 打印纸质默写卷：拼音 + 横线，双栏
    await evalJS('(function(){window.__printed=0;window.print=function(){window.__printed++;};})()');
    await evalJS('document.getElementById("jyHwPrint").click()'); await sleep(400);
    const pr = await evalJS('(function(){var sheet=document.getElementById("printSheet");var ps=sheet.querySelector(".jy-ps");return {printed:window.__printed,words:!!(ps&&ps.classList.contains("jy-ps-words")),q:sheet.querySelectorAll(".jy-ps-q").length,py:sheet.querySelectorAll(".jy-ps-py").length,blank:sheet.querySelectorAll(".jy-ps-blank").length,title:sheet.querySelector(".jy-ps-head h1")?sheet.querySelector(".jy-ps-head h1").textContent:"",firstQ:sheet.querySelector(".jy-ps-q")?sheet.querySelector(".jy-ps-q").innerText.replace(/\\s+/g," "):"",lastQ:sheet.querySelectorAll(".jy-ps-q")[373]?sheet.querySelectorAll(".jy-ps-q")[373].innerText.replace(/\\s+/g," "):"",hasAnswer:sheet.innerText.indexOf("奇观")>=0||sheet.innerText.indexOf("躺下")>=0};})()');
    check('打印纸质默写卷：374 题每题「拼音 + 横线」，标题正确且不泄露答案', pr.printed === 1 && pr.words && pr.q === 374 && pr.py === 374 && pr.blank === 374 && /期末生字词三轮默写/.test(pr.title) && /^1．qí guān/.test(pr.firstQ) && /^374．háo bù yóu yù/.test(pr.lastQ) && pr.hasAnswer === false, pr);
    // 打印态视觉检查（模拟 print 媒体）
    await send('Emulation.setEmulatedMedia', { media: 'print' });
    await evalJS('(function(){var sh=document.getElementById("printSheet"); try{sh.style.setProperty("display","block","important"); sh.style.setProperty("position","static","important");}catch(e){} })()');
    await sleep(250);
    await shot('w3_09_print_sheet');
    await send('Emulation.setEmulatedMedia', { media: '' });

    /* ---------- 6. 学生打开老师发的默写作业链接（刷新后按新版题库位数解码） ---------- */
    await send('Page.navigate', { url: 'about:blank' }); await sleep(250);
    await send('Page.navigate', { url: url + '#hw=' + HW_CODE });
    await waitReady(); await sleep(700);
    const hwOpen = await evalJS('(function(){var s=jyApp.state.session;if(!s)return {none:true};return {view:document.getElementById("view-jy").classList.contains("active"),mode:s.mode,code:s.code,n:s.ids.length,dom:document.querySelectorAll("#jyQuestions .jy-q").length,py:document.querySelectorAll("#jyQuestions .jy-word-py").length,firstPy:document.querySelector("#jyQuestions .jy-word-py")?document.querySelector("#jyQuestions .jy-word-py").textContent:"",meta:document.querySelector(".jy-paper-meta").textContent,title:document.querySelector(".jy-paper-title").textContent};})()');
    check('打开作业链接直接进入 374 题默写作业，拼音显示正常', hwOpen.view && hwOpen.mode === 'homework' && hwOpen.code === HW_CODE && hwOpen.n === 374 && hwOpen.dom === 374 && hwOpen.py === 374 && hwOpen.firstPy === 'qí guān' && /共 374 题/.test(hwOpen.meta), hwOpen);
    await shot('w3_10_homework_open');

    /* ---------- 7. 桌面视口与逐单元检查 ---------- */
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await evalJS('jyApp.landing()'); await sleep(300);
    await evalJS('document.querySelector(".jy-word-card").scrollIntoView({block:"center"})'); await sleep(250);
    await shot('w3_11_landing_desktop');
    const desk = await evalJS('(function(){var chips=[...document.querySelectorAll("#jyBody [data-jywordunit]")];var cards=chips.map(function(c){return c.getBoundingClientRect();});var top=cards[0].top;var row1=cards.filter(function(r){return Math.abs(r.top-top)<2;}).length;return {cols:row1,scrollW:document.documentElement.scrollWidth,innerW:innerWidth};})()');
    check('桌面视口单元按钮排成 4 列，无横向溢出', desk.cols === 4 && desk.scrollW <= desk.innerW, desk);

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'WORDS3 TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
