/* ============================================================
   🤖 AI 分身 PK · 语文练习站台（四年级上册）
   · 选人层照搬英语站台 / 数学思维闯关的 AI 分身 PK：只输入班级 + 学号，
     页面不显示任何学生姓名（数据文件里也已全部改成「姓+小+名」化名）。
   · 对战层升级为竞技场：血条卡、倒计时条、战况播报、战后评级；
     攻击特效与音效统一走 window.PKFX（与英语 / 数学同一套引擎：
     剑 / 法杖唤雷 / 箭 / 枪随机出招，挥砍、聚能、雷击、碎裂、命中音效）。
   · 难度沿用降档：你答对扣分身 20 血，分身答对只扣你 10 血；
     同题抢答 10 题（每题 22 秒）/ 个人题卡 8 题（米字格），分身放慢并降正确率。
   ============================================================ */
'use strict';
(function () {
  if (typeof window === 'undefined') return;

  var CLASSES = window.__AI_CLASSES__ || {};
  var LS_KEY = 'aiPkLocalYwV1';
  var AI_TOOL = 'yw';
  var MAX_Q_RACE = 10, MAX_Q_CARD = 8, Q_MS = 22000, HIT = 20, AI_HIT = 10, HP0 = 100;
  /* 个人题卡书写防捷径：连错满 5 次才出示正确笔顺，且必须从头完整描 2 遍才能确认；
     看过答案描完仍可出招，但攻击力削弱到 0.5~1 倍（按描红失误次数递减，每错一次 −0.1 倍） */
  var PK_CARD_HELP_AFTER = 5, PK_CARD_TRACE_PASSES = 2, PK_HELPED_BASE_MULT = 0.9, PK_HELPED_MIN_MULT = 0.5, PK_HELPED_MISS_STEP = 0.1;
  /* 分身答题节奏（略加强版）：抢答延迟 = max(3200, 档案节奏 d × 3.0 秒 × 0.9~1.2 随机)；
     个人题卡按字数 = (5100 + 字数 × 2550) × 0.85~1.2，最少 6 秒。仍给四年级学生留足读题/写字时间。 */
  var AI_RACE_FACTOR = 3.0, AI_RACE_MIN = 3200, AI_CARD_BASE = 5100, AI_CARD_PER_CHAR = 2550, AI_CARD_MIN = 6000, AI_CARD_MAX = 19000;
  var AI_ACC_FACTOR = 0.74, AI_ACC_MIN = 0.28, AI_ACC_MAX = 0.68;
  var PK_SND_KEY = 'ywPkSound.v1';

  var TIERS = [
    { id: 'S', name: 'S 王者', lv: 5, min: 90, icon: '👑' },
    { id: 'A', name: 'A 大师', lv: 4, min: 80, icon: '🥇' },
    { id: 'B', name: 'B 精英', lv: 3, min: 70, icon: '🥈' },
    { id: 'C', name: 'C 新锐', lv: 2, min: 60, icon: '🥉' },
    { id: 'D', name: 'D 潜力', lv: 1, min: -1e9, icon: '🌱' }
  ];
  var TIER_ICON = { S: '👑', A: '🥇', B: '🥈', C: '🥉', D: '🌱' };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function norm(s) { return String(s || '').replace(/[\s，。！？；：、“”‘’（）()《》〈〉—…·,.!?;:'"\-]/g, ''); }
  function tierOf(v) { v = Number(v) || 0; for (var i = 0; i < TIERS.length; i++) if (v >= TIERS[i].min) return TIERS[i]; return TIERS[TIERS.length - 1]; }
  function tierByLv(lv) { for (var i = 0; i < TIERS.length; i++) if (TIERS[i].lv === lv) return TIERS[i]; return tierOf(60); }
  function listOf(cls) { return CLASSES[cls] || []; }
  function classNames() { return Object.keys(CLASSES); }
  function findStu(cls, raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    var arr = listOf(cls);
    for (var i = 0; i < arr.length; i++) if (String(arr[i].n) === s) return arr[i];
    if (/^\d+$/.test(s)) { var num = parseInt(s, 10); for (var j = 0; j < arr.length; j++) if (parseInt(arr[j].n, 10) === num) return arr[j]; }
    return null;
  }
  function qLimit(mode) { return mode === 'card' ? MAX_Q_CARD : MAX_Q_RACE; }
  function aiAccOf(stu) { var p = Number(stu && stu.p) || 0.6; return Math.max(AI_ACC_MIN, Math.min(AI_ACC_MAX, p * AI_ACC_FACTOR)); }
  function effMotion() { try { return (window.ywFx && ywFx.getState) ? ywFx.getState().effectiveMotion : 2; } catch (e) { return 2; } }

  /* ============================================================
     本地战绩 & 匹配等级（与英语站台 / 数学思维闯关同一套，战绩独立保存）
     ============================================================ */
  function loadAiDb() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) {
        var d = JSON.parse(raw);
        if (d && d.students) {
          var dirty = false;
          Object.keys(d.students).forEach(function (k) {
            var h = d.students[k] && d.students[k].history;
            if (h && h.forEach) h.forEach(function (r) { if (r && ('meName' in r || 'oppName' in r)) { delete r.meName; delete r.oppName; dirty = true; } });
          });
          if (dirty) { try { localStorage.setItem(LS_KEY, JSON.stringify(d)); } catch (e2) {} }
          return d;
        }
      }
    } catch (e) {}
    return { students: {} };
  }
  function saveAiDb(db) { try { localStorage.setItem(LS_KEY, JSON.stringify(db)); } catch (e) {} }
  function stuKey(cls, stu) { return cls + '|' + stu.n; }
  function getRec(cls, stu) {
    var db = loadAiDb(), k = stuKey(cls, stu), r = db.students[k];
    if (!r || typeof r.rating !== 'number') r = { rating: Number(stu.a) || 60, level: tierOf(stu.a).lv, played: 0, wins: 0, losses: 0, recent: [], history: [] };
    if (!r.level) r.level = tierOf(r.rating).lv;
    if (!r.recent) r.recent = [];
    if (!r.history) r.history = [];
    r.played = r.played || 0; r.wins = r.wins || 0; r.losses = r.losses || 0;
    if (!db.students[k]) db.students[k] = r;
    return { db: db, key: k, rec: r };
  }
  function getOppEff(db, cls, opp) {
    var r = db.students[stuKey(cls, opp)];
    if (r && typeof r.rating === 'number' && typeof r.level === 'number' && r.history && r.history.length) return { rating: r.rating, level: r.level };
    return { rating: Number(opp.a) || 60, level: tierOf(opp.a).lv };
  }
  function recommendOpponent(cls, meStuArg) {
    var g = getRec(cls, meStuArg), rec = g.rec, db = g.db, arr = listOf(cls);
    if (!arr.length) return null;
    var counts = {};
    (rec.history || []).forEach(function (h) { if (h.oppKey) counts[h.oppKey] = (counts[h.oppKey] || 0) + 1; });
    var cands = [];
    arr.forEach(function (s) {
      if (String(s.n) === String(meStuArg.n)) return;
      var e = getOppEff(db, cls, s);
      cands.push({ stu: s, rating: e.rating, level: e.level, played: counts[stuKey(cls, s)] || 0 });
    });
    if (!cands.length) return null;
    var myR = rec.rating, myLv = rec.level;
    var same = cands.filter(function (c) { return c.level === myLv; });
    var up = same.filter(function (c) { return c.rating > myR + 0.05; }).sort(function (a, b) { return (a.played - b.played) || (a.rating - b.rating); });
    if (up.length) return { stu: up[0].stu, kind: 'same-up', level: myLv, rating: up[0].rating, played: up[0].played };
    if (same.length) { same.sort(function (a, b) { return (a.played - b.played) || (Math.abs(a.rating - myR) - Math.abs(b.rating - myR)); }); return { stu: same[0].stu, kind: 'same', level: myLv, rating: same[0].rating, played: same[0].played }; }
    var lower = cands.filter(function (c) { return c.level < myLv; }).sort(function (a, b) { return (b.level - a.level) || (Math.abs(a.rating - myR) - Math.abs(b.rating - myR)) || (a.played - b.played); });
    if (lower.length) return { stu: lower[0].stu, kind: 'lower', level: lower[0].level, rating: lower[0].rating, played: lower[0].played };
    var higher = cands.filter(function (c) { return c.level > myLv; }).sort(function (a, b) { return (a.level - b.level) || (a.rating - b.rating); });
    return { stu: higher[0].stu, kind: 'higher', level: higher[0].level, rating: higher[0].rating, played: higher[0].played };
  }

  /* ============================================================
     题库：同题抢答用选择题型，个人题卡用米字格书写题型
     ============================================================ */
  var QPOOL = [], QCARD = [];
  function buildPool() {
    QPOOL = []; QCARD = [];
    if (typeof TB4A === 'undefined') return;
    var D = TB4A, ws = D.words || [], sz = D.shizi || [], ps = D.poems || [], rj = D.riji || [], xz = D.xiezi || [];
    ws.forEach(function (it) {
      var wrong = shuffle(ws.filter(function (x) { return x.w !== it.w; })).slice(0, 3).map(function (x) { return x.w; });
      if (wrong.length === 3) QPOOL.push({ cat: '词语表·看拼音选词语', q: '<span class="pk-py">' + esc(it.p) + '</span>', sub: '这是四上词语表里的哪个词？', opts: shuffle([it.w].concat(wrong)), ans: it.w, tip: '「' + it.w + '」读作 ' + it.p + '。' });
      QCARD.push({ type: 'write', cat: '拼写·看拼音写词语', q: '<span class="pk-py">' + esc(it.p) + '</span>', sub: '看拼音写词语（在米字格里按笔顺写）', ans: it.w, hint: (window.YwHints ? YwHints.forWord(it.w) : null), tip: '正确写法：' + it.w + '（' + it.p + '）' });
    });
    xz.forEach(function (u) { (u.chars || []).forEach(function (it) { QCARD.push({ type: 'write', cat: '写字·看拼音写汉字', q: '<span class="pk-py">' + esc(it.p) + '</span>', sub: '看拼音写汉字', ans: it.c, hint: (window.YwHints ? YwHints.forChar(it.c) : null), tip: '正确写法：' + it.c + '（' + it.p + '）' }); }); });
    var used = {};
    sz.forEach(function (it) {
      if (used[it.c]) return; used[it.c] = 1;
      var wrong = shuffle(sz.filter(function (x) { return x.p !== it.p; })).slice(0, 3).map(function (x) { return x.p; });
      if (wrong.length === 3) QPOOL.push({ cat: '识字表·选正确读音', q: '「' + esc(it.c) + '」的正确读音是？', sub: '四上识字表', opts: shuffle([it.p].concat(wrong)), ans: it.p, tip: '「' + it.c + '」读 ' + it.p + '。' });
    });
    var allNotes = [];
    ps.forEach(function (p) { (p.notes || []).forEach(function (n) { allNotes.push({ w: n.w, m: n.m, t: p.title }); }); });
    allNotes.forEach(function (n) {
      var wrong = shuffle(allNotes.filter(function (x) { return x.m !== n.m; })).slice(0, 3).map(function (x) { return x.m; });
      if (wrong.length === 3) QPOOL.push({ cat: '古诗词·注释', q: '《' + esc(n.t) + '》中「' + esc(n.w) + '」是什么意思？', sub: '注释考查', opts: shuffle([n.m].concat(wrong)), ans: n.m, tip: n.w + '：' + n.m + '。' });
    });
    var allLines = [];
    ps.forEach(function (p) { (p.lines || []).forEach(function (l, i) { if (i > 0) allLines.push({ l: l, prev: p.lines[i - 1], t: p.title }); }); });
    allLines.forEach(function (x) {
      if (x.l.replace(/[，。！？；\s]/g, '').length < 4) return;
      var wrong = shuffle(allLines.filter(function (y) { return y.l !== x.l; })).slice(0, 3).map(function (y) { return y.l; });
      if (wrong.length === 3) QPOOL.push({ cat: '古诗词·上下句', q: '「' + esc(x.prev) + '」的下一句是？', sub: '《' + x.t + '》', opts: shuffle([x.l].concat(wrong)), ans: x.l, tip: x.prev + x.l });
      QCARD.push({ type: 'write', cat: '填空·古诗上下句', q: '「' + esc(x.prev) + '」<span style="color:#d9534f">＿＿＿＿＿＿</span>', sub: '《' + x.t + '》补出下一句', ans: x.l, hint: { kind: 'generic', label: '提示', text: '先想一想这首诗的下一句是什么，再按笔顺写出来。' }, tip: x.prev + x.l });
    });
    rj.forEach(function (g) { (g.items || []).forEach(function (it) {
      var others = shuffle(rj.flatMap(function (x) { return x.items; }).filter(function (x) { return x.src && x.t !== it.t; }));
      if (it.src) { var opts = [it.t]; others.slice(0, 3).forEach(function (x) { opts.push(x.t); }); if (opts.length === 4) QPOOL.push({ cat: '日积月累·出处', q: '「' + esc(it.t) + '」出自哪里？', sub: g.kind, opts: shuffle(opts), ans: it.t, tip: it.t + ' ——' + it.src }); }
      var half = it.t.indexOf('，');
      if (half > 0) {
        var tail = it.t.slice(half + 1), heads = it.t.slice(0, half + 1);
        QCARD.push({ type: 'write', cat: '填空·日积月累', q: '「' + esc(heads) + '」<span style="color:#d9534f">＿＿＿＿＿＿</span>', sub: g.kind + (it.src ? '（出自 ' + it.src + '）' : '') + ' 补出下一句', ans: tail, hint: { kind: 'generic', label: '提示', text: '先想一想这句名言或谚语的下一句是什么，再按笔顺写出来。' }, tip: it.t });
        var tails = shuffle(rj.flatMap(function (x) { return x.items; }).filter(function (x) { return x.t !== it.t; }).map(function (x) { var k = x.t.indexOf('，'); return k > 0 ? x.t.slice(k + 1) : x.t; })).slice(0, 3);
        if (tails.length === 3) QPOOL.push({ cat: '日积月累·填空', q: '「' + esc(heads) + '」的下一句是？', sub: g.kind, opts: shuffle([tail].concat(tails)), ans: tail, tip: it.t });
      }
    }); });
  }
  function getQ(kind) { if (!QPOOL.length) buildPool(); return pick(kind === 'card' && QCARD.length ? QCARD : QPOOL); }

  /* ============================================================
     选人层：只按学号选，不显示姓名
     ============================================================ */
  var sel = { cls: '四班', meNo: '', rivalNo: '', mode: 'race', scale: '1v1' };
  var meStu = null, rivalStu = null;
  var selClass, inMe, inRival, meCard, rivalCard, startBtn, recHint, statusEl, layerEl;

  function ensureLayer() {
    layerEl = $('pkLayer');
    if (!layerEl) {
      layerEl = document.createElement('div'); layerEl.id = 'pkLayer'; layerEl.className = 'pk-layer';
      layerEl.innerHTML = '<div id="pkBox"></div>';
      document.body.appendChild(layerEl);
      layerEl.addEventListener('click', function (e) { if (e.target === layerEl) closePk(); });
    }
    if (!$('aiPkResultLayer')) {
      var rl = document.createElement('div'); rl.id = 'aiPkResultLayer'; rl.className = 'aipk-res-layer';
      document.body.appendChild(rl);
    }
  }
  function profileHtml(stu, isAi) {
    var icon = TIER_ICON[String(stu.t || 'D').charAt(0)] || '🌱';
    var aiAcc = Math.round(aiAccOf(stu) * 100);
    return '<div class="aipk-pname">' + (isAi ? '🤖 对手 · 学号 ' : '我 · 学号 ') + esc(stu.n) + ' <small>' + icon + ' ' + esc(stu.t || '') + '</small></div>' +
      '<div class="aipk-stats"><span>' + (isAi ? '战斗指数' : '我的指数') + ' <b>' + esc(stu.a) + '</b></span><span>档案答对率 <b>' + Math.round(stu.p * 100) + '%</b></span>' +
      (isAi ? '<span>PK 实战约 <b>' + aiAcc + '%</b></span>' : '') + '<span>答题节奏 <b>约 ' + Number(stu.d).toFixed(1) + ' 秒/题</b></span></div>' +
      '<div class="aipk-sub">' + (isAi ? 'AI 数据分身 · 按该学号同学平时语文表现模拟，会犹豫也会偶尔答错 · 已放慢速度' : '本人上场答题 · 你的分身档案只作参考（页面不显示任何姓名）') + '</div>';
  }
  function paintMe() {
    var raw = inMe.value;
    meStu = findStu(selClass.value, raw);
    sel.meNo = meStu ? meStu.n : '';
    if (!String(raw).trim()) { meCard.className = 'aipk-profile empty'; meCard.textContent = '输入你的学号后显示'; }
    else if (!meStu) { meCard.className = 'aipk-profile err'; meCard.textContent = selClass.value + '里没有学号 ' + String(raw).trim() + '，请检查一下'; }
    else { meCard.className = 'aipk-profile ok'; meCard.innerHTML = profileHtml(meStu, false); }
    refreshStart(); updateAiStatus();
  }
  function paintRival() {
    var raw = inRival.value;
    rivalStu = findStu(selClass.value, raw);
    sel.rivalNo = rivalStu ? rivalStu.n : '';
    if (!String(raw).trim()) { rivalCard.className = 'aipk-profile empty'; rivalCard.textContent = '输入对手学号，或点上面的快捷按钮'; }
    else if (!rivalStu) { rivalCard.className = 'aipk-profile err'; rivalCard.textContent = selClass.value + '里没有学号 ' + String(raw).trim() + '，请检查一下'; }
    else { rivalCard.className = 'aipk-profile ok'; rivalCard.innerHTML = profileHtml(rivalStu, true); }
    refreshStart();
  }
  function refreshStart() { if (startBtn) startBtn.disabled = !(meStu && rivalStu); }
  function updateAiStatus() {
    var el = $('aiPkStatus'); if (!el) return;
    if (!meStu) { el.style.display = 'none'; return; }
    var g = getRec(selClass.value, meStu), rec = g.rec, t = tierByLv(rec.level);
    el.style.display = 'block';
    el.innerHTML = '🎯 当前匹配等级：<b>' + t.icon + ' ' + t.name + '</b> · 积分 <b>' + Number(rec.rating).toFixed(1) + '</b><span class="aipk-st">已打 ' + (rec.played || 0) + ' 场 · ' + (rec.wins || 0) + ' 胜 ' + (rec.losses || 0) + ' 负</span>';
  }
  function onRecommendClick() {
    var hint = $('aiPkRecHint');
    if (!meStu) { if (hint) { hint.style.display = 'block'; hint.textContent = '先输入并确认你的学号，再给你推荐对手。'; } inMe.focus(); return; }
    var r = recommendOpponent(selClass.value, meStu);
    if (!r) { if (hint) { hint.style.display = 'block'; hint.textContent = '这个班暂时没有其他学号可以推荐。'; } return; }
    inRival.value = r.stu.n; paintRival();
    var g = getRec(selClass.value, meStu), rec = g.rec, myT = tierByLv(rec.level), oppT = tierByLv(r.level);
    var diff = r.rating - rec.rating;
    var why = r.kind === 'same-up' ? ('同等级 ' + myT.name + ' 里，比你高 ' + Math.abs(diff).toFixed(1) + ' 分的对手' + (r.played ? '（已交手 ' + r.played + ' 次）' : '（还没交过手）'))
      : r.kind === 'same' ? ('同等级 ' + myT.name + ' 里实力最接近的对手')
      : r.kind === 'lower' ? ('你最近输得较多，匹配等级在 ' + myT.name + '；先推荐低一级的 ' + oppT.name + ' 对手找找手感')
      : ('同级暂时没有合适的，先挑战高一级的 ' + oppT.name + ' 对手');
    if (hint) { hint.style.display = 'block'; hint.innerHTML = '✨ 推荐 <b>学号 ' + esc(r.stu.n) + '</b> 的 AI 分身：' + why + '。'; }
  }

  function buildSetup() {
    var box = $('pkBox');
    box.className = 'aipk-card';
    var opts = classNames().map(function (nm) { return '<option value="' + esc(nm) + '">' + esc(nm) + '（' + listOf(nm).length + ' 人）</option>'; }).join('');
    box.innerHTML =
      '<button class="aipk-x" id="aiPkClose" type="button" aria-label="关闭">✕</button>' +
      '<div class="aipk-head"><span class="aipk-badge">🤖 AI 分身 PK · 语文 · 四年级上册</span><h2>输入学号，选择 AI 分身对手</h2><p>你本人上场答语文题；对手是所选学号的 AI 分身，按该同学平时语文表现模拟答题，会思考、会犹豫，也会偶尔答错。为了保护学生隐私，这里不显示任何姓名，请用学号选人。</p></div>' +
      '<div class="aipk-row"><label for="aiPkClass">班级</label><select id="aiPkClass">' + opts + '</select><span class="aipk-st" style="font-size:.76rem;color:#7a869e">共 ' + Object.keys(CLASSES).reduce(function (n, k) { return n + listOf(k).length; }, 0) + ' 个 AI 分身档案</span></div>' +
      '<div class="aipk-grid">' +
        '<div class="aipk-panel"><h3>① 输入我的学号</h3><input id="aiPkMeNo" inputmode="numeric" autocomplete="off" placeholder="例如 1" aria-label="我的学号"><div class="aipk-rechint" id="aiPkRecHint" style="display:none"></div><div class="aipk-profile empty" id="aiPkMeCard">输入你的学号后显示</div><div class="aipk-status" id="aiPkStatus" style="display:none"></div></div>' +
        '<div class="aipk-panel"><h3>② 输入对手的学号</h3><input id="aiPkRivalNo" inputmode="numeric" autocomplete="off" placeholder="同学学号 / 自己的学号" aria-label="对手学号"><div class="aipk-quick"><button type="button" id="aiPkRecommend" class="aipk-recbtn">✨ 给我推荐一个对手</button><button type="button" id="aiPkSelf">🪞 挑战自己的分身</button><button type="button" id="aiPkRandom">🎲 随机抽学号</button></div><div class="aipk-profile empty" id="aiPkRivalCard">输入对手学号，或点上面的快捷按钮</div></div>' +
      '</div>' +
      '<div class="pkb-setrow">' +
        '<div class="pkb-setbox"><span class="pkb-setlabel">对战形式</span><div class="pkb-seg" id="pkMode" role="group" aria-label="对战形式"><button type="button" data-v="race" class="' + (sel.mode === 'race' ? 'on' : '') + '">⚡ 同题抢答<small>同一题，谁先答对谁攻击</small></button><button type="button" data-v="card" class="' + (sel.mode === 'card' ? 'on' : '') + '">🃏 个人题卡<small>米字格手写，各答各的题</small></button></div></div>' +
        '<div class="pkb-setbox"><span class="pkb-setlabel">参赛人数</span><div class="pkb-seg" id="pkScale" role="group" aria-label="参赛人数"><button type="button" data-v="1v1" class="' + (sel.scale === '1v1' ? 'on' : '') + '">👤 1v1 个人赛<small>我和一位 AI 分身</small></button><button type="button" data-v="multi" class="' + (sel.scale === 'multi' ? 'on' : '') + '">👥 多人个人赛<small>我 + 2 位分身（分身各 60 血）</small></button></div></div>' +
      '</div>' +
      '<div class="aipk-note">🎮 规则：血条 100 · 答对出招攻击对手，<b>你答对扣分身 ' + HIT + ' 血，分身答对只扣你 ' + AI_HIT + ' 血</b>；答错或超时只是这题没抢到，不扣自己的血。同题抢答 ' + MAX_Q_RACE + ' 题（每题 ' + Math.round(Q_MS / 1000) + ' 秒），个人题卡 ' + MAX_Q_CARD + ' 题 · 分身已放慢速度、降低正确率。每一下攻击都会亮出剑 / 法杖唤雷 / 箭 / 枪特效与音效。对局只用于练手挑战，不影响星星和复习本。</div>' +
      '<button class="aipk-start" id="aiPkStart" type="button" disabled>⚔️ 开始分身 PK</button>';

    selClass = $('aiPkClass'); inMe = $('aiPkMeNo'); inRival = $('aiPkRivalNo'); meCard = $('aiPkMeCard'); rivalCard = $('aiPkRivalCard'); startBtn = $('aiPkStart'); recHint = $('aiPkRecHint');
    if (classNames().indexOf(sel.cls) < 0 && classNames().length) sel.cls = classNames()[0];
    selClass.value = sel.cls;
    inMe.value = sel.meNo || ''; inRival.value = sel.rivalNo || '';
    selClass.addEventListener('change', function () { sel.cls = selClass.value; sel.meNo = ''; sel.rivalNo = ''; inMe.value = ''; inRival.value = ''; if (recHint) recHint.style.display = 'none'; paintMe(); paintRival(); });
    inMe.addEventListener('input', paintMe); inRival.addEventListener('input', paintRival);
    $('aiPkClose').addEventListener('click', closePk);
    $('aiPkSelf').addEventListener('click', function () { var raw = inMe.value.trim(); if (!raw) { inMe.focus(); return; } inRival.value = raw; paintRival(); });
    $('aiPkRandom').addEventListener('click', function () { var arr = listOf(selClass.value); if (!arr.length) return; var meN = meStu ? meStu.n : ''; var pool = arr.filter(function (s) { return s.n !== meN; }); if (!pool.length) pool = arr; inRival.value = pick(pool).n; paintRival(); });
    $('aiPkRecommend').addEventListener('click', onRecommendClick);
    $$('#pkMode [data-v]').forEach(function (b) { b.addEventListener('click', function () { sel.mode = b.dataset.v; $$('#pkMode [data-v]').forEach(function (x) { x.classList.toggle('on', x === b); }); }); });
    $$('#pkScale [data-v]').forEach(function (b) { b.addEventListener('click', function () { sel.scale = b.dataset.v; $$('#pkScale [data-v]').forEach(function (x) { x.classList.toggle('on', x === b); }); }); });
    startBtn.addEventListener('click', function () { if (!meStu || !rivalStu) return; startBattle(); });
  }
  function showSel() {
    ensureLayer();
    hideResult();
    var box = $('pkBox');
    buildSetup();
    paintMe(); paintRival();
    layerEl.classList.add('on');
    setTimeout(function () { try { inMe.focus(); } catch (e) {} }, 60);
  }
  function openHome() {
    sel.meNo = ''; sel.rivalNo = '';
    syncPkMute();
    if (window.PKFX && PKFX.setQuality) PKFX.setQuality(effMotion() >= 2 ? 'full' : 'off');
    showSel();
  }
  function closePk() {
    if (st) {
      clearTimers();
      if (st.resultTimer) { clearTimeout(st.resultTimer); st.resultTimer = null; }
    }
    st = null; aiCurBattle = null;
    if (layerEl) layerEl.classList.remove('on');
    hideResult();
  }
  function hideResult() { var rl = $('aiPkResultLayer'); if (rl) { rl.classList.remove('on'); } }

  /* ============================================================
     音效开关 & 提示音（PKFX 自带的动作音效由它的 SFX 播放）
     ============================================================ */
  var pkCtx = null;
  function pkAudioOn() {
    try { if (typeof state !== 'undefined' && state && state.sound === false) return false; } catch (e) {}
    try { return localStorage.getItem(PK_SND_KEY) !== '0'; } catch (e) { return true; }
  }
  function pkBeep(f, d, type, vol) {
    if (!pkAudioOn()) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      pkCtx = pkCtx || new AC(); if (pkCtx.state === 'suspended') { try { pkCtx.resume(); } catch (e) {} }
      var t = pkCtx.currentTime, o = pkCtx.createOscillator(), g = pkCtx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.01, vol || 0.2), t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + (d || 0.12));
      o.connect(g); g.connect(pkCtx.destination); o.start(t); o.stop(t + (d || 0.12) + 0.04);
    } catch (e) {}
  }
  function syncPkMute() { if (window.PKFX && PKFX.mute) PKFX.mute(!pkAudioOn()); }
  function paintSndBtn() { var b = $('pkbSndBtn'); if (!b) return; var on = pkAudioOn(); b.textContent = on ? '🔊' : '🔇'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.title = on ? 'PK 音效：开（点击静音）' : 'PK 音效：关（点击打开）'; }
  function togglePkSound() {
    var on = pkAudioOn();
    try { localStorage.setItem(PK_SND_KEY, on ? '0' : '1'); } catch (e) {}
    syncPkMute(); paintSndBtn();
    if (pkAudioOn()) pkBeep(880, 0.08, 'sine', 0.15);
  }

  /* ============================================================
     战斗
     ============================================================ */
  var st = null, aiCurBattle = null;
  function aiAcc(ai) { return aiAccOf(ai.stu); }
  function aiDelay(ai) {
    var d = Number(ai.stu.d) || 2.2;
    if (st && st.mode === 'card') {
      var ans = ai.q && ai.q.ans ? String(ai.q.ans) : '';
      var cn = Array.from(ans).filter(function (c) { return /[\u4e00-\u9fff]/.test(c); }).length || 1;
      var base = Math.min(AI_CARD_MAX, AI_CARD_BASE + cn * AI_CARD_PER_CHAR);
      return Math.round(Math.max(AI_CARD_MIN, base * (0.85 + Math.random() * 0.35)));
    }
    return Math.max(AI_RACE_MIN, Math.round(d * 1000 * AI_RACE_FACTOR * (0.9 + Math.random() * 0.3)));
  }
  function aiPick(ai, q) { if (Math.random() < aiAcc(ai)) return q.ans; if (q.opts) { var w = q.opts.filter(function (o) { return o !== q.ans; }); return pick(w); } return '（答错）'; }
  function aliveOpps(p) { return st.players.filter(function (x) { return x !== p && x.alive; }); }
  function clearTimers() {
    if (!st) return;
    if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    (st.aiTimers || []).forEach(clearTimeout); st.aiTimers = [];
  }

  function hudHtml(p) {
    var ai = p.isAI;
    return '<div class="pkb-hpc pk-hpc' + (ai ? ' ai' : ' me') + '" id="pkHud-' + p.id + '" data-pid="' + p.id + '">' +
      '<div class="pkb-hd"><span class="pkb-ava">' + (ai ? '🤖' : '🙋') + '</span><div class="pkb-hd-txt"><b>' + esc(p.name) + '</b><small>' + (ai ? 'AI 分身 · 已放慢' : '本人上场') + '</small></div></div>' +
      '<div class="pkb-hp-line"><span class="pkb-hpnum">' + p.hp + '</span><div class="pkb-hpbar pkfx-bar"><i style="width:' + (p.hp / p.maxHp * 100) + '%"></i></div></div>' +
      '<div class="pkb-hpmeta"></div><span class="pkb-deadtag">已淘汰</span></div>';
  }
  function paintHud() {
    if (!st) return;
    st.players.forEach(function (p) {
      var el = p.hud; if (!el) return;
      el.classList.toggle('dead', !p.alive);
      var num = el.querySelector('.pkb-hpnum'); if (num) num.textContent = String(p.hp);
      var fill = el.querySelector('.pkb-hpbar i'); if (fill && fill.style.width !== (p.hp / p.maxHp * 100) + '%') fill.style.width = (p.hp / p.maxHp * 100) + '%';
      var meta = el.querySelector('.pkb-hpmeta');
      if (meta) meta.innerHTML = '<span>❤️ ' + p.hp + ' / ' + p.maxHp + ' 血</span><span>' + (p.isAI ? ('答对 ' + p.right + ' · 实战 ' + Math.round(aiAcc(p) * 100) + '%') : ('答对 ' + p.right + ' · 答错 ' + p.wrong)) + '</span>';
    });
  }
  function updateLog() { var el = $('pkbLog'); if (el && st) el.textContent = st.log.slice(-2).join(' · '); }

  function buildBattleShell() {
    var box = $('pkBox');
    box.className = 'aipk-card pkb-arena';
    box.innerHTML =
      '<div class="pkb-top"><h3 class="pkb-title" id="pkbTitle"></h3><button type="button" class="pkb-tool" id="pkbSndBtn" aria-pressed="true" title="PK 音效">🔊</button><button type="button" class="pkb-tool" id="pkQuit">退出 PK</button></div>' +
      '<div class="pkb-timer" id="pkTimer"><i id="pkTimerFill"></i></div>' +
      '<div class="pkb-hprow" id="pkHudRow">' + st.players.map(hudHtml).join('') + '</div>' +
      '<div id="pkQArea"></div>' +
      '<div class="pkb-foot"><span class="pkb-log" id="pkbLog"></span></div>';
    st.players.forEach(function (p) { p.hud = $('pkHud-' + p.id); p.bar = p.hud ? p.hud.querySelector('.pkb-hpbar') : null; });
    $('pkQuit').onclick = exitBattle;
    $('pkbSndBtn').onclick = togglePkSound;
    paintSndBtn(); paintHud(); updateLog();
  }

  function startBattle() {
    if (!meStu || !rivalStu) return;
    hideResult();
    var m = meStu, o = rivalStu, arr = listOf(sel.cls);
    var opps = [o];
    if (sel.scale === 'multi') {
      var rest = arr.filter(function (s) { return s.n !== m.n && s.n !== o.n; });
      if (rest.length) opps.push(pick(rest));
    }
    aiCurBattle = { cls: sel.cls, meStu: m, rivalStu: o, reported: false };
    st = { mode: sel.mode, cls: sel.cls, meStu: m, players: [], qNo: 0, q: null, answers: {}, wrongs: [], timer: null, resultTimer: null, aiTimers: [], startedAt: Date.now(), log: [], over: false, _done: false, phase: 'answering', raceOver: false, scale: sel.scale };
    st.players.push({ id: 'me', name: '我', isAI: false, hp: HP0, maxHp: HP0, right: 0, wrong: 0, stu: m, alive: true });
    var aiMax = opps.length > 1 ? 60 : HP0;
    opps.forEach(function (op, i) { st.players.push({ id: 'ai' + i, name: '学号 ' + op.n + ' · 分身', isAI: true, hp: aiMax, maxHp: aiMax, right: 0, wrong: 0, stu: op, alive: true }); });
    syncPkMute();
    if (window.PKFX) { if (PKFX.setNote) PKFX.setNote(pkBeep); if (PKFX.setQuality) PKFX.setQuality(effMotion() >= 2 ? 'full' : 'off'); }
    buildBattleShell();
    /* 开局血条充能 */
    if (window.PKFX && PKFX.charge) st.players.forEach(function (p) { if (p.bar) PKFX.charge(p.bar, p.hp / p.maxHp * 100); });
    if (st.mode === 'race') {
      nextRace();
    } else {
      st.qNo = 0; st.q = getQ('card');
      st.players.forEach(function (p) { if (p.isAI) { p.q = getQ('card'); scheduleAI(p); } });
      renderCardQuestion();
    }
  }
  function exitBattle() {
    if (st && st.resultTimer) { clearTimeout(st.resultTimer); st.resultTimer = null; }
    clearTimers(); st = null; aiCurBattle = null;
    if (layerEl) layerEl.classList.remove('on');
    hideResult();
  }

  function fxAttack(attacker, target, dmg) {
    if (!window.PKFX) return;
    try {
      var fromEl = $('pkHud-' + attacker.id), toEl = $('pkHud-' + target.id);
      if (fromEl && toEl) PKFX.strike(fromEl, toEl, undefined, dmg);
      if (toEl) {
        var bar = toEl.querySelector('.pkb-hpbar');
        if (bar) PKFX.bar(bar);
        if (!target.alive && PKFX.death) PKFX.death(toEl);
      }
    } catch (e) {}
  }
  function attack(attacker, target, amount) {
    if (!target || !target.alive) { var ops = aliveOpps(attacker); target = ops[0]; }
    if (!target) return null;
    var dmg = amount || HIT;
    target.hp = Math.max(0, target.hp - dmg);
    if (target.hp <= 0) target.alive = false;
    st.log.push(attacker.name + ' 答对，出招攻击 ' + target.name + ' −' + dmg);
    fxAttack(attacker, target, dmg);
    return target;
  }
  function aiAttackTarget(attacker) {
    /* 分身答对后一定出手打学生（只要学生还活着）；以前多人赛有 28% 会打另一个分身，
       学生只看到分身“答对”却没掉血，像是没攻击。现在不再随机转移目标 */
    var meP = st.players[0];
    if (meP && meP.alive) return meP;
    var others = st.players.filter(function (x) { return x !== attacker && x.id !== 'me' && x.alive; });
    return others.length ? pick(others) : null;
  }

  /* --- 倒计时 / 进度条 --- */
  function setRaceTimer(run) {
    var timer = $('pkTimer'), fill = $('pkTimerFill'); if (!timer || !fill) return;
    timer.classList.remove('run', 'warn');
    fill.style.animation = 'none'; void fill.offsetWidth; fill.style.animation = '';
    if (run) { fill.style.animationDuration = Q_MS + 'ms'; timer.classList.add('run'); }
  }
  function setCardProgress() {
    var timer = $('pkTimer'), fill = $('pkTimerFill'); if (!timer || !fill) return;
    timer.classList.remove('run', 'warn');
    fill.style.animation = 'none'; fill.style.animationDuration = '';
    var pct = st ? Math.max(0, 1 - st.qNo / qLimit('card')) : 1;
    fill.style.transform = 'scaleX(' + pct.toFixed(3) + ')';
  }

  /* --- 同题抢答 --- */
  function allAIsDone() { return st.players.every(function (p) { return !p.isAI || st.answers[p.id] !== undefined || !p.alive; }); }
  function nextRace() {
    clearTimers();
    if (checkEnd()) return;
    if (st.qNo >= qLimit('race')) { finish(); return; }
    st.qNo++; st.q = getQ(); st.answers = {}; st.phase = 'answering'; st.raceOver = false; st.timerStarted = false;
    renderRace();
    st.aiTimers = st.players.filter(function (p) { return p.isAI && p.alive; }).map(function (p) {
      return setTimeout(function () {
        if (!st || st.phase !== 'answering' || st.raceOver) return;
        var q = st.q, ans = aiPick(p, q); st.answers[p.id] = ans;
        if (ans === q.ans) {
          p.right++; st.raceOver = true; clearTimers();
          attack(p, st.players[0], AI_HIT);
          st.log.push('⚡ ' + p.name + ' 抢先答对！');
          paintHud(); updateLog(); renderRace(true);
          st.timer = setTimeout(nextRace, 1300);
        } else {
          p.wrong++; paintHud();
          if (allAIsDone() && st.answers.me !== undefined) {
            st.phase = 'done'; clearTimers(); renderRace(true);
            st.timer = setTimeout(nextRace, 1100);
          }
        }
      }, aiDelay(p));
    });
    st.timer = setTimeout(function () {
      if (!st || st.phase !== 'answering' || st.raceOver) return;
      st.phase = 'done'; clearTimers();
      if (st.answers.me === undefined) st.log.push('⏰ 这题超时了');
      paintHud(); updateLog(); renderRace(true);
      st.timer = setTimeout(nextRace, 1300);
    }, Q_MS);
  }
  function raceAnswer(opt) {
    if (!st || st.phase !== 'answering' || st.answers.me !== undefined) return;
    var q = st.q, m = st.players[0]; st.answers.me = opt;
    if (opt === q.ans) {
      m.right++; st.raceOver = true; clearTimers();
      var tgt = aliveOpps(m)[0];
      attack(m, tgt, HIT);
      st.log.push('✅ 我抢先答对！');
      paintHud(); updateLog(); renderRace(true);
      st.timer = setTimeout(nextRace, 1300);
    } else {
      m.wrong++; st.wrongs.push({ q: q, chosen: opt }); paintHud();
      if (allAIsDone()) {
        st.phase = 'done'; clearTimers(); renderRace(true);
        st.timer = setTimeout(nextRace, 1100);
      } else renderRace();
    }
  }
  function renderRace(reveal) {
    if (!st) return;
    var q = st.q, ended = !!(reveal || st.phase === 'done' || st.raceOver);
    var title = $('pkbTitle'); if (title) title.textContent = '⚡ 同题抢答 · 第 ' + st.qNo + ' / ' + qLimit('race') + ' 题';
    if (!ended && !st.timerStarted) { st.timerStarted = true; setRaceTimer(true); }
    if (ended) setRaceTimer(false);
    var opts = q.opts.map(function (o) {
      var cls = 'pk-opt';
      if (ended) { if (o === q.ans) cls += ' right'; else if (o === st.answers.me) cls += ' wrong'; }
      else if (st.answers.me !== undefined && o === st.answers.me) cls += ' wrong';
      var dis = ended || st.answers.me !== undefined;
      return '<button type="button" class="' + cls + '" data-pkopt="' + esc(o) + '"' + (dis ? ' disabled' : '') + '>' + esc(o) + '</button>';
    }).join('');
    var msg = '';
    if (st.raceOver) {
      var winner = st.players.find(function (p) { return st.answers[p.id] === q.ans; });
      msg = '<div class="pkb-msg ' + (winner && winner.isAI ? 'no' : 'ok') + '">' + (winner && winner.isAI ? '⚡ ' + esc(winner.name) + ' 抢先答对，出招攻击了我！' : '✅ 你抢先答对了，出招攻击成功！') + ' 正确答案：<b>' + esc(q.ans) + '</b><small>' + esc(q.tip || '') + '</small></div>';
    } else if (st.answers.me !== undefined && st.answers.me !== q.ans) {
      msg = '<div class="pkb-msg ' + (ended ? 'no' : 'info') + '">' + (ended ? '这题没抢到，' : '答错了，看看对手能不能抢到… ') + (ended ? '正确答案：<b>' + esc(q.ans) + '</b><small>' + esc(q.tip || '') + '</small>' : '') + '</div>';
    } else if (ended) {
      msg = '<div class="pkb-msg info">时间到，正确答案：<b>' + esc(q.ans) + '</b><small>' + esc(q.tip || '') + '</small></div>';
    }
    var area = $('pkQArea');
    if (area) {
      area.innerHTML = '<div class="pkb-qcard"><div class="pkb-qtop"><span class="pkb-cat">' + esc(q.cat) + '</span><span class="pkb-sub">' + esc(q.sub || '') + '</span></div><div class="pkb-q">' + q.q + '</div><div class="pkb-opts">' + opts + '</div>' + msg + '</div>';
    }
    paintHud(); updateLog();
    if (!ended && st.answers.me === undefined && area) {
      $$('#pkBox [data-pkopt]').forEach(function (b) { b.onclick = function () { raceAnswer(b.dataset.pkopt); }; });
    }
  }

  /* --- 个人题卡 --- */
  function renderCardQuestion() {
    if (!st) return;
    var q = st.q;
    var title = $('pkbTitle'); if (title) title.textContent = '🃏 个人题卡 · 第 ' + (st.qNo + 1) + ' / ' + qLimit('card') + ' 题';
    setCardProgress();
    var answerArea;
    if (q.type === 'write') {
      answerArea = '<div id="pkGrid"></div><p class="pkb-writehint">在米字格里按笔顺写出答案，写完点「检验」；答对出招攻击对手 ' + HIT + ' 血。连错满 ' + PK_CARD_HELP_AFTER + ' 次会出示正确笔顺，要照着从头完整描 ' + PK_CARD_TRACE_PASSES + ' 遍才能确认；看过答案完成也会出招，但攻击力会削弱到 ' + PK_HELPED_MIN_MULT + '～' + PK_HELPED_BASE_MULT + ' 倍（描得越准越高）。分身也在慢慢写，不用急～</p>';
    } else {
      answerArea = '<div class="pkb-opts">' + q.opts.map(function (o) { return '<button type="button" class="pk-opt" data-cardopt="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div>';
    }
    var area = $('pkQArea');
    if (!area) return;
    var hintHtml = (q.hint && q.hint.text) ? '<div class="pkb-hint"><b>💡 ' + esc(q.hint.label || '提示') + '</b>：' + esc(q.hint.text) + '</div>' : '';
    area.innerHTML = '<div class="pkb-qcard"><div class="pkb-qtop"><span class="pkb-cat">' + esc(q.cat) + '</span><span class="pkb-sub">' + esc(q.sub || '') + '</span></div><div class="pkb-q">' + q.q + '</div>' + hintHtml + answerArea + '<div id="pkCardFb"></div></div>';
    paintHud(); updateLog();
    if (q.type === 'write') {
      if (window.GridWrite) GridWrite.mount($('pkGrid'), q.ans, { helpAfter: PK_CARD_HELP_AFTER, guidedPasses: PK_CARD_TRACE_PASSES, onDone: function (ok, text, info) { if (!st || st.over) return; cardAnswer(q.ans, !!(info && info.helped), info); } });
    } else {
      $$('#pkBox [data-cardopt]').forEach(function (b) { b.onclick = function () { cardAnswer(b.dataset.cardopt, false); }; });
    }
  }
  function cardAnswer(opt, helped, info) {
    if (!st || st.over) return;
    var q = st.q, m = st.players[0];
    var isRight = (q.type === 'write') ? (norm(opt) === norm(q.ans)) : (opt === q.ans);
    if (q.type !== 'write') $$('#pkBox [data-cardopt]').forEach(function (b) { b.disabled = true; if (b.dataset.cardopt === q.ans) b.classList.add('right'); else if (b.dataset.cardopt === opt) b.classList.add('wrong'); });
    var grid = $('pkGrid'); if (grid) grid.style.pointerEvents = 'none';
    st.qNo++;
    var msg;
    if (isRight) {
      m.right++; var tgt = aliveOpps(m)[0];
      var dmg = HIT, helpedNow = !!helped, mult = 1, miss = 0;
      if (helpedNow) {
        /* 看答案后必须完整描两遍；攻击削弱：一次到位 0.9 倍，每描偏一次 −0.1 倍，最低 0.5 倍 */
        miss = Math.max(0, Number(info && info.traceMisses) || 0);
        mult = Math.max(PK_HELPED_MIN_MULT, Math.min(1, PK_HELPED_BASE_MULT - miss * PK_HELPED_MISS_STEP));
        dmg = Math.max(1, Math.round(HIT * mult));
        m.helped = (m.helped || 0) + 1;
        st.log.push('📖 看了答案后完整描了 ' + PK_CARD_TRACE_PASSES + ' 遍' + (miss ? '（描偏 ' + miss + ' 次）' : '（两遍都一次到位）') + '，攻击力 ×' + mult.toFixed(1));
      }
      attack(m, tgt, dmg);
      try { if (typeof sfx === 'function') sfx(true); } catch (e) {}
      if (helpedNow) {
        msg = '<div class="pkb-msg ok">✅ 看了答案后描了 ' + PK_CARD_TRACE_PASSES + ' 遍完成！' + (tgt ? ' 出招攻击 ' + esc(tgt.name) + ' −' + dmg + ' 血' : '') + '<small>看过答案，本题攻击削弱为 ×' + mult.toFixed(1) + '（' + Math.round(mult * 100) + '%）' + (miss ? '，描偏了 ' + miss + ' 次' : '，两遍都一次到位') + '</small></div>';
      } else {
        msg = '<div class="pkb-msg ok">✅ 答对了！' + (tgt ? ' 出招攻击 ' + esc(tgt.name) + ' −' + dmg + ' 血' : '') + '</div>';
      }
    } else {
      m.wrong++; st.wrongs.push({ q: q, chosen: opt });
      try { if (typeof sfx === 'function') sfx(false); } catch (e) {}
      msg = '<div class="pkb-msg no">❌ 写错了，正确答案：<b>' + esc(q.ans) + '</b><small>' + esc(q.tip || '') + '</small></div>';
    }
    paintHud(); updateLog();
    var fb = $('pkCardFb'); if (fb) fb.innerHTML = msg;
    if (checkEnd()) return;
    if (st.qNo >= qLimit('card')) { st.over = true; clearTimers(); st.timer = setTimeout(finish, 850); return; }
    st.timer = setTimeout(function () { if (!st || st.over) return; st.q = getQ('card'); renderCardQuestion(); }, 1150);
  }
  function scheduleAI(p) {
    if (!st || st.over) return;
    (function loopAi() {
      if (!st || st.over || !p.alive) return;
      var wait = aiDelay(p);
      var tid = setTimeout(function () {
        if (!st || st.over || !p.alive) return;
        p.q = p.q || getQ('card'); var q = p.q, ans = aiPick(p, q);
        if (ans === q.ans) { p.right++; var tgt = aiAttackTarget(p); attack(p, tgt, AI_HIT); }
        else p.wrong++;
        p.q = getQ('card');
        if (st && !st.over) { paintHud(); updateLog(); if (checkEnd()) return; }
        loopAi();
      }, wait);
      st.aiTimers.push(tid);
    })();
  }
  function checkEnd() {
    if (!st || st.over) return false;
    var m = st.players[0], ais = st.players.slice(1);
    if (!m.alive || ais.every(function (a) { return !a.alive; })) { st.over = true; clearTimers(); finish(); return true; }
    return false;
  }

  /* ============================================================
     战后评级（与英语 / 数学 AI 分身 PK 同一套算法）
     ============================================================ */
  function finishBattle(win, info) {
    var cur = aiCurBattle, cls = cur.cls, me = cur.meStu, opp = cur.rivalStu;
    var g = getRec(cls, me), rec = g.rec, db = g.db;
    var oppEff = getOppEff(db, cls, opp), beforeR = rec.rating, beforeL = rec.level;
    var exp = 1 / (1 + Math.pow(10, (oppEff.rating - beforeR) / 30));
    var K = 18, delta = win ? K * (1 - exp) : -K * exp;
    rec.rating = Math.max(20, Math.min(100, Math.round((beforeR + delta) * 10) / 10));
    rec.played = (rec.played || 0) + 1; if (win) rec.wins = (rec.wins || 0) + 1; else rec.losses = (rec.losses || 0) + 1;
    rec.recent = rec.recent || []; rec.recent.push({ win: !!win, oppLevel: oppEff.level, ts: Date.now() }); if (rec.recent.length > 6) rec.recent = rec.recent.slice(-6);
    var lvNote = '', newL = beforeL, last2 = rec.recent.slice(-2), last3 = rec.recent.slice(-3);
    if (last2.length === 2 && last2.every(function (r) { return !r.win && r.oppLevel >= beforeL; }) && beforeL > 1) { newL = beforeL - 1; lvNote = '连续输给同级 / 更高级对手，匹配等级已下调'; }
    else if (last3.length === 3 && last3.every(function (r) { return r.win && r.oppLevel >= beforeL; }) && beforeL < 5) { newL = beforeL + 1; lvNote = '连续战胜同级 / 更高级对手，匹配等级已上调'; }
    rec.level = newL;
    var gradeScore = win ? 78 : 52;
    if (info && typeof info.myHpFrac === 'number') gradeScore += Math.round(Math.max(0, Math.min(1, info.myHpFrac)) * (win ? 12 : 8));
    if (win && oppEff.rating > beforeR) gradeScore += 5;
    if (!win && beforeR - oppEff.rating >= 5) gradeScore -= 5;
    gradeScore = Math.max(0, Math.min(100, gradeScore));
    var gt = tierOf(gradeScore);
    rec.history = rec.history || [];
    rec.history.push({ ts: Date.now(), tool: AI_TOOL, cls: cls, meNo: me.n, oppClass: cls, oppNo: opp.n, oppKey: stuKey(cls, opp), oppLevel: oppEff.level, oppRating: Math.round(oppEff.rating * 10) / 10, win: !!win, before: beforeR, after: rec.rating, levelBefore: beforeL, levelAfter: newL, grade: gt.id, gradeScore: gradeScore });
    if (rec.history.length > 80) rec.history = rec.history.slice(-80);
    saveAiDb(db);
    return { win: !!win, grade: { id: gt.id, name: gt.name, icon: gt.icon, score: gradeScore }, beforeR: beforeR, afterR: rec.rating, beforeL: beforeL, afterL: newL, delta: rec.rating - beforeR, opp: { no: opp.n, rating: oppEff.rating, level: oppEff.level }, lvNote: lvNote };
  }
  function finish() {
    if (!st || st._done) return;
    st._done = true; st.over = true; clearTimers();
    var m = st.players[0], ais = st.players.slice(1);
    var all = st.players.slice().sort(function (a, b) { return (b.hp - a.hp) || (b.right - a.right); });
    var win = all[0].id === 'me';
    var res = finishBattle(win, { win: win, myHpFrac: Math.max(0, Math.min(1, m.hp / m.maxHp)), oppHpFrac: ais[0] ? Math.max(0, ais[0].hp / ais[0].maxHp) : 0 });
    var detail = st.players.map(function (p) { return '<div class="' + (p.isAI ? 'pkb-res-ai' : 'pkb-res-me') + '">' + (p.isAI ? '🤖 ' : '🙋 ') + esc(p.name) + '：HP ' + p.hp + ' / ' + p.maxHp + ' · 答对 ' + p.right + ' 题' + (p.isAI ? '' : ' · 答错 ' + p.wrong + ' 题' + (p.helped ? ' · 看答案 ' + p.helped + ' 题' : '')) + '</div>'; }).join('');
    var wrongHtml = st.wrongs.length ? st.wrongs.slice(0, 8).map(function (w) { return '<div class="pk-wrongitem"><b>[' + esc(w.q.cat) + ']</b> ' + w.q.q + '<br>你写了：<b style="color:#d9534f">' + esc(w.chosen) + '</b>　正确：<b style="color:#2f9e6f">' + esc(w.q.ans) + '</b><small>' + esc(w.q.tip || '') + '</small></div>'; }).join('') : '<div class="pk-prog" style="color:#7a869e">本场没有答错的题，太棒了！</div>';
    var data = { win: win, res: res, detail: detail, wrongHtml: wrongHtml };
    st.resultTimer = setTimeout(function () { showResultCard(data); }, 950);
  }
  function showResultCard(data) {
    var rl = $('aiPkResultLayer'); if (!rl) return;
    var res = data.res, bt = tierByLv(res.beforeL), at = tierByLv(res.afterL), ot = tierByLv(res.opp.level);
    var sameLv = res.opp.level === res.beforeL, sign = res.delta >= 0 ? '+' : '';
    rl.innerHTML = '<div class="aipk-res-card"><div class="aipk-res-top">🤖 AI 分身 PK · 语文 · 战后评级</div>' +
      '<div class="aipk-res-grade">' + res.grade.icon + ' ' + res.grade.id + '<small>' + res.grade.name + ' · 本场 ' + res.grade.score + ' 分</small></div>' +
      '<div class="aipk-res-line ' + (res.win ? 'win' : 'lose') + '">' + (res.win ? '🎉 你赢了！' : '💪 分身赢了，别灰心') + '</div>' +
      '<div class="aipk-res-opp">对手：🤖 学号 ' + esc(res.opp.no) + ' · 分身（' + ot.icon + ' ' + ot.name + ' · 指数 ' + Number(res.opp.rating).toFixed(1) + (sameLv ? ' · 同级' : '') + '）</div>' +
      '<div class="aipk-res-rating">我的匹配等级：<b>' + bt.icon + ' ' + bt.name + '</b>（积分 ' + Number(res.beforeR).toFixed(1) + '）→ <b>' + at.icon + ' ' + at.name + '</b>（积分 ' + Number(res.afterR).toFixed(1) + '，' + sign + Number(res.delta).toFixed(1) + '）</div>' +
      '<div class="aipk-res-note">' + (res.lvNote ? ('⚠️ ' + res.lvNote + '，接下来会优先匹配 <b>' + at.icon + ' ' + at.name + '</b> 的对手。') : (res.win ? '打得不错！下次会继续给你推荐当前等级里稍高一点的对手。' : '下次会按你现在的等级和战绩继续配对手。')) + '</div>' +
      '<div class="pkb-res-stats"><b>本场战况</b>' + data.detail + '</div>' +
      '<div class="pkb-res-wrong"><b>本场错题解析</b>' + data.wrongHtml + '</div>' +
      '<div class="aipk-res-actions"><button type="button" id="aiPkResClose">关闭</button><button type="button" id="aiPkBackSel">🔄 换对手 / 换形式</button><button type="button" class="primary" id="aiPkAgain">⚔️ 再打一局</button></div></div>';
    rl.classList.add('on');
    $('aiPkResClose').onclick = function () { hideResult(); st = null; aiCurBattle = null; closePk(); };
    $('aiPkBackSel').onclick = function () { hideResult(); st = null; aiCurBattle = null; showSel(); };
    $('aiPkAgain').onclick = function () { hideResult(); st = null; aiCurBattle = null; startBattle(); };
  }

  /* ============================================================
     入口 & 初始化
     ============================================================ */
  function injectEntry() {
    var cards = document.querySelector('#view-home .cards');
    if (cards && !document.getElementById('cardPk')) {
      var b = document.createElement('button'); b.className = 'card'; b.id = 'cardPk'; b.type = 'button';
      b.style.cssText = 'border-color:#c4b5fd;background:linear-gradient(135deg,#f5f3ff,#eef2ff)';
      b.innerHTML = '<span class="card-ico">🤖</span><span class="card-txt"><span class="card-nm">AI 分身 PK</span><span class="card-ds">输入学号选对手（不显示姓名）· 血量对战 · 同题抢答 / 个人题卡 · 1v1 / 多人个人赛 · 剑 / 法杖唤雷 / 箭 / 枪特效音效</span></span><span class="card-go">挑战 →</span>';
      b.addEventListener('click', openHome); cards.appendChild(b);
    }
    ensureLayer();
  }
  function initPk() {
    injectEntry();
    if (window.PKFX && PKFX.setNote) PKFX.setNote(pkBeep);
    syncPkMute();
  }

  window.ywPk = {
    open: openHome, close: closePk, getSel: function () { return sel; }, getState: function () { return st; },
    getMe: function () { return meStu; }, getRival: function () { return rivalStu; },
    pace: function () { return { raceFactor: AI_RACE_FACTOR, raceMin: AI_RACE_MIN, cardBase: AI_CARD_BASE, cardPerChar: AI_CARD_PER_CHAR, cardMin: AI_CARD_MIN, cardMax: AI_CARD_MAX, accFactor: AI_ACC_FACTOR, accMin: AI_ACC_MIN, accMax: AI_ACC_MAX, cardHelpAfter: PK_CARD_HELP_AFTER, cardTracePasses: PK_CARD_TRACE_PASSES, helpedBaseMult: PK_HELPED_BASE_MULT, helpedMinMult: PK_HELPED_MIN_MULT, helpedMissStep: PK_HELPED_MISS_STEP }; },
    startBattle: startBattle, finish: finish, exit: exitBattle, recommend: recommendOpponent,
    getCards: function () { if (!QCARD.length) buildPool(); return QCARD; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPk); else initPk();
})();
