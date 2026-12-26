/* ✍️ 米字格笔顺识别「不卡死」验收（无头 Edge + CDP，真实指针事件）
   覆盖：①新形状判定 StrokeMatch 接入，点画轻点一下能认、写小写短/手抖/弯曲能认、整体自然手写通过；
        ②写字过程中画布不重建（手指不丢点）；③写错顺序会明确提示“这一笔像是第几笔，先写第几笔”并计入错误次数；
        ④连错 3 次仍照常出示答案，描红模式容错更大；⑤写字台「笔顺跟写」起点/笔道/收笔放宽后，歪着描也能过，
        但只描一小段或离红点太远仍会被拒绝。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9940 + Math.floor(Math.random() * 30), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_grid_fuzzy_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_gridfuzzy_cdp_' + PORT + '_' + Date.now());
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
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof GridWrite === "object" && typeof StrokeMatch === "object" && typeof trace !== "undefined" && typeof ywGuide !== "undefined"', 200, 80);
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()');
    await sleep(900);

    check('新笔顺判定 StrokeMatch 已加载并接入页面', await evalJS('!!(window.StrokeMatch && StrokeMatch.judge && StrokeMatch.score && GridWrite && GridWrite.mount)'));

    /* ---------- 注入：在页内直接挂一个米字格组件，并生成自然手写笔迹 ---------- */
    await evalJS('(function(){' +
      'window.__gfMount=function(ch){var old=document.getElementById("gfHost");if(old)old.remove();var h=document.createElement("div");h.id="gfHost";h.style.cssText="position:fixed;left:4px;top:4px;width:380px;z-index:99999;background:#fffdf7;padding:4px;border:1px solid #ccc";document.body.appendChild(h);window.__gfDone=null;window.__gfInfo=null;GridWrite.mount(h,ch,{onDone:function(ok,text,info){window.__gfDone={ok:ok,txt:text,info:info};}});return {canvas:!!h.querySelector(".gw-c"),msg:h.querySelector(".gw-msg").textContent,rect:h.querySelector(".gw-c").getBoundingClientRect().toJSON()};};' +
      'window.__gfData=function(ch){var d=(typeof HANZI!=="undefined"&&HANZI[ch])||window.__HANZI4A&&window.__HANZI4A[ch];return d||null;};' +
      'window.__gfNorm=function(p){return [p[0]/1024,(900-p[1])/1024];};' +
      /* 把中线按 16 单位加密后加平滑抖动（模拟手指/触控笔真实手写） */
      'window.__gfMake=function(ch,si,mode){var d=window.__gfData(ch),m=d.m[si],i,k;var out=[];' +
        'function dens(arr,step){var o=[arr[0].slice()];for(i=1;i<arr.length;i++){var a=arr[i-1],b=arr[i],dd=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(dd/step));for(k=1;k<=n;k++)o.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);}return o;}' +
        'if(mode==="exact")return m.map(window.__gfNorm);' +
        'if(mode==="tap"){var p=m[Math.floor(m.length/2)];return [window.__gfNorm([p[0]+6,p[1]-5])];}' +
        'var pts=dens(m,16);' +
        'if(mode==="jitter"){out=pts.map(function(p,idx){var t=idx/Math.max(1,pts.length-1);return [p[0]+Math.sin(idx*1.9+t*4)*26+Math.cos(idx*2.7)*14,p[1]+Math.cos(idx*2.3+t*5)*24+Math.sin(idx*1.3)*12];});}' +
        'else if(mode==="tiny"){out=pts.map(function(p,idx){var t=idx/Math.max(1,pts.length-1),s=0.45;return [512+(p[0]-512)*s+18+Math.sin(idx*1.7)*7,450+(p[1]-450)*s-12+Math.cos(idx*2.1)*7];});}' +
        'else if(mode==="shifted"){var sh=(mode==="shifted")?[300,330]:[0,0];out=pts.map(function(p){return [p[0]-sh[0],p[1]-sh[1]];});}' +
        'else out=pts.map(function(p){return p.slice();});' +
        'return out.map(window.__gfNorm);};' +
      /* 用同一个画布元素派发按下→移动→抬起，并报告移动过程中画布有没有被重建 */
      'window.__gfStroke=function(root,pts,ptrType){var el=document.querySelector(root+" .gw-c");if(!el)return {err:"no canvas"};var r=el.getBoundingClientRect();var sameDuring=true;function fire(type,p){el.dispatchEvent(new PointerEvent(type,{clientX:r.left+p[0]*r.width,clientY:r.top+p[1]*r.height,pointerId:7,pointerType:ptrType||"touch",isPrimary:true,bubbles:true,cancelable:true,buttons:type==="pointerup"?0:1}));}fire("pointerdown",pts[0]);for(var i=1;i<pts.length;i++){fire("pointermove",pts[i]);if(document.querySelector(root+" .gw-c")!==el)sameDuring=false;}fire("pointerup",pts[pts.length-1]);return {sameDuring:sameDuring,canvasSameEl:document.querySelector(root+" .gw-c")===el};};' +
      'window.__gfState=function(root){var h=document.querySelector(root);var ok=document.getElementById("gwOk");var undo=document.getElementById("gwUndo");return {msg:h.querySelector(".gw-msg").textContent,err:h.querySelector(".gw-err")?h.querySelector(".gw-err").textContent:"",tip:h.querySelector(".gw-tip")?h.querySelector(".gw-tip").textContent:"",ghost:!!h.querySelector(".gw-ghost"),okDisabled:ok?ok.disabled:null,undoDisabled:undo?undo.disabled:null,check:!!h.querySelector("#gwCheck")};};' +
      '})()');

    /* ---------- 1. 「门」：点画轻点 + 手抖长笔画 + 写小写短的折钩，完整自然手写一遍 ---------- */
    const m0 = await evalJS('window.__gfMount("门")');
    check('米字格「门」正常挂载（3 笔：点、竖、横折钩）', m0.canvas && /在米字格里写第 1 \/ 1 个字（已写 0 \/ 3 笔）/.test(m0.msg) && await evalJS('window.__gfData("门").m.length') === 3 && m0.rect.width > 100, m0);
    const beforeTap = await evalJS('document.querySelector("#gfHost .gw-c").toDataURL().length');
    /* 第 1 笔「点」：轻点一下（只有按下+抬起，没有移动） */
    const tap = await evalJS('(function(){var pts=__gfMake("门",0,"tap");var r=__gfStroke("#gfHost",pts,"touch");var st=__gfState("#gfHost");return {n:pts.length,r:r,st:st,urlLen:document.querySelector("#gfHost .gw-c").toDataURL().length};})()');
    check('点画轻点一下就能认：第 1 笔「点」只按下+抬起（没有拖动）也通过，已写 1 / 3 笔', tap.n === 1 && tap.st.msg.indexOf('已写 1 / 3 笔') >= 0 && tap.st.err === '' && tap.st.okDisabled === true && tap.st.undoDisabled === false, tap);
    check('轻点认下后米字格里真的留下了一个点（画布像素有变化）', tap.urlLen !== beforeTap, { before: beforeTap, after: tap.urlLen });
    await shot('fuzzy_01_dot_tapped');
    /* 第 2 笔「竖」：手指写歪、手抖（平滑摆动 ±26 + 高频 ±14），用触摸指针事件，移动中画布不重建 */
    const s2 = await evalJS('(function(){var pts=__gfMake("门",1,"jitter");var r=__gfStroke("#gfHost",pts,"touch");var st=__gfState("#gfHost");return {pts:pts.length,r:r,st:st};})()');
    check('手抖的「竖」能认：笔迹左右摆动仍通过，已写 2 / 3 笔，且写字过程中画布没有被重建（手指不丢点）', s2.pts > 10 && s2.r.sameDuring === true && s2.st.msg.indexOf('已写 2 / 3 笔') >= 0 && s2.st.err === '', s2);
    /* 第 3 笔「横折钩」：整字写小（缩到 45% 并略偏左上）且带轻微手抖 */
    const s3 = await evalJS('(function(){var pts=__gfMake("门",2,"tiny");var r=__gfStroke("#gfHost",pts,"touch");var st=__gfState("#gfHost");return {pts:pts.length,r:r,st:st};})()');
    check('写小写短的「横折钩」能认：缩到 45% 大小、略偏左上仍通过，整字 3 笔全对', s3.pts > 10 && s3.st.msg.indexOf('✅ 这一字的笔顺全对') >= 0 && s3.st.okDisabled === false && s3.st.err === '', s3);
    await shot('fuzzy_02_men_done');
    await evalJS('document.getElementById("gwOk").click()'); await sleep(220);
    const fin1 = await evalJS('__gfState("#gfHost")');
    await evalJS('document.getElementById("gwCheck").click()'); await sleep(220);
    const done1 = await evalJS('window.__gfDone');
    check('点「确认这个字」→「检验」：自然手写的「门」判为全对且没有看答案（helped=false）', /全部写完了，点「检验」对答案/.test(fin1.msg) && fin1.check && done1 && done1.ok === true && done1.txt === '门' && done1.info && done1.info.helped === false, { fin1, done1 });

    /* ---------- 1b. 把字写小但笔顺正确：三笔都应按顺序认下，不能被冤枉成“写错顺序” ---------- */
    await evalJS('window.__gfMount("三")'); await sleep(120);
    const tinyRun = await evalJS('(function(){var log=[];for(var i=0;i<3;i++){var pts=__gfMake("三",i,"tiny");var r=__gfStroke("#gfHost",pts,"touch");var st=__gfState("#gfHost");log.push({msg:st.msg,err:st.err,ok:st.okDisabled});}return {log:log};})()');
    check('字写小但笔顺正确不会被冤枉成写错顺序：「三」整字缩到 45% 加轻微手抖，按第 1→2→3 笔写全部认下并全对', tinyRun.log[0].msg.indexOf('已写 1 / 3 笔') >= 0 && tinyRun.log[1].msg.indexOf('已写 2 / 3 笔') >= 0 && tinyRun.log[2].msg.indexOf('✅ 这一字的笔顺全对') >= 0 && tinyRun.log[2].ok === false && tinyRun.log.every(function (x) { return x.err === ''; }), tinyRun);
    await shot('fuzzy_02b_tiny_san_ok');

    /* ---------- 2. 写错顺序：笔顺仍要按顺序，但会明确告诉学生写的是第几笔 ---------- */
    await evalJS('window.__gfMount("三")'); await sleep(120);
    const ord1 = await evalJS('(function(){var pts=__gfMake("三",1,"exact");var r=__gfStroke("#gfHost",pts,"mouse");var st=__gfState("#gfHost");return {r:r,st:st};})()');
    check('把第 2 笔先写了：不算通过，提示「这一笔像是第 2 笔哦！笔顺要按顺序来，现在先写第 1 笔」并计入 1 次错误', ord1.st.msg.indexOf('已写 0 / 3 笔') >= 0 && ord1.st.err.indexOf('这一笔像是第 2 笔哦！笔顺要按顺序来，现在先写第 1 笔') >= 0 && ord1.st.err.indexOf('还可以试 2 次') >= 0 && /已经错了 1 次/.test(ord1.st.tip) && ord1.st.okDisabled === true, ord1);
    /* 再乱写一笔（底边横线，位置完全不对）→ 通用提示，错误次数累加 */
    const junk = await evalJS('(function(){var r=__gfStroke("#gfHost",[[0.88,0.88],[0.64,0.88],[0.40,0.88],[0.15,0.88]],"mouse");return {r:r,st:__gfState("#gfHost")};})()');
    check('位置完全对不上的乱笔画仍会被拒：提示「这一笔还没认出来」，还可以试 1 次，已错 2 次', junk.st.msg.indexOf('已写 0 / 3 笔') >= 0 && junk.st.err.indexOf('这一笔还没认出来') >= 0 && junk.st.err.indexOf('位置或走向和现在要写的第 1 笔对不上') >= 0 && junk.st.err.indexOf('还可以试 1 次') >= 0 && /已经错了 2 次/.test(junk.st.tip) && !junk.st.ghost, junk);
    /* 第 3 次仍乱写 → 照常出示答案并进入描红 */
    const junk2 = await evalJS('(function(){var r=__gfStroke("#gfHost",[[0.88,0.88],[0.64,0.88],[0.40,0.88],[0.15,0.88]],"mouse");return {st:__gfState("#gfHost")};})()');
    check('错满 3 次照常出示答案并进入照着笔顺描模式（错序也算一次）', junk2.st.ghost && /答案已出示：照着橙色笔顺描/.test(junk2.st.msg) && /答案和笔顺已经给你啦/.test(junk2.st.err), junk2);
    await shot('fuzzy_03_wrong_order_hint');
    /* ---------- 3. 描红模式：手抖偏一点也能描过 ---------- */
    const gd = await evalJS('(function(){var pts=__gfMake("三",0,"shifted");var r=__gfStroke("#gfHost",pts,"touch");var st=__gfState("#gfHost");return {r:r,st:st};})()');
    check('描红模式容错更大：沿着橙色笔顺描但整体偏了约 450 单位（手抖/没对准中线），第 1 笔仍算描过', gd.st.msg.indexOf('第 2 / 3 笔') >= 0 && /答案已出示：照着橙色笔顺描/.test(gd.st.msg) && gd.st.err === '', gd);

    /* ---------- 4. 写字台「笔顺跟写」：歪着描/起点偏一点/轻点短画都能过，不认真描仍会被拒 ---------- */
    await evalJS('(function(){var h=document.getElementById("gfHost");if(h)h.remove();showView("write");})()'); await sleep(450);
    await evalJS('document.querySelector("#wrGrid .char-cell[data-c=\\"书\\"]").click()'); await sleep(450);
    const tr0 = await evalJS('({char:trace&&trace.char,total:trace&&trace.total,prog:document.getElementById("traceProg")?document.getElementById("traceProg").textContent:"",svgRect:(function(){var s=document.getElementById("traceSvg");if(!s)return null;var r=s.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)];})()})');
    check('进入写字台「书」的笔顺跟写（4 笔，田字格/米字格已显示）', tr0.char === '书' && tr0.total === 4 && /第 1 笔 \/ 共 4 笔/.test(tr0.prog) && tr0.svgRect && tr0.svgRect[0] > 100, tr0);
    await evalJS('(function(){' +
      'window.__gfTraceRun=function(offsetDist){var log=[];var guard=0;' +
        'while(trace&&!trace.done&&guard++<12){var svg=document.getElementById("traceSvg");var m=trace.medians[trace.cur];var i,total=0,d=0;for(i=1;i<m.length;i++)total+=Math.hypot(m[i][0]-m[i-1][0],m[i][1]-m[i-1][1]);' +
          'var fire=function(type,p){var r=svg.getBoundingClientRect();svg.dispatchEvent(new PointerEvent(type,{clientX:r.left+p[0]/1024*r.width,clientY:r.top+p[1]/1024*r.height,pointerId:9,pointerType:"touch",isPrimary:true,bubbles:true,cancelable:true,buttons:type==="pointerup"?0:1}));};' +
          'if(total<175){var a=m[0],b=m[m.length-1],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;var tap=[b[0]+dx/l*80,b[1]+dy/l*80];fire("pointerdown",tap);fire("pointerup",tap);}' +
          'else{var mid=m[Math.floor(m.length/2)],vx=512-mid[0],vy=512-mid[1],vl=Math.hypot(vx,vy)||1,ox=vx/vl*offsetDist,oy=vy/vl*offsetDist;var pts=[];for(i=1;i<m.length;i++){var p=m[i-1],q=m[i],dd=Math.hypot(q[0]-p[0],q[1]-p[1]),n=Math.max(1,Math.round(dd/24));for(var k=0;k<n;k++)pts.push([p[0]+(q[0]-p[0])*k/n+ox,p[1]+(q[1]-p[1])*k/n+oy]);}pts.push([m[m.length-1][0]+ox,m[m.length-1][1]+oy]);fire("pointerdown",pts[0]);for(i=1;i<pts.length;i++)fire("pointermove",pts[i]);fire("pointerup",pts[pts.length-1]);}' +
          'log.push({cur:trace.cur,hints:trace.hints,done:trace.done});}' +
        'return {done:trace.done,hints:trace.hints,cur:trace.cur,total:trace.total,tip:trace.tipMsg,donePanel:!!document.querySelector(".trace-done"),doneTxt:document.querySelector(".trace-done")?document.querySelector(".trace-done h4").textContent:"",log:log};};' +
      '})()');
    const trRun = await evalJS('window.__gfTraceRun(200)');
    await sleep(250);
    check('写字台笔顺跟写容错：每一笔都偏着中线约 200 单位描（起点离红点约 200）、短点画轻点一下，4 笔全部写对且 0 次提示', trRun.done === true && trRun.hints === 0 && trRun.cur === 4 && trRun.total === 4 && trRun.donePanel && /写完啦/.test(trRun.doneTxt) && trRun.log.length === 4 && trRun.log.every(x => x.hints === 0), trRun);
    await shot('fuzzy_04_trace_done');
    /* 不认真描仍会被拒：重写一遍，第一笔只描 30% 就松手 */
    await evalJS('document.getElementById("traceAgain").click()'); await sleep(350);
    const trBad = await evalJS('(function(){var svg=document.getElementById("traceSvg");var m=trace.medians[0];var i,total=0;for(i=1;i<m.length;i++)total+=Math.hypot(m[i][0]-m[i-1][0],m[i][1]-m[i-1][1]);var want=total*0.3,acc=0,pts=[m[0].slice()];for(i=1;i<m.length&&acc<want;i++){var p=m[i-1],q=m[i],d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(acc+d>want){var t=(want-acc)/d;pts.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);acc=want;break;}pts.push(q.slice());acc+=d;}function fire(type,p){var r=svg.getBoundingClientRect();svg.dispatchEvent(new PointerEvent(type,{clientX:r.left+p[0]/1024*r.width,clientY:r.top+p[1]/1024*r.height,pointerId:9,pointerType:"touch",isPrimary:true,bubbles:true,cancelable:true,buttons:type==="pointerup"?0:1}));}fire("pointerdown",pts[0]);for(i=1;i<pts.length;i++)fire("pointermove",pts[i]);fire("pointerup",pts[pts.length-1]);return {done:trace.done,cur:trace.cur,hints:trace.hints,completed:trace.completed.slice(),tip:trace.tipMsg};})()');
    check('写字台仍不放水：第一笔只描了 30% 就松手 → 不算过，提示「差一点就描准啦」并记 1 次提示', trBad.done === false && trBad.cur === 0 && trBad.hints === 1 && trBad.completed.every(x => !x) && /差一点就描准啦/.test(trBad.tip), trBad);
    const trFar = await evalJS('(function(){var svg=document.getElementById("traceSvg");var m=trace.medians[trace.cur];var p=[m[0][0]+260,m[0][1]+260];var r=svg.getBoundingClientRect();svg.dispatchEvent(new PointerEvent("pointerdown",{clientX:r.left+p[0]/1024*r.width,clientY:r.top+p[1]/1024*r.height,pointerId:9,pointerType:"touch",isPrimary:true,bubbles:true,cancelable:true,buttons:1}));return {drawing:trace.drawing,hints:trace.hints,tip:trace.tipMsg,cur:trace.cur};})()');
    check('起点离红点太远（约 368 单位）仍会被拒：提示从红点附近下笔，且不会开始画', trFar.drawing === false && trFar.cur === 0 && /从红点附近下笔/.test(trFar.tip), trFar);

    check('全程无脚本报错', errors.length === 0, errors.slice(0, 6));
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) {
    fails++; console.log('ERROR ' + (e && e.stack || e));
  } finally {
    try { child.kill(); } catch (e) {}
    await sleep(900);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch (e) {}
  }
  console.log(fails ? ('FAILED ' + fails) : 'GRID FUZZY ALL PASS');
  process.exit(fails ? 1 : 0);
})();
