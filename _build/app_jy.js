/* ============================================================
   📝 积累与运用专项 · 四年级上册
   学生：按题型/课文自练，交卷自动判分 + 逐题解析
   老师：选课文 → 勾题目 → 生成作业链接 / 作业码，学生打开即答
   题库见 data_jy.js（JY_BANK），本文件只负责页面与判分逻辑。
   ============================================================ */
'use strict';
(function () {
  if (typeof document === 'undefined') return;

  var BANK = (typeof JY_BANK !== 'undefined') ? JY_BANK : [];
  var CATS = (typeof JY_CATS !== 'undefined') ? JY_CATS : [];
  var LESSONS = (typeof JY_LESSONS !== 'undefined') ? JY_LESSONS : [];
  var GROUPS = (typeof JY_GROUPS !== 'undefined') ? JY_GROUPS : [];
  var WORD3 = (typeof JY_WORDS3 !== 'undefined') ? JY_WORDS3 : [];
  var WORD3_RAW = (typeof JY_WORD3_RAW !== 'undefined') ? JY_WORD3_RAW : [];
  var CODE_PREFIX = 'JY4A2';
  var LEGACY_PREFIX = 'JY4A1';
  var LEGACY_COUNT = 189; // 升级前题库只有 189 题，旧作业码仍可识别
  var REC_KEY = 'jyRecords.v1';
  var ONLINE_BASE = 'https://726113394-cloud.github.io/Chinese-shuyuan/';

  var MAP = {}, CAT = {}, LES = {}, LCOUNT = {};
  BANK.forEach(function (q) {
    MAP[q.id] = q;
    (q.lessons || []).forEach(function (l) { LCOUNT[l] = (LCOUNT[l] || 0) + 1; });
  });
  CATS.forEach(function (c) { CAT[c.id] = c; });
  LESSONS.forEach(function (l) { LES[l.id] = l; });

  function $(id) { return document.getElementById(id); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function norm(s) { return String(s == null ? '' : s).replace(/[\s\u3000，。！？；：、“”‘’（）()《》〈〉—…·,.!?;:'"\-＿_]+/g, ''); }
  function catIcon(id) { return CAT[id] ? CAT[id].icon : '📝'; }
  function catName(id) { return CAT[id] ? CAT[id].name : id; }
  function lessonNames(q) { return (q.lessons || []).map(function (l) { return LES[l] ? LES[l].name : l; }).join('、'); }
  function wordUnits() {
    return WORD3_RAW.map(function (u) {
      var n = 0;
      WORD3.forEach(function (q) { if (q.lessonId === 'wd3_' + u.key) n++; });
      return { key: u.key, name: u.name, n: n };
    }).filter(function (u) { return u.n > 0; });
  }

  var st = { screen: 'landing', builder: null, session: null, lastHw: null, backArm: 0 };

  /* ---------- 老师出题密码门（仅本次打开有效，刷新/重开需重新输入） ---------- */
  var TEACHER_PIN = '2456';
  var teacherUnlocked = false, pinOpen = false, pinEntry = '', pinPending = null;
  function paintPin() {
    $$('#tPinDots i').forEach(function (dot, i) { dot.classList.toggle('on', i < pinEntry.length); });
    var ok = $('tPinOk'); if (ok) ok.disabled = pinEntry.length !== 4;
  }
  function pinError(msg) {
    var e = $('tPinErr');
    if (e) { e.textContent = msg || ''; e.classList.toggle('show', !!msg); }
    if (msg) {
      var m = document.querySelector('.tpin-modal');
      if (m) { m.classList.remove('tpin-shake'); void m.offsetWidth; m.classList.add('tpin-shake'); }
    }
  }
  function openTeacherGate(onOk) {
    var mask = $('tPinMask'); if (!mask) return;
    pinPending = typeof onOk === 'function' ? onOk : null;
    pinEntry = ''; pinOpen = true; pinError(''); mask.hidden = false; paintPin();
    try { var first = document.querySelector('#tPinPad [data-pinkey="1"]'); if (first && first.focus) first.focus({ preventScroll: true }); } catch (e) {}
  }
  function closeTeacherGate() {
    var mask = $('tPinMask'); if (mask) mask.hidden = true;
    pinOpen = false; pinEntry = ''; pinPending = null; pinError(''); paintPin();
  }
  function addPinDigit(d) { if (!pinOpen || pinEntry.length >= 4) return; pinEntry += String(d); pinError(''); paintPin(); }
  function delPinDigit() { if (!pinOpen || !pinEntry.length) return; pinEntry = pinEntry.slice(0, -1); pinError(''); paintPin(); }
  function submitTeacherPin() {
    if (!pinOpen) return;
    if (pinEntry.length !== 4) { pinError('请输入 4 位数字密码'); return; }
    if (pinEntry !== TEACHER_PIN) { pinError('密码不对，请再试一次'); pinEntry = ''; paintPin(); return; }
    var cb = pinPending;
    teacherUnlocked = true;
    var mask = $('tPinMask'); if (mask) mask.hidden = true;
    pinOpen = false; pinEntry = ''; pinPending = null; pinError(''); paintPin();
    if (cb) cb();
  }
  function onPinKey(e) {
    if (!pinOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); closeTeacherGate(); return; }
    if (e.key === 'Enter') { e.preventDefault(); submitTeacherPin(); return; }
    if (e.key === 'Backspace') { e.preventDefault(); delPinDigit(); return; }
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); addPinDigit(e.key); }
  }

  /* ---------- 作答方式：键盘输入 / 米字格书写 ---------- */
  var INPUT_PREF_KEY = 'jyInputMode.v1';
  function loadInputMode() { try { return localStorage.getItem(INPUT_PREF_KEY) === 'grid' ? 'grid' : 'keyboard'; } catch (e) { return 'keyboard'; } }
  function saveInputMode(m) { try { localStorage.setItem(INPUT_PREF_KEY, m === 'grid' ? 'grid' : 'keyboard'); } catch (e) {} }
  function getSessionInputMode(s) { return (s && s.inputMode === 'grid') ? 'grid' : 'keyboard'; }
  function isHanziText(ans) { return /^[\u4e00-\u9fff]+$/.test(String(ans == null ? '' : ans)); }
  function blankGridable(q, k) { return !!(q && q.type === 'fill' && q.answers && q.answers[k] && isHanziText(q.answers[k][0])); }
  function qHasGridable(q) { if (!q || q.type !== 'fill' || !q.answers) return false; for (var k = 0; k < q.answers.length; k++) if (blankGridable(q, k)) return true; return false; }
  function sessionHasGridable(s) { return !!(s && s.ids && s.ids.some(function (id) { return qHasGridable(MAP[id]); })); }
  function isHelpedBlank(s, qid, k) { return !!(s && s.help && s.help[qid] && s.help[qid][k]); }
  function qHelped(s, qid) { var h = s && s.help && s.help[qid]; if (!h) return false; for (var k in h) if (h[k]) return true; return false; }
  function setHelped(s, qid, k, on) {
    if (!s) return;
    if (!s.help) s.help = {};
    if (!s.help[qid]) s.help[qid] = {};
    if (on) s.help[qid][k] = true; else delete s.help[qid][k];
  }
  function setJyInputMode(mode) {
    var m = mode === 'grid' ? 'grid' : 'keyboard';
    saveInputMode(m);
    var s = st.session;
    if (s && !s.submitted && s.inputMode !== m) {
      s.inputMode = m;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      renderExam();
      try { window.scrollTo(0, y); } catch (e) {}
    }
  }

  /* ============================================================
     作业码：把勾选的题目做成位图 → base64url，例如 JY4A1.xxxx
     ============================================================ */
  function encodeIds(ids) {
    var set = {};
    ids.forEach(function (id) { set[id] = 1; });
    var bin = '', n = BANK.length;
    for (var b = 0; b * 8 < n; b++) {
      var v = 0;
      for (var k = 0; k < 8; k++) {
        var idx = b * 8 + k;
        if (idx < n && set[BANK[idx].id]) v |= (1 << k);
      }
      bin += String.fromCharCode(v);
    }
    return CODE_PREFIX + '.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeCode(input) {
    var raw = String(input || '').trim();
    if (!raw) return { error: '请先粘贴作业链接或作业码' };
    var m = raw.match(/hw=([A-Za-z0-9._\-]+)/);
    if (m) raw = m[1];
    raw = raw.trim();
    var oldP = LEGACY_PREFIX + '.', newP = CODE_PREFIX + '.';
    var isOld = raw.indexOf(oldP) === 0;
    if (!isOld && raw.indexOf(newP) !== 0) return { error: '作业码格式不对，应该是一串以 ' + newP + ' 开头的字符' };
    var body = raw.slice((isOld ? oldP : newP).length);
    var s = body.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin;
    try { bin = atob(s); } catch (e) { return { error: '作业码读不出来，请检查是否复制完整' }; }
    var count = isOld ? LEGACY_COUNT : BANK.length;
    var need = Math.ceil(count / 8);
    if (bin.length !== need) return { error: '这份作业码和当前站台版本对不上，请老师重新生成' };
    var ids = [];
    for (var i = 0; i < count; i++) {
      if (bin.charCodeAt(i >> 3) & (1 << (i & 7))) ids.push(BANK[i].id);
    }
    if (!ids.length) return { error: '这个作业码里一道题也没有，请老师重新生成' };
    return { ids: ids, code: raw };
  }
  function hwBaseUrl() {
    var href = location.href.split('#')[0];
    if (/^https?:/i.test(href)) return href;
    return ONLINE_BASE;
  }

  /* ============================================================
     成绩记录（只存在这台设备）
     ============================================================ */
  function loadRecords() {
    try { var a = JSON.parse(localStorage.getItem(REC_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function fmtTime(ts) {
    var d = new Date(ts), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* ============================================================
     首页（模块入口）
     ============================================================ */
  function landing() {
    st.screen = 'landing'; st.session = null; st.builder = null; st.lastHw = null;
    var back = $('jyBack'); if (back) back.textContent = '← 书院';
    var badge = $('jyBadge'); if (badge) badge.textContent = '四上';
    var quick = [
      { key: 'random', icon: '🎲', name: '随机 10 题', desc: '全册题库随机抽 10 题' },
      { key: 'poem', icon: '📜', name: '古诗默写', desc: '' },
      { key: 'riji', icon: '🗂️', name: '日积月累', desc: '' },
      { key: 'text', icon: '📚', name: '课文内容', desc: '' },
      { key: 'understand', icon: '💡', name: '理解性默写', desc: '' },
      { key: 'note', icon: '🔤', name: '字词释义', desc: '' },
      { key: 'author', icon: '🖋️', name: '文学常识', desc: '' },
      { key: 'choice', icon: '🔘', name: '选择题', desc: '' },
      { key: 'judge', icon: '✅', name: '判断题', desc: '' },
      { key: 'wenyan', icon: '📖', name: '文言文默写', desc: '' }
    ];
    var qhtml = quick.map(function (it) {
      var n = it.key === 'random' ? BANK.length : BANK.filter(function (q) { return q.cat === it.key; }).length;
      var desc = it.desc || (n > 10 ? '共 ' + n + ' 题 · 随机抽 10 题' : '共 ' + n + ' 题 · 全部练');
      return '<button type="button" class="jy-quick" data-jyquick="' + it.key + '"><span class="jy-q-ico">' + it.icon + '</span><span class="jy-q-txt"><b>' + it.name + '</b><small>' + desc + '</small></span></button>';
    }).join('');
    var rec = loadRecords()[0];
    var recHtml = rec ? '<div class="jy-lastrec">📊 上次成绩：<b>' + rec.score + ' 分</b>（' + esc(rec.title || '练习') + ' · ' + fmtTime(rec.at) + (rec.pending ? ' · 有简答待自评' : '') + '）</div>' : '';
    var finalQs = (typeof JY_FINAL !== 'undefined') ? JY_FINAL : [];
    var paperHtml = finalQs.length ? '<div class="game-card jy-card jy-paper-card">' +
        '<div class="jy-card-head"><span class="jy-card-ico">📄</span><div><b>2026 四年级上册语文期末综合情境卷</b><small>语文老师提供 · 全卷 8 大题 42 题 · 客观题自动判分，主观题对照参考答案自评，习作不自动判分</small></div></div>' +
        '<div class="jy-paperacts"><button type="button" class="btn primary" id="jyFinalStart">开始做整套卷 →</button><button type="button" class="btn ghost" id="jyFinalPick">老师选题 / 布置作业</button></div>' +
      '</div>' : '';
    var units = wordUnits();
    var wordHtml = units.length ? '<div class="game-card jy-card jy-word-card">' +
        '<div class="jy-card-head"><span class="jy-card-ico">🔤</span><div><b>期末生字词三轮默写 · 单元小通关</b><small>第三轮「看拼音写词语」· 第 1—8 单元共 ' + WORD3.length + ' 词 · 按单元点开就练，写完自动判对错</small></div></div>' +
        '<div class="jy-wordunits">' + units.map(function (u) {
          return '<button type="button" class="jy-wordchip" data-jywordunit="' + u.key + '"><b>' + esc(u.name) + '</b><small>' + u.n + ' 词 · 点开就练</small></button>';
        }).join('') + '</div>' +
        '<div class="jy-wordacts"><button type="button" class="btn ghost" id="jyWordAll">8 个单元连做（' + WORD3.length + ' 词）</button><button type="button" class="jy-link" id="jyWordPick">老师分单元布置 / 打印 →</button></div>' +
      '</div>' : '';
    $('jyBody').innerHTML =
      '<div class="jy-hero">' +
        '<h2>📝 积累与运用专项</h2>' +
        '<p>照着考试题型练：根据所学内容填空、理解性默写、字词释义、课文内容、选择题、判断题，老师期末卷里的阅读理解与习作，还有《期末生字词三轮默写》的看拼音写词语。共 ' + BANK.length + ' 题，做一套就能看到得分和逐题解析。</p>' +
        '<div class="jy-hero-pills"><span class="jy-pill">四年级上册</span><span class="jy-pill">共 ' + BANK.length + ' 题</span><span class="jy-pill">' + LESSONS.length + ' 个课文/板块</span><span class="jy-pill">离线可用</span></div>' +
      '</div>' +
      paperHtml + wordHtml +
      '<div class="game-card jy-card">' +
        '<div class="jy-card-head"><span class="jy-card-ico">🎯</span><div><b>学生自己练</b><small>点一个范围马上开练，交卷自动判分、逐题讲解</small></div></div>' +
        '<div class="jy-quick-grid">' + qhtml + '</div>' +
        '<div class="jy-card-foot"><button type="button" class="jy-link" id="jyStudentPick">想按课文挑、自己勾题？进入自选 →</button></div>' +
      '</div>' +
      '<div class="game-card jy-card jy-teacher">' +
        '<div class="jy-card-head"><span class="jy-card-ico">🧑‍🏫</span><div><b>老师出题 · 布置作业</b><small>选课文、勾选要考的题，生成作业链接或作业码发给学生</small></div></div>' +
        '<button type="button" class="btn purple" id="jyTeacherPick" style="width:100%">开始选课文、组卷 →</button>' +
      '</div>' +
      '<div class="game-card jy-card">' +
        '<div class="jy-card-head"><span class="jy-card-ico">🔑</span><div><b>我有作业码</b><small>把老师发来的作业链接粘贴到下面，或直接输入作业码</small></div></div>' +
        '<div class="jy-hwbar"><input id="jyCodeIn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="粘贴作业链接，或输入 JY4A1.xxxxx" aria-label="作业链接或作业码"><button type="button" class="btn primary" id="jyCodeGo">打开作业</button></div>' +
      '</div>' + recHtml;
    $$('#jyBody [data-jyquick]').forEach(function (b) { b.onclick = function () { quickStart(b.dataset.jyquick); }; });
    $('jyStudentPick').onclick = function () { openBuilder('student'); };
    $('jyTeacherPick').onclick = function () { openBuilder('teacher'); };
    if ($('jyFinalStart')) $('jyFinalStart').onclick = startFinalPaper;
    if ($('jyFinalPick')) $('jyFinalPick').onclick = function () { openBuilder('teacher', 'paper_2026_final'); };
    $$('#jyBody [data-jywordunit]').forEach(function (b) { b.onclick = function () { startWordUnit(b.dataset.jywordunit); }; });
    if ($('jyWordAll')) $('jyWordAll').onclick = startAllWords;
    if ($('jyWordPick')) $('jyWordPick').onclick = function () { openBuilder('teacher', WORD3_RAW.map(function (u) { return 'wd3_' + u.key; })); };
    $('jyCodeGo').onclick = submitCode;
    $('jyCodeIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') submitCode(); });
  }

  function startFinalPaper() {
    var ids = (typeof JY_FINAL !== 'undefined' ? JY_FINAL : []).map(function (q) { return q.id; });
    if (!ids.length) { toast('期末卷暂时没有题目'); return; }
    startSession({ mode: 'practice', title: '2026 四上期末综合情境卷（练习）', ids: ids, sourceKey: 'final2026' });
  }

  function startWordUnit(key) {
    var unit = null;
    wordUnits().forEach(function (u) { if (u.key === key) unit = u; });
    var ids = WORD3.filter(function (q) { return q.lessonId === 'wd3_' + key; }).map(function (q) { return q.id; });
    if (!unit || !ids.length) { toast('这个单元暂时没有词语'); return; }
    startSession({ mode: 'practice', title: '期末字词默写 · 第三轮 · ' + unit.name + '（' + ids.length + ' 词）', ids: ids, sourceKey: 'word3_' + key });
  }
  function startAllWords() {
    var ids = WORD3.map(function (q) { return q.id; });
    if (!ids.length) { toast('暂时没有词语'); return; }
    startSession({ mode: 'practice', title: '期末字词默写 · 第三轮 · 8 个单元连做（' + ids.length + ' 词）', ids: ids, sourceKey: 'word3_all' });
  }

  function quickStart(key) {
    var pool = key === 'random' ? BANK.slice() : BANK.filter(function (q) { return q.cat === key; });
    if (!pool.length) { toast('这个范围暂时没有题目'); return; }
    var picked = shuffle(pool).slice(0, 10);
    var title = key === 'random' ? '随机练习 · 10 题' : catName(key) + (pool.length > 10 ? ' · 随机 10 题' : ' · 全部 ' + pool.length + ' 题');
    startSession({ mode: 'practice', title: title, ids: picked.map(function (q) { return q.id; }), sourceKey: key });
  }

  function submitCode() {
    var inp = $('jyCodeIn'); if (!inp) return;
    var res = decodeCode(inp.value);
    if (res.error) { toast(res.error, 3200); return; }
    openHomework(res.ids, res.code);
  }

  /* ============================================================
     老师出题 / 学生自选：选课文 → 勾题目 → 开始练习 / 生成作业
     ============================================================ */
  function openBuilder(role, preselectLesson) {
    if (role === 'teacher' && !teacherUnlocked) {
      openTeacherGate(function () { openBuilder('teacher', preselectLesson); });
      return;
    }
    st.screen = 'builder'; st.lastHw = null;
    var pre = {};
    if (Array.isArray(preselectLesson)) preselectLesson.forEach(function (l) { pre[l] = true; });
    else if (preselectLesson) pre[preselectLesson] = true;
    st.builder = { role: role, lessons: pre, type: 'all', checked: {} };
    var back = $('jyBack'); if (back) back.textContent = '← 返回';
    var badge = $('jyBadge'); if (badge) badge.textContent = role === 'teacher' ? '老师出题' : '自选练习';
    renderBuilder();
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function bPool() {
    var b = st.builder;
    var sels = Object.keys(b.lessons).filter(function (k) { return b.lessons[k]; });
    return BANK.filter(function (q) {
      if (sels.length && !q.lessons.some(function (l) { return b.lessons[l]; })) return false;
      if (b.type !== 'all' && q.cat !== b.type) return false;
      return true;
    });
  }
  function pruneChecked() {
    var pool = bPool(), keep = {};
    pool.forEach(function (q) { keep[q.id] = 1; });
    Object.keys(st.builder.checked).forEach(function (id) { if (!keep[id]) delete st.builder.checked[id]; });
  }
  function selectedIds() { return BANK.filter(function (q) { return st.builder.checked[q.id]; }).map(function (q) { return q.id; }); }
  function qPreview(q) {
    if (q.py) return q.py + ' → ＿＿＿＿';
    if (q.type === 'choice') return q.stem + ' ' + q.options.map(function (o, i) { return 'ABCD'[i] + '. ' + o; }).join(' ');
    if (q.type === 'short') return q.stem + '（简答）';
    if (q.type === 'judge') return q.stem + '（判断对错）';
    return String(q.stem || '').replace(/\{\d+\}/g, '＿＿＿＿');
  }
  function catBadgeClass(c, id) { return 'jy-badge ' + c + ' c-' + id; }
  function rerenderBuilder() {
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    renderBuilder();
    try { window.scrollTo(0, y); } catch (e) {}
  }
  function renderBuilder() {
    var b = st.builder;
    if (!b) { openBuilder('student'); return; }
    var isTeacher = b.role === 'teacher';
    var pool = bPool(); var byCat = {};
    pool.forEach(function (q) { (byCat[q.cat] = byCat[q.cat] || []).push(q); });
    var typeCounts = {}; BANK.forEach(function (q) { typeCounts[q.cat] = (typeCounts[q.cat] || 0) + 1; });

    var lessonHtml = GROUPS.map(function (g) {
      var ls = LESSONS.filter(function (l) { return l.group === g.id; });
      if (!ls.length) return '';
      return '<div class="jy-lgroup"><div class="jy-lgroup-name">' + g.icon + ' ' + esc(g.name) + '</div><div class="jy-lchips">' +
        ls.map(function (l) { return '<button type="button" class="jy-lchip' + (b.lessons[l.id] ? ' on' : '') + '" data-jylesson="' + l.id + '">' + esc(l.name) + ' <i>' + (LCOUNT[l.id] || 0) + '</i></button>'; }).join('') + '</div></div>';
    }).join('');

    var typeHtml = '<button type="button" class="jy-type' + (b.type === 'all' ? ' on' : '') + '" data-jytype="all">全部题型 <i>' + BANK.length + '</i></button>' +
      CATS.map(function (c) { return '<button type="button" class="jy-type' + (b.type === c.id ? ' on' : '') + '" data-jytype="' + c.id + '">' + c.icon + ' ' + c.name + ' <i>' + (typeCounts[c.id] || 0) + '</i></button>'; }).join('');

    var listHtml = '';
    CATS.forEach(function (c) {
      var arr = byCat[c.id] || []; if (!arr.length) return;
      listHtml += '<div class="jy-qcat"><span>' + c.icon + ' ' + c.name + '</span><i>' + arr.length + ' 题</i></div>';
      arr.forEach(function (q) {
        var on = !!b.checked[q.id];
        var meta = '<span class="' + catBadgeClass('cat', q.cat) + '">' + c.icon + ' ' + c.name + '</span>' +
          '<span class="jy-qrow-src">' + esc(q.src || '') + '</span>' +
          '<span class="jy-qrow-les">· ' + esc(lessonNames(q)) + '</span>' +
          (q.round3 ? '<span class="jy-auto jy-roundtag">默写本</span>' : '') +
          (q.auto ? '<span class="jy-auto">配套练习</span>' : '') +
          (q.paper ? '<span class="jy-auto jy-papertag">老师卷</span>' : '');
        listHtml += '<label class="jy-qrow' + (on ? ' on' : '') + '" data-qrow="' + q.id + '"><input type="checkbox" data-jycheck="' + q.id + '"' + (on ? ' checked' : '') + ' aria-label="选择第 ' + q.id + ' 题"><span class="jy-qrow-main"><span class="jy-qrow-meta">' + meta + '</span><span class="jy-qrow-stem">' + esc(qPreview(q)) + '</span></span></label>';
      });
    });
    if (!pool.length) listHtml = '<div class="jy-empty">当前筛选下没有题目，换一换课文或题型吧。</div>';

    var actBtns = '';
    if (isTeacher) actBtns += '<button type="button" class="btn purple" id="jyMakeHw">📋 生成作业</button>';
    actBtns += '<button type="button" class="btn primary" id="jyStartSel">▶ 开始练习</button>';

    $('jyBody').innerHTML =
      '<div class="jy-bhead">' +
        '<button type="button" class="jy-link jy-backlink" id="jyBldBack">← 返回积累与运用首页</button>' +
        '<h3>' + (isTeacher ? '🧑‍🏫 老师出题 · 按课文选好要考的题' : '🎯 自选题目练习') + '</h3>' +
        '<p class="q-sub">' + (isTeacher ? '第 1 步点课文（可多选），第 2 步勾题目，然后点「生成作业」把链接或作业码发给学生；也可以自己先做一遍。' : '点课文或题型筛选，勾选想练的题目，再点「开始练习」。') + '</p>' +
      '</div>' +
      '<div class="game-card jy-step">' +
        '<div class="jy-step-t"><span class="jy-step-no">1</span><b>选课文</b><small>可多选；一个都不选就显示全部题目</small></div>' +
        '<div class="jy-lgroups">' + lessonHtml + '</div>' +
        '<div class="jy-lauth"><button type="button" class="jy-link" id="jyAllLessons">全选课文</button><button type="button" class="jy-link" id="jyNoLessons">清空选课</button></div>' +
      '</div>' +
      '<div class="game-card jy-step">' +
        '<div class="jy-step-t"><span class="jy-step-no">2</span><b>勾选题目</b><small>要考哪几题就勾哪几题</small></div>' +
        '<div class="jy-types" id="jyTypes">' + typeHtml + '</div>' +
        '<div class="jy-listbar"><span id="jyPoolInfo">当前列出 <b>' + pool.length + '</b> 题，已勾选 <b id="jySelCount">0</b> 题</span><span class="jy-listacts"><button type="button" class="jy-link" id="jyPickAll">全选当前</button><button type="button" class="jy-link" id="jyPickNone">取消当前</button><button type="button" class="jy-link" id="jyPickClear">清空全部</button></span></div>' +
        '<div class="jy-qlist" id="jyQList">' + listHtml + '</div>' +
      '</div>' +
      '<div class="jy-actionbar" id="jyActionBar"><div class="jy-act-info">共选好 <b id="jySelCount2">0</b> 题</div><div class="jy-act-btns">' + actBtns + '</div></div>' +
      '<div id="jyHwOut"></div>';

    /* 绑定：选课文 */
    $$('#jyBody [data-jylesson]').forEach(function (btn) {
      btn.onclick = function () {
        var id = btn.dataset.jylesson;
        if (b.lessons[id]) delete b.lessons[id]; else b.lessons[id] = true;
        pruneChecked(); rerenderBuilder();
      };
    });
    $('jyAllLessons').onclick = function () { LESSONS.forEach(function (l) { b.lessons[l.id] = true; }); pruneChecked(); rerenderBuilder(); };
    $('jyNoLessons').onclick = function () { b.lessons = {}; pruneChecked(); rerenderBuilder(); };
    /* 绑定：题型筛选 */
    $$('#jyTypes [data-jytype]').forEach(function (btn) {
      btn.onclick = function () { b.type = btn.dataset.jytype; pruneChecked(); rerenderBuilder(); };
    });
    /* 绑定：逐题勾选 */
    $$('#jyQList [data-jycheck]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var id = cb.dataset.jycheck;
        if (cb.checked) b.checked[id] = true; else delete b.checked[id];
        var row = cb.closest('.jy-qrow'); if (row) row.classList.toggle('on', cb.checked);
        updateSelUI();
      });
    });
    $('jyPickAll').onclick = function () { pool.forEach(function (q) { b.checked[q.id] = true; }); syncCheckUI(); };
    $('jyPickNone').onclick = function () { pool.forEach(function (q) { delete b.checked[q.id]; }); syncCheckUI(); };
    $('jyPickClear').onclick = function () { b.checked = {}; syncCheckUI(); };
    $('jyStartSel').onclick = function () {
      var ids = selectedIds();
      if (!ids.length) { toast('先勾选至少一道题'); return; }
      startSession({ mode: 'practice', title: (isTeacher ? '老师组卷 · 自测 ' : '自选练习 · ') + ids.length + ' 题', ids: ids, sourceKey: 'custom' });
    };
    if ($('jyMakeHw')) $('jyMakeHw').onclick = makeHomework;
    $('jyBldBack').onclick = landing;
    updateSelUI();
  }
  function syncCheckUI() {
    var b = st.builder;
    $$('#jyQList [data-jycheck]').forEach(function (cb) {
      var on = !!b.checked[cb.dataset.jycheck];
      cb.checked = on;
      var row = cb.closest('.jy-qrow'); if (row) row.classList.toggle('on', on);
    });
    updateSelUI();
  }
  function updateSelUI() {
    if (!st.builder) return;
    var n = Object.keys(st.builder.checked).length;
    ['jySelCount', 'jySelCount2'].forEach(function (id) { var el = $(id); if (el) el.textContent = String(n); });
    ['jyStartSel', 'jyMakeHw'].forEach(function (id) { var el = $(id); if (el) el.disabled = (n === 0); });
  }
  function copyFromInput(inp, okMsg) {
    if (!inp) return;
    function fallback() {
      try {
        inp.focus(); inp.select(); if (inp.setSelectionRange) inp.setSelectionRange(0, inp.value.length);
        var ok = document.execCommand('copy');
        toast(ok ? okMsg : '请长按输入框全选后复制', 2600);
      } catch (e) { toast('请长按输入框全选后复制', 2600); }
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(inp.value).then(function () { toast(okMsg); }, fallback);
    } else fallback();
  }
  function makeHomework() {
    var ids = selectedIds();
    if (!ids.length) { toast('先勾选至少一道题'); return; }
    var code = encodeIds(ids);
    var link = hwBaseUrl() + '#hw=' + code;
    st.lastHw = { code: code, link: link, ids: ids };
    $('jyHwOut').innerHTML =
      '<div class="game-card jy-hwout" id="jyHwOutCard">' +
        '<div class="jy-step-t"><span class="jy-step-ico">📋</span><b>作业已生成（' + ids.length + ' 题）</b></div>' +
        '<p class="q-sub">把下面的链接或作业码发给学生：点开链接就会自动进入这份作业；也可以在站台「积累与运用专项 → 我有作业码」里粘贴作业码。</p>' +
        '<div class="jy-hwfield"><label for="jyHwLink">作业链接（发到班级群，学生点开即答）</label><div class="jy-copyrow"><input id="jyHwLink" type="text" readonly value="' + esc(link) + '"><button type="button" class="btn soft-green sm" id="jyCopyLink">复制链接</button></div></div>' +
        '<div class="jy-hwfield"><label for="jyHwCode">作业码（也可以只发这一串）</label><div class="jy-copyrow jy-code-row"><input id="jyHwCode" type="text" readonly class="jy-code" value="' + esc(code) + '"><button type="button" class="btn soft-green sm" id="jyCopyCode">复制作业码</button></div></div>' +
        '<div class="jy-hwbtns"><button type="button" class="btn primary" id="jyHwTry">👀 我先做一遍</button><button type="button" class="btn ghost" id="jyHwPrint">🖨️ 打印纸质试卷</button></div>' +
        '<p class="jy-note">作业只包含你勾选的这 ' + ids.length + ' 道题。学生交卷后马上能看到得分和每题解析；作答记录保存在学生自己的设备上，不会上传。</p>' +
      '</div>';
    $('jyCopyLink').onclick = function () { copyFromInput($('jyHwLink'), '作业链接已复制'); };
    $('jyCopyCode').onclick = function () { copyFromInput($('jyHwCode'), '作业码已复制'); };
    $('jyHwTry').onclick = function () { startSession({ mode: 'practice', title: '老师组卷 · 先做一遍（' + ids.length + ' 题）', ids: ids.slice(), sourceKey: 'custom' }); };
    $('jyHwPrint').onclick = function () { printPaper(ids, ids.every(function (id) { return MAP[id] && MAP[id].round3; }) ? '四年级上册 · 期末生字词三轮默写' : '四年级上册 · 积累与运用专项'); };
    var card = $('jyHwOutCard');
    if (card && card.scrollIntoView) { try { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { card.scrollIntoView(); } }
    toast('作业已生成，共 ' + ids.length + ' 题');
  }

  /* ============================================================
     答题页：填空 / 选择 / 判断 / 简答，交卷批改
     ============================================================ */
  var CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];

  function setBack(label) { var b = $('jyBack'); if (b) b.textContent = label; }

  function isComplete(q, a) {
    if (q.type === 'fill') {
      if (!Array.isArray(a)) return false;
      for (var k = 0; k < q.answers.length; k++) if (!String(a[k] || '').trim()) return false;
      return true;
    }
    if (q.type === 'choice') return typeof a === 'number';
    if (q.type === 'judge') return typeof a === 'boolean';
    if (q.type === 'short') return !!String(a || '').trim();
    return false;
  }
  function answeredCount() {
    var s = st.session; if (!s) return 0;
    var n = 0; s.ids.forEach(function (id) { if (isComplete(MAP[id], s.answers[id])) n++; });
    return n;
  }
  function isFillCorrect(q, a) {
    if (!Array.isArray(a)) return false;
    for (var k = 0; k < q.answers.length; k++) {
      var u = norm(a[k]); if (!u) return false;
      var ok = q.answers[k].some(function (alt) { return norm(alt) === u; });
      if (!ok) return false;
    }
    return true;
  }
  function computeStats() {
    var s = st.session, total = 0, correct = 0, pending = 0, wrongIdx = [], pendingIdx = [];
    for (var idx = 0; idx < s.ids.length; idx++) {
      var id = s.ids[idx], q = MAP[id], a = s.answers[id], ok = false;
      if (q.noScore) continue; // 习作等不自动判分的题不进总分
      total++;
      if (q.type === 'fill') ok = isFillCorrect(q, a) && !qHelped(s, id);
      else if (q.type === 'choice') ok = (typeof a === 'number' && a === q.answer);
      else if (q.type === 'judge') ok = (typeof a === 'boolean' && a === q.answer);
      else if (q.type === 'short') {
        if (String(a || '').trim()) {
          if (s.self[id] === true) ok = true;
          else if (s.self[id] === undefined) { pending++; pendingIdx.push(idx); continue; }
        }
      }
      if (ok) correct++; else wrongIdx.push(idx);
    }
    return { total: total, correct: correct, wrongIdx: wrongIdx, pending: pending, pendingIdx: pendingIdx, score: total ? Math.round(correct / total * 100) : 0 };
  }

  function openHomework(ids, code) {
    showView('jy');
    startSession({ mode: 'homework', title: '积累与运用专项作业', ids: (ids || []).slice(), code: code || '', sourceKey: 'homework' });
  }

  function startSession(opts) {
    opts = opts || {};
    var ids = (opts.ids || []).filter(function (id) { return !!MAP[id]; });
    if (!ids.length) { toast('没有可练习的题目'); return; }
    var base = { mode: opts.mode || 'practice', title: opts.title || '积累与运用练习', code: opts.code || '', sourceKey: opts.sourceKey || '', ids: ids.slice() };
    st.session = { mode: base.mode, title: base.title, code: base.code, sourceKey: base.sourceKey, ids: base.ids.slice(), answers: {}, self: {}, help: {}, inputMode: opts.inputMode === 'grid' ? 'grid' : (opts.inputMode === 'keyboard' ? 'keyboard' : loadInputMode()), submitted: false, startedAt: Date.now(), submittedAt: 0, recAt: 0, opts: base };
    st.screen = 'exam'; st.lastHw = null; st.backArm = 0;
    setBack('← 返回');
    var badge = $('jyBadge'); if (badge) badge.textContent = base.mode === 'homework' ? '作业' : '练习';
    renderExam();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function fillStemHtml(q, submitted, ansArr, gridMode) {
    var parts = String(q.stem).split(/(\{\d+\})/);
    return parts.map(function (p) {
      var m = p.match(/^\{(\d+)\}$/);
      if (!m) return esc(p);
      var k = Number(m[1]);
      var ua = (ansArr && ansArr[k] !== undefined && ansArr[k] !== null) ? ansArr[k] : '';
      if (gridMode && blankGridable(q, k)) {
        return '<span class="jy-blank-slot' + (ua ? ' done' : '') + '" data-jyblank-slot="' + k + '" data-qid="' + q.id + '">' + (ua ? esc(ua) : '＿＿＿') + '</span>';
      }
      var len = String(q.answers[k][0] || '').replace(/[，。！？；、\s]/g, '').length;
      var width = Math.max(3, Math.min(len, 12)) + 1.4;
      if (q.round3) width = Math.min(len, 12) * 1.12 + 1.8;
      var cls = 'jy-in';
      if (submitted) {
        var ok = q.answers[k].some(function (alt) { return norm(alt) === norm(ua); });
        cls += ok ? ' ok' : ' no';
      }
      return '<input class="' + cls + '" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-jyblank="' + k + '" data-qid="' + q.id + '" value="' + esc(ua) + '" style="width:' + width.toFixed(2) + 'em" aria-label="第' + (k + 1) + '空"' + (submitted ? ' disabled' : '') + '>';
    }).join('');
  }
  /* 米字格书写区：每个需要写汉字的空各挂一个 GridWrite（按笔顺逐字校验） */
  function gridPadsHtml(q, s) {
    if (!q || q.type !== 'fill' || !q.answers) return '';
    var blanks = [];
    for (var k = 0; k < q.answers.length; k++) if (blankGridable(q, k)) blanks.push(k);
    if (!blanks.length) return '';
    var arr = (s.answers && Array.isArray(s.answers[q.id])) ? s.answers[q.id] : [];
    var pads = blanks.map(function (k) {
      var target = String(q.answers[k][0] || ''), ua = arr[k] || '';
      return '<div class="jy-gridpad" data-jygridpad="' + q.id + '-' + k + '">' +
        (blanks.length > 1 ? '<div class="jy-gridpad-label">第 ' + (k + 1) + ' 空 <small>共 ' + Array.from(target).length + ' 个字</small></div>' : '') +
        '<div class="jy-gridpad-mount" data-jygridmount="' + q.id + '" data-jyk="' + k + '"></div>' +
        '<div class="jy-gridpad-note' + (ua ? ' ok' : '') + '" data-jygridnote="' + q.id + '-' + k + '">' + (ua ? '已作答：<b>' + esc(ua) + '</b>（可以重新用米字格写一遍）' : '') + '</div>' +
      '</div>';
    }).join('');
    return '<div class="jy-gridmode" data-jygridmode="' + q.id + '">' +
      '<div class="jy-gridmode-head"><span class="jy-gridmode-title">✍️ 米字格书写</span><span class="jy-gridmode-tip">' + (blanks.length > 1 ? '共 ' + blanks.length + ' 空，每空在下面米字格里写。' : '') + '按笔顺逐字写，写完每个字点「确认这个字」，全部写完点「检验」。</span></div>' +
      '<div class="jy-gridpads">' + pads + '</div></div>';
  }
  function expHtml(q) { return q.explain ? '<div class="jy-exp">💡 ' + esc(q.explain) + '</div>' : ''; }

  function passageHtml(q) {
    if (!q.passage) return '';
    return '<div class="jy-passage"><div class="jy-passage-title">' + esc(q.passageTitle || '阅读材料') + '</div>' +
      String(q.passage).split('\n').map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>';
  }

  function qHtml(q, idx, showPassage) {
    var s = st.session, sub = s.submitted, a = s.answers[q.id];
    var head = '<div class="jy-qhead"><span class="jy-qno">' + (idx + 1) + '</span><span class="jy-qcat">' + catIcon(q.cat) + ' ' + catName(q.cat) + '</span><span class="jy-qsrc">' + esc(q.src || '') + (q.round3 ? ' · 默写本' : '') + (q.auto ? ' · 配套练习' : '') + (q.paper ? ' · 老师卷' : '') + '</span></div>';
    var passage = showPassage ? passageHtml(q) : '';
    var body = '', fb = '', stateCls = '';

    if (q.type === 'fill') {
      var useGrid = !sub && getSessionInputMode(s) === 'grid';
      var pyHtml = q.py ? '<div class="jy-word-py">' + esc(q.py) + '</div>' : '';
      if (useGrid) {
        /* 米字格模式：看拼音写词语只显示拼音 + 下方米字格；其他填空保留句子，汉字空变成下划线空位 */
        body = pyHtml + (q.round3 ? '' : '<div class="jy-stem jy-fill-stem">' + fillStemHtml(q, false, a, true) + '</div>') + gridPadsHtml(q, s);
        if (q.round3) body = '<div class="jy-wordq-tip">看拼音，在下面米字格里按笔顺写词语</div>' + body;
      } else {
        body = pyHtml + '<div class="jy-stem jy-fill-stem">' + fillStemHtml(q, sub, a, false) + '</div>';
      }
      if (sub) {
        var correctF = isFillCorrect(q, a), helpedF = qHelped(s, q.id);
        var okF = correctF && !helpedF;
        stateCls = okF ? 'is-right' : (correctF && helpedF ? 'is-helped' : 'is-wrong');
        var ansTxt = q.answers.length === 1 ? esc(q.answers[0][0]) : q.answers.map(function (alts, k) { return CIRCLED[k] + ' ' + esc(alts[0]); }).join('　');
        if (correctF && helpedF) fb = '<div class="jy-fb pending show">📖 照着笔顺写对啦！不过看过示范的格子不计入答对，正确答案：' + ansTxt + expHtml(q) + '</div>';
        else fb = '<div class="jy-fb ' + (okF ? 'ok' : 'no') + ' show">' + (okF ? '✅ 全对！' : '❌ 正确答案：' + ansTxt) + expHtml(q) + '</div>';
      }
    } else if (q.type === 'choice') {
      var opts = q.options.map(function (o, i) {
        var cls = 'jy-opt', chosen = (a === i);
        if (!sub && chosen) cls += ' sel';
        if (sub) { if (i === q.answer) cls += ' correct'; else if (chosen) cls += ' wrong'; }
        return '<button type="button" class="' + cls + '" data-v="' + i + '"' + (sub ? ' disabled' : '') + ' aria-pressed="' + (chosen ? 'true' : 'false') + '"><span class="jy-opt-key">' + 'ABCD'[i] + '</span><span class="jy-opt-txt">' + esc(o) + '</span></button>';
      }).join('');
      body = '<div class="jy-stem jy-choice-stem">' + esc(q.stem) + '</div><div class="jy-opts" data-jyopts="' + q.id + '">' + opts + '</div>';
      if (sub) {
        var okC = (a === q.answer);
        stateCls = okC ? 'is-right' : 'is-wrong';
        fb = '<div class="jy-fb ' + (okC ? 'ok' : 'no') + ' show">' + (okC ? '✅ 答对了！' : '❌ 正确答案：' + 'ABCD'[q.answer] + '．' + esc(q.options[q.answer])) + expHtml(q) + '</div>';
      }
    } else if (q.type === 'judge') {
      var defs = [{ v: 1, key: '√', label: '正确' }, { v: 0, key: '×', label: '错误' }];
      var jopts = defs.map(function (d) {
        var val = d.v === 1, cls = 'jy-opt', chosen = (a === val);
        if (!sub && chosen) cls += ' sel';
        if (sub) { if (val === q.answer) cls += ' correct'; else if (chosen) cls += ' wrong'; }
        return '<button type="button" class="' + cls + '" data-v="' + d.v + '"' + (sub ? ' disabled' : '') + ' aria-pressed="' + (chosen ? 'true' : 'false') + '"><span class="jy-opt-key">' + d.key + '</span><span class="jy-opt-txt">' + d.label + '</span></button>';
      }).join('');
      body = '<div class="jy-stem jy-choice-stem">' + esc(q.stem) + '</div><div class="jy-opts jy-judge" data-jyopts="' + q.id + '">' + jopts + '</div>';
      if (sub) {
        var okJ = (a === q.answer);
        stateCls = okJ ? 'is-right' : 'is-wrong';
        fb = '<div class="jy-fb ' + (okJ ? 'ok' : 'no') + ' show">' + (okJ ? '✅ 判断正确！' : '❌ 正确答案：' + (q.answer ? '√ 正确' : '× 错误')) + expHtml(q) + '</div>';
      }
    } else if (q.type === 'short') {
      var ua = typeof a === 'string' ? a : '';
      body = '<div class="jy-stem jy-choice-stem">' + esc(q.stem) + '</div><textarea class="jy-ta" data-jyshort="' + q.id + '" placeholder="请用自己的话写一写…"' + (sub ? ' disabled' : '') + '>' + esc(ua) + '</textarea>';
      if (sub) {
        var has = !!ua.trim(), self = s.self[q.id];
        if (q.noScore) {
          stateCls = 'is-pending';
          fb = '<div class="jy-fb pending show">📝 习作题不自动判分，请写在作文纸上交给老师或家长评阅。<span class="jy-ref">写作提示：' + esc(q.ref) + '</span>' + expHtml(q) + '</div>';
        } else {
          var clsS = !has ? 'no' : (self === true ? 'ok' : (self === false ? 'no' : 'pending'));
          stateCls = !has ? 'is-wrong' : (self === true ? 'is-right' : (self === false ? 'is-wrong' : 'is-pending'));
          var msg = !has ? '❌ 没有作答。' : (self === true ? '✅ 自评：写对了！' : (self === false ? '❌ 自评：没写对。' : '📝 对照参考答案，自己判断写得对不对：'));
          fb = '<div class="jy-fb ' + clsS + ' show">' + msg + '<span class="jy-ref">参考答案：' + esc(q.ref) + '</span>' + expHtml(q) +
            (has ? '<div class="jy-selfcheck" data-jyself="' + q.id + '"><button type="button" class="btn soft-green sm' + (self === true ? ' on' : '') + '" data-selfv="1">✅ 我写对了</button><button type="button" class="btn soft-red sm' + (self === false ? ' on' : '') + '" data-selfv="0">❌ 没写对</button></div>' : '') + '</div>';
        }
      }
    }
    return '<div class="jy-q ' + stateCls + (q.round3 ? ' jy-wordq' : '') + '" id="jyq-' + idx + '" data-jyq="' + q.id + '">' + passage + head + body + fb + '</div>';
  }

  function renderExam() {
    var s = st.session; if (!s) return;
    var total = s.ids.length;
    var scored = s.ids.filter(function (id) { return !MAP[id].noScore; }).length;
    var lastGroup = '';
    var qs = s.ids.map(function (id, idx) {
      var q = MAP[id];
      var showPassage = !!(q.passage && q.group && q.group !== lastGroup);
      if (q.group) lastGroup = q.group; else lastGroup = '';
      return qHtml(q, idx, showPassage);
    }).join('');
    var prog = s.submitted ? '<div class="jy-prog"><span>已交卷 ✅</span><div class="jy-progbar"><i style="width:100%"></i></div></div>' :
      '<div class="jy-prog"><span id="jyProgTxt">已答 0 / ' + total + ' 题</span><div class="jy-progbar"><i id="jyProgFill"></i></div></div>';
    var modeBar = '';
    if (!s.submitted && sessionHasGridable(s)) {
      var im = getSessionInputMode(s);
      modeBar = '<div class="jy-modebar" role="group" aria-label="作答方式"><span class="jy-modelabel">✏️ 作答方式</span>' +
        '<div class="jy-modebtns"><button type="button" class="' + (im === 'keyboard' ? 'on' : '') + '" data-jymode="keyboard" aria-pressed="' + (im === 'keyboard' ? 'true' : 'false') + '">⌨️ 键盘输入</button>' +
        '<button type="button" class="' + (im === 'grid' ? 'on' : '') + '" data-jymode="grid" aria-pressed="' + (im === 'grid' ? 'true' : 'false') + '">✍️ 米字格书写</button></div>' +
        '<span class="jy-modehint">' + (im === 'grid' ? '汉字填空题在米字格里按笔顺手写；字母序号、简答和作文仍用键盘。' : '想练字也可以点右边切到「米字格书写」，像教材同步一样按笔顺手写。') + '</span></div>';
    }
    var header = '<div class="jy-paper-head">' +
      '<div class="jy-paper-title">' + (s.mode === 'homework' ? '🔑 ' : '📝 ') + esc(s.title) + '</div>' +
      '<div class="jy-paper-meta">' + (s.mode === 'homework' ? '老师布置的作业' : '自我练习') + ' · 共 ' + total + ' 题' + (scored < total ? '（其中 ' + (total - scored) + ' 道习作不自动判分，自动判分 ' + scored + ' 题）' : '') + ' · 百分制' + (s.mode === 'homework' ? ' · 交卷后立刻出分' : '') + '</div>' + prog + modeBar + '</div>';
    var mid;
    if (!s.submitted) {
      mid = '<div class="jy-warn" id="jyWarn" hidden></div>' +
        '<div class="jy-submit"><button type="button" class="btn primary" id="jySubmitBtn">📤 交卷批改</button></div>' +
        '<p class="jy-note" style="text-align:center">做完点上面按钮交卷；交卷后每题都会告诉你对不对、正确答案和讲解。</p>';
    } else {
      mid = '<div id="jyResult"></div>';
    }
    var foot = '<div class="jy-paper-foot"><button type="button" class="jy-link" id="jyExamBack">← 返回积累与运用首页</button></div>';
    $('jyBody').innerHTML = '<div class="jy-exam">' + header + '<div id="jyQuestions">' + qs + '</div>' + mid + foot + '</div>';
    bindExam();
    if (s.submitted) renderResult(); else updateExamProgress();
  }

  function updateExamProgress() {
    var s = st.session; if (!s || s.submitted) return;
    var n = answeredCount(), pct = s.ids.length ? Math.round(n / s.ids.length * 100) : 0;
    var txt = $('jyProgTxt'); if (txt) txt.textContent = '已答 ' + n + ' / ' + s.ids.length + ' 题';
    var fill = $('jyProgFill'); if (fill) fill.style.width = pct + '%';
  }

  function onJyGridDone(qid, k, ok, text, info) {
    var s = st.session; if (!s || s.submitted) return;
    var q = MAP[qid]; if (!q || q.type !== 'fill' || !ok) return;
    var arr = s.answers[qid]; if (!Array.isArray(arr)) arr = s.answers[qid] = [];
    arr[k] = String(text || q.answers[k][0]);
    var helped = !!(info && info.helped);
    setHelped(s, qid, k, helped);
    var note = document.querySelector('[data-jygridnote="' + qid + '-' + k + '"]');
    if (note) {
      note.className = 'jy-gridpad-note ' + (helped ? 'helped' : 'ok');
      note.innerHTML = helped ? ('📖 看过示范写对了：<b>' + esc(arr[k]) + '</b>（看过答案的格子不计入答对）') : ('✅ 写完了：<b>' + esc(arr[k]) + '</b>');
    }
    var slot = document.querySelector('.jy-q[data-jyq="' + qid + '"] [data-jyblank-slot="' + k + '"]');
    if (slot) { slot.textContent = arr[k]; slot.classList.add('done'); }
    updateExamProgress();
    try { if (typeof sfx === 'function') sfx(!helped); } catch (e) {}
  }

  function bindExam() {
    var s = st.session; if (!s) return;
    var backLink = $('jyExamBack'); if (backLink) backLink.onclick = onBack;
    if (!s.submitted) {
      $$('#jyBody [data-jymode]').forEach(function (btn) { btn.onclick = function () { setJyInputMode(btn.dataset.jymode); }; });
      $$('#jyQuestions .jy-in').forEach(function (inp) {
        inp.addEventListener('input', function () {
          var qid = inp.dataset.qid, k = Number(inp.dataset.jyblank);
          var arr = s.answers[qid]; if (!Array.isArray(arr)) arr = s.answers[qid] = [];
          arr[k] = inp.value;
          setHelped(s, qid, k, false);
          updateExamProgress();
        });
      });
      $$('#jyQuestions [data-jygridmount]').forEach(function (mount) {
        var qid = mount.dataset.jygridmount, k = Number(mount.dataset.jyk), q = MAP[qid];
        if (!q || q.type !== 'fill' || !window.GridWrite) return;
        var target = String(q.answers[k][0] || '');
        try {
          GridWrite.mount(mount, target, { onDone: function (ok, text, info) { onJyGridDone(qid, k, ok, text, info); } });
        } catch (e) {
          mount.innerHTML = '<p class="jy-gridpad-err">这个字的笔顺数据暂时缺失，请点上面「键盘输入」作答。</p>';
        }
      });
      $$('#jyQuestions .jy-ta').forEach(function (ta) {
        ta.addEventListener('input', function () { s.answers[ta.dataset.jyshort] = ta.value; updateExamProgress(); });
      });
      $$('#jyQuestions [data-jyopts] .jy-opt').forEach(function (btn) {
        btn.onclick = function () {
          var wrap = btn.closest('[data-jyopts]'), qid = wrap.dataset.jyopts, q = MAP[qid];
          var v = Number(btn.dataset.v);
          s.answers[qid] = q.type === 'judge' ? (v === 1) : v;
          $$('.jy-opt', wrap).forEach(function (b) { b.classList.remove('sel'); b.setAttribute('aria-pressed', 'false'); });
          btn.classList.add('sel'); btn.setAttribute('aria-pressed', 'true');
          updateExamProgress();
        };
      });
      $('jySubmitBtn').onclick = trySubmit;
    } else {
      $$('#jyQuestions [data-jyself] button').forEach(function (btn) {
        btn.onclick = function () {
          var qid = btn.closest('[data-jyself]').dataset.jyself;
          s.self[qid] = (btn.dataset.selfv === '1');
          persistRecord();
          var y = window.pageYOffset || document.documentElement.scrollTop || 0;
          renderExam();
          try { window.scrollTo(0, y); } catch (e) {}
        };
      });
    }
  }

  function trySubmit() {
    var s = st.session; if (!s || s.submitted) return;
    var miss = [];
    s.ids.forEach(function (id, idx) { if (!isComplete(MAP[id], s.answers[id])) miss.push(idx + 1); });
    if (miss.length) {
      var warn = $('jyWarn'); if (!warn) return;
      warn.hidden = false;
      warn.innerHTML = '⚠️ 还有 <b>' + miss.length + '</b> 题没有作答（第 ' + miss.slice(0, 12).join('、') + (miss.length > 12 ? '…' : '') + ' 题）。确定现在交卷吗？<div class="jy-warn-btns"><button type="button" class="btn soft-red sm" id="jyWarnYes">仍然交卷</button><button type="button" class="btn ghost sm" id="jyWarnNo">继续答题</button></div>';
      $('jyWarnYes').onclick = doSubmit;
      $('jyWarnNo').onclick = function () { warn.hidden = true; };
      if (warn.scrollIntoView) { try { warn.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {} }
      return;
    }
    doSubmit();
  }
  function doSubmit() {
    var s = st.session; if (!s || s.submitted) return;
    s.submitted = true; s.submittedAt = Date.now(); s.recAt = Date.now();
    persistRecord();
    var stt = computeStats();
    try { if (typeof sfx === 'function') sfx(stt.score >= 60); } catch (e) {}
    renderExam();
    var res = $('jyResult');
    if (res && res.scrollIntoView) { try { res.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { res.scrollIntoView(); } }
  }

  function renderResult() {
    var s = st.session, stt = computeStats(), el = $('jyResult'); if (!el) return;
    var cls = stt.score >= 85 ? '' : (stt.score >= 60 ? ' mid' : ' low');
    var emoji = stt.score >= 95 ? '🏆' : (stt.score >= 85 ? '🎉' : (stt.score >= 60 ? '💪' : '🌱'));
    var title = stt.pending ? '还有 ' + stt.pending + ' 道简答题等你对照参考答案自评' :
      (stt.score >= 95 ? '太棒了，几乎全对！' : (stt.score >= 85 ? '很不错，继续保持！' : (stt.score >= 60 ? '基础还可以，把错题弄懂就更好了' : '别灰心，看看解析再练一次吧')));
    var lines = '<p>答对 <b>' + stt.correct + '</b> / ' + stt.total + ' 题' +
      (stt.wrongIdx.length ? '　答错或未答 ' + stt.wrongIdx.length + ' 题' : '') +
      (stt.pending ? '　待自评 ' + stt.pending + ' 题' : '') + '</p>';
    if (stt.pending) lines += '<p class="jy-pending-tip">📝 简答题请对照每题下面的参考答案自评：点「我写对了 / 没写对」，得分会自动更新。</p>';
    var hasEssay = s.ids.some(function (id) { return MAP[id].noScore; });
    if (hasEssay) lines += '<p>✍️ 卷末习作题不自动判分，请写在作文纸上交给老师或家长评阅；上面的得分是其余自动判分题按百分制折算的结果。</p>';
    lines += '<p>' + (s.mode === 'homework' ? '✅ 这份作业已提交，下面每题都有正确答案和解析。' : '📖 下面每题都有正确答案和解析，错题重点看一遍。') + '</p>';
    var btns = '<div class="jy-result-btns">';
    if (stt.wrongIdx.length) btns += '<button type="button" class="btn soft-red sm" id="jyGoWrong" data-idx="' + stt.wrongIdx[0] + '">🔍 看第一道错题</button>';
    btns += '<button type="button" class="btn primary sm" id="jyRedo">🔄 再做一遍</button><button type="button" class="btn ghost sm" id="jyBackLanding">🏠 返回首页</button></div>';
    el.innerHTML = '<div class="jy-result-box' + cls + '"><div class="jy-result-top"><div class="jy-score">' + stt.score + '<small>分</small></div><div class="jy-result-emoji">' + emoji + '</div></div><h3>' + title + '</h3>' + lines + btns + '</div>';
    var redo = $('jyRedo'); if (redo) redo.onclick = function () { startSession(s.opts); };
    var home = $('jyBackLanding'); if (home) home.onclick = landing;
    var fw = $('jyGoWrong');
    if (fw) fw.onclick = function () {
      var elx = $('jyq-' + fw.dataset.idx);
      if (elx && elx.scrollIntoView) { try { elx.scrollIntoView({ behavior: 'smooth', block: 'start' }); elx.classList.add('jy-flash'); setTimeout(function () { elx.classList.remove('jy-flash'); }, 1400); } catch (e) { elx.scrollIntoView(); } }
    };
  }

  function persistRecord() {
    var s = st.session; if (!s || !s.submitted || !s.recAt) return;
    var stt = computeStats();
    var rec = { at: s.recAt, mode: s.mode, title: s.title, code: s.code || '', total: stt.total, correct: stt.correct, score: stt.score, pending: stt.pending };
    try {
      var arr = loadRecords(), found = -1;
      for (var i = 0; i < arr.length; i++) { if (arr[i] && arr[i].at === s.recAt) { found = i; break; } }
      if (found >= 0) arr[found] = rec; else arr.unshift(rec);
      arr = arr.slice(0, 10);
      localStorage.setItem(REC_KEY, JSON.stringify(arr));
    } catch (e) {}
  }

  /* ============================================================
     打印纸质试卷
     ============================================================ */
  function printPaper(ids, title) {
    var lastGroup = '';
    var wordMode = ids.length > 0 && ids.every(function (id) { return MAP[id] && MAP[id].round3; });
    var qs = ids.map(function (id, idx) {
      var q = MAP[id], body = '', pre = '';
      if (q.passage && q.group && q.group !== lastGroup) {
        pre = '<div class="jy-ps-passage"><b>' + esc(q.passageTitle || '阅读材料') + '</b>' + String(q.passage).split('\n').map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>';
      }
      if (q.group) lastGroup = q.group; else lastGroup = '';
      if (q.type === 'fill') {
        if (q.py) body = '<span class="jy-ps-py">' + esc(q.py) + '</span><span class="jy-ps-blank jy-ps-wordblank"></span>';
        else body = esc(q.stem).replace(/\{(\d+)\}/g, '<span class="jy-ps-blank"></span>');
      } else if (q.type === 'choice') {
        body = esc(q.stem) + '<div class="jy-ps-opts">' + q.options.map(function (o, i) { return '<span class="jy-ps-opt">' + 'ABCD'[i] + '．' + esc(o) + '</span>'; }).join('') + '</div>';
      } else if (q.type === 'judge') {
        body = esc(q.stem) + '（　　）';
      } else if (q.noScore) {
        body = esc(q.stem) + '<div class="jy-ps-essay">（请在作文纸上作答，自拟题目，350字左右）</div>';
      } else {
        body = esc(q.stem) + '<span class="jy-ps-line"></span><span class="jy-ps-line"></span><span class="jy-ps-line"></span>';
      }
      return pre + '<div class="jy-ps-q"><span class="n">' + (idx + 1) + '．</span>' + body + '</div>';
    }).join('');
    $('printSheet').innerHTML = '<div class="jy-ps' + (wordMode ? ' jy-ps-words' : '') + '"><div class="jy-ps-head"><h1>' + esc(title) + '</h1><p>姓名：____________　班级：____________　得分：____________</p></div><div class="jy-ps-meta">共 ' + ids.length + ' 题　出题时间：' + fmtTime(Date.now()) + '　（语文小书院 · 积累与运用专项）</div><div class="jy-ps-list">' + qs + '</div></div>';
    setTimeout(function () { try { window.print(); } catch (e) { toast('这个浏览器不支持直接打印，可以按 Ctrl+P'); } }, 80);
  }

  /* ============================================================
     返回与初始化
     ============================================================ */
  function onBack() {
    if (st.screen === 'landing') { showView('home'); return; }
    if (st.screen === 'exam' && st.session && !st.session.submitted && answeredCount() > 0) {
      if (Date.now() - st.backArm < 3000) { st.backArm = 0; landing(); return; }
      st.backArm = Date.now(); setBack('再点一次退出');
      toast('作答还没交卷，再点一次会退出并清空本次作答', 2800);
      var sAt = st.session;
      setTimeout(function () {
        if (st.screen === 'exam' && st.session === sAt && !st.session.submitted && st.backArm) { st.backArm = 0; setBack('← 返回'); }
      }, 3200);
      return;
    }
    st.backArm = 0; landing();
  }

  function handleHash() {
    var h = location.hash || '';
    if (h.indexOf('hw=') < 0) return false;
    var res = decodeCode(h);
    if (res.error) { toast(res.error, 3600); return true; }
    /* 作业链接是学生点开就要答题的入口：如果引导正好开着，先无痕收起，别挡住作业 */
    if (window.ywGuide && typeof window.ywGuide.dismissForLink === 'function') { try { window.ywGuide.dismissForLink(); } catch (e) {} }
    openHomework(res.ids, res.code);
    return true;
  }

  function initJy() {
    var card = $('cardJy'); if (card) card.addEventListener('click', function () { jyEnter(); });
    var back = $('jyBack'); if (back) back.addEventListener('click', onBack);
    var pad = $('tPinPad');
    if (pad) pad.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var k = b.getAttribute('data-pinkey');
      if (k != null) { addPinDigit(k); return; }
      var act = b.getAttribute('data-pinact');
      if (act === 'del') delPinDigit();
      else if (act === 'clear') { pinEntry = ''; pinError(''); paintPin(); }
    });
    if ($('tPinOk')) $('tPinOk').addEventListener('click', submitTeacherPin);
    if ($('tPinCancel')) $('tPinCancel').addEventListener('click', closeTeacherGate);
    var pinMask = $('tPinMask'); if (pinMask) pinMask.addEventListener('click', function (e) { if (e.target === pinMask) closeTeacherGate(); });
    document.addEventListener('keydown', onPinKey);
    paintPin();
    handleHash();
    window.addEventListener('hashchange', function () { handleHash(); });
  }

  function jyEnter() {
    showView('jy');
    st.backArm = 0;
    landing();
  }
  window.jyEnter = jyEnter;
  window.jyApp = {
    bank: BANK, lessons: LESSONS, cats: CATS, wordUnits: wordUnits,
    encodeIds: encodeIds, decodeCode: decodeCode,
    state: st, landing: landing, openBuilder: openBuilder, startSession: startSession,
    openHomework: openHomework, startWordUnit: startWordUnit, startAllWords: startAllWords, printPaper: printPaper,
    setInputMode: setJyInputMode, getInputMode: loadInputMode,
    unlockTeacher: function (pin) { if (String(pin) === TEACHER_PIN) { teacherUnlocked = true; return true; } return false; },
    lockTeacher: function () { teacherUnlocked = false; },
    isTeacherUnlocked: function () { return teacherUnlocked; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initJy); else initJy();
})();
