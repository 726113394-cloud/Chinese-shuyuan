/* ============================================================
   教材同步 · 四上专项练习中心（覆盖旧教材同步页面）
   首页 → 选择年级（仅四上开放）→ 专项菜单（跟读/写字/听写/拼写/填空/背记/默写/考试题型）
   练习页只放题目与作答区，不摆原文表格；答后才有正误反馈。
   ============================================================ */
'use strict';
(function () {
  if (typeof document === 'undefined') return;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function norm(s) { return String(s || '').replace(/[\s，。！？；：、“”‘’（）()《》〈〉—…·,.!?;:'"\-]/g, ''); }
  function D() { return TB4A; }
  // 只开放四年级上册
  if (typeof TB_BOOKS !== 'undefined') TB_BOOKS.forEach(function (b) { b.ready = (b.id === 'yw-4a'); });
  var st = { mode: null, right: 0, asked: 0, q: null, step: 0, poemIdx: 0 };

  /* ---------- 年级/册次选择 ---------- */
  tbEnter = function () { st.mode = null; showView('tb'); tbRenderBooks(); };
  tbRenderBooks = function () {
    document.getElementById('tbBadge').textContent = '选年级';
    $('tbBody').innerHTML = '<div class="game-card"><div class="game-head"><span>📚 选择年级册次</span><span>人教版 2024 新编版</span></div>' +
      '<p class="q-sub">先选册次；目前四年级上册内容已完整，其余册次内容还在录入。</p><div class="opts" style="grid-template-columns:repeat(2,1fr)">' +
      TB_BOOKS.map(function (b) {
        return '<button type="button" class="opt ' + (b.ready ? '' : 'muted') + '" data-tbbook="' + b.id + '" style="' + (b.ready ? '' : 'opacity:.55;cursor:not-allowed') + '">' + b.name + (b.ready ? ' ✅' : '<small style="display:block;font-size:.72em;font-weight:400">内容录入中 · 暂未开放</small>') + '</button>';
      }).join('') + '</div></div>';
    $$('#tbBody [data-tbbook]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var b = TB_BOOKS.find(function (x) { return x.id === btn.dataset.tbbook; });
        if (!b || !b.ready) { toast(b.name + '内容还在录入中，暂未开放，先做四年级上册吧'); return; }
        tbCenterMenu();
      });
    });
  };

  /* ---------- 专项菜单 ---------- */
  var MODES = [
    ['read', '🎤 跟读', '听范读，开口跟读并录音回放'],
    ['write', '✍️ 写字', '看拼音写汉字，逐字判定'],
    ['dict', '🎧 听写', '听词语读音写出词语，写完对答案'],
    ['spell', '🔤 拼写', '看拼音写词语，逐字标出错字'],
    ['fill', '🖊️ 填空', '日积月累上下句 / 古诗接句填空'],
    ['mem', '🧠 背记', '分步遮挡：首字提示 → 句首提示 → 全遮背'],
    ['dictation', '📝 默写', '整首古诗/文言文默写，逐字比对'],
    ['exam', '📋 考试题型', '字音、注释、选字、出处、上下句四选一']
  ];
  function tbCenterMenu() {
    st.mode = null; document.getElementById('tbBadge').textContent = '四上';
    $('tbBody').innerHTML = '<div class="game-card"><div class="game-head"><span>📚 四年级上册 · 专项练习</span><span>点专项直接开始做题</span></div><p class="q-sub">选择一个专项，进去就是题目；想不起来时提交后再看答案。</p>' +
      '<div class="opts" style="grid-template-columns:repeat(2,1fr)">' + MODES.map(function (m) { return '<button type="button" class="opt" data-cmode="' + m[0] + '" style="text-align:left;padding:12px 10px"><b>' + m[1] + '</b><small style="display:block;font-size:.74em;font-weight:400;opacity:.8">' + m[2] + '</small></button>'; }).join('') + '</div><div class="next-row"><button type="button" class="btn ghost sm" id="cBackGrade">← 换年级</button></div></div>';
    $$('#tbBody [data-cmode]').forEach(function (b) { b.addEventListener('click', function () { st.mode = b.dataset.cmode; st.q = null; st.step = 0; st.poemIdx = Math.floor(Math.random() * D().poems.length); tbMode(); }); });
    $('cBackGrade').addEventListener('click', tbRenderBooks);
  }
  function shell(title, html) {
    $('tbBody').innerHTML = '<div class="game-card"><div class="game-head"><span>' + title + '</span><span>四上 · 答对 ' + st.right + ' / ' + st.asked + '</span></div>' + html + '<div class="next-row" style="margin-top:8px"><button type="button" class="btn ghost sm" id="cMenu">← 换专项</button></div></div>';
    $('cMenu').onclick = tbCenterMenu;
  }
  function tbMode() {
    if (st.mode === 'read') cRead();
    else if (st.mode === 'write') cWrite();
    else if (st.mode === 'dict') cDict();
    else if (st.mode === 'spell') cSpell();
    else if (st.mode === 'fill') cFill();
    else if (st.mode === 'mem') cMem();
    else if (st.mode === 'dictation') cDictation();
    else cExam();
  }

  /* ---------- 跟读 ---------- */
  function cRead() {
    var pool = D().words.length ? D().words.map(function (x) { return { t: x.w, p: x.p }; }) : D().shizi.map(function (x) { return { t: x.c, p: x.p }; });
    if (!st.q) st.q = pick(pool);
    shell('🎤 跟读', '<p class="q-sub">先点「听范读」，再点「开始跟读」录下自己的声音，录完点「听我的」对比。</p><p class="q-title" style="font-size:1.8em;letter-spacing:.08em">' + esc(st.q.p) + '</p><div class="next-row"><button type="button" class="btn primary" id="cReadPlay">🔊 听范读</button><button type="button" class="btn soft-green" id="cReadRec" data-label="🎤 开始跟读">🎤 开始跟读</button><button type="button" class="btn ghost" id="cReadMine">▶ 听我的</button><button type="button" class="btn ghost" id="cReadNext">换一个 →</button></div><p class="q-sub" id="cReadTip">提示：可以打开手机手写或拼音输入法辅助，但跟读要大声读出来。</p>');
    $('cReadPlay').onclick = function () { speak(st.q.t); };
    $('cReadRec').onclick = function () { toggleRecord(this, function (url) { window.__cReadUrl = url; toast('录好了，点「听我的」回放'); }); };
    $('cReadMine').onclick = function () { if (window.__cReadUrl) playRecorded(window.__cReadUrl, '点一下播放键听自己的跟读'); else toast('先点「开始跟读」录一段'); };
    $('cReadNext').onclick = function () { st.q = pick(pool); cRead(); };
  }

  /* ---------- 写字：看拼音写汉字 ---------- */
  function cWrite() {
    var pool = D().xiezi.reduce(function (a, u) { return a.concat(u.chars); }, []);
    if (!st.q) st.q = pick(pool);
    var q = st.q;
    shell('✍️ 写字', '<p class="q-title" style="font-size:1.8em;letter-spacing:.08em;color:#6d28d9">' + esc(q.p) + '</p><p class="q-sub">看拼音，写出这个汉字</p><div class="next-row"><input id="cWIn" type="text" autocomplete="off" placeholder="写汉字" style="font-size:1.6em;width:5em;text-align:center;padding:8px;border:1.5px solid #d8c7a8;border-radius:12px" ' + (q.done ? 'disabled' : '') + '><button type="button" class="btn primary" id="cWGo"' + (q.done ? ' disabled' : '') + '>提交</button>' + (q.done ? '<button type="button" class="btn primary" id="cWNext">下一题 →</button>' : '') + '</div>' + (q.done ? '<div class="feedback ' + (q.ok ? 'ok' : 'no') + ' show">' + (q.ok ? '✅ 写对了！' : '❌ 正确写法：<b style="font-size:1.4em;font-family:KaiTi,serif">' + esc(q.c) + '</b>（' + esc(q.p) + '）') + '</div>' : ''));
    function go() { var v = ($('cWIn').value || '').trim(); if (!v) { toast('先写出这个字'); return; } q.done = true; q.ok = v === q.c; q.val = v; st.asked++; if (q.ok) { st.right++; sfx(true); } else sfx(false); cWrite(); }
    if (!q.done) { $('cWGo').onclick = go; $('cWIn').onkeydown = function (e) { if (e.key === 'Enter') go(); }; }
    else $('cWNext').onclick = function () { st.q = null; cWrite(); };
  }

  /* ---------- 听写 ---------- */
  function cDict() {
    var ws = D().words.length ? D().words : D().shizi.map(function (x) { return { w: x.c, p: x.p }; });
    if (!st.q) st.q = pick(ws);
    var q = st.q;
    shell('🎧 听写', '<p class="q-sub">点喇叭听词语（可反复听），在下面写出你听到的词语，写完提交对答案。</p><div class="next-row"><button type="button" class="btn primary" id="cDPlay">🔊 播放读音</button><input id="cDIn" type="text" autocomplete="off" placeholder="听到的词语" style="font-size:1.4em;width:7em;text-align:center;padding:8px;border:1.5px solid #d8c7a8;border-radius:12px" ' + (q.done ? 'disabled' : '') + '><button type="button" class="btn primary" id="cDGo"' + (q.done ? ' disabled' : '') + '>提交</button>' + (q.done ? '<button type="button" class="btn primary" id="cDNext">下一题 →</button>' : '') + '</div>' + (q.done ? '<div class="feedback ' + (q.ok ? 'ok' : 'no') + ' show">' + (q.ok ? '✅ 听写正确！' : '❌ 正确写法：<b>' + esc(q.w) + '</b>（' + esc(q.p) + '）') + '</div>' : ''));
    $('cDPlay').onclick = function () { speak(q.w); };
    function go() { var v = ($('cDIn').value || '').trim(); if (!v) { toast('先写出听到的词语'); return; } q.done = true; q.ok = norm(v) === norm(q.w); q.val = v; st.asked++; if (q.ok) { st.right++; sfx(true); } else sfx(false); cDict(); }
    if (!q.done) { $('cDGo').onclick = go; $('cDIn').onkeydown = function (e) { if (e.key === 'Enter') go(); }; }
    else $('cDNext').onclick = function () { st.q = null; cDict(); };
  }

  /* ---------- 拼写：看拼音写词语（逐字比对） ---------- */
  function diffWord(expect, got) {
    var a = Array.from(norm(expect)), b = Array.from(norm(got)), out = '';
    for (var i = 0; i < a.length; i++) { var g = b[i] || ''; if (g === a[i]) out += '<span style="color:#2f9e6f">' + esc(a[i]) + '</span>'; else out += '<span style="color:#d9534f;text-decoration:underline">' + esc(a[i]) + '</span><small style="color:#9b8b70">（你写：' + esc(g || '空') + '）</small>'; }
    if (b.length > a.length) out += '<span style="color:#d9534f">（多写：' + esc(b.slice(a.length).join('')) + '）</span>';
    return out;
  }
  function cSpell() {
    var ws = D().words;
    if (!ws.length) { shell('🔤 拼写', '<p class="q-sub">本册没有词语表，可先练写字。</p>'); return; }
    if (!st.q) st.q = pick(ws);
    var q = st.q;
    shell('🔤 拼写', '<p class="q-title" style="font-size:1.5em;letter-spacing:.05em;color:#6d28d9">' + esc(q.p) + '</p><p class="q-sub">看拼音写词语</p><div class="next-row"><input id="cSIn" type="text" autocomplete="off" placeholder="写出词语" style="font-size:1.4em;width:8em;text-align:center;padding:8px;border:1.5px solid #d8c7a8;border-radius:12px" ' + (q.done ? 'disabled' : '') + '><button type="button" class="btn primary" id="cSGo"' + (q.done ? ' disabled' : '') + '>提交</button>' + (q.done ? '<button type="button" class="btn primary" id="cSNext">下一题 →</button>' : '') + '</div>' + (q.done ? '<div class="feedback ' + (q.ok ? 'ok' : 'no') + ' show" style="display:block">' + (q.ok ? '✅ 拼写正确！' : '❌ 正确写法：' + diffWord(q.w, q.val) + '<div style="margin-top:4px">正确答案：<b>' + esc(q.w) + '</b>（' + esc(q.p) + '）</div>') + '</div>' : ''));
    function go() { var v = ($('cSIn').value || '').trim(); if (!v) { toast('先写出词语'); return; } q.done = true; q.val = v; q.ok = norm(v) === norm(q.w); st.asked++; if (q.ok) { st.right++; sfx(true); } else sfx(false); cSpell(); }
    if (!q.done) { $('cSGo').onclick = go; $('cSIn').onkeydown = function (e) { if (e.key === 'Enter') go(); }; }
    else $('cSNext').onclick = function () { st.q = null; cSpell(); };
  }

  /* ---------- 填空：日积月累 / 古诗接句 ---------- */
  function cFill() {
    if (!st.q) {
      var kind = Math.random() < 0.5 ? 'rj' : 'poem', it;
      if (kind === 'rj') { var items = D().riji.reduce(function (a, g) { return a.concat(g.items.filter(function (x) { return x.t.indexOf('，') > 0; }).map(function (x) { return { t: x.t, src: x.src, cat: g.kind }; })); }, []); it = pick(items); var k = it.t.indexOf('，'); st.q = { kind: '填空', q: it.t.slice(0, k + 1) + '＿＿＿＿', ans: it.t.slice(k + 1), full: it.t, tip: it.src || '' }; }
      else { var pairs = []; D().poems.forEach(function (p) { q2: for (var i = 1; i < p.lines.length; i++) pairs.push({ prev: p.lines[i - 1], ans: p.lines[i], t: p.title }); }); var pr = pick(pairs); st.q = { kind: '古诗接句', q: pr.prev + '＿＿＿＿', ans: pr.ans, full: pr.prev + pr.ans, tip: '《' + pr.t + '》' }; }
    }
    var q = st.q;
    shell('🖊️ 填空', '<span class="pk-tag">' + esc(q.kind) + '</span><p class="q-title" style="font-size:1.3em;line-height:1.8">' + esc(q.q) + '</p><p class="q-sub">补出横线处的内容' + (q.tip ? '（出自 ' + esc(q.tip) + '）' : '') + '</p><div class="next-row"><input id="cFIn" type="text" autocomplete="off" placeholder="写出答案" style="font-size:1.15em;min-width:13em;padding:8px;border:1.5px solid #d8c7a8;border-radius:12px" ' + (q.done ? 'disabled' : '') + '><button type="button" class="btn primary" id="cFGo"' + (q.done ? ' disabled' : '') + '>提交</button>' + (q.done ? '<button type="button" class="btn primary" id="cFNext">下一题 →</button>' : '') + '</div>' + (q.done ? '<div class="feedback ' + (q.ok ? 'ok' : 'no') + ' show" style="display:block">' + (q.ok ? '✅ 填空正确！' : '❌ 正确原文：<b>' + esc(q.full) + '</b>') + '</div>' : ''));
    function go() { var v = ($('cFIn').value || '').trim(); if (!v) { toast('先写出答案'); return; } q.done = true; q.ok = norm(v) === norm(q.ans) || norm(v) === norm(q.full); st.asked++; if (q.ok) { st.right++; sfx(true); } else sfx(false); cFill(); }
    if (!q.done) { $('cFGo').onclick = go; $('cFIn').onkeydown = function (e) { if (e.key === 'Enter') go(); }; }
    else $('cFNext').onclick = function () { st.q = null; cFill(); };
  }

  /* ---------- 背记：分步遮挡 ---------- */
  function cMem() {
    var ps = D().poems, p = ps[st.poemIdx % ps.length];
    var labels = ['① 看一遍（可听示范）', '② 只给每句第一个字', '③ 每句给开头两个字', '④ 全遮背'];
    var linesHtml = p.lines.map(function (l) {
      if (st.step === 0) return '<div>' + esc(l) + '</div>';
      var chars = Array.from(l);
      if (st.step === 1) return '<div>' + chars.map(function (c, i) { return i === 0 ? esc(c) : (/[，。！？；]/.test(c) ? c : '＿'); }).join('') + '</div>';
      if (st.step === 2) { var keep = 0; return '<div>' + chars.map(function (c) { if (/[，。！？；]/.test(c)) return c; keep++; return keep <= 2 ? esc(c) : '＿'; }).join('') + '</div>'; }
      return '<div>' + Array.from(l).map(function (c) { return /[，。！？；]/.test(c) ? c : '＿'; }).join('') + '</div>';
    }).join('');
    shell('🧠 背记', '<p class="q-sub">选一篇，按 ①→②→③→④ 一步步撤掉提示，最后全遮住背出来。背不出可以退回上一步。</p><p class="pd-title">' + esc(p.title) + ' <small>[' + esc(p.dynasty) + '] ' + esc(p.author) + '</small></p><div class="chips" style="flex-wrap:wrap">' + labels.map(function (l, i) { return '<button type="button" class="chip' + (i === st.step ? ' active' : '') + '" data-mstep="' + i + '">' + l + '</button>'; }).join('') + '</div><div style="font-size:1.32em;line-height:2.1;text-align:center;margin:14px 0;font-family:KaiTi,STKaiti,serif">' + linesHtml + '</div><div class="next-row"><button type="button" class="btn primary sm" id="cMemSpeak">🔊 听示范</button><button type="button" class="btn soft-green sm" id="cMemRec" data-label="🎤 录音背诵">🎤 录音背诵</button><button type="button" class="btn ghost sm" id="cMemMine">▶ 听我的</button>' + (st.step === 3 ? '<button type="button" class="btn ok sm" id="cMemDone" style="background:#2f9e6f;color:#fff;border:0;border-radius:99px;padding:8px 14px;font-weight:700">✅ 我会背了</button>' : '') + '<button type="button" class="btn ghost sm" id="cMemNext">下一篇 →</button></div>');
    $$('#tbBody [data-mstep]').forEach(function (b) { b.onclick = function () { st.step = Number(b.dataset.mstep); cMem(); }; });
    $('cMemSpeak').onclick = function () { speak(p.lines.join('')); };
    $('cMemRec').onclick = function () { toggleRecord(this, function (url) { window.__cMemUrl = url; toast('录好了，点「听我的」回放'); }); };
    $('cMemMine').onclick = function () { if (window.__cMemUrl) playRecorded(window.__cMemUrl, '点一下播放键听自己的背诵'); else toast('先点「录音背诵」'); };
    if ($('cMemDone')) $('cMemDone').onclick = function () { st.right++; st.asked++; try { addStars(1); } catch (e) {} toast('已记下：' + p.title + ' 会背了 ⭐'); st.poemIdx++; st.step = 0; cMem(); };
    $('cMemNext').onclick = function () { st.poemIdx++; st.step = 0; cMem(); };
  }

  /* ---------- 默写 ---------- */
  function cDictation() {
    var p = D().poems[st.poemIdx % D().poems.length];
    shell('📝 默写', '<p class="pd-title" style="margin:4px 0">' + esc(p.title) + '　<small>[' + esc(p.dynasty) + '] ' + esc(p.author) + '</small></p><p class="q-sub">' + esc(p.unit) + ' · ' + esc(p.type) + '　请按原文默写全文（标点可不打，字要写对）</p><textarea id="cDtIn" rows="' + Math.min(6, Math.max(2, p.lines.length)) + '" placeholder="在这里默写" style="width:100%;font-size:1.25em;line-height:1.8;padding:8px;border:1px solid #d8c7a8;border-radius:10px;box-sizing:border-box;font-family:KaiTi,STKaiti,serif"></textarea><div class="next-row"><button type="button" class="btn primary" id="cDtGo">提交默写</button><button type="button" class="btn ghost" id="cDtSwap">换一篇</button></div><div id="cDtOut"></div>');
    $('cDtSwap').onclick = function () { st.poemIdx = (st.poemIdx + 1) % D().poems.length; cDictation(); };
    $('cDtGo').onclick = function () {
      var got = $('cDtIn').value || '', expect = norm(p.lines.join('')), g = norm(got), a = Array.from(expect), b = Array.from(g), html = '', bad = 0;
      if (!g) { toast('先默写再提交'); return; }
      for (var i = 0; i < a.length; i++) { var ch = b[i] || ''; if (ch === a[i]) html += '<span style="color:#2f9e6f">' + esc(a[i]) + '</span>'; else { bad++; html += '<span style="color:#d9534f;border-bottom:2px solid #d9534f">' + esc(a[i]) + '</span>'; } }
      if (b.length > a.length) { bad += b.length - a.length; html += '<span style="color:#d9534f">（多写 ' + esc(b.slice(a.length).join('')) + '）</span>'; }
      var ok = bad === 0; st.asked++; if (ok) { st.right++; sfx(true); addStars(1); } else sfx(false);
      $('cDtOut').innerHTML = '<div class="feedback ' + (ok ? 'ok' : 'no') + ' show" style="display:block;margin-top:8px">' + (ok ? '✅ 默写全对！一字不差！' : '❌ 还有 ' + bad + ' 处错误，红色的字要重点练：') + '<div style="font-size:1.25em;line-height:1.9;margin-top:6px;font-family:KaiTi,STKaiti,serif">' + html + '</div></div>';
      if (!ok) $('cDtOut').insertAdjacentHTML('beforeend', '<div class="next-row"><button type="button" class="btn ghost sm" id="cDtSee">看正确原文</button></div>'), $('cDtSee').onclick = function () { $('cDtOut').insertAdjacentHTML('beforeend', '<div style="margin-top:6px;font-family:KaiTi,serif;font-size:1.15em">' + esc(p.lines.join('')) + '</div>'); };
    };
  }

  /* ---------- 考试题型（四选一） ---------- */
  var EQ = null;
  function newExamQ() {
    var D0 = D(), pool = [];
    D0.shizi.forEach(function (it) { var w = shuffle(D0.shizi.filter(function (x) { return x.p !== it.p; })).slice(0, 3).map(function (x) { return x.p; }); if (w.length === 3) pool.push({ cat: '字音', q: '「' + it.c + '」的正确读音是？', opts: shuffle([it.p].concat(w)), ans: it.p, tip: '「' + it.c + '」读 ' + it.p + '。' }); });
    var notes = []; D0.poems.forEach(function (p) { (p.notes || []).forEach(function (n) { notes.push({ w: n.w, m: n.m, t: p.title }); }); });
    notes.forEach(function (n) { var w = shuffle(notes.filter(function (x) { return x.m !== n.m; })).slice(0, 3).map(function (x) { return x.m; }); if (w.length === 3) pool.push({ cat: '注释', q: '《' + n.t + '》中「' + n.w + '」是什么意思？', opts: shuffle([n.m].concat(w)), ans: n.m, tip: n.w + '：' + n.m }); });
    var lines = []; D0.poems.forEach(function (p) { for (var i = 1; i < p.lines.length; i++) lines.push({ prev: p.lines[i - 1], ans: p.lines[i], t: p.title }); });
    lines.forEach(function (x) { var w = shuffle(lines.filter(function (y) { return y.ans !== x.ans; })).slice(0, 3).map(function (y) { return y.ans; }); if (w.length === 3) pool.push({ cat: '上下句', q: '「' + x.prev + '」的下一句是？', opts: shuffle([x.ans].concat(w)), ans: x.ans, tip: x.prev + x.ans + '（《' + x.t + '》）' }); });
    var gs = D0.riji.reduce(function (a, g) { return a.concat(g.items.map(function (x) { return { t: x.t, src: x.src, cat: g.kind }; })); }, []);
    gs.forEach(function (it) { if (!it.src) return; var w = shuffle(gs.filter(function (x) { return x.src && x.t !== it.t; })).slice(0, 3).map(function (x) { return x.t; }); if (w.length === 3) pool.push({ cat: '日积月累·出处', q: '「' + it.t + '」出自哪里？', opts: shuffle([it.t].concat(w)), ans: it.t, tip: it.t + ' ——' + it.src }); });
    EQ = { it: pick(pool), done: false, chosen: '' };
  }
  function cExam() {
    if (!EQ) newExamQ();
    var q = EQ.it, done = EQ.done, ok = done && EQ.chosen === q.ans;
    shell('📋 考试题型', '<span class="pk-tag">' + esc(q.cat) + '</span><p class="q-title">' + esc(q.q) + '</p><div class="opts" style="grid-template-columns:repeat(2,1fr)">' + q.opts.map(function (o) { var cls = 'opt'; if (done) cls += o === q.ans ? ' correct' : (o === EQ.chosen ? ' wrong' : ' muted'); return '<button type="button" class="' + cls + '" data-eq="' + esc(o) + '"' + (done ? ' disabled' : '') + '>' + esc(o) + '</button>'; }).join('') + '</div>' + (done ? '<div class="feedback ' + (ok ? 'ok' : 'no') + ' show">' + (ok ? '✅ 答对了！' : '❌ 正确答案：' + esc(q.ans)) + '　' + esc(q.tip || '') + '</div><div class="next-row"><button type="button" class="btn primary" id="cEqNext">下一题 →</button></div>' : ''));
    if (!done) $$('#tbBody [data-eq]').forEach(function (b) { b.onclick = function () { EQ.done = true; EQ.chosen = b.dataset.eq; st.asked++; if (EQ.chosen === q.ans) { st.right++; sfx(true); } else sfx(false); cExam(); }; });
    else $('cEqNext').onclick = function () { EQ = null; cExam(); };
  }
})();
