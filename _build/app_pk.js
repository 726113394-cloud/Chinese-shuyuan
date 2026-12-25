/* ============================================================
   🤖 AI 分身 PK · 语文练习站台（四年级上册）
   名单/分身来自作业过关墙语文场次；血量 PK：同题抢答 / 个人题卡；
   1v1 与多人个人赛（我 + 2 位分身）；独立战绩 aiPkLocalYwV1。
   ============================================================ */
'use strict';
(function () {
  if (typeof window === 'undefined') return;
  var CLASSES = window.__AI_CLASSES__ || {};
  var LS_KEY = 'aiPkLocalYwV1';
  /* 米字格书写更花时间：PK 已整体降难度——分身答对率下调、答题放慢、只扣学生 10 血 */
  var MAX_Q_RACE = 10, MAX_Q_CARD = 8, Q_MS = 22000, HIT = 20, AI_HIT = 10, HP0 = 100;
  function qLimit(mode) { return mode === 'card' ? MAX_Q_CARD : MAX_Q_RACE; }
  function aiAccOf(stu) { var p = Number(stu && stu.p) || 0.6; return Math.max(0.25, Math.min(0.65, p * 0.7)); }
  var TIERS = [{ id: 'S', min: 90, icon: '👑' }, { id: 'A', min: 80, icon: '🥇' }, { id: 'B', min: 70, icon: '🥈' }, { id: 'C', min: 60, icon: '🥉' }, { id: 'D', min: -1e9, icon: '🌱' }];
  function tierOf(v) { v = Number(v) || 0; for (var i = 0; i < TIERS.length; i++) if (v >= TIERS[i].min) return TIERS[i]; return TIERS[TIERS.length - 1]; }
  function loadDb() { try { var d = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); if (d && d.students) return d; } catch (e) {} return { students: {} }; }
  function saveDb(d) { try { localStorage.setItem(LS_KEY, JSON.stringify(d)); } catch (e) {} }
  function keyOf(cls, stu) { return cls + '|' + stu.n; }
  function recOf(cls, stu) { var db = loadDb(), k = keyOf(cls, stu), r = db.students[k]; if (!r || typeof r.rating !== 'number') r = { rating: Number(stu.a) || 60, played: 0, wins: 0, losses: 0, history: [] }; return { db: db, key: k, rec: r }; }
  function effOf(db, cls, stu) { var r = db.students[keyOf(cls, stu)]; return (r && typeof r.rating === 'number') ? r.rating : (Number(stu.a) || 60); }
  function listOf(cls) { return CLASSES[cls] || []; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- 四上考试题型题库：同题抢答用选择题型，个人题卡用书写题型 ---------- */
  function norm(s) { return String(s || '').replace(/[\s，。！？；：、“”‘’（）()《》〈〉—…·,.!?;:'"\-]/g, ''); }
  var QPOOL = [], QCARD = [];
  function buildPool() {
    QPOOL = []; QCARD = [];
    if (typeof TB4A === 'undefined') return;
    var D = TB4A, ws = D.words || [], sz = D.shizi || [], ps = D.poems || [], rj = D.riji || [], xz = D.xiezi || [];
    // 词语表：看拼音选词语（抢答） / 看拼音写词语（题卡）
    ws.forEach(function (it) {
      var wrong = shuffle(ws.filter(function (x) { return x.w !== it.w; })).slice(0, 3).map(function (x) { return x.w; });
      if (wrong.length === 3) QPOOL.push({ cat: '词语表·看拼音选词语', q: '<span class="pk-py">' + esc(it.p) + '</span>', sub: '这是四上词语表里的哪个词？', opts: shuffle([it.w].concat(wrong)), ans: it.w, tip: '「' + it.w + '」读作 ' + it.p + '。' });
      QCARD.push({ type: 'write', cat: '拼写·看拼音写词语', q: '<span class="pk-py">' + esc(it.p) + '</span>', sub: '看拼音写词语（在米字格里按笔顺写）', ans: it.w, tip: '正确写法：' + it.w + '（' + it.p + '）' });
    });
    // 写字表：看拼音写汉字（题卡）
    xz.forEach(function (u) { (u.chars || []).forEach(function (it) { QCARD.push({ type: 'write', cat: '写字·看拼音写汉字', q: '<span class="pk-py">' + esc(it.p) + '</span>', sub: '看拼音写汉字', ans: it.c, tip: '正确写法：' + it.c + '（' + it.p + '）' }); }); });
    // 识字表：看字选读音（抢答）
    var used = {};
    sz.forEach(function (it) {
      if (used[it.c]) return; used[it.c] = 1;
      var wrong = shuffle(sz.filter(function (x) { return x.p !== it.p; })).slice(0, 3).map(function (x) { return x.p; });
      if (wrong.length === 3) QPOOL.push({ cat: '识字表·选正确读音', q: '「' + esc(it.c) + '」的正确读音是？', sub: '四上识字表', opts: shuffle([it.p].concat(wrong)), ans: it.p, tip: '「' + it.c + '」读 ' + it.p + '。' });
    });
    // 古诗注释（抢答）
    var allNotes = [];
    ps.forEach(function (p) { (p.notes || []).forEach(function (n) { allNotes.push({ w: n.w, m: n.m, t: p.title }); }); });
    allNotes.forEach(function (n) {
      var wrong = shuffle(allNotes.filter(function (x) { return x.m !== n.m; })).slice(0, 3).map(function (x) { return x.m; });
      if (wrong.length === 3) QPOOL.push({ cat: '古诗词·注释', q: '《' + esc(n.t) + '》中「' + esc(n.w) + '」是什么意思？', sub: '注释考查', opts: shuffle([n.m].concat(wrong)), ans: n.m, tip: n.w + '：' + n.m + '。' });
    });
    // 古诗上下句：抢答四选一 + 题卡填空
    var allLines = [];
    ps.forEach(function (p) { (p.lines || []).forEach(function (l, i) { if (i > 0) allLines.push({ l: l, prev: p.lines[i - 1], t: p.title }); }); });
    allLines.forEach(function (x) {
      if (x.l.replace(/[，。！？；\s]/g, '').length < 4) return;
      var wrong = shuffle(allLines.filter(function (y) { return y.l !== x.l; })).slice(0, 3).map(function (y) { return y.l; });
      if (wrong.length === 3) QPOOL.push({ cat: '古诗词·上下句', q: '「' + esc(x.prev) + '」的下一句是？', sub: '《' + x.t + '》', opts: shuffle([x.l].concat(wrong)), ans: x.l, tip: x.prev + x.l });
      QCARD.push({ type: 'write', cat: '填空·古诗上下句', q: '「' + esc(x.prev) + '」<span style="color:#d9534f">＿＿＿＿＿＿</span>', sub: '《' + x.t + '》补出下一句', ans: x.l, tip: x.prev + x.l });
    });
    // 日积月累：抢答出处 + 题卡填空
    rj.forEach(function (g) { (g.items || []).forEach(function (it) {
      var others = shuffle(rj.flatMap(function (x) { return x.items; }).filter(function (x) { return x.src && x.t !== it.t; }));
      if (it.src) { var opts = [it.t]; others.slice(0, 3).forEach(function (x) { opts.push(x.t); }); if (opts.length === 4) QPOOL.push({ cat: '日积月累·出处', q: '「' + esc(it.t) + '」出自哪里？', sub: g.kind, opts: shuffle(opts), ans: it.t, tip: it.t + ' ——' + it.src }); }
      var half = it.t.indexOf('，');
      if (half > 0) {
        var tail = it.t.slice(half + 1), heads = it.t.slice(0, half + 1);
        QCARD.push({ type: 'write', cat: '填空·日积月累', q: '「' + esc(heads) + '」<span style="color:#d9534f">＿＿＿＿＿＿</span>', sub: g.kind + (it.src ? '（出自 ' + it.src + '）' : '') + ' 补出下一句', ans: tail, tip: it.t });
        var tails = shuffle(rj.flatMap(function (x) { return x.items; }).filter(function (x) { return x.t !== it.t; }).map(function (x) { var k = x.t.indexOf('，'); return k > 0 ? x.t.slice(k + 1) : x.t; })).slice(0, 3);
        if (tails.length === 3) QPOOL.push({ cat: '日积月累·填空', q: '「' + esc(heads) + '」的下一句是？', sub: g.kind, opts: shuffle([tail].concat(tails)), ans: tail, tip: it.t });
      }
    }); });
  }
  function getQ(kind) { if (!QPOOL.length) buildPool(); return pick(kind === 'card' && QCARD.length ? QCARD : QPOOL); }

  /* ---------- 状态 ---------- */
  var ui = {}, st = null;
  function injectCss() {
    if (document.getElementById('pkCss')) return;
    var s = document.createElement('style'); s.id = 'pkCss';
    s.textContent = '#pkLayer{position:fixed;inset:0;z-index:9999;background:rgba(24,20,14,.62);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:12px;box-sizing:border-box}#pkLayer.on{display:flex}#pkBox{width:min(720px,100%);background:#fffaf0;border-radius:18px;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.35);font-size:15px;color:#2b2116}#pkBox h3{margin:0 0 8px;font-size:1.25em}#pkBox .pk-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}#pkBox select,#pkBox input{padding:7px 9px;border:1px solid #d8c7a8;border-radius:9px;font-size:1em;background:#fff}#pkBox .pk-btn{border:0;border-radius:99px;padding:8px 16px;font-weight:700;cursor:pointer;background:#f0e2c6;color:#4a3416}#pkBox .pk-btn.pri{background:linear-gradient(135deg,#6d28d9,#2563eb);color:#fff}#pkBox .pk-btn.ok{background:#2f9e6f;color:#fff}#pkBox .pk-btn:disabled{opacity:.45;cursor:default}#pkBox .pk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:6px;max-height:170px;overflow:auto;padding:4px;border:1px dashed #d8c7a8;border-radius:10px;background:#fffdf8}#pkBox .pk-stu{padding:6px 4px;border:1px solid #eadbc0;border-radius:8px;background:#fff;cursor:pointer;font-size:.9em;text-align:center}#pkBox .pk-stu.on{outline:2px solid #6d28d9;background:#f3e8ff}#pkBox .pk-card{border:1px solid #eadbc0;border-radius:12px;padding:10px;margin:8px 0;background:#fff}#pkBox .pk-q{font-size:1.22em;line-height:1.6;margin:10px 0;font-weight:700}#pkBox .pk-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}#pkBox .pk-opt{padding:10px 8px;border:1.5px solid #d8c7a8;border-radius:12px;background:#fff;font-size:1.02em;cursor:pointer;font-weight:600;color:#2b2116}#pkBox .pk-opt.right{border-color:#2f9e6f;background:#e9faf1}#pkBox .pk-opt.wrong{border-color:#d9534f;background:#fdecea}#pkBox .pk-hprow{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}#pkBox .pk-hpc{flex:1;min-width:130px;border:1px solid #eadbc0;border-radius:12px;padding:8px;background:#fff}#pkBox .pk-hpbar{height:12px;border-radius:8px;background:#eee;overflow:hidden;margin-top:5px}#pkBox .pk-hpbar i{display:block;height:100%;background:linear-gradient(90deg,#ef4444,#f97316);transition:width .3s}#pkBox .pk-hpc.dead{opacity:.5}#pkBox .pk-wrongitem{border-left:3px solid #d9534f;padding:6px 9px;margin:6px 0;background:#fff6f5;border-radius:6px;font-size:.94em}#pkBox .pk-py{letter-spacing:.05em;color:#6d28d9;font-weight:700}#pkBox .pk-tag{display:inline-block;padding:1px 8px;border-radius:99px;background:#f3e8ff;color:#6d28d9;font-size:.78em;font-weight:700;margin-right:4px}#pkBox .pk-mask{margin-top:10px}#pkBox .pk-prog{font-size:.86em;color:#7a6a52}#pkBox details summary{cursor:pointer;color:#6d28d9}';
    document.head.appendChild(s);
  }
  function injectEntry() {
    injectCss();
    var cards = document.querySelector('#view-home .cards');
    if (cards && !document.getElementById('cardPk')) {
      var b = document.createElement('button'); b.className = 'card'; b.id = 'cardPk'; b.type = 'button';
      b.style.cssText = 'border-color:#c4b5fd;background:linear-gradient(135deg,#f5f3ff,#eef2ff)';
      b.innerHTML = '<span class="card-ico">🤖</span><span class="card-txt"><span class="card-nm">AI 分身 PK</span><span class="card-ds">血量对战 · 同题抢答 / 个人题卡 · 1v1 / 多人个人赛 · 四上题库</span></span><span class="card-go">挑战 →</span>';
      b.addEventListener('click', openHome); cards.appendChild(b);
    }
    if (!document.getElementById('pkLayer')) {
      var d = document.createElement('div'); d.id = 'pkLayer'; d.innerHTML = '<div id="pkBox"></div>';
      d.addEventListener('click', function (e) { if (e.target === d) closePk(); });
      document.body.appendChild(d);
    }
  }
  function closePk() { if (st && st.timer) { clearTimeout(st.timer); st.timer = null; } if (st && st.aiTimers) st.aiTimers.forEach(clearTimeout); document.getElementById('pkLayer').classList.remove('on'); }
  function show(html) { document.getElementById('pkBox').innerHTML = html; document.getElementById('pkLayer').classList.add('on'); }

  /* ---------- 选人 ---------- */
  var sel = { cls: '四班', meNo: null, rivalNo: null, mode: 'race', scale: '1v1' };
  function openHome() { sel.meNo = null; sel.rivalNo = null; showSel(); }
  function showSel() {
    var arr = listOf(sel.cls);
    if (!sel.meNo && arr.length) { /* keep */ }
    var me = arr.find(function (s) { return s.n === sel.meNo; });
    var rival = arr.find(function (s) { return s.n === sel.rivalNo; });
    function card(s) { if (!s) return '<span style="color:#9b8b70">未选择</span>'; var db = loadDb(), r = db.students[keyOf(sel.cls, s)] || recOf(sel.cls, s).rec; return '<b>' + esc(s.m) + '</b> <small>' + esc(s.t) + ' · 档案正确率 ' + Math.round(s.p * 100) + '% · PK 实战约 ' + Math.round(aiAccOf(s) * 100) + '%（已降难度）· 当前积分 ' + Math.round(r.rating) + ' · ' + r.played + ' 战 ' + r.wins + ' 胜</small>'; }
    var h = '<h3>🤖 AI 分身 PK · 四年级上册</h3><div class="pk-row"><span>班级</span><select id="pkCls">' + Object.keys(CLASSES).map(function (c) { return '<option' + (c === sel.cls ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select><span class="pk-prog">成绩来源：作业过关墙语文场次</span></div>' +
      '<div class="pk-row"><span>我是</span><span class="pk-prog">点名字选择（' + arr.length + ' 人）</span></div><div class="pk-grid" id="pkMeGrid">' + arr.map(function (s) { return '<button type="button" class="pk-stu' + (s.n === sel.meNo ? ' on' : '') + '" data-me="' + s.n + '">' + esc(s.m) + '</button>'; }).join('') + '</div>' +
      '<div class="pk-card">我的档案：' + card(me) + '</div>' +
      '<div class="pk-row"><span>对手</span><button type="button" class="pk-btn" id="pkRec">✨ 给我推荐一个对手</button><button type="button" class="pk-btn" id="pkSelf">🪞 挑战自己</button><button type="button" class="pk-btn" id="pkRand">🎲 随机同学</button></div>' +
      '<div class="pk-card">对手档案：' + card(rival) + (sel.scale === 'multi' ? '<div class="pk-prog" style="margin-top:4px">多人个人赛：我会再自动配 1 位不同的同学一起同场血战（共 3 人）</div>' : '') + '</div>' +
      '<div class="pk-row"><span>形式</span><select id="pkMode"><option value="race"' + (sel.mode === 'race' ? ' selected' : '') + '>⚡ 同题抢答（同一题，谁先答对谁攻击）</option><option value="card"' + (sel.mode === 'card' ? ' selected' : '') + '>🃏 个人题卡（米字格书写，各自独立题流；分身已减速）</option></select></div>' +
      '<div class="pk-row"><span>人数</span><select id="pkScale"><option value="1v1"' + (sel.scale === '1v1' ? ' selected' : '') + '>1v1 个人赛</option><option value="multi"' + (sel.scale === 'multi' ? ' selected' : '') + '>多人个人赛（我 + 2 位分身，分身各 60 血）</option></select></div>' +
      '<div class="pk-row"><button type="button" class="pk-btn pri" id="pkStart">开始 PK</button><button type="button" class="pk-btn" id="pkClose">关闭</button><span class="pk-prog">血量 ' + HP0 + ' · 你答对扣分身 ' + HIT + ' 血，分身答对只扣你 ' + AI_HIT + ' 血 · 同题抢答 ' + MAX_Q_RACE + ' 题（每题 ' + Math.round(Q_MS / 1000) + ' 秒）/ 个人题卡 ' + MAX_Q_CARD + ' 题 · 分身已放慢速度、降低正确率</span></div>';
    show(h);
    document.getElementById('pkCls').onchange = function (e) { sel.cls = e.target.value; sel.meNo = null; sel.rivalNo = null; showSel(); };
    $$('#pkMeGrid [data-me]').forEach(function (b) { b.onclick = function () { sel.meNo = b.dataset.me; if (sel.rivalNo === sel.meNo) sel.rivalNo = null; showSel(); }; });
    document.getElementById('pkClose').onclick = closePk;
    document.getElementById('pkRec').onclick = function () { if (!requireMe()) return; var r = recommend(); if (r) { sel.rivalNo = r.n; showSel(); } };
    document.getElementById('pkSelf').onclick = function () { if (!requireMe()) return; sel.rivalNo = sel.meNo; showSel(); };
    document.getElementById('pkRand').onclick = function () { if (!requireMe()) return; var others = listOf(sel.cls).filter(function (s) { return s.n !== sel.meNo && s.n !== sel.rivalNo; }); var r = pick(others), db = loadDb(); var best = null, cnt = {}; recOf(sel.cls, me()).rec.history.forEach(function (h) { if (h.opp) cnt[h.opp] = (cnt[h.opp] || 0) + 1; }); var cands = listOf(sel.cls).filter(function (s) { return s.n !== sel.meNo; }).sort(function (a, b) { return (cnt[keyOf(sel.cls, a)] || 0) - (cnt[keyOf(sel.cls, b)] || 0); }); var pool = cands.slice(0, Math.max(3, Math.ceil(cands.length / 3))); sel.rivalNo = pick(pool).n; showSel(); };
    document.getElementById('pkMode').onchange = function (e) { sel.mode = e.target.value; };
    document.getElementById('pkScale').onchange = function (e) { sel.scale = e.target.value; showSel(); };
    document.getElementById('pkStart').onclick = function () { if (!requireMe()) return; if (!sel.rivalNo) { toast('先选一位对手，或点「给我推荐一个对手」'); return; } startBattle(); };
  }
  function requireMe() { if (!sel.meNo) { toast('先在上面点自己的名字'); return false; } return true; }
  function me() { return listOf(sel.cls).find(function (s) { return s.n === sel.meNo; }); }
  function recommend() {
    var arr = listOf(sel.cls), m = me(), db = loadDb(), g = recOf(sel.cls, m), rec = g.rec;
    var cnt = {}; (rec.history || []).forEach(function (h) { if (h.opp) cnt[h.opp] = (cnt[h.opp] || 0) + 1; });
    var cands = arr.filter(function (s) { return s.n !== sel.meNo; }).map(function (s) { return { s: s, r: effOf(db, sel.cls, s), played: cnt[keyOf(sel.cls, s)] || 0 }; });
    if (!cands.length) return null;
    var myR = rec.rating, near = cands.slice().sort(function (a, b) { return (Math.abs(a.r - myR) - Math.abs(b.r - myR)) || (a.played - b.played); });
    return near[0].s;
  }

  /* ---------- 战斗 ---------- */
  function aiAcc(ai) { return aiAccOf(ai.stu); }
  function aiDelay(ai) {
    var d = Number(ai.stu.d) || 2.2;
    if (st && st.mode === 'card') {
      /* 个人题卡要按笔顺手写：分身也按答案字数放慢到每张 6～20 秒，不再几秒抢一张 */
      var ans = ai.q && ai.q.ans ? String(ai.q.ans) : '';
      var cn = Array.from(ans).filter(function (c) { return /[\u4e00-\u9fff]/.test(c); }).length || 1;
      var base = Math.min(19000, 4200 + cn * 2100);
      return Math.round(Math.max(5200, base * (0.85 + Math.random() * 0.35)));
    }
    return Math.max(3200, Math.round(d * 1000 * 2.4 * (0.9 + Math.random() * 0.3)));
  }
  function aiPick(ai, q) { if (Math.random() < aiAcc(ai)) return q.ans; if (q.opts) { var w = q.opts.filter(function (o) { return o !== q.ans; }); return pick(w); } return '（答错）'; }
  function startBattle() {
    var m = me(), d = listOf(sel.cls);
    var opps = [d.find(function (s) { return s.n === sel.rivalNo; })];
    if (sel.scale === 'multi') { var ex = d.find(function (s) { return s.n !== sel.meNo && s.n !== sel.rivalNo; }); if (ex) opps.push(ex); }
    st = { mode: sel.mode, cls: sel.cls, meStu: m, players: [], qNo: 0, q: null, answers: {}, wrongs: [], phase: 'answering', timer: null, aiTimers: [], startedAt: Date.now(), log: [] };
    st.players.push({ id: 'me', name: m.m, isAI: false, hp: HP0, maxHp: HP0, right: 0, wrong: 0, stu: m, alive: true });
    var aiMax = opps.length > 1 ? 60 : HP0;
    opps.forEach(function (o, i) { st.players.push({ id: 'ai' + i, name: o.m + ' · 分身', isAI: true, hp: aiMax, maxHp: aiMax, right: 0, wrong: 0, stu: o, alive: true }); });
    if (st.mode === 'race') nextRace(); else { st.myQueue = []; st.aiQ = {}; st.players.forEach(function (p) { if (p.isAI) { p.qi = 0; p.q = getQ('card'); scheduleAI(p, 0); } }); st.q = getQ('card'); st.answers = {}; renderCardBattle(); }
  }
  function aliveOpps(p) { return st.players.filter(function (x) { return x !== p && x.alive; }); }
  function attack(attacker, target, amount) {
    if (!target || !target.alive) { var ops = aliveOpps(attacker); target = ops[0]; }
    if (!target) return;
    var dmg = amount || HIT;
    target.hp = Math.max(0, target.hp - dmg);
    if (target.hp <= 0) target.alive = false;
    st.log.push(attacker.name + ' 答对，攻击 ' + target.name + ' −' + dmg);
  }
  function aiAttackTarget(attacker) {
    var meP = st.players[0];
    var others = st.players.filter(function (x) { return x !== attacker && x.id !== 'me' && x.alive; });
    if (meP && meP.alive && (!others.length || Math.random() < 0.72)) return meP;
    if (others.length) return pick(others);
    return (meP && meP.alive) ? meP : null;
  }
  function clearTimers() { if (st.timer) { clearTimeout(st.timer); st.timer = null; } (st.aiTimers || []).forEach(clearTimeout); st.aiTimers = []; }

  /* --- 同题抢答 --- */
  function nextRace() {
    clearTimers();
    if (checkEnd()) return;
    if (st.qNo >= qLimit('race')) { finish(); return; }
    st.qNo++; st.q = getQ(); st.answers = {}; st.phase = 'answering'; st.raceOver = false;
    renderRace();
    st.aiTimers = st.players.filter(function (p) { return p.isAI && p.alive; }).map(function (p) {
      return setTimeout(function () { if (!st || st.phase !== 'answering' || st.raceOver) return; var q = st.q; var ans = aiPick(p, q); st.answers[p.id] = ans; if (ans === q.ans) { p.right++; st.raceOver = true; clearTimers(); attack(p, st.players[0], AI_HIT); st.log.push('⚡ ' + p.name + ' 抢先答对！'); renderRace(true); st.timer = setTimeout(nextRace, 1300); } else { p.wrong++; renderRace(); if (allAIsDone()) { st.phase = 'done'; st.timer = setTimeout(nextRace, 1000); } } }, aiDelay(p));
    });
    st.timer = setTimeout(function () { if (!st || st.phase !== 'answering') return; st.phase = 'done'; clearTimers(); renderRace(true); st.timer = setTimeout(nextRace, 1300); }, Q_MS);
  }
  function allAIsDone() { return st.players.every(function (p) { return !p.isAI || st.answers[p.id] !== undefined || !p.alive; }); }
  function raceAnswer(opt) {
    if (!st || st.phase !== 'answering' || st.answers.me !== undefined) return;
    var q = st.q, m = st.players[0]; st.answers.me = opt;
    if (opt === q.ans) { m.right++; st.raceOver = true; clearTimers(); attack(m, aliveOpps(m)[0]); renderRace(true); st.timer = setTimeout(nextRace, 1300); }
    else { m.wrong++; st.wrongs.push({ q: q, chosen: opt }); renderRace(); if (allAIsDone()) { st.phase = 'done'; clearTimers(); st.timer = setTimeout(nextRace, 1000); } }
  }
  function renderRace(reveal) {
    var q = st.q, ended = reveal || st.phase === 'done';
    var hp = st.players.map(function (p) { var mx = p.maxHp || HP0; return '<div class="pk-hpc' + (p.alive ? '' : ' dead') + '"><b>' + esc(p.name) + '</b> <small>' + (p.isAI ? '实战答对率 ' + Math.round(aiAcc(p) * 100) + '% · 已放慢' : '我') + '</small><div class="pk-hpbar"><i style="width:' + (p.hp / mx * 100) + '%"></i></div><small>' + p.hp + ' / ' + mx + ' 血</small></div>'; }).join('');
    var opts = q.opts.map(function (o) { var cls = 'pk-opt'; if (ended) { if (o === q.ans) cls += ' right'; else if (o === st.answers.me) cls += ' wrong'; } return '<button type="button" class="' + cls + '" data-pkopt="' + esc(o) + '"' + (ended || st.answers.me !== undefined ? ' disabled' : '') + '>' + esc(o) + '</button>'; }).join('');
    var msg = '';
    if (st.answers.me !== undefined && st.answers.me !== q.ans && !st.raceOver) msg = (allAIsDone() || ended) ? '这题没抢到，正确答案：' + esc(q.ans) : '答错了，看看对手能不能抢到…';
    if (st.raceOver) { var winner = st.players.find(function (p) { return st.answers[p.id] === q.ans; }); msg = (winner && winner.isAI ? winner.name + ' 抢先答对了！' : '✅ 你抢先答对了，攻击成功！') + ' 正确答案：' + esc(q.ans) + '。' + esc(q.tip || ''); }
    if (ended && !st.raceOver) msg = '时间到，正确答案：' + esc(q.ans) + '。' + esc(q.tip || '');
    show('<h3>⚡ 同题抢答 · 第 ' + st.qNo + ' / ' + qLimit('race') + ' 题</h3><div class="pk-hprow">' + hp + '</div><div class="pk-card"><span class="pk-tag">' + esc(q.cat) + '</span><div class="pk-q">' + q.q + '</div><p class="pk-prog">' + esc(q.sub || '') + '</p><div class="pk-opts">' + opts + '</div>' + (msg ? '<div class="pk-mask"><b>' + msg + '</b></div>' : '') + '</div><div class="pk-row"><button type="button" class="pk-btn" id="pkQuit">退出 PK</button><span class="pk-prog">' + esc(st.log.slice(-2).join(' · ')) + '</span></div>');
    document.getElementById('pkQuit').onclick = function () { clearTimers(); st = null; closePk(); };
    if (!ended && st.answers.me === undefined) $$('#pkBox [data-pkopt]').forEach(function (b) { b.onclick = function () { raceAnswer(b.dataset.pkopt); }; });
  }

  /* --- 个人题卡 --- */
  function renderCardBattle() {
    var q = st.q, m = st.players[0];
    var hp = st.players.map(function (p) { var mx = p.maxHp || HP0; return '<div class="pk-hpc' + (p.alive ? '' : ' dead') + '"><b>' + esc(p.name) + '</b> <small>' + (p.isAI ? '答对 ' + p.right + ' 题 · 实战答对率 ' + Math.round(aiAcc(p) * 100) + '% · 已放慢' : '我 · 第 ' + (st.qNo + 1) + ' 题') + '</small><div class="pk-hpbar"><i style="width:' + (p.hp / mx * 100) + '%"></i></div><small>' + p.hp + ' / ' + mx + ' 血</small></div>'; }).join('');
    var answerArea;
    if (q.type === 'write') {
      answerArea = '<div id="pkGrid"></div><p class="pk-prog">书写型题卡：在米字格里按笔顺写出答案，写完点「检验」；答对攻击对手 ' + HIT + ' 点。写错 3 次会出示答案，照着笔顺描出来也算完成。分身也在慢慢写，不用急～</p>';
    } else {
      answerArea = '<div class="pk-opts">' + q.opts.map(function (o) { return '<button type="button" class="pk-opt" data-cardopt="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div>';
    }
    show('<h3>🃏 个人题卡 · 第 ' + (st.qNo + 1) + ' / ' + qLimit('card') + ' 题</h3><div class="pk-hprow">' + hp + '</div><div class="pk-card"><span class="pk-tag">' + esc(q.cat) + '</span><div class="pk-q">' + q.q + '</div><p class="pk-prog">' + esc(q.sub || '') + '</p>' + answerArea + '</div><div class="pk-row"><button type="button" class="pk-btn" id="pkQuit">退出 PK</button><span class="pk-prog">' + esc(st.log.slice(-2).join(' · ')) + '</span></div>');
    document.getElementById('pkQuit').onclick = function () { clearTimers(); st = null; closePk(); };
    if (q.type === 'write') { if (window.GridWrite) GridWrite.mount($('pkGrid'), q.ans, { onDone: function (ok, text, info) { if (!st) return; cardAnswer(q.ans, !!(info && info.helped)); } }); }
    else $$('#pkBox [data-cardopt]').forEach(function (b) { b.onclick = function () { cardAnswer(b.dataset.cardopt); }; });
  }
  function cardAnswer(opt, helped) {
    if (!st || st.over) return;
    var q = st.q, m = st.players[0];
    var isRight = (q.type === 'write') ? (norm(opt) === norm(q.ans)) : (opt === q.ans);
    if (q.type === 'write') { } else $$('#pkBox [data-cardopt]').forEach(function (b) { b.disabled = true; if (b.dataset.cardopt === q.ans) b.classList.add('right'); else if (b.dataset.cardopt === opt) b.classList.add('wrong'); });
    st.qNo++;
    if (isRight) { m.right++; m.hitTarget = aliveOpps(m)[0]; attack(m, aliveOpps(m)[0]); sfx(true); if (helped) { st.log.push('📖 看了答案照着笔顺写出来了'); } } else { m.wrong++; st.wrongs.push({ q: q, chosen: opt }); sfx(false); }
    if (checkEnd()) return;
    if (st.qNo >= qLimit('card')) { st.over = true; clearTimers(); setTimeout(finish, 700); return; }
    setTimeout(function () { if (!st || st.over) return; st.q = getQ('card'); renderCardBattle(); }, 750);
  }
  function scheduleAI(p) {
    // each AI has its own question card stream; independent timer
    if (!st || st.over) return;
    (function loopAi() {
      if (!st || st.over || !p.alive) return;
      var wait = aiDelay(p);
      var tid = setTimeout(function () {
        if (!st || st.over || !p.alive) return;
        p.q = p.q || getQ('card'); var q = p.q, ans = aiPick(p, q);
        if (ans === q.ans) { p.right++; attack(p, aiAttackTarget(p), AI_HIT); }
        else p.wrong++;
        p.q = getQ('card');
        if (st && st.mode === 'card') { renderCardBattle(); if (checkEnd()) return; }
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
  function finish() {
    if (!st || st._done) return; st._done = true; clearTimers();
    var m = st.players[0], ais = st.players.slice(1);
    var bestAI = ais.slice().sort(function (a, b) { return b.hp - a.hp; })[0] || { hp: 0, name: '' };
    var win = m.alive && ais.every(function (a) { return !a.alive || a.hp < m.hp; }) && !(ais.some(function (a) { return a.hp > m.hp; }));
    // winner: highest hp among alive; tie favors me if still alive? decide by hp then right
    var all = st.players.slice().sort(function (a, b) { return (b.hp - a.hp) || (b.right - a.right); });
    win = all[0].id === 'me';
    var total = m.right + m.wrong, acc = total ? m.right / total : 0;
    var base = win ? 86 : 56; var score = Math.round(base + acc * 10 + (m.hp / HP0) * 4 - (total >= 8 ? Math.min(0, (total - 8) * 2) : 0));
    score = Math.max(0, Math.min(100, score));
    var tier = tierOf(score);
    var g = recOf(st.cls, st.meStu), rec = g.rec, db = g.db;
    var delta = win ? 8 : -8; var oldR = rec.rating; rec.rating = Math.max(0, Math.min(100, Math.round((oldR + delta) * 10) / 10)); rec.played++; if (win) rec.wins++; else rec.losses++;
    rec.history = rec.history || []; rec.history.unshift({ d: Date.now(), opp: st.players[1] ? keyOf(st.cls, st.players[1].stu) : '', win: win, score: score }); rec.history = rec.history.slice(0, 60); db.students[g.key] = rec; saveDb(db);
    var detail = st.players.map(function (p) { return '<div>' + (p.isAI ? '🤖 ' : '🙋 ') + esc(p.name) + '：HP ' + p.hp + ' · 答对 ' + p.right + ' 题' + (p === m ? ' · 答错 ' + p.wrong + ' 题' : '') + '</div>'; }).join('');
    var wrongHtml = st.wrongs.length ? st.wrongs.slice(0, 8).map(function (w) { return '<div class="pk-wrongitem"><b>[' + esc(w.q.cat) + ']</b> ' + w.q.q + '<br>你选了：<b style="color:#d9534f">' + esc(w.chosen) + '</b>　正确：<b style="color:#2f9e6f">' + esc(w.q.ans) + '</b><br><small>' + esc(w.q.tip || '') + '</small></div>'; }).join('') : '<div class="pk-prog">本场没有答错的题，太棒了！</div>';
    show('<h3>' + (win ? '🏆 胜利！' : '💪 这局输了，再来一局') + ' · 战后评级</h3><div class="pk-card" style="text-align:center"><div style="font-size:2.2em">' + tier.icon + ' ' + tier.id + '</div><div class="pk-q">本场得分 ' + score + '</div><div class="pk-prog">积分 ' + Math.round(oldR) + ' → <b>' + Math.round(rec.rating) + '</b>（' + (delta > 0 ? '+' : '') + delta + '）· 累计 ' + rec.played + ' 战 ' + rec.wins + ' 胜 · 战绩独立保存，不影响星星和复习本</div></div>' +
      '<div class="pk-card"><b>本场战况</b>' + detail + '</div><div class="pk-card"><b>本场错题解析</b>' + wrongHtml + '</div><div class="pk-row"><button type="button" class="pk-btn pri" id="pkAgain">再打一局</button><button type="button" class="pk-btn" id="pkBackSel">换对手 / 换形式</button><button type="button" class="pk-btn" id="pkClose2">关闭</button></div>');
    document.getElementById('pkAgain').onclick = function () { startBattle(); };
    document.getElementById('pkBackSel').onclick = function () { st = null; showSel(); };
    document.getElementById('pkClose2').onclick = function () { st = null; closePk(); };
  }

  document.addEventListener('DOMContentLoaded', function () { injectEntry(); });
})();
