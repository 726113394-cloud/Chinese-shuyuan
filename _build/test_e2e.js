/* 端到端自测：Edge 无头 + CDP。node _build/test_e2e.js [--keep] */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, '语文练习站台.html');
const SHOTS = path.join(process.env.TEMP || '.', 'yw_shots');
fs.mkdirSync(SHOTS, { recursive: true });
const PORT = 9700 + Math.floor(Math.random() * 200);
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
function getJSON(p) {
  return new Promise(function (res, rej) {
    http.get({ host: '127.0.0.1', port: PORT, path: p }, function (r) {
      let b = ''; r.on('data', function (c) { b += c; }); r.on('end', function () { try { res(JSON.parse(b)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}
(async function () {
  const profile = path.join(process.env.TEMP, 'yw_cdp_' + PORT);
  const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  let list = null;
  for (let i = 0; i < 80 && !list; i++) { await sleep(200); try { list = await getJSON('/json/list'); } catch (e) {} }
  if (!list || !list.length) { child.kill(); throw new Error('连不上 Edge 调试端口'); }
  const page = list.find(function (t) { return t.type === 'page'; }) || list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(); const errors = []; const logs = [];
  ws.addEventListener('message', function (ev) {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text);
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const txt = msg.params.args.map(function (a) { return a.value !== undefined ? String(a.value) : (a.description || a.type); }).join(' ');
      logs.push(msg.params.type + ': ' + txt);
      if (msg.params.type === 'error') errors.push('console.error: ' + txt);
    }
  });
  await new Promise(function (res, rej) { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const send = function (method, params) { return new Promise(function (res, rej) { const my = ++id; pending.set(my, { res: res, rej: rej }); ws.send(JSON.stringify({ id: my, method: method, params: params || {} })); }); };
  const evalJS = async function (expression) {
    const r = await send('Runtime.evaluate', { expression: expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('EVAL ERR: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expression.slice(0, 120));
    return r.result.value;
  };
  const shot = async function (name) {
    const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64'));
    console.log('SHOT ' + name + '.png');
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const url = 'file:///' + FILE.replace(/\\/g, '/');
  await send('Page.navigate', { url: url });
  for (let i = 0; i < 100; i++) { await sleep(100); if (await evalJS('document.readyState') === 'complete') break; }
  await sleep(900);
  await evalJS('if(window.ywGuide)ywGuide.skip();').catch(function(){});
  const results = {};
  results.home = await evalJS('({title:document.title, cards:document.querySelectorAll("#view-home .card").length, cardsTxt:[...document.querySelectorAll("#view-home .card .card-nm")].map(x=>x.textContent), review:!!document.getElementById("homeReview"), stats:document.getElementById("homeStats").innerText.replace(/\\n/g," | ")})');
  await shot('01_home');

  /* ---------- 拼音 ---------- */
  await evalJS('document.querySelector(".card[data-go=\\"pinyin\\"]").click()'); await sleep(350);
  results.pyEnter = await evalJS('({view:currentView, big:document.querySelector("#pyCardBox .py-big").textContent, group:pyGroupKey, idx:pyGroupIdx, tabs:document.querySelectorAll("#pyTabs .tab").length})');
  await shot('02_pinyin_card');
  await evalJS('document.getElementById("pyKnown").click()'); await sleep(250);
  results.pyKnown = await evalJS('({stars:state.stars, read:Object.keys(state.pyRead).length, idx:pyGroupIdx})');
  await evalJS('document.querySelector("#pyTabs .tab[data-tab=\\"train\\"]").click()'); await sleep(500);
  results.trainQ = await evalJS('({s:pyTrainState.item.s, y:pyTrainState.item.y, r:pyTrainState.item.r, opts:pyTrainState.opts})');
  await shot('03_pinyin_train');
  await evalJS('(function(){var b=[...document.querySelectorAll("#trainOpts .opt")].find(x=>x.dataset.v!==pyTrainState.item.r); b.click();})()'); await sleep(300);
  results.trainWrong = await evalJS('({answered:pyTrainState.answered, review:state.review.length, chosen:pyTrainState.chosen})');
  await shot('04_pinyin_train_wrong');
  await evalJS('document.getElementById("trainNext").click()'); await sleep(200);
  await evalJS('document.querySelector("#pyTabs .tab[data-tab=\\"listen\\"]").click()'); await sleep(500);
  results.listenQ = await evalJS('({say:pyListenRound.queue[0].say, target:pyListenRound.queue[0].target, opts:pyListenRound.opts, qNo:pyListenRound.idx+1})');
  await shot('05_pinyin_listen');
  await evalJS('(function(){var b=[...document.querySelectorAll("#listenOpts .opt")].find(x=>x.dataset.v!==pyListenRound.queue[0].target); b.click();})()'); await sleep(300);
  results.listenWrong = await evalJS('({answered:pyListenRound.answered, review:state.review.length})');
  await evalJS('document.querySelector("#pyTabs .tab[data-tab=\\"tone\\"]").click()'); await sleep(500);
  results.toneQ = await evalJS('({word:pyToneRound.queue[0].word, a:pyToneRound.queue[0].a, opts:pyToneRound.opts})');
  await evalJS('(function(){var b=[...document.querySelectorAll("#toneOpts .opt")].find(x=>x.dataset.v===pyToneRound.queue[0].a); b.click();})()'); await sleep(300);
  results.toneOk = await evalJS('({right:pyToneRound.right, stars:state.stars})');
  await shot('06_pinyin_tone');

  /* ---------- 写字 ---------- */
  await evalJS('showView("write")'); await sleep(400);
  results.wrGrid = await evalJS('({view:currentView, cells:document.querySelectorAll("#wrGrid .char-cell").length, tab:wrTab})');
  await shot('07_write_grid');
  await evalJS('document.querySelector("#wrGrid .char-cell[data-c=\\"火\\"]").click()'); await sleep(500);
  results.traceStart = await evalJS('({char:trace.char, total:trace.total, cur:trace.cur, medians:trace.medians.length, dot:!!document.getElementById("traceDot"), prog:document.getElementById("traceProg").textContent})');
  await shot('08_trace_start');
  results.traceRun = await evalJS(`(async function(){
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    for(let s=0;s<8;s++){
      if(!trace||trace.done) break;
      const svg=document.getElementById('traceSvg'); const rect=svg.getBoundingClientRect();
      const m=trace.medians[trace.cur];
      const pt=v=>({x:rect.left+v[0]/1024*rect.width, y:rect.top+v[1]/1024*rect.height});
      const seq=[]; for(let i=1;i<m.length;i++){ const a=m[i-1],b=m[i]; for(let k=1;k<=6;k++) seq.push([a[0]+(b[0]-a[0])*k/6, a[1]+(b[1]-a[1])*k/6]); }
      const p0=pt(m[0]);
      svg.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:p0.x,clientY:p0.y,pointerId:1}));
      for(const q of seq){ const p=pt(q); svg.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:p.x,clientY:p.y,pointerId:1})); await sleep(6); }
      const pe=pt(m[m.length-1]);
      svg.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:pe.x,clientY:pe.y,pointerId:1}));
      await sleep(160);
    }
    return {done:trace.done, cur:trace.cur, hints:trace.hints, doneState:state.writeDone['火'], stars:state.stars, review:state.review.map(r=>r.id)};
  })()`);
  await sleep(200);
  await shot('09_trace_done');
  await evalJS('document.getElementById("traceBack").click()'); await sleep(250);
  await evalJS('document.querySelector("#wrTabs .tab[data-tab=\\"doctor\\"]").click()'); await sleep(400);
  results.doctorStart = await evalJS('({opts:document.querySelectorAll("#doctorGrid .doc-opt").length, svgs:document.querySelectorAll("#doctorGrid .doc-opt svg").length, char:docRound.queue[0].meta.c, correctIdx:docRound.queue[0].options.indexOf(null)})');
  await shot('10_doctor');
  await evalJS('(function(){var ci=docRound.queue[0].options.indexOf(null); var wi=[0,1,2,3].find(i=>i!==ci); document.querySelector("#doctorGrid .doc-opt[data-i=\\""+wi+"\\"]").click();})()'); await sleep(300);
  results.doctorWrong = await evalJS('({answered:docRound.answered, review:state.review.map(r=>r.id)})');
  await shot('11_doctor_wrong');
  await evalJS('document.querySelector("#wrTabs .tab[data-tab=\\"fill\\"]").click()'); await sleep(400);
  results.fillStart = await evalJS('({q:wrFillRound.queue[0].q, a:wrFillRound.queue[0].a, optCount:document.querySelectorAll("#wrFillOpts .fill-opt").length, optSvgs:document.querySelectorAll("#wrFillOpts .fill-opt svg").length})');
  await evalJS('(function(){var a=wrFillRound.queue[0].a; [...document.querySelectorAll("#wrFillOpts .fill-opt")].find(b=>b.dataset.v===a).click();})()'); await sleep(300);
  results.fillOk = await evalJS('({right:wrFillRound.right, stars:state.stars})');
  await shot('12_write_fill');
  await evalJS('document.querySelector("#wrTabs .tab[data-tab=\\"print\\"]").click()'); await sleep(350);
  results.printTab = await evalJS('({pv:document.querySelectorAll(".print-preview .pv-cell").length, btn:!!document.getElementById("printGo")})');
  await shot('13_print_tab');
  results.printSheet = await evalJS('(function(){var p=buildPrintSheet(); return {items:p.querySelectorAll(".ps-item").length, cells:p.querySelectorAll(".ps-tz").length, svgs:p.querySelectorAll(".ps-tz svg").length, title:p.querySelector(".ps-head h1").textContent};})()');
  await send('Emulation.setEmulatedMedia', { media: 'print' }); await sleep(350);
  await shot('13b_print_preview');
  await send('Emulation.setEmulatedMedia', { media: 'screen' }); await sleep(200);

  /* ---------- 诗词 ---------- */
  await evalJS('showView("poem")'); await sleep(400);
  results.shelf = await evalJS('({cards:document.querySelectorAll(".poem-card").length, first:document.querySelector(".poem-card .pc-title").textContent, tab:pmTab})');
  await shot('14_poem_shelf');
  await evalJS('document.querySelector(".poem-card[data-id=\\"jingyesi\\"]").click()'); await sleep(350);
  results.poemDetail = await evalJS('({lines:document.querySelectorAll("#pm-shelf .poem-line").length, title:document.querySelector(".pd-title").textContent, meta:document.querySelector(".pd-meta").textContent})');
  await shot('15_poem_detail');
  await evalJS('document.getElementById("pdToggle").click();'); await sleep(150);
  results.poemExtra = await evalJS('({hidden:document.getElementById("pdExtra").hidden, notes:document.querySelectorAll("#pdExtra p").length})');
  await evalJS('document.getElementById("pdRead").click()'); await sleep(300);
  results.poemRead = await evalJS('({stars:poemStars("jingyesi"), total:state.stars})');
  await evalJS('pmFillPoemId="jingyesi"; pmFillDiff=1; pmFillState=null; setPmTab("fill");'); await sleep(400);
  results.fillPoemStart = await evalJS('({poem:pmFillState.poem.title, diff:pmFillState.diff, blanks:pmFillState.blanks.length, tiles:pmFillState.tiles.map(t=>t.ch)})');
  await shot('16_poem_fill_start');
  results.fillPoemDone = await evalJS(`(async function(){
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    if(pmFillState.poem.id==='jingyesi'&&pmFillState.diff===1&&!pmFillState.blanks.length){return {err:'no blanks'};}
    let guard=0;
    while(pmFillState && !pmFillState.done && guard++<30){
      const need=pmFillState.blanks[pmFillState.next].ch;
      const idx=pmFillState.tiles.findIndex((t,i)=>!pmFillState.usedTiles[i]&&t.ch===need);
      const el=document.querySelector('#pmFillTiles .tile[data-i="'+idx+'"]');
      if(!el) return {err:'no tile for '+need};
      el.click(); await sleep(180);
    }
    return {done:pmFillState.done, mistakes:pmFillState.mistakes, prog:state.poemProg['jingyesi'], stars:poemStars('jingyesi'), totalStars:state.stars};
  })()`);
  await shot('17_poem_fill_done');
  await evalJS('pmOrderPoemId="jingyesi"; pmOrderState=null; setPmTab("order");'); await sleep(400);
  await shot('18_poem_order_start');
  results.orderDone = await evalJS(`(async function(){
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    let guard=0;
    while(pmOrderState && !pmOrderState.done && guard++<20){
      const el=document.querySelector('#pmOrderBank .order-card[data-idx="'+pmOrderState.placed+'"]');
      if(!el) return {err:'no card at '+pmOrderState.placed};
      el.click(); await sleep(200);
    }
    return {done:pmOrderState.done, placed:pmOrderState.placed, prog:state.poemProg['jingyesi'], stars:poemStars('jingyesi')};
  })()`);
  await shot('19_poem_order_done');
  await evalJS('pmQuizFilter="all"; pmQuizRound=null; setPmTab("quiz");'); await sleep(300);
  await evalJS('document.getElementById("pmQuizStart").click()'); await sleep(400);
  results.quizQ = await evalJS('({q:pmQuizRound.queue[0].q, a:pmQuizRound.queue[0].a, opts:pmQuizRound.opts.length})');
  await shot('20_poem_quiz');
  await evalJS('(function(){var a=pmQuizRound.queue[0].a; [...document.querySelectorAll("#pmQuizOpts .opt")].find(b=>b.dataset.v===a).click();})()'); await sleep(300);
  results.quizOk = await evalJS('({right:pmQuizRound.right, stars:state.stars})');
  await shot('21_poem_quiz_answered');
  await evalJS('setPmTab("scene");'); await sleep(300);
  await evalJS('document.getElementById("sceneStart").click()'); await sleep(400);
  await evalJS('(function(){var a=pmSceneRound.queue[0].a; var first=[...document.querySelectorAll("#pmSceneOpts .opt")].find(b=>b.dataset.v!==a); first.click();})()'); await sleep(300);
  results.sceneWrong = await evalJS('({answered:pmSceneRound.answered, review:state.review.map(r=>r.id)})');
  await shot('22_poem_scene_wrong');

  /* ---------- 复习本 ---------- */
  await evalJS('rvSession=null; showView("review");'); await sleep(450);
  results.reviewOverview = await evalJS('({quiz:state.review.filter(r=>r.kind==="quiz").length, writes:state.review.filter(r=>r.kind==="write").length, start:!!document.getElementById("rvStart"), wchars:document.querySelectorAll(".rv-wchar").length})');
  await shot('23_review_overview');
  results.reviewRun = await evalJS(`(async function(){
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    document.getElementById('rvStart').click(); await sleep(300);
    let guard=0;
    while(rvSession && rvSession.idx<rvSession.queue.length && guard++<30){
      if(!rvSession.answered){
        const q=rvSession.queue[rvSession.idx];
        const b=[...document.querySelectorAll('#rvOpts .opt')].find(x=>x.dataset.v===q.a);
        if(!b) return {err:'no opt for '+q.q};
        b.click(); await sleep(200);
      }
      const nx=document.getElementById('rvNext'); if(nx){nx.click(); await sleep(200);} else break;
    }
    return {idx:rvSession.idx, right:rvSession.right, remaining:state.review.map(r=>r.id), stars:state.stars};
  })()`);
  await shot('24_review_summary');
  await evalJS('document.getElementById("rvDone").click()'); await sleep(350);
  results.reviewAfter = await evalJS('({quizAll:state.review.filter(r=>r.kind==="quiz").length, quizDue:state.review.filter(r=>r.kind==="quiz"&&reviewDue(r)).length, writes:state.review.filter(r=>r.kind==="write").length, wchars:document.querySelectorAll(".rv-wchar").length, start:!!document.getElementById("rvStart"), laterBlock:document.querySelector("#rvBody").innerText.includes("已排期")})');
  await shot('25_review_after');
  results.homeAfterReview = await evalJS('showView("home"); ({stats:document.getElementById("homeStats").innerText.replace(/\\n/g," | "), strip:document.getElementById("homeReviewText").textContent, badge:document.getElementById("homeReview").className})');
  await shot('25b_home_after_review');
  await evalJS('rvSession=null; showView("review");'); await sleep(250);
  results.reviewJump = await evalJS('(function(){var b=document.querySelector(".rv-wchar"); if(!b) return null; var c=b.dataset.char; b.click(); return {c:c, view:currentView, traceChar:trace&&trace.char, panelHidden:document.getElementById("tracePanel").hidden};})()');
  await sleep(400); await shot('26_trace_from_review');

  /* 刷新保留进度 */
  await send('Page.navigate', { url: url }); await sleep(1000);
  results.afterReload = await evalJS('({stars:state.stars, writeFire:state.writeDone["火"]||null, poem:state.poemProg["jingyesi"]||null, reviewAll:state.review.length, reviewDue:reviewDueCount(), strip:document.getElementById("homeReviewText").textContent})');
  await shot('27_home_after_reload');

  console.log('\n===== RESULTS =====');
  console.log(JSON.stringify(results, null, 2));
  console.log('\n===== ERRORS (' + errors.length + ') =====');
  errors.forEach(function (e) { console.log('  ' + e); });
  console.log('\n===== LOGS tail =====');
  logs.slice(-6).forEach(function (l) { console.log('  ' + l); });
  ws.close(); child.kill();
  await sleep(300);
  process.exit(errors.length ? 2 : 0);
})().catch(function (e) { console.error('FATAL', e); process.exit(1); });
