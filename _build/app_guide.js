/* ============================================================
   🎬 引导教学动画 · 小书童带你练「教材同步」和「积累与运用」
   - 首次进入（加载屏之后）自动播放一次；可随时「跳过引导」或走完。
   - 每一步聚光灯打在真实页面的对应入口上，并自动带学生进入教材同步四上
     和积累与运用首页看真实界面；气泡里有小书童和米字格书写演示动画。
   - 最后一步两个大按钮：去练教材同步 / 去积累与运用。
   - 之后首页保留「1 分钟学习引导」卡片，可随时重播。
   - 对外接口 window.ywGuide：{start, skip, next, prev, action, goTo, isOpen, getState}
   ============================================================ */
'use strict';
(function () {
  if (typeof document === 'undefined') return;
  var KEY = 'ywGuideSeen.v1';
  var G = { open: false, seen: false, aborted: false, step: 0, el: null, raf: 0, targetSel: '', demoCanvas: null, demoCh: '', demoData: null, demoAt: 0, autoTimer: 0, reduced: false };
  try { G.seen = localStorage.getItem(KEY) === '1'; } catch (e) {}
  try { G.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
  function $(id) { return document.getElementById(id); }
  function markSeen() { G.seen = true; try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  /* 老师布置的作业链接（#hw=作业码 或 ?hw=作业码）：学生点开就要直接答题，不能被引导动画拦住 */
  function isHomeworkLink() {
    try { return /(?:^|[#?&])hw=/.test((location.hash || '') + '&' + (location.search || '')); } catch (e) { return false; }
  }
  function tags(list, small) {
    return '<div class="guide-tags' + (small ? ' small' : '') + '">' + list.map(function (t, i) { return '<span style="--i:' + i + '">' + t + '</span>'; }).join('') + '</div>';
  }

  var TB_TAGS = ['识字表', '写字表', '词语表', '古诗词', '日积月累', '背书'];
  var JY_TAGS = ['古诗默写', '日积月累', '理解性默写', '课文填空', '看拼音写词语', '期末综合卷'];
  var STEPS = [
    {
      id: 'welcome', center: true, kicker: '第 1 步 · 打个招呼', title: '同学你好，我是小书童！',
      html: '花 <b>1 分钟</b>看完这个小动画，你就会用书院里最常练的两个板块啦：<b>📚 教材同步</b> 和 <b>📝 积累与运用</b>。准备好了吗？',
      extra: '<div class="guide-hello"><span class="gh-card gh-tb">📚 教材同步</span><span class="gh-plus">+</span><span class="gh-card gh-jy">📝 积累与运用</span></div>'
    },
    {
      id: 'tbEntry', kicker: '第 2 步 · 找到教材同步', title: '📚 教材同步：跟着课本练',
      html: '在书院首页找到这张绿色的 <b>「教材同步」</b> 卡片。点进去先选 <b>四年级上册</b>，就能跟着课本一个单元一个单元地练。',
      extra: tags(TB_TAGS), target: '#cardTb',
      before: function () { try { if (typeof showView === 'function') showView('home'); } catch (e) {} }
    },
    {
      id: 'tbModes', kicker: '第 3 步 · 教材同步这样练', title: '✍️ 选一个专项，在米字格里手写',
      html: '选好 <b>四年级上册</b> 后，这里就是全部专项：跟读、写字、听写、拼写、填空、背记、默写、考试题型。点 <b>「✍️ 写字」</b> 这类专项，就要在 <b>米字格</b> 里按笔顺一笔一笔写——写错笔画会提醒，连续错 3 次会出示示范，照着描一遍就能记住。',
      extra: '<div class="guide-demo"><div class="guide-hanzi-wrap"><canvas class="guide-hanzi" width="264" height="264" data-ch="书"></canvas><span class="gh-label">米字格 · 按笔顺</span></div><div class="guide-demo-side"><div class="guide-demo-note">看，小书童正在米字格里写 <b>「书」</b> 字。</div>' + tags(['跟读', '写字', '听写', '拼写', '填空', '背记', '默写'], true) + '</div></div>',
      target: '#tbBody [data-cmode="write"]',
      before: function () {
        try {
          if (typeof tbEnter === 'function') {
            tbEnter();
            var b = document.querySelector('#tbBody [data-tbbook="yw-4a"]');
            if (b) b.click();
          }
        } catch (e) {}
      }
    },
    {
      id: 'jyEntry', kicker: '第 4 步 · 找到积累与运用', title: '📝 积累与运用：考试题型都在这里',
      html: '回到书院首页，这张橙色的 <b>「积累与运用」</b> 卡片就是专项练习。里面有古诗默写、日积月累、理解性默写、课文填空、字词释义、选择题、判断题，还有老师提供的 2026 期末综合情境卷和 <b>看拼音写词语</b>。',
      extra: tags(JY_TAGS), target: '#cardJy',
      before: function () { try { if (typeof showView === 'function') showView('home'); } catch (e) {} }
    },
    {
      id: 'jyGrid', kicker: '第 5 步 · 新功能：米字格书写', title: '✍️ 积累与运用也能用米字格手写啦！',
      html: '点开任意练习或 <b>「看拼音写词语」</b>，答题页顶部有 <b>「作答方式」</b>，切到 <b>✍️ 米字格书写</b>：汉字填空题就会变成米字格，按笔顺逐字手写、写错笔画会提醒；写完点「确认这个字」→「检验」，自动记入作答并判分。不想手写时随时可以切回键盘输入。',
      extra: '<div class="guide-demo"><div class="guide-hanzi-wrap small"><canvas class="guide-hanzi" width="264" height="264" data-ch="词"></canvas><span class="gh-label">米字格手写</span></div><div class="guide-demo-side"><div class="guide-toggle-demo"><span class="gtd-kb">⌨️ 键盘输入</span><span class="gtd-grid on">✍️ 米字格书写</span></div><div class="guide-demo-note">适用：看拼音写词语、古诗默写、日积月累、理解性默写、课文填空等汉字填空。<br>字母序号题、简答题和作文仍用键盘。</div></div></div>',
      target: '.jy-word-card',
      before: function () { try { if (typeof jyEnter === 'function') jyEnter(); } catch (e) {} }
    },
    {
      id: 'final', center: true, kicker: '第 6 步 · 现在就去练一练', title: '🎯 开始你的闯关吧！',
      html: '建议每天练一小关：先在 <b>教材同步</b> 里按单元过关，再到 <b>积累与运用</b> 里做一套。答错的题会自动收进 <b>「小书童复习本」</b>，随时回来重做。',
      extra: '<div class="guide-cta"><button type="button" class="btn primary" data-guideaction="tb">📚 去练教材同步</button><button type="button" class="btn soft-green" data-guideaction="jy">📝 去积累与运用</button></div><p class="guide-cta-note">也可以点下面「先回首页」，之后在首页点「1 分钟学习引导」再看一遍。</p>'
    }
  ];

  function ensureDom() {
    if (G.el) return;
    var wrap = document.createElement('div');
    wrap.id = 'guideLayer';
    wrap.className = 'guide-layer';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML =
      '<div class="guide-dim"></div><div class="guide-block"></div>' +
      '<div class="guide-spot" id="guideSpot"></div>' +
      '<div class="guide-hand" id="guideHand"><span class="gh-chip">👆 点这里</span></div>' +
      '<div class="guide-card" id="guideCard" role="dialog" aria-modal="true" aria-label="学习引导动画">' +
        '<div class="guide-mascot" aria-hidden="true"><span class="gm-emoji">🧑‍🎓</span><span class="gm-brush">🖌️</span></div>' +
        '<div class="guide-scroll">' +
          '<div class="guide-kicker" id="guideKicker"></div>' +
          '<h3 class="guide-title" id="guideTitle"></h3>' +
          '<div class="guide-content" id="guideContent"></div>' +
          '<div class="guide-extra" id="guideExtra"></div>' +
          '<div class="guide-foot"><div class="guide-dots" id="guideDots"></div><div class="guide-btns">' +
            '<button type="button" class="btn ghost sm" id="guidePrev">← 上一步</button>' +
            '<button type="button" class="btn primary sm" id="guideNext">下一步 →</button>' +
            '<button type="button" class="btn ghost sm" id="guideSkip">跳过引导</button>' +
          '</div></div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    G.el = wrap; G.card = $('guideCard'); G.spot = $('guideSpot'); G.hand = $('guideHand');
    $('guidePrev').addEventListener('click', function () { prev(); });
    $('guideNext').addEventListener('click', function () { next(); });
    $('guideSkip').addEventListener('click', function () { skip(); });
    injectHomeBanner();
  }

  function injectHomeBanner() {
    var home = $('view-home'); if (!home || $('homeGuide')) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'homeGuide'; btn.className = 'home-guide';
    btn.setAttribute('aria-label', '打开 1 分钟学习引导动画');
    btn.innerHTML = '<span class="hg-ico">🎬</span><span class="hg-txt"><b>1 分钟学习引导</b><small>小书童带你练：教材同步 + 积累与运用（含米字格书写）</small></span><span class="hg-go">▶ 看动画</span>';
    btn.addEventListener('click', function () { start(); });
    /* 放在首页最底下（使用提示之后、页脚之前）：不挤动卡片/统计胶囊的位置，液态玻璃的形状测量保持原样 */
    var foot = home.querySelector('.foot-note');
    if (foot && foot.parentNode === home) home.insertBefore(btn, foot);
    else home.appendChild(btn);
  }

  function bringIntoView(sel) {
    if (!sel) return;
    var el = document.querySelector(sel); if (!el) return;
    try {
      var r = el.getBoundingClientRect();
      var y = window.pageYOffset + r.top - Math.max(90, window.innerHeight * 0.26);
      window.scrollTo(0, Math.max(0, y));
    } catch (e) {}
  }

  function paintDots() {
    var box = $('guideDots'); if (!box) return;
    var h = '';
    for (var i = 0; i < STEPS.length; i++) h += '<i class="' + (i === G.step ? 'on' : '') + '"></i>';
    box.innerHTML = h;
  }

  function layoutStep(idx, dir) {
    var step = STEPS[idx]; if (!step) return;
    G.step = idx; G.targetSel = step.target || '';
    if (step.before) { try { step.before(); } catch (e) {} }
    G.card.classList.toggle('center', !!step.center);
    G.el.classList.toggle('no-target', !step.target);
    $('guideKicker').textContent = step.kicker;
    $('guideTitle').textContent = step.title;
    $('guideContent').innerHTML = step.html;
    $('guideExtra').innerHTML = step.extra || '';
    var acts = document.querySelectorAll('#guideExtra [data-guideaction]');
    for (var i = 0; i < acts.length; i++) acts[i].addEventListener('click', function () { action(this.getAttribute('data-guideaction')); });
    var prevB = $('guidePrev'), nextB = $('guideNext'), skipB = $('guideSkip');
    prevB.hidden = idx === 0;
    nextB.hidden = idx === STEPS.length - 1;
    nextB.textContent = idx === STEPS.length - 2 ? '完成引导 ✓' : '下一步 →';
    skipB.textContent = idx === STEPS.length - 1 ? '先回首页' : '跳过引导';
    paintDots();
    G.card.classList.remove('step-in'); void G.card.offsetWidth; G.card.classList.add('step-in');
    startDemoCanvas();
    setTimeout(function () { if (G.open && G.step === idx) bringIntoView(step.target); }, 40);
    updateSpot();
  }

  function updateSpot() {
    if (!G.open || !G.el) return;
    var sel = G.targetSel;
    var el = sel ? document.querySelector(sel) : null;
    if (!el || !el.getClientRects || !el.getClientRects().length) {
      G.el.classList.add('no-target');
      if (G.hand) G.hand.style.display = 'none';
      return;
    }
    G.el.classList.remove('no-target');
    var r = el.getBoundingClientRect(), pad = 7;
    if (r.bottom < -30 || r.top > window.innerHeight + 30) { if (G.hand) G.hand.style.display = 'none'; }
    G.spot.style.left = (r.left - pad).toFixed(1) + 'px';
    G.spot.style.top = (r.top - pad).toFixed(1) + 'px';
    G.spot.style.width = (r.width + pad * 2).toFixed(1) + 'px';
    G.spot.style.height = (r.height + pad * 2).toFixed(1) + 'px';
    var cs = null; try { cs = getComputedStyle(el); } catch (e) {}
    var rad = cs ? parseFloat(cs.borderTopLeftRadius) || 14 : 14;
    G.spot.style.borderRadius = Math.max(10, Math.min(rad + 6, 28)) + 'px';
    G.spot.style.opacity = '1';
    if (G.hand) {
      var cardR = G.card ? G.card.getBoundingClientRect() : { top: window.innerHeight };
      var hw = 96;
      var hx = Math.max(8, Math.min(window.innerWidth - hw - 8, r.left + r.width / 2 - hw / 2));
      var hy = r.bottom + 10;
      if (hy + 36 > cardR.top - 4) hy = Math.max(8, r.top - 42);
      G.hand.style.left = hx.toFixed(1) + 'px';
      G.hand.style.top = hy.toFixed(1) + 'px';
      G.hand.style.display = 'block';
    }
  }

  /* ---------- 气泡里的米字格动画：沿楷书笔顺中线一笔一笔写出来 ---------- */
  function startDemoCanvas() {
    var c = document.querySelector('#guideExtra canvas.guide-hanzi');
    G.demoCanvas = c || null; G.demoData = null; G.demoAt = (window.performance && performance.now) ? performance.now() : Date.now();
    if (!c) return;
    G.demoCh = c.getAttribute('data-ch') || '书';
    try { if (typeof HANZI !== 'undefined' && HANZI[G.demoCh]) G.demoData = HANZI[G.demoCh]; } catch (e) {}
    drawDemo(G.demoAt);
  }
  function medToCanvas(p) { var k = 264 / 1024; return [p[0] * k, (900 - p[1]) * k]; }
  function pointAt(pts, frac) {
    if (pts.length === 1) return pts[0];
    var total = 0, segs = [], i;
    for (i = 1; i < pts.length; i++) { var d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(d); total += d; }
    var want = Math.max(0, Math.min(1, frac)) * total;
    for (i = 0; i < segs.length; i++) {
      if (want <= segs[i] || i === segs.length - 1) {
        var t = segs[i] ? Math.min(1, want / segs[i]) : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
      }
      want -= segs[i];
    }
    return pts[pts.length - 1];
  }
  function drawPartial(ctx, pts, frac, color, lw) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    if (frac >= 1) { for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); }
    else {
      var total = 0, segs = [], k;
      for (k = 1; k < pts.length; k++) { var d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); segs.push(d); total += d; }
      var want = frac * total;
      for (k = 0; k < segs.length; k++) {
        if (want <= segs[k]) { var t = segs[k] ? want / segs[k] : 0; ctx.lineTo(pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t); break; }
        ctx.lineTo(pts[k + 1][0], pts[k + 1][1]); want -= segs[k];
      }
    }
    ctx.stroke(); ctx.restore();
  }
  function drawDemo(ts) {
    var c = G.demoCanvas; if (!c || !c.isConnected || !G.demoData) return;
    var ctx = c.getContext('2d'); if (!ctx) return;
    var S = 264;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, S, S);
    if (c.width !== S) c.width = S; if (c.height !== S) c.height = S;
    /* 米字格虚线 */
    ctx.save(); ctx.strokeStyle = 'rgba(217,83,79,.62)'; ctx.lineWidth = 2.4; ctx.setLineDash([7, 7]); ctx.beginPath();
    ctx.moveTo(S / 2, 0); ctx.lineTo(S / 2, S); ctx.moveTo(0, S / 2); ctx.lineTo(S, S / 2);
    ctx.moveTo(0, 0); ctx.lineTo(S, S); ctx.moveTo(S, 0); ctx.lineTo(0, S); ctx.stroke(); ctx.restore();
    /* 淡灰示范字（同一套楷书轮廓） */
    if (G.demoData.s && typeof Path2D === 'function') {
      var gk = S / 1024;
      ctx.save(); ctx.setTransform(gk, 0, 0, -gk, 0, gk * 900); ctx.fillStyle = 'rgba(43,33,22,.105)';
      try { for (var p = 0; p < G.demoData.s.length; p++) ctx.fill(new Path2D(G.demoData.s[p])); } catch (e) {}
      ctx.restore();
    }
    var m = G.demoData.m || []; if (!m.length) return;
    var strokes = m.map(function (arr) { return arr.map(medToCanvas); });
    var strokeDur = 0.62, gap = 0.13, hold = 1.0, n = strokes.length;
    var cycle = n * (strokeDur + gap) + hold;
    var t = G.reduced ? n * (strokeDur + gap) : (((ts - G.demoAt) / 1000) % cycle + cycle) % cycle;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var i = 0; i < n; i++) {
      var start = i * (strokeDur + gap);
      var frac = t >= start + strokeDur ? 1 : (t >= start ? (t - start) / strokeDur : 0);
      if (frac <= 0) continue;
      if (frac >= 1) drawPartial(ctx, strokes[i], 1, '#2b2116', 15);
      else {
        drawPartial(ctx, strokes[i], frac, 'rgba(43,33,22,.28)', 15);
        drawPartial(ctx, strokes[i], frac, '#2b2116', 15);
        var tip = pointAt(strokes[i], frac);
        ctx.save(); ctx.fillStyle = '#e07a3f'; ctx.beginPath(); ctx.arc(tip[0], tip[1], 11, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(224,122,63,.28)'; ctx.beginPath(); ctx.arc(tip[0], tip[1], 20, 0, 6.2832); ctx.fill(); ctx.restore();
      }
    }
  }

  function tick(ts) {
    if (!G.open) return;
    updateSpot(); drawDemo(ts);
    G.raf = requestAnimationFrame(tick);
  }

  function close(restoreHome) {
    if (!G.open) return;
    G.open = false;
    if (G.raf) { try { cancelAnimationFrame(G.raf); } catch (e) {} G.raf = 0; }
    G.demoCanvas = null;
    if (G.el) { G.el.classList.remove('on'); G.el.setAttribute('aria-hidden', 'true'); }
    document.documentElement.classList.remove('guide-open');
    if (restoreHome) { try { if (typeof showView === 'function') showView('home'); window.scrollTo(0, 0); } catch (e) {} }
  }
  function start() {
    ensureDom();
    if (G.open) { layoutStep(0, -1); return; }
    G.open = true; G.aborted = false;
    G.el.classList.add('on'); G.el.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('guide-open');
    layoutStep(0, -1);
    if (G.raf) { try { cancelAnimationFrame(G.raf); } catch (e) {} }
    G.raf = requestAnimationFrame(tick);
    try { var nx = $('guideNext'); if (nx && nx.focus) nx.focus({ preventScroll: true }); } catch (e) {}
  }
  function skip() {
    markSeen(); G.aborted = true;
    if (G.open) close(true);
    else { try { document.documentElement.classList.remove('guide-open'); } catch (e) {} }
  }
  /* 作业链接跳到时用：收起引导但不把页面送回首页、也不记成「已看过」，下次普通打开仍会正常引导 */
  function dismissForLink() {
    G.aborted = true;
    if (G.autoTimer) { try { clearTimeout(G.autoTimer); } catch (e) {} G.autoTimer = 0; }
    if (G.open) close(false);
    else { try { document.documentElement.classList.remove('guide-open'); } catch (e) {} }
  }
  function finish(restoreHome) { markSeen(); close(restoreHome !== false); }
  function next() {
    if (!G.open) return;
    if (G.step >= STEPS.length - 1) finish(true);
    else layoutStep(G.step + 1, 1);
  }
  function prev() { if (G.open && G.step > 0) layoutStep(G.step - 1, -1); }
  function goTo(i) { if (G.open && i >= 0 && i < STEPS.length) layoutStep(i, i >= G.step ? 1 : -1); }
  function action(kind) {
    markSeen();
    if (G.open) close(false);
    try { window.scrollTo(0, 0); } catch (e) {}
    if (kind === 'tb') {
      if (typeof tbEnter === 'function') {
        tbEnter();
        var b = document.querySelector('#tbBody [data-tbbook="yw-4a"]');
        if (b) b.click();
      }
    } else if (kind === 'jy') {
      if (typeof jyEnter === 'function') jyEnter();
    }
  }

  function autoCheck() {
    if (G.seen || G.aborted || G.open || isHomeworkLink()) return;
    ensureDom();
    var boot = $('bootScreen');
    var bootShowing = !!(boot && document.body.contains(boot) && !document.documentElement.classList.contains('boot-skip'));
    if (bootShowing) { G.autoTimer = setTimeout(autoCheck, 320); return; }
    if (!document.getElementById('view-home')) { G.autoTimer = setTimeout(autoCheck, 320); return; }
    start();
  }

  window.ywGuide = {
    start: start, skip: skip, next: next, prev: prev, action: action, goTo: goTo, dismissForLink: dismissForLink,
    close: function () { finish(true); },
    isOpen: function () { return G.open; },
    isHomeworkLink: isHomeworkLink,
    getState: function () { return { open: G.open, step: G.step, id: STEPS[G.step] ? STEPS[G.step].id : '', total: STEPS.length, seen: G.seen, target: G.targetSel, homeworkLink: isHomeworkLink() }; },
    _steps: STEPS
  };

  function init() {
    ensureDom();
    if (!G.seen && !isHomeworkLink()) G.autoTimer = setTimeout(autoCheck, 750);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
