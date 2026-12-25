/* ============================================================
   四上教材同步 · 练习模式（覆盖 app_tb.js 里的浏览型页面）
   原则：每条内容都是一道要作答的题，作答后逐字判定并给正误反馈
   ============================================================ */
'use strict';
(function () {
  if (typeof document === 'undefined') return;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function norm(s) { return String(s || '').replace(/[\s，。！？；：、“”‘’（）()《》〈〉—…·,.!?;:'"\-]/g, ''); }
  function scoreBar(right, asked) { return '<div class="game-head"><span>✅ 答对 ' + right + ' / ' + asked + '</span><span>答错自动进入下一题</span></div>'; }

  /* ---------- 识字表：看字选读音 ---------- */
  var szQ = null;
  function newSz() {
    var all = tbData().shizi, it = pick(all), wrong = shuffle(all.filter(function (x) { return x.p !== it.p; })).slice(0, 3).map(function (x) { return x.p; });
    var old = szQ || { right: 0, asked: 0 };
    szQ = { it: it, opts: shuffle([it.p].concat(wrong)), answered: false, chosen: '', right: old.right, asked: old.asked };
  }
  tbShizi = function () {
    if (!szQ) newSz();
    var q = szQ, ok = q.answered && q.chosen === q.it.p;
    $('tbPane').innerHTML = '<div class="game-card">' + scoreBar(q.right, q.asked) +
      '<p class="q-title" style="font-size:2em;font-family:KaiTi,STKaiti,serif">' + esc(q.it.c) + '</p><p class="q-sub">这个字的正确读音是？</p>' +
      '<div class="opts" style="grid-template-columns:repeat(2,1fr)">' + q.opts.map(function (o) { var cls = 'opt'; if (q.answered) cls += o === q.it.p ? ' correct' : (o === q.chosen ? ' wrong' : ' muted'); return '<button type="button" class="' + cls + '" data-szo="' + esc(o) + '"' + (q.answered ? ' disabled' : '') + '>' + esc(o) + '</button>'; }).join('') + '</div>' +
      (q.answered ? '<div class="feedback ' + (ok ? 'ok' : 'no') + ' show">' + (ok ? '✅ 读对了！' : '❌ 正确读音是 ' + esc(q.it.p)) + '　「' + esc(q.it.c) + '」读 ' + esc(q.it.p) + '。</div><div class="next-row"><button class="btn primary" id="tbSzNext" type="button">下一个字 →</button></div>' : '') + '</div>';
    if (!q.answered) $$('#tbPane [data-szo]').forEach(function (b) { b.addEventListener('click', function () { q.answered = true; q.asked++; q.chosen = b.dataset.szo; if (q.chosen === q.it.p) { q.right++; sfx(true); } else sfx(false); tbShizi(); }); });
    else $('tbSzNext').addEventListener('click', function () { newSz(); tbShizi(); });
  };

  /* ---------- 写字表：看拼音写汉字 ---------- */
  var xzQ = null;
  function newXz() {
    var units = tbData().xiezi, pool = (tbUnit === 'all') ? units.reduce(function (a, u) { return a.concat(u.chars); }, []) : (units.find(function (u) { return u.unit === tbUnit; }) || { chars: [] }).chars;
    var it = pick(pool), old = xzQ || { right: 0, asked: 0 };
    xzQ = { it: it, unit: tbUnit, answered: false, val: '', ok: false, right: old.right, asked: old.asked };
  }
  tbXiezi = function () {
    var units = tbData().xiezi;
    if (!xzQ || xzQ.unit !== tbUnit) newXz();
    var q = xzQ;
    $('tbPane').innerHTML = '<div class="game-card">' + scoreBar(q.right, q.asked) +
      '<div class="chips" style="flex-wrap:wrap">' + '<button class="chip' + (tbUnit === 'all' ? ' active' : '') + '" data-xu="all" type="button">全部</button>' + units.map(function (u) { return '<button class="chip' + (tbUnit === u.unit ? ' active' : '') + '" data-xu="' + esc(u.unit) + '" type="button">' + esc(u.unit) + '</button>'; }).join('') + '</div>' +
      '<p class="q-title" style="font-size:1.6em;letter-spacing:.08em;color:#6d28d9">' + esc(q.it.p) + '</p><p class="q-sub">看拼音，写出这个字（可以调用手机手写/拼音输入法）</p>' +
      '<div class="next-row"><input id="tbXzIn" type="text" autocomplete="off" value="' + esc(q.val) + '" placeholder="在这里写汉字" style="font-size:1.6em;width:5em;text-align:center;padding:8px;border:1.5px solid #d8c7a8;border-radius:12px" ' + (q.answered ? 'disabled' : '') + '><button class="btn primary" id="tbXzGo" type="button"' + (q.answered ? ' disabled' : '') + '>提交</button>' + (q.answered ? '<button class="btn primary" id="tbXzNext" type="button">下一题 →</button>' : '') + '</div>' +
      (q.answered ? '<div class="feedback ' + (q.ok ? 'ok' : 'no') + ' show">' + (q.ok ? '✅ 写对了！' : '❌ 你写的是「' + esc(q.val || '（空）') + '」，正确写法：<b style="font-size:1.4em;font-family:KaiTi,serif">' + esc(q.it.c) + '</b>（' + esc(q.it.p) + '）') + '</div>' : '') + '</div>';
    $$('#tbPane [data-xu]').forEach(function (b) { b.addEventListener('click', function () { tbUnit = b.dataset.xu; xzQ = null; tbXiezi(); }); });
    function submit() { var v = ($('tbXzIn').value || '').trim(); if (!v) { toast('先写出这个字'); return; } q.asked++; q.val = v; q.ok = (v === q.it.c); q.answered = true; if (q.ok) { q.right++; sfx(true); } else sfx(false); tbXiezi(); }
    if (!q.answered) { $('tbXzGo').addEventListener('click', submit); $('tbXzIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); }
    else $('tbXzNext').addEventListener('click', function () { newXz(); tbXiezi(); });
  };

  /* ---------- 词语表：看拼音写词语（逐字比对） ---------- */
  var cyQ = null;
  function newCy() {
    var ws = tbData().words, it = pick(ws), old = cyQ || { right: 0, asked: 0 };
    cyQ = { it: it, answered: false, val: '', ok: false, right: old.right, asked: old.asked };
  }
  function diffWord(expect, got) {
    var a = Array.from(norm(expect)), b = Array.from(norm(got)), out = '';
    for (var i = 0; i < a.length; i++) {
      var g = b[i] || '';
      if (g === a[i]) out += '<span style="color:#2f9e6f">' + esc(a[i]) + '</span>';
      else out += '<span style="color:#d9534f;text-decoration:underline">' + esc(a[i]) + '</span><small style="color:#9b8b70">（你写：' + esc(g || '空') + '）</small>';
    }
    if (b.length > a.length) out += '<span style="color:#d9534f">（多写了：' + esc(b.slice(a.length).join('')) + '）</span>';
    return out;
  }
  tbCiyu = function () {
    var ws = tbData().words;
    if (!ws.length) { $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>📝 词语表</span><span>本册没有词语表</span></div><p class="q-sub">本册课本附录只有识字表和写字表，没有词语表。</p></div>'; return; }
    if (!cyQ) newCy();
    var q = cyQ;
    $('tbPane').innerHTML = '<div class="game-card">' + scoreBar(q.right, q.asked) +
      '<p class="q-title" style="font-size:1.5em;letter-spacing:.05em;color:#6d28d9">' + esc(q.it.p) + '</p><p class="q-sub">看拼音写词语（共 ' + ws.length + ' 词）</p>' +
      '<div class="next-row"><input id="tbCyIn" type="text" autocomplete="off" value="' + esc(q.val) + '" placeholder="写出词语" style="font-size:1.4em;width:8em;text-align:center;padding:8px;border:1.5px solid #d8c7a8;border-radius:12px" ' + (q.answered ? 'disabled' : '') + '><button class="btn primary" id="tbCyGo" type="button"' + (q.answered ? ' disabled' : '') + '>提交</button>' + (q.answered ? '<button class="btn primary" id="tbCyNext" type="button">下一题 →</button><button class="btn ghost" id="tbCyShow" type="button">看答案</button>' : '') + '</div>' +
      (q.answered ? '<div class="feedback ' + (q.ok ? 'ok' : 'no') + ' show" style="display:block">' + (q.ok ? '✅ 写对了！' : '❌ 正确写法：' + diffWord(q.it.w, q.val)) + '<div style="margin-top:4px">正确答案：<b>' + esc(q.it.w) + '</b>（' + esc(q.it.p) + '）</div></div>' : '') + '</div>';
    function submit() { var v = ($('tbCyIn').value || '').trim(); if (!v) { toast('先写出词语'); return; } q.asked++; q.val = v; q.ok = norm(v) === norm(q.it.w); q.answered = true; if (q.ok) { q.right++; sfx(true); } else sfx(false); tbCiyu(); }
    if (!q.answered) { $('tbCyGo').addEventListener('click', submit); $('tbCyIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); }
    else { $('tbCyNext').addEventListener('click', function () { newCy(); tbCiyu(); }); var sw = $('tbCyShow'); if (sw) sw.addEventListener('click', function () { $('tbCyIn').value = q.it.w; }); }
  };

  /* ---------- 古诗词：追加「整首默写」输入判分 ---------- */
  var origPoemView = tbPoemView;
  tbPoemView = function () {
    origPoemView();
    var p = tbData().poems[tbPoem]; if (!p) return;
    var card = document.querySelector('#tbPane .game-card'); if (!card) return;
    var row = card.querySelector('.next-row');
    if (row && !$('tbDictBtn')) {
      var b = document.createElement('button'); b.className = 'btn soft-red sm'; b.id = 'tbDictBtn'; b.type = 'button'; b.textContent = '✍️ 整首默写'; row.appendChild(b);
      b.addEventListener('click', function () { openDictation(p); });
    }
    if (window.__tbDictOpen && window.__tbDictFor === p.id) renderDictation(p);
  };
  function openDictation(p) { window.__tbDictOpen = true; window.__tbDictFor = p.id; renderDictation(p); }
  function renderDictation(p) {
    if ($('tbDictPanel')) { $('tbDictPanel').remove(); }
    var d = document.createElement('div'); d.id = 'tbDictPanel'; d.className = 'pk-card'; d.style.cssText = 'margin-top:10px;border:1.5px solid #d8c7a8;border-radius:12px;padding:10px;background:#fff';
    d.innerHTML = '<b>✍️ 整首默写</b><div class="q-sub">' + esc(p.title) + '　[' + esc(p.dynasty) + '] ' + esc(p.author) + '</div><textarea id="tbDictIn" rows="' + Math.max(2, Math.min(6, p.lines.length)) + '" placeholder="在这里默写全文，可以不打标点，但字要写对" style="width:100%;font-size:1.25em;line-height:1.8;padding:8px;border:1px solid #d8c7a8;border-radius:10px;box-sizing:border-box;font-family:KaiTi,STKaiti,serif"></textarea><div class="next-row"><button class="btn primary" id="tbDictGo" type="button">提交默写</button><button class="btn ghost" id="tbDictHint" type="button">想不起来，看原文</button><span class="pk-prog" id="tbDictTip"></span></div><div id="tbDictOut"></div>';
    var card = document.querySelector('#tbPane .game-card'); if (card) card.appendChild(d);
    $('tbDictHint').addEventListener('click', function () { $('tbDictTip').innerHTML = '<span style="font-weight:400">' + esc(p.lines.join('')) + '</span>'; });
    $('tbDictGo').addEventListener('click', function () {
      var got = $('tbDictIn').value || '', expect = norm(p.lines.join('')), g = norm(got), a = Array.from(expect), b = Array.from(g), html = '', bad = 0;
      if (!g) { toast('先默写再提交'); return; }
      for (var i = 0; i < a.length; i++) { var ch = b[i] || ''; if (ch === a[i]) html += '<span style="color:#2f9e6f">' + esc(a[i]) + '</span>'; else { bad++; html += '<span style="color:#d9534f;border-bottom:2px solid #d9534f">' + esc(a[i]) + '</span>'; } }
      if (b.length > a.length) { bad += b.length - a.length; html += '<span style="color:#d9534f">（多写了 ' + esc(b.slice(a.length).join('')) + '）</span>'; }
      var ok = bad === 0;
      $('tbDictOut').innerHTML = '<div class="feedback ' + (ok ? 'ok' : 'no') + ' show" style="display:block;margin-top:8px">' + (ok ? '✅ 默写全对！一字不差，真棒！' : '❌ 还有 ' + bad + ' 处错误，红色的字要重点练：') + '<div style="font-size:1.25em;line-height:1.9;margin-top:6px;font-family:KaiTi,STKaiti,serif">' + html + '</div>' + (ok ? '' : '<div style="margin-top:6px">正确原文：<b>' + esc(expect) + '</b></div>') + '</div>';
      if (ok) { sfx(true); try { addStars(1); } catch (e) {} } else { sfx(false); window.__tbDictOpen = true; }
    });
  }

  /* ---------- 日积月累：填空练习（输入后半句） ---------- */
  var rjQ = null;
  function newRj() {
    var items = tbData().riji.reduce(function (a, g) { return a.concat(g.items.map(function (x) { return { t: x.t, src: x.src, note: x.note, kind: g.kind, unit: g.unit }; })); }, []);
    var withComma = items.filter(function (x) { return x.t.indexOf('，') > 0; });
    var pool = withComma.length ? withComma : items;
    var it = pick(pool), old = rjQ || { right: 0, asked: 0 };
    var k = it.t.indexOf('，');
    rjQ = { it: it, head: k > 0 ? it.t.slice(0, k + 1) : '', tail: k > 0 ? it.t.slice(k + 1) : it.t, answered: false, val: '', ok: false, right: old.right, asked: old.asked };
  }
  tbRiji = function () {
    var groups = tbData().riji;
    if (!groups.length) { $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>🌱 日积月累</span><span>本册待补</span></div><p class="q-sub">本册的日积月累条目还在录入中；古诗已在「古诗词」栏目里。</p></div>'; return; }
    if (!rjQ) newRj();
    var q = rjQ;
    $('tbPane').innerHTML = '<div class="game-card">' + scoreBar(q.right, q.asked) +
      '<span class="tag" style="display:inline-block;padding:1px 8px;border-radius:99px;background:#f3e8ff;color:#6d28d9;font-size:.8em">' + esc(q.it.kind) + ' · ' + esc(q.it.unit) + '</span>' +
      '<p class="q-title" style="font-size:1.3em;line-height:1.8">' + (q.head ? esc(q.head) + '<span style="color:#d9534f">＿＿＿＿＿＿</span>' : esc(q.tail.slice(0, 2)) + '<span style="color:#d9534f">＿＿＿＿</span>') + '</p><p class="q-sub">' + (q.head ? '填出下一句' : '补全这一条') + (q.it.src ? '（出自 ' + esc(q.it.src) + '）' : '') + '</p>' +
      '<div class="next-row"><input id="tbRjIn" type="text" autocomplete="off" value="' + esc(q.val) + '" placeholder="写出答案" style="font-size:1.15em;min-width:14em;padding:8px;border:1.5px solid #d8c7a8;border-radius:12px" ' + (q.answered ? 'disabled' : '') + '><button class="btn primary" id="tbRjGo" type="button"' + (q.answered ? ' disabled' : '') + '>提交</button>' + (q.answered ? '<button class="btn primary" id="tbRjNext" type="button">下一题 →</button>' : '') + '</div>' +
      (q.answered ? '<div class="feedback ' + (q.ok ? 'ok' : 'no') + ' show" style="display:block">' + (q.ok ? '✅ 答对了！' : '正确原文：<b>' + esc(q.it.t) + '</b>') + '</div>' : '') + '</div>';
    function submit() { var v = ($('tbRjIn').value || '').trim(); if (!v) { toast('先写出答案'); return; } q.asked++; q.val = v; q.ok = norm(v) === norm(q.tail) || norm(v) === norm(q.it.t); q.answered = true; if (q.ok) { q.right++; sfx(true); } else sfx(false); tbRiji(); }
    if (!q.answered) { $('tbRjGo').addEventListener('click', submit); $('tbRjIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); }
    else $('tbRjNext').addEventListener('click', function () { newRj(); tbRiji(); });
  };
})();
