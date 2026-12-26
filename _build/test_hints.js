/* 💡 书写提示验收（无头 Edge + CDP）
   ① 数据审计：220 个词语都有意思提示，247 个写字生字都有提示，提示里都不出现要写的字词（不再直接露答案）；
   ② PK 个人题卡：难度写词「奇观」和原来会直接露答案的写字生字「堤」都实时显示提示，提示不泄露答案；
   ③ 教材同步「写字」「拼写」：提示同样不露答案。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9970 + Math.floor(Math.random() * 20), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_hints_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_hints_cdp_' + PORT + '_' + Date.now());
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
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof ywPk === "object" && typeof YwHints === "object" && typeof TB4A === "object" && typeof ywGuide !== "undefined"', 200, 80);
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()');
    await sleep(900);

    /* ---------- 1. 数据审计 ---------- */
    const audit = await evalJS('(function(){' +
      'var D=TB4A, words=D.words, chars=[]; D.xiezi.forEach(function(u){(u.chars||[]).forEach(function(c){if(chars.indexOf(c.c)<0)chars.push(c.c);});});' +
      'var badW=[], badC=[], kinds={};' +
      'words.forEach(function(x){var h=YwHints.forWord(x.w); if(!h||!h.text||h.label!=="意思提示"||h.text.indexOf(x.w)>=0) badW.push(x.w);});' +
      'chars.forEach(function(ch){var h=YwHints.forChar(ch); kinds[h.kind]=(kinds[h.kind]||0)+1; if(!h||!h.text||h.kind==="generic"||h.text.indexOf(ch)>=0) badC.push(ch);});' +
      'var cards=ywPk.getCards(), badCards=[], noHint=0, catCount={};' +
      'cards.forEach(function(q){catCount[q.cat]=(catCount[q.cat]||0)+1; var t=(q.hint&&q.hint.text)||""; if(!t||!q.hint.label){noHint++;badCards.push(q.cat+"|"+q.ans+"|没有提示");return;} var pre=q.q+" "+q.sub+" "+t; if(pre.indexOf(q.ans)>=0) badCards.push(q.cat+"|"+q.ans+"|出现答案");});' +
      'return {words:words.length, chars:chars.length, badW:badW, badC:badC, kinds:kinds, cards:cards.length, noHint:noHint, badCards:badCards.slice(0,8), catCount:catCount,' +
      ' samples:{qi:YwHints.forChar("据"),di:YwHints.forChar("堤"),re:YwHints.forChar("热"),hao:YwHints.forChar("浩"),jiao:YwHints.forChar("脚"),qiGuan:YwHints.forWord("奇观"),ziRan:YwHints.forWord("自然"),shenQi:YwHints.forWord("神气")}};' +
      '})()');
    check('220 个四上词语表词语全部有「意思提示」，每一条都不出现词语本身（奇观/自然/神气等均已核对）', audit.words === 220 && audit.badW.length === 0 && audit.samples.qiGuan.label === '意思提示' && audit.samples.qiGuan.text.indexOf('奇观') < 0 && audit.samples.ziRan.text.indexOf('自然') < 0 && audit.samples.shenQi.text.indexOf('神气') < 0 && audit.samples.ziRan.text.length > 6, { words: audit.words, badW: audit.badW, samples: audit.samples });
    check('247 个写字表生字全部有提示：词语留空 / 留空句子 / 诗句 / 词语留空+解释，没有任何一个再直接显示要写的字', audit.chars === 247 && audit.badC.length === 0 && audit.kinds.generic === undefined && audit.kinds.clue === 61 && audit.samples.di.label === '提示' && audit.samples.di.text.indexOf('堤') < 0 && /^河（　）——挡水的土石建筑$/.test(audit.samples.di.text) && /词语提示/.test(audit.samples.qi.label) && audit.samples.qi.text.indexOf('据') < 0 && audit.samples.re.text.indexOf('热') < 0 && audit.samples.jiao.label === '句子提示', { chars: audit.chars, badC: audit.badC, kinds: audit.kinds, samples: audit.samples });
    check('PK 题卡池全部书写题（词语 220 + 生字 247 + 古诗/日积月累填空）都有提示，且提示、题面、副标题里都不含正确答案', audit.cards > 500 && audit.noHint === 0 && audit.badCards.length === 0 && audit.catCount['拼写·看拼音写词语'] === 220 && audit.catCount['写字·看拼音写汉字'] === 249, { cards: audit.cards, noHint: audit.noHint, badCards: audit.badCards, catCount: audit.catCount });

    /* ---------- 2. PK 个人题卡：词语卡「奇观」实时显示意思提示，不露答案 ---------- */
    const typeNo = async (id, val) => { await evalJS('(function(){var i=document.getElementById(' + JSON.stringify(id) + ');i.value=' + JSON.stringify(val) + ';i.dispatchEvent(new Event("input",{bubbles:true}));})()'); };
    const startCard = async (idx) => {
      const len = await evalJS('ywPk.getCards().length');
      await evalJS('(function(){ if(!window.__origMR) window.__origMR=Math.random; Math.random=function(){return ' + ((idx + 0.5) / len) + ';}; })()');
      await typeNo('aiPkMeNo', '1'); await typeNo('aiPkRivalNo', '2'); await sleep(180);
      await evalJS('document.querySelector("#pkMode [data-v=\\"card\\"]").click()'); await sleep(120);
      await evalJS('document.getElementById("aiPkStart").click()'); await sleep(520);
    };
    const readCard = async () => evalJS('(function(){var s=ywPk.getState(),box=document.getElementById("pkBox"),h=box.querySelector(".pkb-hint"),card=box.querySelector(".pkb-qcard");return {cat:s.q.cat,ans:s.q.ans,q:box.querySelector(".pkb-q").innerText.replace(/\\s+/g," "),hint:h?h.textContent:"",hintHtml:h?h.innerHTML:"",cardText:card?card.innerText.replace(/\\s+/g," "):"",grid:!!box.querySelector("#pkGrid .gw-c"),tip:box.querySelector("#pkGrid .gw-tip")?box.querySelector("#pkGrid .gw-tip").textContent:""};})()');
    await evalJS('ywPk.open()'); await sleep(320);
    const cards = await evalJS('ywPk.getCards()');
    const idxWord = cards.findIndex(function (c) { return c.cat === '拼写·看拼音写词语' && c.ans === '奇观'; });
    const idxDi = cards.findIndex(function (c) { return c.cat === '写字·看拼音写汉字' && c.ans === '堤'; });
    await startCard(idxWord);
    const cw = await readCard();
    check('PK 拼写题卡「qí guān」：题面只给拼音，旁边有「💡 意思提示」解释词义；整张卡片作答前不出现「奇观」二字', cw.cat === '拼写·看拼音写词语' && cw.ans === '奇观' && cw.grid && cw.q.indexOf('奇观') < 0 && /意思提示/.test(cw.hint) && cw.hint.indexOf('雄伟、美丽而又少见的景象') >= 0 && cw.cardText.indexOf('奇观') < 0, { cat: cw.cat, ans: cw.ans, q: cw.q, hint: cw.hint, grid: cw.grid, cardText: cw.cardText });
    check('PK 词语卡提示原文就是意思提示且不包含答案（可据此区分同音词）', cw.hint === '💡 意思提示：雄伟、美丽而又少见的景象' && cw.hint.indexOf('奇观') < 0 && cw.hintHtml.indexOf('pkb-hint') < 0 && cw.cardText.indexOf('奇观') < 0, cw);
    await shot('hints_01_pk_word');
    await evalJS('document.getElementById("pkQuit").click()'); await sleep(350);

    /* ---------- 3. PK 个人题卡：原直接露答案的「堤」现在给出留空词语，不显示答案 ---------- */
    await evalJS('ywPk.open()'); await sleep(320);
    await startCard(idxDi);
    const cd = await readCard();
    check('PK 写字题卡「dī」（原来会直接显示「这个字是堤」）：现在只给「提示：河（　）——挡水的土石建筑」，整张卡片作答前不出现「堤」', cd.cat === '写字·看拼音写汉字' && cd.ans === '堤' && cd.grid && cd.hint === '💡 提示：河（　）——挡水的土石建筑' && cd.hint.indexOf('堤') < 0 && cd.cardText.indexOf('堤') < 0 && cd.q === 'dī', { cat: cd.cat, ans: cd.ans, q: cd.q, hint: cd.hint, cardText: cd.cardText });
    await shot('hints_02_pk_char');
    await evalJS('document.getElementById("pkQuit").click()'); await sleep(320);
    await evalJS('(function(){ Math.random=window.__origMR||Math.random; })()');

    /* ---------- 4. 教材同步「写字」：tí 堤 显示不露答案的提示 ---------- */
    const poolInfo = await evalJS('(function(){var pool=TB4A.xiezi.reduce(function(a,u){return a.concat(u.chars);},[]);return {n:pool.length,di:pool.findIndex(function(x){return x.c==="堤";}),ju:pool.findIndex(function(x){return x.c==="据";})};})()');
    await evalJS('tbEnter()'); await sleep(320);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(320);
    await evalJS('(function(){Math.random=function(){return ' + ((poolInfo.di + 0.5) / poolInfo.n) + ';};})()');
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"write\\"]").click()'); await sleep(600);
    const tw = await evalJS('(function(){var q=document.getElementById("tbBody"),h=q.querySelector(".yw-hint"),title=q.querySelector(".q-title");return {title:title?title.textContent:"",hint:h?h.textContent:"",body:q.innerText.replace(/\\s+/g," "),grid:!!q.querySelector("#cGW .gw-c")};})()');
    check('教材同步「写字」遇到词语表里没有的「堤」：显示「提示：河（　）——挡水的土石建筑」，不再显示「这个字是『堤』」，题面和提示里都没有「堤」字', tw.title === 'dī' && tw.grid && tw.hint === '提示：河（　）——挡水的土石建筑' && tw.hint.indexOf('堤') < 0 && tw.body.indexOf('这个字是「堤」') < 0 && tw.body.indexOf('这个字是「堤」') < 0 && tw.body.indexOf('「堤」') < 0, { title: tw.title, hint: tw.hint });
    await shot('hints_03_tb_write');
    /* 有对应词语的生字「据」：显示留空词语提示，不出现「据」 */
    await evalJS('tbEnter()'); await sleep(320);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(320);
    await evalJS('(function(){Math.random=function(){return ' + ((poolInfo.ju + 0.5) / poolInfo.n) + ';};})()');
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"write\\"]").click()'); await sleep(600);
    const tw2 = await evalJS('(function(){var q=document.getElementById("tbBody"),h=q.querySelector(".yw-hint");return {hint:h?h.textContent:"",body:q.innerText.replace(/\\s+/g," ")};})()');
    check('教材同步「写字」词语表里有的生字「据」：只显示「词语提示：（　）说　读作 jù shuō」，不出现「据」字', tw2.hint === '词语提示：（　）说　读作 jù shuō' && tw2.hint.indexOf('据') < 0 && tw2.body.indexOf('据') < 0, { hint: tw2.hint });

    /* ---------- 5. 教材同步「拼写」：看拼音写词语也有意思提示且不露答案 ---------- */
    await evalJS('window.__origMR=window.__origMR||Math.random; Math.random=function(){return 0;};');
    await evalJS('tbEnter()'); await sleep(320);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(320);
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"spell\\"]").click()'); await sleep(650);
    const ts = await evalJS('(function(){var q=document.getElementById("tbBody"),h=q.querySelector(".yw-hint"),title=q.querySelector(".q-title");return {py:title?title.textContent:"",hint:h?h.textContent:"",body:q.innerText.replace(/\\s+/g," "),grid:!!q.querySelector("#cGW .gw-c")};})()');
    check('教材同步「拼写」看拼音写词语：题面只给拼音「qí guān」，新增「意思提示」解释词义，题面和提示都不出现「奇观」', ts.py === 'qí guān' && ts.grid && ts.hint === '意思提示：雄伟、美丽而又少见的景象' && ts.hint.indexOf('奇观') < 0 && ts.body.indexOf('奇观') < 0, { py: ts.py, hint: ts.hint });
    await shot('hints_04_tb_spell');
    await evalJS('Math.random=window.__origMR;');

    check('全程无脚本报错', errors.length === 0, errors.slice(0, 6));
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
    await sleep(900);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'HINTS TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
