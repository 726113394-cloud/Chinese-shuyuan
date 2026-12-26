/* 📝 教材同步「默写」：原文 / 练习两部分切换验收（无头 Edge + CDP）
   覆盖：进入默写默认展示「原文」（题目、作者、全文、注释、听原文/去默写按钮）；
        切到「练习」显示米字格；写对并确认第 1 个字、第 2 个字写一笔后切回原文再切回练习，
        已确认的字、已写的笔画、画布内容与进度全部保留；继续写完可判全对；换一篇重新默认原文。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9940 + Math.floor(Math.random() * 20), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_dt_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_dt_cdp_' + PORT + '_' + Date.now());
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
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof ywGuide !== "undefined" && typeof tbEnter === "function"', 200, 80);
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()');
    await sleep(800);

    /* 进入教材同步 → 四年级上册 → 默写 */
    await evalJS('tbEnter()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"dictation\\"]").click()'); await sleep(650);

    /* 注入真实笔迹模拟器：按 HANZI 笔顺中线在 #cGW 上派发指针事件 */
    await evalJS('(function(){' +
      'window.__dtFire=function(root,pts){function c(){return document.querySelector(root+" .gw-c");}function fire(type,p){var el=c();if(!el)return;var r=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent(type,{clientX:r.left+p[0]*r.width,clientY:r.top+p[1]*r.height,pointerId:1,bubbles:true,cancelable:true}));}fire("pointerdown",pts[0]);for(var i=1;i<pts.length;i++)fire("pointermove",pts[i]);fire("pointerup",pts[pts.length-1]);};' +
      'window.__dtStroke=function(root,ch,si){var d=HANZI[ch];if(!d||!d.m[si])return false;window.__dtFire(root,d.m[si].map(function(p){return [p[0]/1024,(900-p[1])/1024];}));return true;};' +
      'window.__dtChar=function(root,ch,from){var d=HANZI[ch];if(!d)return false;for(var si=from||0;si<d.m.length;si++){if(!window.__dtStroke(root,ch,si))return false;}return true;};' +
      'window.__dtHash=function(){var cv=document.querySelector("#cGW .gw-c");if(!cv)return 0;var s=cv.toDataURL(),h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};' +
      'window.__dtChars=function(){var p=TB4A.poems.find(function(x){return document.querySelector(".dt-title").textContent.indexOf(x.title)>=0;});return Array.from(p.lines.join("")).filter(function(c){return /[\\u4e00-\\u9fff]/.test(c);});};' +
      '})()');

    /* ---------- 1. 进入默写：默认是「原文」部分 ---------- */
    const d0 = await evalJS('(function(){var p=TB4A.poems.find(function(x){return document.querySelector(".dt-title").textContent.indexOf(x.title)>=0;});var txt=document.getElementById("dtText");var tabs=[].slice.call(document.querySelectorAll("#tbBody [data-dtview]"));var tP=document.querySelector("#tbBody [data-dtpanel=\\"text\\"]"),pP=document.querySelector("#tbBody [data-dtpanel=\\"practice\\"]");var cv=document.querySelector("#cGW .gw-c");return {title:p.title,shownTitle:document.querySelector(".dt-title").innerText.replace(/\\s+/g," "),tabs:tabs.map(function(b){return b.getAttribute("data-dtview")+":"+b.textContent.trim()+":"+b.classList.contains("active")+":"+b.getAttribute("aria-selected");}),textHidden:tP.hidden,pracHidden:pP.hidden,orig:txt.innerText.replace(/\\s+/g,""),expect:p.lines.join(""),origFont:getComputedStyle(txt).fontFamily,origSize:parseFloat(getComputedStyle(txt).fontSize),notes:document.querySelectorAll(".dt-notes span").length,expectNotes:(p.notes||[]).length,meta:document.querySelector(".dt-meta").textContent,expectMeta:p.unit+" · "+p.type,flag:document.querySelector(".dt-flag").textContent,cta:document.getElementById("dtToPractice")?document.getElementById("dtToPractice").textContent.trim():"",speak:!!document.getElementById("dtSpeak"),gwExists:!!cv,gwW:cv?Math.round(cv.getBoundingClientRect().width):-1,boxW:Math.round(document.querySelector("#dtBox").getBoundingClientRect().width)};})()');
    check('进入默写默认是「原文」部分：📖 原文 按钮选中，原文面板可见、练习面板隐藏', d0.title && d0.tabs.length === 2 && /^text:📖 原文:true:true$/.test(d0.tabs[0]) && /^practice:✍️ 练习:false:false$/.test(d0.tabs[1]) && d0.textHidden === false && d0.pracHidden === true, d0);
    check('原文部分完整展示题目、作者、全文与注释，楷体大字居中排版，并提供「听原文」「背好了，去默写」', d0.orig === d0.expect && d0.shownTitle.indexOf(d0.title) >= 0 && d0.shownTitle.indexOf('[') >= 0 && /楷体|KaiTi|STKaiti/.test(d0.origFont) && d0.origSize >= 24 && d0.notes === d0.expectNotes && d0.notes >= 1 && d0.meta === d0.expectMeta && /先背一背/.test(d0.flag) && /背好了，去默写/.test(d0.cta) && d0.speak && d0.boxW >= 300, { title: d0.title, shownTitle: d0.shownTitle, origFont: d0.origFont, origSize: d0.origSize, notes: d0.notes, expectNotes: d0.expectNotes, meta: d0.meta, expectMeta: d0.expectMeta });
    check('原文视图下米字格已经挂载但不显示（宽度 0），不会提前占用版面', d0.gwExists && d0.gwW === 0, { gwExists: d0.gwExists, gwW: d0.gwW });
    await shot('dt_01_original');

    /* ---------- 2. 点「背好了，去默写」切到练习：米字格出现，从第 1 个字开始 ---------- */
    await evalJS('document.getElementById("dtToPractice").click()'); await sleep(420);
    const p1 = await evalJS('(function(){var cv=document.querySelector("#cGW .gw-c");var r=cv?cv.getBoundingClientRect():null;return {tabs:[].slice.call(document.querySelectorAll("#tbBody [data-dtview]")).map(function(b){return b.getAttribute("data-dtview")+":"+b.classList.contains("active");}),textHidden:document.querySelector("#tbBody [data-dtpanel=\\"text\\"]").hidden,pracHidden:document.querySelector("#tbBody [data-dtpanel=\\"practice\\"]").hidden,gwW:r?Math.round(r.width):-1,gwH:r?Math.round(r.height):-1,msg:document.querySelector("#cGW .gw-msg").textContent,sub:document.querySelector(".dt-panel-practice .q-sub").textContent,n:window.__dtChars().length,title:document.querySelector(".dt-title").innerText.replace(/\\s+/g," ")};})()');
    check('点「背好了，去默写」切到「练习」：米字格显示出来，状态为写第 1 个字，标题仍保留', p1.tabs.join(',') === 'text:false,practice:true' && p1.textHidden === true && p1.pracHidden === false && p1.gwW >= 200 && p1.gwW === p1.gwH && new RegExp('在米字格里写第 1 / ' + p1.n + ' 个字（已写 0 /').test(p1.msg) && new RegExp('共 ' + p1.n + ' 个字').test(p1.sub) && /想不起来可以切回「原文」/.test(p1.sub) && p1.title.length > 5, p1);
    const chars = await evalJS('window.__dtChars()');
    check('练习覆盖整篇汉字（至少 4 个字），与原文对应', Array.isArray(chars) && chars.length >= 4, chars.join(''));
    await shot('dt_02_practice_start');

    /* ---------- 3. 写对并确认第 1 个字；第 2 个字写一笔 ---------- */
    const ch0 = chars[0], ch1 = chars[1];
    const did0 = await evalJS('(function(){if(!window.__dtChar("#cGW",' + JSON.stringify(ch0) + ',0))return false;var ok=document.querySelector("#cGW #gwOk");if(!ok||ok.disabled)return false;ok.click();return true;})()');
    await sleep(280);
    const did1 = await evalJS('window.__dtStroke("#cGW",' + JSON.stringify(ch1) + ',0)');
    await sleep(280);
    const mid = await evalJS('(function(){var g=document.querySelector("#cGW .gw");var spans=g?[].slice.call(g.querySelectorAll("span")).map(function(s){return s.textContent.trim();}):[];return {ok0:!!document.querySelector("#cGW .gw")&&document.querySelectorAll("#cGW .gw").length===1,gwCount:document.querySelectorAll("#cGW .gw").length,msg:document.querySelector("#cGW .gw-msg").textContent,chips:spans.filter(function(x){return x===' + JSON.stringify(ch0) + ';}).length,hash:window.__dtHash(),okDisabled:document.querySelector("#cGW #gwOk")?document.querySelector("#cGW #gwOk").disabled:null,undoDisabled:document.querySelector("#cGW #gwUndo")?document.querySelector("#cGW #gwUndo").disabled:null};})()');
    check('在练习里写对并确认第 1 个字后，自动推进到第 2 个字；第 2 个字写对 1 笔', did0 && did1 && mid.gwCount === 1 && new RegExp('在米字格里写第 2 / ' + chars.length + ' 个字（已写 1 / ' + (await evalJS('HANZI[' + JSON.stringify(ch1) + '].m.length')) + ' 笔）').test(mid.msg) && mid.chips >= 1 && mid.undoDisabled === false && mid.hash !== 0, { mid, ch0, ch1 });
    await shot('dt_03_practice_written');

    /* ---------- 4. 切回原文：原文可见；米字格及其已写内容原样保留 ---------- */
    await evalJS('document.querySelector("#tbBody [data-dtview=\\"text\\"]").click()'); await sleep(380);
    const backText = await evalJS('(function(){var tP=document.querySelector("#tbBody [data-dtpanel=\\"text\\"]"),pP=document.querySelector("#tbBody [data-dtpanel=\\"practice\\"]");return {tabs:[].slice.call(document.querySelectorAll("#tbBody [data-dtview]")).map(function(b){return b.getAttribute("data-dtview")+":"+b.classList.contains("active");}),textHidden:tP.hidden,pracHidden:pP.hidden,orig:document.getElementById("dtText").innerText.replace(/\\s+/g,""),gwCount:document.querySelectorAll("#cGW .gw").length,msg:document.querySelector("#cGW .gw-msg").textContent,hash:window.__dtHash(),chips:[].slice.call(document.querySelectorAll("#cGW .gw span")).map(function(s){return s.textContent.trim();}).filter(function(x){return x===' + JSON.stringify(ch0) + ';}).length,gwW:Math.round(document.querySelector("#cGW .gw-c").getBoundingClientRect().width)};})()');
    check('点「📖 原文」切回原文：原文面板重新可见，练习面板隐藏', backText.tabs.join(',') === 'text:true,practice:false' && backText.textHidden === false && backText.pracHidden === true && backText.orig.length > 8 && backText.gwW === 0, backText);
    check('切到原文再切回前：米字格 DOM 没有重建，已确认的字、已写的笔画、进度消息和画布像素全部保留', backText.gwCount === 1 && backText.msg === mid.msg && backText.hash === mid.hash && backText.chips === mid.chips, { before: mid, after: backText });
    await shot('dt_04_text_again');

    /* ---------- 5. 再切回练习：内容仍在，可接着写 ---------- */
    await evalJS('document.querySelector("#tbBody [data-dtview=\\"practice\\"]").click()'); await sleep(380);
    const backPrac = await evalJS('(function(){var cv=document.querySelector("#cGW .gw-c");var r=cv.getBoundingClientRect();return {tabs:[].slice.call(document.querySelectorAll("#tbBody [data-dtview]")).map(function(b){return b.getAttribute("data-dtview")+":"+b.classList.contains("active");}),pracHidden:document.querySelector("#tbBody [data-dtpanel=\\"practice\\"]").hidden,gwCount:document.querySelectorAll("#cGW .gw").length,msg:document.querySelector("#cGW .gw-msg").textContent,hash:window.__dtHash(),chips:[].slice.call(document.querySelectorAll("#cGW .gw span")).map(function(s){return s.textContent.trim();}).filter(function(x){return x===' + JSON.stringify(ch0) + ';}).length,w:Math.round(r.width),h:Math.round(r.height),undoDisabled:document.querySelector("#cGW #gwUndo").disabled};})()');
    check('点「✍️ 练习」切回练习：米字格立即可继续写，已确认的字、已写的 1 笔和画布像素与切换前完全一致', backPrac.tabs.join(',') === 'text:false,practice:true' && backPrac.pracHidden === false && backPrac.gwCount === 1 && backPrac.msg === mid.msg && backPrac.hash === mid.hash && backPrac.chips === mid.chips && backPrac.w >= 200 && backPrac.undoDisabled === false, { before: mid, after: backPrac });
    await shot('dt_05_practice_resumed');

    /* ---------- 6. 从断点继续写完：第 2 字补完剩余笔画，其余字逐字写完 → 全对 ---------- */
    const fin = await evalJS('(function(){var chars=window.__dtChars();var root="#cGW";var second=' + JSON.stringify(ch1) + ';if(!window.__dtChar(root,second,1))return {err:"char2 remaining"};var ok=document.querySelector(root+" #gwOk");if(!ok||ok.disabled)return {err:"char2 not done"};ok.click();for(var ci=2;ci<chars.length;ci++){if(!window.__dtChar(root,chars[ci],0))return {err:"no data "+chars[ci],at:ci};var b=document.querySelector(root+" #gwOk");if(!b||b.disabled)return {err:"not done "+chars[ci],at:ci};b.click();}var ck=document.querySelector(root+" #gwCheck");if(!ck)return {err:"no check"};ck.click();return {ok:true,n:chars.length};})()');
    await sleep(450);
    const done = await evalJS('(function(){var fb=document.querySelector("#tbBody .feedback.show");var head=document.querySelector("#tbBody .game-head");return {fb:fb?fb.textContent:"",cls:fb?fb.className:"",head:head?head.innerText.replace(/\\s+/g," "):"",next:!!document.getElementById("cDtNext"),stars:state.stars,hasBox:!!document.getElementById("dtBox")};})()');
    check('从切换后的断点继续写完：第 2 字接着已写的那一笔写完，整篇默写判「默写全对」并加星', fin.ok && fin.n === chars.length && /默写全对/.test(done.fb) && /ok/.test(done.cls) && /答对 1 \/ 1/.test(done.head) && done.next && done.stars >= 1 && !done.hasBox, { fin, done });

    /* ---------- 7. 换一篇：重新默认展示原文，练习从第 1 个字重新开始 ---------- */
    const oldTitle = d0.title;
    await evalJS('document.getElementById("cDtNext").click()'); await sleep(600);
    const next = await evalJS('(function(){var p=TB4A.poems.find(function(x){return document.querySelector(".dt-title").textContent.indexOf(x.title)>=0;});var cv=document.querySelector("#cGW .gw-c");return {title:p.title,tabs:[].slice.call(document.querySelectorAll("#tbBody [data-dtview]")).map(function(b){return b.getAttribute("data-dtview")+":"+b.classList.contains("active");}),textHidden:document.querySelector("#tbBody [data-dtpanel=\\"text\\"]").hidden,pracHidden:document.querySelector("#tbBody [data-dtpanel=\\"practice\\"]").hidden,orig:document.getElementById("dtText").innerText.replace(/\\s+/g,""),expect:p.lines.join(""),msg:document.querySelector("#cGW .gw-msg").textContent,gwW:cv?Math.round(cv.getBoundingClientRect().width):-1,head:document.querySelector("#tbBody .game-head").innerText.replace(/\\s+/g," ")};})()');
    check('点「换一篇」：新诗重新默认「原文」视图、全文对应新诗，成绩统计保留，切到练习会从第 1 个字重新开始', next.title !== oldTitle && next.tabs.join(',') === 'text:true,practice:false' && next.textHidden === false && next.pracHidden === true && next.orig === next.expect && next.gwW === 0 && new RegExp('在米字格里写第 1 / ').test(next.msg) && /答对 1 \/ 1/.test(next.head), { oldTitle, next });
    await shot('dt_06_next_poem_original');

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  await sleep(500); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  console.log(fails ? ('DICTATION VIEWS TEST FAILED ' + fails) : 'DICTATION VIEWS ALL PASS');
  process.exit(fails ? 1 : 0);
})();
