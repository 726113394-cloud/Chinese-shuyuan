/* ============================================================
   写字台：笔顺跟写（楷书）/ 汉字小医生 / 选字填空 / 打印字帖
   笔顺校验：从楷书中线起点出发，沿中线走到终点附近即通过
   ============================================================ */
const TRACE_Y = 900;          /* 楷书数据坐标 → 画面坐标： y画面 = 900 - y数据 */
const START_TOL = 265;        /* 起点容差（1024 坐标系，约 62px）：对准红点附近下笔即可 */
const END_TOL = 325;          /* 终点容差：收笔离终点稍远也算描到 */
const TRACK_TOL = 255;        /* 描线偏离中线的容差：手抖、画弯一点仍算在笔道上 */

let wrTab = 'trace';
let wrLevel = 'all';
let wrCurrentChar = null;
let trace = null;
let docRound = null;
let wrFillRound = null;
let wrPrintLevel = 'all';

function wrReset() {
  wrTab = 'trace'; wrLevel = 'all'; wrCurrentChar = null; trace = null;
  docRound = null; wrFillRound = null; wrPrintLevel = 'all';
  setWrTab('trace');
}
function enterWrite() { setWrTab(wrTab || 'trace'); }
function initWrite() {
  $$('#wrTabs .tab').forEach(function (b) {
    b.addEventListener('click', function () { setWrTab(b.dataset.tab); });
  });
  $('wrLevels').addEventListener('click', function (e) {
    const b = e.target.closest('.chip'); if (!b) return;
    wrLevel = b.dataset.lv;
    wrCurrentChar = null; trace = null;
    renderWrTrace();
  });
  $('wrGrid').addEventListener('click', function (e) {
    const b = e.target.closest('.char-cell'); if (!b) return;
    openTrace(b.dataset.c);
  });
}

function setWrTab(tab) {
  wrTab = tab;
  $$('#wrTabs .tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
  ['trace', 'doctor', 'fill', 'print'].forEach(function (k) {
    const p = $('wr-' + k); if (p) p.classList.toggle('active', k === tab);
  });
  if (tab === 'trace') renderWrTrace();
  if (tab === 'doctor') { if (!docRound) startDoctorRound(); else renderDoctor(); }
  if (tab === 'fill') { if (!wrFillRound) startWrFillRound(); else renderWrFill(); }
  if (tab === 'print') { if (wrLevel !== 'all' && wrPrintLevel === 'all') wrPrintLevel = wrLevel; renderPrintTab(); }
}

function writeList(lv) {
  const key = lv === undefined ? wrLevel : lv;
  return WRITE_META.filter(function (m) { return key === 'all' || String(m.lv) === String(key); });
}

/* ============================================================
   1. 笔顺跟写
   ============================================================ */
function renderWrTrace() {
  const levelsBox = $('wrLevels'), grid = $('wrGrid'), panel = $('tracePanel');
  if (wrCurrentChar) {
    levelsBox.hidden = true; grid.hidden = true; panel.hidden = false;
    ensureTrace(wrCurrentChar);
    renderTracePanel();
    return;
  }
  levelsBox.hidden = false; grid.hidden = false; panel.hidden = true; panel.innerHTML = '';
  levelsBox.innerHTML = WRITE_LEVELS.map(function (l) {
    const cnt = writeList(l.key).length;
    return '<button class="chip' + (String(wrLevel) === String(l.key) ? ' active' : '') + '" data-lv="' + l.key + '" type="button">' + esc(l.name) + ' ' + cnt + '</button>';
  }).join('');
  const list = writeList();
  grid.innerHTML = list.map(function (m) {
    const done = !!state.writeDone[m.c];
    return '<button class="char-cell' + (done ? ' done' : '') + '" data-c="' + m.c + '" type="button" aria-label="' + esc(m.c + ' ' + m.p) + '">' +
      '<span class="cc-char">' + m.c + '</span><span class="cc-py">' + esc(m.p) + '</span></button>';
  }).join('');
}
function openTrace(c) {
  wrTab = 'trace';
  wrCurrentChar = c; trace = null;
  renderWrTrace();
}

function ensureTrace(c) {
  if (trace && trace.char === c) return;
  const meta = WRITE_META.find(function (m) { return m.c === c; });
  const hz = HANZI[c];
  if (!meta || !hz) { toast('这个字暂时没有笔顺数据'); wrCurrentChar = null; return; }
  trace = {
    char: c, meta: meta, strokes: hz.s, total: hz.s.length,
    medians: hz.m.map(function (pts) { return pts.map(function (p) { return [p[0], TRACE_Y - p[1]]; }); }),
    completed: hz.s.map(function () { return false; }),
    cur: 0, hints: 0, done: false, drawing: false, pts: [], maxS: 0, demoing: false, raf: 0,
    tipMsg: '', tipCls: ''
  };
}
function glyphPaths(t, curIdx) {
  let out = '';
  for (let i = 0; i < t.total; i++) {
    const cls = t.completed[i] ? 'hz-done' : (i === curIdx ? 'hz-cur' : 'hz-future');
    out += '<path class="hz-stroke ' + cls + '" d="' + t.strokes[i] + '"/>';
  }
  return out;
}
function renderTracePanel() {
  const panel = $('tracePanel');
  if (!wrCurrentChar || !trace) return;
  const t = trace, meta = t.meta;
  const cur = Math.min(t.cur, t.total - 1);
  const m = t.medians[cur] || [[512, 512]];
  const startPt = m[0];
  const svgHtml =
    '<svg id="traceSvg" viewBox="0 0 1024 1024" aria-label="田字格笔顺跟写">' +
      '<rect class="tz-border" x="7" y="7" width="1010" height="1010" rx="8"/>' +
      '<line class="tz-dash" x1="512" y1="0" x2="512" y2="1024"/>' +
      '<line class="tz-dash" x1="0" y1="512" x2="1024" y2="512"/>' +
      '<line class="tz-dash" x1="0" y1="0" x2="1024" y2="1024"/>' +
      '<line class="tz-dash" x1="1024" y1="0" x2="0" y2="1024"/>' +
      '<g transform="translate(0 ' + TRACE_Y + ') scale(1 -1)">' + glyphPaths(t, cur) + '</g>' +
      '<polyline id="traceInk" class="hz-ink" points=""></polyline>' +
      (t.done ? '' : '<circle id="traceDot" class="hz-dot" r="20" cx="' + startPt[0] + '" cy="' + startPt[1] + '"/>') +
    '</svg>';
  const tipDefault = t.done ? '写完啦！' : (t.cur === 0 ? '从红点出发，沿着橙色笔画描一笔。' : '接着写第 ' + (cur + 1) + ' 笔，从红点开始。');
  const tipText = t.tipMsg || tipDefault;
  let doneHtml = '';
  if (t.done) {
    doneHtml = '<div class="trace-done">' +
      '<h4>🎉 「' + meta.c + '」写完啦！</h4>' +
      '<p>一共 ' + t.total + ' 画' + (t.hints ? ' · 用了 ' + t.hints + ' 次提示，再写一遍会更好' : ' · 一次都没用提示，太棒了') + '</p>' +
      '<div><button class="btn green" id="traceNextChar" type="button">下一个字 →</button>' +
      '<button class="btn ghost" id="traceAgain" type="button">再写一遍</button></div></div>';
  }
  panel.innerHTML =
    '<div class="trace-head">' +
      '<div class="trace-char-name">' + meta.c + '<small>' + esc(meta.p) + ' · ' + esc(meta.w) + ' · 楷书</small></div>' +
      '<div class="trace-prog" id="traceProg">' + (t.done ? '全部写完' : '第 ' + (cur + 1) + ' 笔 / 共 ' + t.total + ' 笔') + '</div>' +
    '</div>' +
    '<div class="grid-wrap"><div class="grid-box" id="gridBox">' + svgHtml + '</div></div>' +
    '<p class="trace-tip ' + (t.tipCls || '') + '" id="traceTip">' + esc(tipText) + '</p>' +
    '<div class="trace-btns">' +
      '<button class="btn ghost" id="traceDemo" type="button">👀 看笔顺</button>' +
      (t.done ? '' : '<button class="btn ghost" id="traceSkip" type="button">⏭ 跳过这一笔</button>') +
      '<button class="btn ghost" id="traceSpeak" type="button">🔊 听读音</button>' +
      '<button class="btn ghost" id="traceBack" type="button">← 换字</button>' +
    '</div>' + doneHtml;

  $('traceDemo').addEventListener('click', runTraceDemo);
  $('traceSpeak').addEventListener('click', function () { speak(meta.w); });
  $('traceBack').addEventListener('click', function () {
    cancelTraceAnim(); wrCurrentChar = null; trace = null; renderWrTrace();
  });
  if (!t.done) {
    $('traceSkip').addEventListener('click', function () { skipTraceStroke(); });
    const svg = $('traceSvg');
    svg.addEventListener('pointerdown', onTraceDown);
    svg.addEventListener('pointermove', onTraceMove);
    svg.addEventListener('pointerup', onTraceUp);
    svg.addEventListener('pointercancel', onTraceUp);
  } else {
    $('traceAgain').addEventListener('click', function () { trace = null; ensureTrace(wrCurrentChar); renderTracePanel(); });
    $('traceNextChar').addEventListener('click', function () {
      const list = writeList();
      let i = list.findIndex(function (m) { return m.c === wrCurrentChar; });
      i = (i + 1) % list.length;
      wrCurrentChar = list[i].c; trace = null; renderTracePanel();
      if (!trace) renderWrTrace();
    });
  }
}
function cancelTraceAnim() {
  if (trace && trace.raf) { try { cancelAnimationFrame(trace.raf); } catch (e) {} trace.raf = 0; }
  if (trace) trace.demoing = false;
}
function tracePoint(e) {
  const svg = $('traceSvg'); if (!svg) return [0, 0];
  const r = svg.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * 1024, (e.clientY - r.top) / r.height * 1024];
}
function polyInfo(pts) {
  const segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
    const len = Math.sqrt(dx * dx + dy * dy);
    segs.push({ a: pts[i - 1], b: pts[i], len: len, start: total });
    total += len;
  }
  return { segs: segs, total: total };
}
function nearestProgress(pts, p) {
  const segs = polyInfo(pts).segs;
  let bestD = Infinity, bestS = 0;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const vx = s.b[0] - s.a[0], vy = s.b[1] - s.a[1];
    let t = 0;
    if (s.len > 0) t = ((p[0] - s.a[0]) * vx + (p[1] - s.a[1]) * vy) / (s.len * s.len);
    t = Math.max(0, Math.min(1, t));
    const qx = s.a[0] + vx * t, qy = s.a[1] + vy * t;
    const d = Math.sqrt((p[0] - qx) * (p[0] - qx) + (p[1] - qy) * (p[1] - qy));
    if (d < bestD) { bestD = d; bestS = s.start + s.len * t; }
  }
  return { d: bestD, s: bestS };
}
function onTraceDown(e) {
  const t = trace; if (!t || t.done || t.drawing || t.demoing) return;
  e.preventDefault();
  const p = tracePoint(e), m = t.medians[t.cur];
  if (!m || !m.length) return;
  const d0 = Math.sqrt((p[0] - m[0][0]) * (p[0] - m[0][0]) + (p[1] - m[0][1]) * (p[1] - m[0][1]));
  if (d0 > START_TOL) {
    t.tipMsg = '要从红点附近下笔哦，红点就是这一笔的起点。'; t.tipCls = 'bad';
    const tipEl = $('traceTip'); if (tipEl) { tipEl.textContent = t.tipMsg; tipEl.className = 'trace-tip bad'; }
    const dot = $('traceDot'); if (dot) { dot.classList.remove('shake'); void dot.getBoundingClientRect(); }
    return;
  }
  t.drawing = true; t.pts = [p]; t.maxS = 0; t.startOk = true;
  const ink = $('traceInk'); if (ink) ink.setAttribute('points', p[0].toFixed(1) + ',' + p[1].toFixed(1));
  try { $('traceSvg').setPointerCapture(e.pointerId); } catch (err) {}
  t.tipMsg = '沿着橙色笔画一直描到终点…'; t.tipCls = '';
  const tipEl = $('traceTip'); if (tipEl) tipEl.textContent = t.tipMsg;
}
function onTraceMove(e) {
  const t = trace; if (!t || !t.drawing) return;
  e.preventDefault();
  const p = tracePoint(e), m = t.medians[t.cur];
  t.pts.push(p);
  const ink = $('traceInk');
  if (ink) ink.setAttribute('points', t.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '));
  const np = nearestProgress(m, p);
  if (np.d <= TRACK_TOL) t.maxS = Math.max(t.maxS, np.s);
}
function onTraceUp(e) {
  const t = trace; if (!t || !t.drawing) return;
  t.drawing = false;
  try { $('traceSvg').releasePointerCapture(e.pointerId); } catch (err) {}
  const m = t.medians[t.cur];
  const info = polyInfo(m);
  const last = t.pts[t.pts.length - 1];
  const end = m[m.length - 1];
  if (!last || !end) return;
  const endD = Math.sqrt((last[0] - end[0]) * (last[0] - end[0]) + (last[1] - end[1]) * (last[1] - end[1]));
  const shortStroke = info.total < 175;
  const nearEnd = endD <= END_TOL;
  const tracedEnough = t.maxS >= info.total * (shortStroke ? 0.55 : 0.72);
  /* 长笔画：描到 72% 以上并在终点附近收笔，或一路描到 90% 以上（收笔略超也没关系）；
     点、短提这类短笔画：落点离终点不远，或顺着笔道走过一半以上即可（轻点一下也认） */
  const ok = t.startOk && (shortStroke ? (nearEnd || tracedEnough) : ((tracedEnough && nearEnd) || t.maxS >= info.total * 0.9));
  if (ok) {
    t.completed[t.cur] = true; t.cur++;
    t.pts = []; t.maxS = 0; t.tipMsg = '写对啦！' + (t.cur < t.total ? '接着写下一笔。' : ''); t.tipCls = 'good';
    sfx(true);
    if (t.cur >= t.total) finishTrace(); else renderTracePanel();
  } else {
    t.hints++;
    t.pts = []; t.maxS = 0;
    t.tipMsg = t.startOk ? '差一点就描准啦！沿着橙色笔画描到终点附近再松手，再来一次吧～' : '要从红点附近下笔哦，红点就是这一笔的起点。再来一次吧！';
    t.tipCls = 'bad';
    sfx(false);
    renderTracePanel();
    if (t.hints >= 3 && t.hints % 2 === 1) setTimeout(function () { if (trace === t && !t.done && !t.drawing) runTraceDemo(); }, 650);
  }
}
function skipTraceStroke() {
  const t = trace; if (!t || t.done || t.demoing) return;
  t.hints++; t.completed[t.cur] = true; t.cur++; t.pts = []; t.maxS = 0;
  t.tipMsg = '这一笔先跳过，回头再练一练。'; t.tipCls = '';
  if (t.cur >= t.total) finishTrace(); else renderTracePanel();
}
function finishTrace() {
  const t = trace; if (!t) return;
  t.done = true; t.tipMsg = ''; t.tipCls = '';
  const c = t.char;
  const prev = state.writeDone[c];
  const first = !prev;
  state.writeDone[c] = { hints: ((prev && prev.hints) || 0) + t.hints, ts: Date.now() };
  saveState();
  if (first) addStars(1); else refreshBadges();
  if (t.hints === 0) clearWriteReview(c); else addWriteReview(c);
  sfx(true);
  renderTracePanel();
  toast(first ? '🎉 第一次写完「' + c + '」，获得一颗星！' : '🎉 「' + c + '」又写了一遍！');
}
function runTraceDemo() {
  const t = trace; if (!t || t.done || t.demoing) return;
  cancelTraceAnim();
  t.demoing = true; t.drawing = false; t.pts = []; t.maxS = 0;
  t.tipMsg = '看好咯：红色小圆点会沿着笔顺走一遍。'; t.tipCls = '';
  renderTracePanel();
  const svg = $('traceSvg'), dot = $('traceDot');
  if (!svg || !dot) { t.demoing = false; return; }
  const paths = svg.querySelectorAll('.hz-stroke');
  const meds = t.medians;
  let si = 0, fi = 0, last = 0;
  const FRAMES = 26;
  function frame(ts) {
    if (trace !== t || !t.demoing) return;
    if (ts - last < 30) { t.raf = requestAnimationFrame(frame); return; }
    last = ts;
    if (si >= meds.length) {
      t.demoing = false; t.tipMsg = '轮到你了，从红点开始描吧。'; t.tipCls = '';
      renderTracePanel();
      return;
    }
    const m = meds[si];
    paths.forEach(function (el, i) {
      el.setAttribute('class', 'hz-stroke ' + (t.completed[i] ? 'hz-done' : (i === si ? 'hz-cur' : 'hz-future')));
    });
    const u = m.length > 1 ? fi / FRAMES : 0;
    const idx = Math.min(m.length - 1, Math.floor(u * (m.length - 1)));
    dot.setAttribute('cx', m[idx][0]); dot.setAttribute('cy', m[idx][1]);
    fi++;
    if (fi > FRAMES) { fi = 0; si++; }
    t.raf = requestAnimationFrame(frame);
  }
  t.raf = requestAnimationFrame(frame);
}

/* ============================================================
   2. 汉字小医生：四个楷书字形里找写对的（其余少一笔）
   ============================================================ */
function glyphSvgMarkup(c, omit, fill) {
  const hz = HANZI[c]; if (!hz) return '';
  let paths = '';
  for (let i = 0; i < hz.s.length; i++) { if (i !== omit) paths += '<path d="' + hz.s[i] + '"/>'; }
  return '<svg viewBox="0 0 1024 1024" aria-hidden="true"><g transform="translate(0 ' + TRACE_Y + ') scale(1 -1)" fill="' + (fill || '#26221d') + '">' + paths + '</g></svg>';
}
function startDoctorRound() {
  const pool = WRITE_META.filter(function (m) { return HANZI[m.c] && HANZI[m.c].s.length >= 4; });
  const picked = shuffle(pool).slice(0, 6);
  docRound = { queue: [], idx: 0, right: 0, answered: false, chosen: -1 };
  docRound.queue = picked.map(function (meta) {
    const n = HANZI[meta.c].s.length;
    const order = shuffle(Array.from({ length: n }, function (_, i) { return i; }));
    const options = shuffle([null, order[0], order[1], order[2]]);
    return { meta: meta, options: options };
  });
  renderDoctor();
}
function renderDoctor() {
  const r = docRound, box = $('wr-doctor');
  if (!r) return;
  if (r.idx >= r.queue.length) {
    box.innerHTML = '<div class="game-card round-summary"><div class="rs-emoji">🩺</div><h3>汉字小医生 · 本轮完成！</h3>' +
      '<p>答对 <b>' + r.right + '</b> / ' + r.queue.length + ' 题</p>' +
      '<p>找错的字已经放进复习本，记得回写字台再描一遍。</p>' +
      '<button class="btn green" id="docAgain" type="button">再来一组</button></div>';
    $('docAgain').addEventListener('click', startDoctorRound);
    return;
  }
  const q = r.queue[r.idx], meta = q.meta, n = HANZI[meta.c].s.length;
  const correctIdx = q.options.indexOf(null);
  const ok = r.answered && r.chosen === correctIdx;
  const optsHtml = q.options.map(function (omit, i) {
    let cls = 'doc-opt';
    if (r.answered) {
      if (i === correctIdx) cls += ' correct';
      else if (i === r.chosen) cls += ' wrong';
      else cls += ' muted';
    }
    const mark = r.answered ? (i === correctIdx ? '✓' : (i === r.chosen ? '✗' : '')) : '';
    return '<button class="' + cls + '" data-i="' + i + '" type="button"' + (r.answered ? ' disabled' : '') + ' aria-label="选项 ' + (i + 1) + '">' +
      glyphSvgMarkup(meta.c, omit) + (mark ? '<span class="mark">' + mark + '</span>' : '') + '</button>';
  }).join('');
  let fb = '';
  if (r.answered) {
    fb = ok
      ? '<div class="feedback ok show">✅ <b>眼力真好！</b>「' + meta.c + '」一共 <b>' + n + '</b> 画，一笔都不能少。</div>'
      : '<div class="feedback no show">❌ 正确答案已经用绿框标出来了。其它几个字都少写了一笔；「' + meta.c + '」一共 <b>' + n + '</b> 画。</div>';
  }
  box.innerHTML =
    '<div class="game-card">' +
      '<div class="game-head"><span>🩺 汉字小医生</span><span>第 ' + (r.idx + 1) + ' / ' + r.queue.length + ' 题 · 答对 ' + r.right + '</span></div>' +
      '<div class="game-progress"><i style="width:' + Math.round(r.idx / r.queue.length * 100) + '%"></i></div>' +
      '<p class="q-title">哪个「<span class="kai" style="font-size:1.35em">' + meta.c + '</span>」字写对了？</p>' +
      '<p class="q-sub">提示：另外三个都少写了一笔（都是楷书字形），仔细看看笔画。</p>' +
      '<div class="doctor-grid" id="doctorGrid">' + optsHtml + '</div>' +
      fb +
      (r.answered ? '<div class="next-row"><button class="btn green" id="docNext" type="button">' + (r.idx + 1 >= r.queue.length ? '看本轮成绩 →' : '下一题 →') + '</button></div>' : '') +
    '</div>';
  if (!r.answered) {
    $$('#doctorGrid .doc-opt', box).forEach(function (b) {
      b.addEventListener('click', function () { answerDoctor(Number(b.dataset.i)); });
    });
  } else {
    $('docNext').addEventListener('click', function () { r.idx++; r.answered = false; r.chosen = -1; renderDoctor(); });
  }
}
function answerDoctor(i) {
  const r = docRound; if (!r || r.answered) return;
  const q = r.queue[r.idx], correctIdx = q.options.indexOf(null);
  r.answered = true; r.chosen = i;
  if (i === correctIdx) { r.right++; addStars(1); sfx(true); }
  else { sfx(false); addWriteReview(q.meta.c); }
  renderDoctor();
}

/* ============================================================
   3. 选字填空
   ============================================================ */
function startWrFillRound() {
  wrFillRound = { queue: shuffle(WRITE_CONFUSE).slice(0, 8), idx: 0, right: 0, answered: false, chosen: '' };
  renderWrFill();
}
function optGlyph(ch) {
  if (HANZI[ch]) return '<span class="fill-glyph">' + glyphSvgMarkup(ch, null) + '</span>';
  return '<span class="fallback-kai">' + esc(ch) + '</span>';
}
function renderWrFill() {
  const r = wrFillRound, box = $('wr-fill');
  if (!r) return;
  if (r.idx >= r.queue.length) {
    box.innerHTML = '<div class="game-card round-summary"><div class="rs-emoji">✏️</div><h3>选字填空 · 本轮完成！</h3>' +
      '<p>答对 <b>' + r.right + '</b> / ' + r.queue.length + ' 题</p>' +
      '<p>做错的题已经收进复习本，记得回去再看一遍哦。</p>' +
      '<button class="btn green" id="wrFillAgain" type="button">再来一组</button></div>';
    $('wrFillAgain').addEventListener('click', startWrFillRound);
    return;
  }
  const it = r.queue[r.idx], ok = r.answered && r.chosen === it.a;
  const optsHtml = it.opts.map(function (ch) {
    let cls = 'fill-opt';
    if (r.answered) {
      if (ch === it.a) cls += ' correct';
      else if (ch === r.chosen) cls += ' wrong';
      else cls += ' muted';
    }
    return '<button class="' + cls + '" data-v="' + ch + '" type="button"' + (r.answered ? ' disabled' : '') + ' aria-label="' + ch + '">' + optGlyph(ch) + '</button>';
  }).join('');
  let fb = '';
  if (r.answered) {
    fb = ok
      ? '<div class="feedback ok show">✅ <b>填对啦！</b>' + esc(it.tip) + '</div>'
      : '<div class="feedback no show">❌ 正确答案是「' + it.a + '」。' + esc(it.tip) + '</div>';
  }
  box.innerHTML =
    '<div class="game-card">' +
      '<div class="game-head"><span>✏️ 选字填空</span><span>第 ' + (r.idx + 1) + ' / ' + r.queue.length + ' 题 · 答对 ' + r.right + '</span></div>' +
      '<div class="game-progress"><i style="width:' + Math.round(r.idx / r.queue.length * 100) + '%"></i></div>' +
      '<p class="fill-q">' + esc(it.q).replace('（ ）', '<span class="blank">？</span>') + '</p>' +
      '<p class="q-sub">选出最合适的字（楷书字形）。</p>' +
      '<div class="fill-opts" id="wrFillOpts">' + optsHtml + '</div>' +
      fb +
      (r.answered ? '<div class="next-row"><button class="btn green" id="wrFillNext" type="button">' + (r.idx + 1 >= r.queue.length ? '看本轮成绩 →' : '下一题 →') + '</button></div>' : '') +
    '</div>';
  if (!r.answered) {
    $$('#wrFillOpts .fill-opt', box).forEach(function (b) {
      b.addEventListener('click', function () { answerWrFill(b.dataset.v); });
    });
  } else {
    $('wrFillNext').addEventListener('click', function () { r.idx++; r.answered = false; r.chosen = ''; renderWrFill(); });
  }
}
function answerWrFill(val) {
  const r = wrFillRound; if (!r || r.answered) return;
  const it = r.queue[r.idx];
  r.answered = true; r.chosen = val;
  if (val === it.a) { r.right++; addStars(1); sfx(true); }
  else {
    sfx(false);
    addQuizReview({ title: '写字·选字填空', q: it.q, opts: it.opts.slice(), a: it.a, tip: it.tip });
  }
  renderWrFill();
}

/* ============================================================
   4. 打印字帖
   ============================================================ */
function renderPrintTab() {
  const box = $('wr-print');
  const levels = [{ key: 'all', name: '全部' }, { key: 1, name: '入门' }, { key: 2, name: '基础' }, { key: 3, name: '挑战' }];
  const list = writeList(wrPrintLevel === 'all' ? 'all' : wrPrintLevel);
  const pvChars = list.slice(0, 3);
  box.innerHTML =
    '<div class="print-intro">' +
      '<h3>🖨️ 楷书练字帖</h3>' +
      '<p>按所选范围生成练字纸：每个字有拼音、<b>楷书灰色范字</b>供描红，后面留空田字格自己写。建议每字描一遍、写两遍。</p>' +
      '<div class="chips" id="printLevels">' + levels.map(function (l) {
        return '<button class="chip small' + (String(wrPrintLevel) === String(l.key) ? ' active' : '') + '" data-lv="' + l.key + '" type="button">' + l.name + '（' + writeList(l.key).length + '）</button>';
      }).join('') + '</div>' +
      '<div class="print-preview">' + pvChars.map(function (m) {
        const hz = HANZI[m.c];
        return '<div class="pv-cell"><div class="pv-py">' + esc(m.p) + '</div><div class="pv-tz"><svg viewBox="0 0 1024 1024"><g transform="translate(0 ' + TRACE_Y + ') scale(1 -1)" fill="#d8cfc0">' + hz.s.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '</g></svg></div></div>';
      }).join('') + '</div>' +
      '<p class="hintbar">点下面的按钮会调出打印窗口；打印时只会印出字帖，不会把页面其他内容印出来。</p>' +
      '<button class="btn green" id="printGo" type="button">🖨️ 生成字帖并打印（' + list.length + ' 个字）</button>' +
    '</div>';
  $$('#printLevels .chip', box).forEach(function (b) {
    b.addEventListener('click', function () { wrPrintLevel = b.dataset.lv; renderPrintTab(); });
  });
  $('printGo').addEventListener('click', function () {
    buildPrintSheet();
    setTimeout(function () { try { window.print(); } catch (e) { toast('这个浏览器不支持直接打印，可以按 Ctrl+P'); } }, 80);
  });
}
function buildPrintSheet() {
  const lv = wrPrintLevel === 'all' ? 'all' : wrPrintLevel;
  const list = writeList(lv);
  const lvName = lv === 'all' ? '全部' : (lv === '1' || lv === 1 ? '入门' : (lv === '2' || lv === 2 ? '基础' : '挑战'));
  let items = '';
  list.forEach(function (m) {
    const hz = HANZI[m.c];
    items += '<div class="ps-item">' +
      '<div class="ps-py">' + esc(m.p) + '</div>' +
      '<div class="ps-tz trace"><svg viewBox="0 0 1024 1024"><g transform="translate(0 ' + TRACE_Y + ') scale(1 -1)" fill="#d6cdbd">' + hz.s.map(function (d) { return '<path d="' + d + '"/>'; }).join('') + '</g></svg></div>' +
      '<div class="ps-tz"></div><div class="ps-tz"></div>' +
    '</div>';
  });
  $('printSheet').innerHTML =
    '<div class="ps-head"><h1>楷书练字帖</h1><p>语文小书院 · ' + lvName + ' · ' + list.length + ' 个字 · 先描红，再在空格里写两遍</p></div>' +
    '<div class="ps-grid">' + items + '</div>';
  return $('printSheet');
}
