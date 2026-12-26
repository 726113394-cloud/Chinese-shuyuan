/* 🔊 界面按键小音效验收（无头 Edge + CDP，真实鼠标/键盘事件 + 离线渲染波形）
   覆盖：12 种合成音都能离线渲染出非静音波形；真实点击首页卡片、标签页、答题选项、
        作答方式切换、米字格按钮、引导上下步/跳过、设置里开关音效；关掉音效后按键完全静音；
        输入框打字与退格有按键音；自动播放/程序化点击不误触发。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 9900 + Math.floor(Math.random() * 40);
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  const profile = path.join(os.tmpdir(), 'yw_uisfx_cdp_' + PORT + '_' + Date.now());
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
    const waitFor = async (expr, tries, gap) => { for (let i = 0; i < (tries || 100); i++) { await sleep(gap || 100); if (await evalJS(expr).catch(() => false)) return true; } return false; };
    const sfxState = async () => await evalJS('window.ywUiSfx.getState()');
    const resetSfx = async () => await evalJS('window.ywUiSfx.reset()');
    const clickAt = async (x, y) => {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    };
    const clickSel = async sel => {
      const p = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;try{e.scrollIntoView({block:"center",inline:"center"});}catch(x){}var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,top:r.top,left:r.left};})()');
      if (!p || !p.w) throw new Error('找不到可点击元素 ' + sel + ' :: ' + JSON.stringify(p));
      await sleep(120);
      const p2 = await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};})()');
      if (!p2 || p2.x < 0 || p2.y < 0 || p2.x > 390 || p2.y > 844) throw new Error('元素不在视口内 ' + sel + ' :: ' + JSON.stringify(p2));
      await clickAt(p2.x, p2.y);
    };
    const key = async (k, code, vk, text) => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: code, text: text || '', unmodifiedText: text || '', windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
    };

    const url = 'file:///' + FILE.replace(/\\/g, '/');
    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof ywUiSfx !== "undefined" && typeof ywGuide !== "undefined" && typeof jyApp !== "undefined"', 200, 80);

    /* ---------- 1. 引擎就绪与离线渲染：12 种音色都是非静音短音 ---------- */
    const names = ['tap', 'card', 'tab', 'select', 'mode', 'grid', 'guide', 'done', 'soundOn', 'soundOff', 'key', 'keyDel'];
    const st0 = await sfxState();
    check('界面音效引擎就绪：12 种合成音色，初始未创建 AudioContext、未播放任何声音', st0.supported && names.every(n => st0.voices.indexOf(n) >= 0) && st0.ctx === 'none' && st0.total === 0, st0);
    const waves = await evalJS('Promise.all(' + JSON.stringify(names) + '.map(function(n){return ywUiSfx.render(n);}))');
    const silent = waves.filter(w => !w || !(w.peak > 0.03) || !(w.rms > 0.003) || w.peak > 0.98);
    check('离线渲染：12 种音效都有非静音波形且不削波（峰值 0.03–0.98，能量 > 0.003）', waves.length === names.length && silent.length === 0, waves);
    const durMap = {}; waves.forEach(w => { durMap[w.name] = w.dur; });
    check('音效时长克制：按键/标签/打字 ≤ 0.2 秒，奖励/引导 ≤ 0.5 秒', durMap.tap <= 0.2 && durMap.tab <= 0.2 && durMap.grid <= 0.2 && durMap.mode <= 0.2 && durMap.key <= 0.1 && durMap.keyDel <= 0.1 && durMap.guide <= 0.5 && durMap.done <= 0.5, durMap);

    /* ---------- 2. 首次打开：加载屏自动跳过不发声 → 引导自动弹出；真实点击引导按钮 ---------- */
    await evalJS('(function(){var b=document.getElementById("bootScreen");if(b)b.click();})()');
    const opened = await waitFor('window.ywGuide && ywGuide.isOpen()', 120, 100);
    const stBoot = await sfxState();
    check('加载屏跳过与引导自动弹出都是程序触发，不会误出按键音（未创建音频上下文）', opened && stBoot.total === 0 && stBoot.ctx === 'none', stBoot);
    await sleep(450);
    await resetSfx();
    await clickSel('#guideNext'); await sleep(260);
    const gNext = await sfxState();
    check('引导点「下一步」：真实点击立即播放柔和风铃音 guide，AudioContext 已启动', gNext.last && gNext.last.name === 'guide' && gNext.last.via === 'pointer' && gNext.total === 1 && gNext.ctx === 'running', gNext);
    check('引导处于下一步状态（第 2 步 · 教材同步）', await evalJS('ywGuide.getState().step === 1 && ywGuide.isOpen()'), await evalJS('ywGuide.getState()'));
    await clickSel('#guidePrev'); await sleep(260);
    const gPrev = await sfxState();
    check('引导点「上一步」：播放轻标签音 tab，回到第 1 步', gPrev.last && gPrev.last.name === 'tab' && gPrev.total === 2 && (await evalJS('ywGuide.getState().step')) === 0, gPrev);
    await clickSel('#guideSkip'); await sleep(420);
    const gSkip = await sfxState();
    check('引导点「跳过引导」：播放 tab 并关闭引导', gSkip.last && gSkip.last.name === 'tab' && gSkip.total === 3 && (await evalJS('ywGuide.isOpen()')) === false, gSkip);

    /* ---------- 3. 首页卡片 / 标签页 / 返回按钮 ---------- */
    await resetSfx();
    await clickSel('#view-home .card[data-go="pinyin"]'); await sleep(500);
    const sCard = await sfxState();
    check('真实点击首页「拼音认读馆」大卡片：播放温暖木鱼音 card 并进入拼音页', sCard.last && sCard.last.name === 'card' && sCard.counts.card === 1 && sCard.total === 1 && (await evalJS('currentView')) === 'pinyin', sCard);
    await resetSfx();
    await clickSel('#pyTabs [data-tab="train"]'); await sleep(450);
    const sTab = await sfxState();
    const trainOn = await evalJS('document.querySelector("#pyTabs .tab.active").dataset.tab === "train" && document.getElementById("py-train").classList.contains("active")');
    check('真实点击标签页「拼读小火车」：播放短促 tab 音并切到拼读面板', sTab.last && sTab.last.name === 'tab' && sTab.total === 1 && trainOn, sTab);
    await resetSfx();
    await clickSel('#view-pinyin .back-btn'); await sleep(450);
    const sBack = await sfxState();
    check('真实点击「← 书院」返回按钮：播放 tab 音并回到首页', sBack.last && sBack.last.name === 'tab' && sBack.total === 1 && (await evalJS('currentView')) === 'home', sBack);

    /* ---------- 4. 积累与运用：进入、答题选项、作答方式切换、米字格按钮 ---------- */
    await resetSfx();
    await clickSel('#cardJy'); await sleep(450);
    const sJyCard = await sfxState();
    check('真实点击首页「积累与运用」大卡片：播放 card 音并进入专项首页', sJyCard.last && sJyCard.last.name === 'card' && sJyCard.total === 1 && (await evalJS('currentView')) === 'jy' && (await evalJS('jyApp.state.screen')) === 'landing', sJyCard);

    const choiceId = await evalJS('(function(){var q=jyApp.bank.filter(function(x){return x.type==="choice";})[0];return q?q.id:"";})()');
    await evalJS('jyApp.startSession({mode:"practice",title:"音效测试",ids:[' + JSON.stringify(choiceId) + '],sourceKey:"uisfxtest",inputMode:"keyboard"})'); await sleep(550);
    await resetSfx();
    await clickSel('#jyq-0 .jy-opt'); await sleep(300);
    const sOpt = await sfxState();
    check('真实点击选择题选项：播放圆润的「啵」select 音（选项随后正常作答）', sOpt.last && sOpt.last.name === 'select' && sOpt.last.via === 'pointer' && sOpt.total === 1 && await evalJS('document.querySelector("#jyq-0 .jy-opt").classList.contains("sel")'), sOpt);

    await evalJS('jyApp.startSession({mode:"practice",title:"音效测试",ids:["wd3-u1-01"],sourceKey:"uisfxtest",inputMode:"keyboard"})'); await sleep(550);
    await resetSfx();
    await clickSel('[data-jymode="grid"]'); await sleep(550);
    const sMode = await sfxState();
    check('真实点击「✍️ 米字格书写」作答方式按钮：播放一低一高的拨动音 mode，并切到米字格', sMode.last && sMode.last.name === 'mode' && sMode.total === 1 && (await evalJS('jyApp.state.session.inputMode')) === 'grid', sMode);
    const gridCls = await evalJS('(function(){var out={};["#gwOk","#gwUndo","#gwUndoChar"].forEach(function(s){var e=document.querySelector(".jy-gridpad "+s);if(e)out[s]=ywUiSfx.classify(e);});return out;})()');
    check('米字格操作按钮（确认这个字 / 撤回一笔 / 撤回整字）统一归类为毛笔木桌音 grid', gridCls['#gwOk'] === 'grid' && gridCls['#gwUndo'] === 'grid' && gridCls['#gwUndoChar'] === 'grid', gridCls);

    /* 真实鼠标在米字格里写对第一笔「奇」的第一笔，然后真实点击变为可用的「撤回一笔」 */
    await evalJS('(function(){var c=document.querySelector(".jy-gridpad .gw-c");c.scrollIntoView({block:"center"});})()'); await sleep(350);
    const pts = await evalJS('(function(){var cv=document.querySelector(".jy-gridpad .gw-c");var r=cv.getBoundingClientRect();return HANZI["奇"].m[0].map(function(p){return {x:r.left+p[0]/1024*r.width,y:r.top+(900-p[1])/1024*r.height};});})()');
    await resetSfx();
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pts[0].x, y: pts[0].y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pts[0].x, y: pts[0].y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i < pts.length; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pts[i].x, y: pts[i].y, button: 'left', buttons: 1 }); await sleep(12); }
    const lastPt = pts[pts.length - 1];
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: lastPt.x, y: lastPt.y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(350);
    const afterStroke = await evalJS('(function(){var u=document.querySelector(".jy-gridpad #gwUndo");return {undis:u?u.disabled:null,undoCls:u?ywUiSfx.classify(u):"",strokes:document.querySelector(".jy-gridpad .gw-c")?true:false,msg:(document.querySelector(".jy-gridpad .gw-msg")||{}).textContent||""};})()');
    const stStroke = await sfxState();
    check('在米字格画布上动笔写第一笔：画布落笔本身不误出按钮音；写对后「撤回一笔」变为可用', afterStroke.undis === false && afterStroke.undoCls === 'grid' && stStroke.total === 0, { afterStroke, stStroke });
    await resetSfx();
    await clickSel('.jy-gridpad #gwUndo'); await sleep(350);
    const sGrid = await sfxState();
    check('真实点击米字格「撤回一笔」：播放温润木质的 grid 按键音并真的撤回笔画', sGrid.last && sGrid.last.name === 'grid' && sGrid.total === 1 && (await evalJS('document.querySelector(".jy-gridpad #gwUndo").disabled')) === true, sGrid);

    /* 用既有笔迹模拟器把「奇观」整词写完（合成事件不算真实操作，不应出声），再核对最后出现的「检验」按钮也归类 grid */
    await resetSfx();
    await evalJS('(function(){' +
      'window.__uisfxFire=function(root,pts){function c(){return document.querySelector(root+" .gw-c");}function fire(type,p){var el=c();var r=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent(type,{clientX:r.left+p[0]*r.width,clientY:r.top+p[1]*r.height,pointerId:1,bubbles:true,cancelable:true}));}fire("pointerdown",pts[0]);for(var i=1;i<pts.length;i++)fire("pointermove",pts[i]);fire("pointerup",pts[pts.length-1]);};' +
      'window.__uisfxTrace=function(root,word){var chars=Array.from(word).filter(function(c){return /[\\u4e00-\\u9fff]/.test(c);});for(var ci=0;ci<chars.length;ci++){var d=HANZI[chars[ci]];for(var si=0;si<d.m.length;si++){window.__uisfxFire(root,d.m[si].map(function(p){return [p[0]/1024,(900-p[1])/1024];}));}var okB=document.querySelector(root+" #gwOk");if(!okB||okB.disabled)return false;okB.click();}var ck=document.querySelector(root+" #gwCheck");if(!ck)return false;ck.click();return true;}' +
      '})()');
    const traced = await evalJS('window.__uisfxTrace("#jyq-0 .jy-gridpad", "奇观")'); await sleep(350);
    const afterTrace = await evalJS('(function(){var ck=document.querySelector(".jy-gridpad #gwCheck");return {ck:!!ck,cls:ck?ywUiSfx.classify(ck):"",note:(document.querySelector(".jy-gridpad-note")||{}).textContent||""};})()');
    const stTrace = await sfxState();
    check('米字格「检验」按钮归类 grid；合成笔迹与程序化点击写完「奇观」不误触发真实按键音', traced && afterTrace.ck && afterTrace.cls === 'grid' && stTrace.total === 0 && /写完了：奇观/.test(afterTrace.note), { traced, afterTrace, stTrace });

    /* ---------- 5. 键盘输入框：打字、退格、手机/输入法补字 ---------- */
    await evalJS('jyApp.startSession({mode:"practice",title:"音效测试",ids:["wd3-u1-01"],sourceKey:"uisfxtest",inputMode:"keyboard"})'); await sleep(500);
    await evalJS('(function(){var i=document.querySelector("#jyq-0 .jy-in");i.focus();})()'); await sleep(200);
    await resetSfx();
    await key('q', 'KeyQ', 81, 'q'); await sleep(160);
    const sKey = await sfxState();
    check('键盘输入框打字母 q：播放轻轻的打字音 key，输入框收到 q', sKey.last && sKey.last.name === 'key' && sKey.last.via === 'type' && sKey.last.key === 'q' && sKey.total === 1 && (await evalJS('document.querySelector("#jyq-0 .jy-in").value')) === 'q', sKey);
    await key('Backspace', 'Backspace', 8); await sleep(160);
    const sDel = await sfxState();
    check('按退格键：播放低一点的退格音 keyDel，输入框清空', sDel.last && sDel.last.name === 'keyDel' && sDel.last.via === 'type' && sDel.last.key === 'Backspace' && sDel.total === 2 && (await evalJS('document.querySelector("#jyq-0 .jy-in").value')) === '', sDel);
    await sleep(90);
    await send('Input.insertText', { text: '奇' }); await sleep(200);
    const sIns = await sfxState();
    check('没有逐键 keydown 的输入（手机虚拟键盘 / 输入法上屏 / 粘贴）：用 input 事件补一声 key', sIns.last && sIns.last.name === 'key' && sIns.last.via === 'type' && /insert|insertText/.test(sIns.last.key) && sIns.total === 3 && (await evalJS('document.querySelector("#jyq-0 .jy-in").value')) === '奇', sIns);

    /* ---------- 6. 设置里的音效开关：关闭后按键全静音、打开恢复，并有开/关提示音 ---------- */
    await evalJS('openSettings()'); await sleep(300);
    await resetSfx();
    await clickSel('#setSound button[data-v="off"]'); await sleep(260);
    const sOff = await sfxState();
    check('设置里点「关」：先给一声下行提示音 soundOff，音效状态变为关闭并保存', sOff.last && sOff.last.name === 'soundOff' && sOff.on === false && sOff.total === 1 && (await evalJS('state.sound === false && JSON.parse(localStorage.getItem("ywState.v1")||"{}").sound === false')), sOff);
    await resetSfx();
    await clickSel('#setClose'); await sleep(300);
    const sMute = await sfxState();
    check('音效关闭后真实点击「关闭」按钮：完全静音（播放次数 0、被拦截 1 次）且设置面板关闭', sMute.total === 0 && sMute.blocked === 1 && (await evalJS('document.getElementById("setMask").hidden')) === true, sMute);
    await evalJS('openSettings()'); await sleep(300);
    await resetSfx();
    await clickSel('#setSound button[data-v="on"]'); await sleep(280);
    const sOn = await sfxState();
    check('设置里点「开」：给一声上行提示音 soundOn，音效恢复并保存', sOn.last && sOn.last.name === 'soundOn' && sOn.on === true && sOn.total === 1 && (await evalJS('state.sound === true && JSON.parse(localStorage.getItem("ywState.v1")||"{}").sound === true')), sOn);
    await resetSfx();
    await clickSel('#setClose'); await sleep(300);
    const sResume = await sfxState();
    check('重新打开音效后真实点击「关闭」按钮：恢复普通轻音 tap', sResume.last && sResume.last.name === 'tap' && sResume.total === 1 && sResume.blocked === 0, sResume);

    /* ---------- 7. 程序化点击 / 合成事件不发声；键盘 Enter 激活按钮有音 ---------- */
    await resetSfx();
    await evalJS('document.querySelector("#guideLayer") && ywUiSfx.play("tap")'); await sleep(160);
    const sApi = await sfxState();
    await resetSfx();
    await evalJS('document.querySelector("#view-home .card").click()'); await sleep(300);
    const sProg = await sfxState();
    check('程序化 .click()（如评测脚本、引导自动跳转）不触发按键音；只有真实操作才发声', sApi.total === 1 && sApi.last.via === 'api' && sProg.total === 0 && sProg.blocked === 0, { sApi, sProg });

    const beforeCtl = (await sfxState()).total;
    await evalJS('document.getElementById("homeFab").focus()'); await sleep(120);
    await key('Enter', 'Enter', 13, '\r'); await sleep(350);
    const sEnter = await sfxState();
    check('键盘聚焦左下角菜单按钮按 Enter：浏览器补发 click 也能播放对应轻音（.home-fab → tab）并打开抽屉', sEnter.total === beforeCtl + 1 && sEnter.last.name === 'tab' && sEnter.last.via === 'keyboard' && (await evalJS('document.body.classList.contains("side-open")')) === true, sEnter);

    check('全程无脚本报错', errors.length === 0, errors);
    const finalState = await sfxState();
    console.log('SUMMARY ' + JSON.stringify({ total: finalState.total, counts: finalState.counts, ctx: finalState.ctx, errors: finalState.errors }));
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  await sleep(600); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  console.log(fails ? ('UI SFX TEST FAILED ' + fails) : 'UI SFX TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
