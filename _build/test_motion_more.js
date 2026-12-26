/* ✨ 扩展动效覆盖验收（无头 Edge + CDP，标准动效 fx-2）
   覆盖：侧边栏头部/印章/菜单项错峰；设置弹窗逐行出现；密码门锁头与数字键逐键弹入；
        积累与运用首页标题/胶囊/十入口/八单元按钮；答题页题卡/选项/米字格；教材同步选项、
        写字格与字级芯片；拼音卡与诗词卡/诗句；默写原文纸张与逐行、注释、按钮；
        非 .btn 控件（作答方式按钮）真实按下也有涟漪；动效关闭/简约不播放新动效。 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname, ROOT = path.join(DIR, '..'), FILE = path.join(ROOT, '语文练习站台.html');
const PORT = 10040 + Math.floor(Math.random() * 20), SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'yw_motion_shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJSON(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
let fails = 0;
function check(name, cond, extra) { if (!cond) { fails++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } else console.log('PASS ' + name); }
(async function () {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const profile = path.join(os.tmpdir(), 'yw_motion_cdp_' + PORT + '_' + Date.now());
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
    const css = async sel => await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;var c=getComputedStyle(e);return {name:c.animationName,dur:c.animationDuration,delay:c.animationDelay,timing:c.animationTimingFunction,fill:c.animationFillMode,transform:c.transform,opacity:c.opacity};})()');
    const rectCenter = async sel => await evalJS('(function(){var e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()');
    const url = 'file:///' + FILE.replace(/\\/g, '/');
    await send('Page.enable'); await send('Runtime.enable');
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete" && typeof ywFx !== "undefined" && typeof ywGuide !== "undefined" && typeof jyApp !== "undefined"', 300, 80);
    await evalJS('(function(){ if(window.ywGuide) ywGuide.skip(); var b=document.getElementById("bootScreen"); if(b) b.click(); })()');
    await sleep(900);
    const base = await evalJS('({motion:ywFx.getState().motion,fx:document.documentElement.className})');
    check('默认标准动效 fx-2 生效，音乐/引导各模块共存', base.motion === 2 && /(^| )fx-2( |$)/.test(base.fx), base);

    /* ---------- 1. 侧边栏：头部 / 印章 / 两个菜单项错峰入场 ---------- */
    await evalJS('document.getElementById("homeFab").click()'); await sleep(120);
    const sbHead = await css('.side-head'), sbSeal = await css('.side-seal'), sb1 = await css('#sideHome'), sbPl = await css('#sidePlaylist'), sb2 = await css('#sideSettings'), sbFoot = await css('.side-foot');
    check('侧边栏展开：头部淡入、印章弹入，三个菜单项从左侧错峰滑入（0.04s / 0.09s / 0.14s），底部说明稍后淡入', sbHead && sbHead.name === 'mmRiseSm' && sbSeal && sbSeal.name === 'mmPopIn' && sb1 && sb1.name === 'mmSideItemIn' && sb1.delay === '0.04s' && sbPl && sbPl.name === 'mmSideItemIn' && sbPl.delay === '0.09s' && sb2 && sb2.name === 'mmSideItemIn' && sb2.delay === '0.14s' && sbFoot && sbFoot.name === 'mmRiseSm' && sbFoot.delay === '0.17s', { sbHead, sbSeal, sb1, sbPl, sb2, sbFoot });
    await sleep(420);

    /* ---------- 2. 设置弹窗：每行轻快错峰出现；密码门锁头与数字键逐键出现 ---------- */
    await evalJS('document.getElementById("sideSettings").click()'); await sleep(140);
    const stTitle = await css('#setTitle'), stMusic = await css('.set-music-row'), stBar = await css('#musicBar'), stSound = await css('#setSound').catch(() => null);
    const rowNames = await evalJS('(function(){var m=document.querySelector("#setMask .modal");return [].slice.call(m.children).slice(0,9).map(function(e,i){return i+":"+getComputedStyle(e).animationName+"@"+getComputedStyle(e).animationDelay;});})()');
    check('站台设置弹窗：标题、背景音乐行、播放器控制条、音效行等逐项错峰淡入（各行延迟递增）', stTitle && stTitle.name === 'mmRiseSm' && stMusic && stMusic.name === 'mmRiseSm' && stMusic.delay === '0.02s' && stBar && stBar.name === 'mmRiseSm' && stBar.delay === '0.04s' && rowNames.length >= 6 && rowNames.every(x => /mmRiseSm/.test(x)) && rowNames[4].indexOf('@0.08s') >= 0 && rowNames[8].indexOf('@0.16s') >= 0, { stTitle, stMusic, stBar, rowNames });
    await sleep(500); await evalJS('document.getElementById("setClose").click()'); await sleep(250);
    await evalJS('jyEnter()'); await sleep(650);
    await evalJS('jyApp.lockTeacher(); document.getElementById("jyTeacherPick").click()'); await sleep(250);
    const pinLock = await css('.tpin-lock'), pinKey1 = await css('.tpin-pad button:nth-child(1)'), pinKey9 = await css('.tpin-pad button:nth-child(9)'), pinLast = await css('.tpin-pad button:nth-child(12)'), pinBtns = await css('.tpin-btns'), pinHint = await css('.tpin-hint'), lockIcon = await css('.tpin-lock .tpin-lock') ;
    check('老师密码门：锁头弹入、数字键逐键落下（第 1 键 0.04s 到第 12 键 0.15s 递增），按钮区与提示稍后淡入', pinLock && pinLock.name === 'mmPopIn' && pinKey1 && pinKey1.name === 'mmOptIn' && pinKey1.delay === '0.04s' && pinKey9 && pinKey9.delay === '0.12s' && pinLast && pinLast.delay === '0.15s' && pinBtns && pinBtns.name === 'mmRiseSm' && pinBtns.delay === '0.16s' && pinHint && pinHint.name === 'mmRiseSm' && pinHint.delay === '0.18s', { pinLock, pinKey1, pinKey9, pinLast, pinBtns, pinHint });
    await shot('mm_01_teacher_pin_anim');
    await sleep(450); await evalJS('document.getElementById("tPinCancel").click()'); await sleep(300);

    /* ---------- 3. 积累与运用首页：标题、胶囊、十个自练入口、八个单元按钮逐项入场 ---------- */
    const jyHero = await css('#view-jy .jy-hero h2'), jyP = await css('#view-jy .jy-hero p'), jyPill1 = await css('#view-jy .jy-pill:nth-child(1)'), jyPill4 = await css('#view-jy .jy-pill:nth-child(4)');
    const jyQuick1 = await css('#jyBody .jy-quick-grid .jy-quick:nth-child(1)'), jyQuick10 = await css('#jyBody .jy-quick-grid .jy-quick:nth-child(10)');
    const jyChip1 = await css('#jyBody .jy-wordunits .jy-wordchip:nth-child(1)'), jyChip8 = await css('#jyBody .jy-wordunits .jy-wordchip:nth-child(8)');
    const jyHead = await css('.jy-paper-card .jy-card-head');
    check('积累与运用首页：标题上浮、简介淡入、四个胶囊弹入（0.07→0.16s）', jyHero && jyHero.name === 'mmRiseIn' && jyP && jyP.name === 'mmRiseSm' && jyPill1 && jyPill1.name === 'mmPopIn' && jyPill1.delay === '0.07s' && jyPill4 && jyPill4.delay === '0.16s' && jyHead && jyHead.name === 'mmRiseSm', { jyHero, jyP, jyPill1, jyPill4, jyHead });
    check('十个自练入口与八个单元按钮逐项弹入：首尾延迟分别为 0.02s→0.20s、0.02s→0.16s', jyQuick1 && jyQuick1.name === 'mmPopIn' && jyQuick1.delay === '0.02s' && jyQuick10 && jyQuick10.name === 'mmPopIn' && (jyQuick10.delay === '0.2s' || jyQuick10.delay === '0.20s') && jyChip1 && jyChip1.name === 'mmPopIn' && jyChip1.delay === '0.02s' && jyChip8 && jyChip8.name === 'mmPopIn' && jyChip8.delay === '0.16s', { jyQuick1, jyQuick10, jyChip1, jyChip8 });
    await sleep(650); await shot('mm_02_jy_landing');

    /* ---------- 4. 积累与运用答题页：题卡、作答方式、米字格、选项入场；选中回弹 ---------- */
    const choiceId = await evalJS('(function(){var q=jyApp.bank.filter(function(x){return x.type==="choice";})[0];return q?q.id:"";})()');
    await evalJS('jyApp.startSession({mode:"practice",title:"动效覆盖测试",ids:[' + JSON.stringify(choiceId) + ',"wd3-u1-01"],sourceKey:"motiontest",inputMode:"grid"})'); await sleep(520);
    const q1 = await css('#jyQuestions > .jy-q:nth-child(1)'), q2 = await css('#jyQuestions > .jy-q:nth-child(2)'), modebar = await css('#jyBody .jy-modebar'), opt1 = await css('#jyq-0 .jy-opt:nth-child(1)'), opt3 = await css('#jyq-0 .jy-opt:nth-child(3)'), gridpad = await css('#jyq-1 .jy-gridpad');
    check('答题页：两道题卡错峰上浮（0.01s / 0.035s），作答方式条与米字格淡入上浮', q1 && q1.name === 'mmRiseIn' && q1.delay === '0.01s' && q2 && q2.name === 'mmRiseIn' && q2.delay === '0.035s' && modebar && modebar.name === 'mmRiseSm' && gridpad && gridpad.name === 'mmRiseSm', { q1, q2, modebar, gridpad });
    check('选择题选项逐个弹入（第 1 项 0.03s / 第 3 项 0.08s），点选后选中项有一次轻回弹 mmJYGood', opt1 && opt1.name === 'mmOptIn' && opt1.delay === '0.03s' && opt3 && opt3.name === 'mmOptIn' && opt3.delay === '0.08s', { opt1, opt3 });
    await evalJS('document.querySelector("#jyq-0 .jy-opt").click()'); await sleep(120);
    const optSel = await css('#jyq-0 .jy-opt.sel'); const feedbackAnim = await evalJS('(function(){var f=document.querySelector("#jyq-0 .jy-opt.sel");return f?getComputedStyle(f).animationName:"";})()');
    check('点选选项后选中项播放选中回弹动画（mmJYGood），不是静止变色', optSel && /mmJYGood/.test(feedbackAnim), { optSel, feedbackAnim });

    /* 真实按下非 .btn 的「作答方式」按钮：扩展涟漪出现 */
    const pMode = await rectCenter('#jyBody [data-jymode="keyboard"]');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pMode.x, y: pMode.y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pMode.x, y: pMode.y, button: 'left', clickCount: 1 });
    await sleep(70);
    const ripMode = await evalJS('(function(){var b=document.querySelector("#jyBody [data-jymode=\\"keyboard\\"]");var r=b?b.querySelector(":scope > .fx-ripple"):null;return {exists:!!r,host:b?b.classList.contains("fx-ripple-host"):false,anim:r?getComputedStyle(r).animationName:"",pos:b?getComputedStyle(b).position:"",over:b?getComputedStyle(b).overflow:"",w:r?Math.round(r.getBoundingClientRect().width):0};})()');
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pMode.x, y: pMode.y, button: 'left', clickCount: 1 }); await sleep(350);
    check('真实按下「作答方式」按钮（不是 .btn）：出现 fx-ripple 水波并临时裁剪宿主；松开后正常切回键盘', ripMode.exists && ripMode.host && ripMode.anim === 'fxRipple' && ripMode.pos === 'relative' && ripMode.over === 'hidden' && ripMode.w > 10 && (await evalJS('jyApp.state.session.inputMode')) === 'keyboard', ripMode);

    /* ---------- 5. 教材同步：专项菜单选项、写字格、字级芯片 ---------- */
    await evalJS('tbEnter()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(450);
    const tbOpt1 = await css('#tbBody .opts .opt:nth-child(1)'), tbOpt2 = await css('#tbBody .opts .opt:nth-child(2)'), tbOpt9 = await css('#tbBody .opts .opt:nth-child(9)');
    check('教材同步专项菜单：9 个专项按钮逐项弹入（0.02s / 0.04s / 0.18s 递增）', tbOpt1 && tbOpt1.name === 'mmOptIn' && tbOpt1.delay === '0.02s' && tbOpt2 && tbOpt2.delay === '0.04s' && tbOpt9 && tbOpt9.name === 'mmOptIn' && tbOpt9.delay === '0.18s', { tbOpt1, tbOpt2, tbOpt9 });
    await shot('mm_03_tb_menu');
    await evalJS('showView("write")'); await sleep(750);
    const wChip1 = await css('#wrLevels .chip:nth-child(1)'), wChip4 = await css('#wrLevels .chip:nth-child(4)'), wCell1 = await css('#wrGrid .char-cell:nth-child(1)'), wCell8 = await css('#wrGrid .char-cell:nth-child(8)');
    check('写字台：难度芯片逐个弹入，米字格字块从 0.02s 到 0.16s 依次翻卷入位', wChip1 && wChip1.name === 'mmPopIn' && wChip4 && wChip4.name === 'mmPopIn' && wChip4.delay === '0.08s' && wCell1 && wCell1.name === 'mmTileIn' && wCell1.delay === '0.02s' && wCell8 && wCell8.name === 'mmTileIn' && wCell8.delay === '0.16s', { wChip1, wChip4, wCell1, wCell8 });

    /* ---------- 6. 拼音卡、诗词卡、诗词详情逐句入场 ---------- */
    await evalJS('showView("pinyin")'); await sleep(600);
    const pyBig = await css('#pyCardBox .py-big'), pyMean = await css('#pyCardBox .py-mean'), pyEx = await css('#pyCardBox .py-ex');
    check('拼音认读馆：大号拼音弹入、释义胶囊稍后弹入、例词例字上浮', pyBig && pyBig.name === 'mmPopIn' && pyMean && pyMean.name === 'mmPopIn' && pyMean.delay === '0.07s' && pyEx && pyEx.name === 'mmRiseSm', { pyBig, pyMean, pyEx });
    await evalJS('showView("poem")'); await sleep(650);
    const poem1 = await css('#pm-shelf .poem-grid .poem-card:nth-child(1)'), poem2 = await css('#pm-shelf .poem-grid .poem-card:nth-child(2)'), poemLast = await css('#pm-shelf .poem-grid .poem-card:nth-child(7)');
    check('诗词小馆书架：诗词卡片逐个弹入（0.02s / 0.05s / 0.20s 递增）', poem1 && poem1.name === 'mmPopIn' && poem1.delay === '0.02s' && poem2 && poem2.delay === '0.05s' && poemLast && poemLast.name === 'mmPopIn' && (poemLast.delay === '0.2s' || poemLast.delay === '0.20s'), { poem1, poem2, poemLast });
    await shot('mm_04_poem_shelf');
    await evalJS('document.querySelector("#pm-shelf .poem-card").click()'); await sleep(650);
    const pl1 = await css('.poem-detail .poem-line:nth-child(1)'), pl2 = await css('.poem-detail .poem-line:nth-child(2)'), pl4 = await css('.poem-detail .poem-line:nth-child(4)');
    check('点开一首诗：诗句逐行淡入上浮（0.03s / 0.06s / 0.12s）', pl1 && pl1.name === 'mmRiseSm' && pl1.delay === '0.03s' && pl2 && pl2.delay === '0.06s' && pl4 && pl4.name === 'mmRiseSm' && pl4.delay === '0.12s', { pl1, pl2, pl4 });
    await shot('mm_05_poem_detail');

    /* ---------- 7. 默写原文：纸张浮现、诗句逐行、注释与按钮稍后跟进 ---------- */
    await evalJS('tbEnter()'); await sleep(250);
    await evalJS('document.querySelector("#tbBody [data-tbbook=\\"yw-4a\\"]").click()'); await sleep(300);
    await evalJS('document.querySelector("#tbBody [data-cmode=\\"dictation\\"]").click()'); await sleep(650);
    const dtPaper = await css('.dt-paper'), dtLine1 = await css('.dt-original div:nth-child(1)'), dtLine4 = await css('.dt-original div:nth-child(4)'), dtNotes = await css('.dt-notes'), dtActions = await css('.dt-actions');
    check('默写原文：纸张轻浮入场，四句诗按 0.05s / 0.09s / 0.13s / 0.17s 逐行显现，注释与按钮随后淡入', dtPaper && dtPaper.name === 'mmPaperIn' && dtLine1 && dtLine1.name === 'mmRiseSm' && dtLine1.delay === '0.05s' && dtLine4 && dtLine4.name === 'mmRiseSm' && dtLine4.delay === '0.17s' && dtNotes && dtNotes.name === 'mmRiseSm' && dtNotes.delay === '0.2s' && dtActions && dtActions.name === 'mmRiseSm' && dtActions.delay === '0.24s', { dtPaper, dtLine1, dtLine4, dtNotes, dtActions });
    await shot('mm_06_dictation_original');

    /* ---------- 8. 关闭 / 简约：新动效不播放；恢复标准后回来 ---------- */
    await evalJS('jyEnter()'); await sleep(600);
    await evalJS('ywFx.setMotion(0)'); await sleep(450);
    const offQ = await css('.jy-quick'), offH = await css('.jy-hero h2'), offView = await css('#view-jy');
    const pQ = await rectCenter('.jy-quick');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pQ.x, y: pQ.y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pQ.x, y: pQ.y, button: 'left', clickCount: 1 }); await sleep(60);
    const noRip = await evalJS('({n:document.querySelectorAll(".fx-ripple").length,host:document.querySelectorAll(".fx-ripple-host").length})');
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pQ.x, y: pQ.y, button: 'left', clickCount: 1 }); await sleep(300);
    check('动效关闭 fx-0：新加的入场动效全部停用（animationName=none），真实按下也不产生涟漪', offQ && offQ.name === 'none' && offH && offH.name === 'none' && noRip.n === 0 && noRip.host === 0, { offQ, offH, offView, noRip });
    await evalJS('jyEnter()'); await sleep(500);
    await evalJS('ywFx.setMotion(1)'); await sleep(450);
    const oneQ = await css('.jy-quick'), oneView = await css('#view-jy');
    check('简约 fx-1：只保留原来的轻淡入（view fxFade），不启用新加的逐项弹入', oneQ && oneQ.name === 'none' && oneView && oneView.name === 'fxFade', { oneQ, oneView });
    await evalJS('ywFx.setMotion(2)'); await sleep(450);
    const backQ = await css('.jy-quick');
    check('恢复标准 fx-2：积累与运用入口重新逐项弹入', backQ && backQ.name === 'mmPopIn', backQ);

    check('全程无脚本报错', errors.length === 0, errors);
    console.log('SHOTS ' + SHOT_DIR);
  } catch (e) { fails++; console.log('ERROR ' + (e && e.stack || e)); } finally { try { child.kill(); } catch (e) {} }
  await sleep(500); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  console.log(fails ? ('MOTION MORE TEST FAILED ' + fails) : 'MOTION MORE TEST ALL PASS');
  process.exit(fails ? 1 : 0);
})();
