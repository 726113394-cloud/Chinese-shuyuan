/* ============================================================
   教材同步（人教版 2024 新编版）· 四上已开放，其余六册入口保留但暂不可进
   ============================================================ */
'use strict';
let tbBook = null, tbTab = 'shizi', tbUnit = 'all', tbPoem = null, tbQuiz = null, tbStep = 0;
function tbData() { return TB_DATA[tbBook] || TB_DATA['yw-4a']; }
function tbBookName(id) { const b = TB_BOOKS.find(function (x) { return x.id === id; }); return b ? b.name.replace('年级', '') : ''; }

const TB_BOOKS = [
  { id: 'yw-1a', name: '一年级上册', ready: true },
  { id: 'yw-1b', name: '一年级下册', ready: true },
  { id: 'yw-2a', name: '二年级上册', ready: true },
  { id: 'yw-2b', name: '二年级下册', ready: true },
  { id: 'yw-3a', name: '三年级上册', ready: true },
  { id: 'yw-3b', name: '三年级下册', ready: true },
  { id: 'yw-4a', name: '四年级上册', ready: true }
];

function tbInject() {
  const cards = document.querySelector('#view-home .cards');
  if (cards && !document.getElementById('cardTb')) {
    const b = document.createElement('button');
    b.className = 'card card-tb'; b.id = 'cardTb'; b.type = 'button';
    b.style.cssText = 'border-color:#9fd3c7;background:linear-gradient(135deg,#f0fbf7,#e6f6ff)';
    b.innerHTML = '<span class="card-ico">📚</span><span class="card-txt"><span class="card-nm">教材同步</span><span class="card-ds">人教版 2024 新编版 · 按册按单元练识字、写字、词语、古诗文、日积月累、背书</span></span><span class="card-go">选册 →</span>';
    b.addEventListener('click', function () { tbEnter(); });
    cards.appendChild(b);
  }
  if (!document.getElementById('view-tb')) {
    const sec = document.createElement('section');
    sec.className = 'view'; sec.id = 'view-tb';
    sec.innerHTML = '<div class="topbar"><button class="back-btn" data-go="home" type="button">← 书院</button><h2 class="top-title">📚 教材同步</h2><span class="top-badge" id="tbBadge">四上</span></div><div id="tbBody"></div>';
    document.getElementById('app').appendChild(sec);
  }
}

function tbEnter() { tbBook = null; showView('tb'); tbRenderBooks(); }

function tbRenderBooks() {
  tbBook = null; document.getElementById('tbBadge').textContent = '选册';
  $('tbBody').innerHTML = '<div class="game-card"><div class="game-head"><span>📚 选择册次</span><span>人教版 2024 新编版</span></div>' +
    '<p class="q-sub">已录入好的册次可以进入；还在录入中的册次先保留入口，暂时不能进入。</p><div class="opts" style="grid-template-columns:repeat(2,1fr)">' +
    TB_BOOKS.map(function (b) {
      return '<button type="button" class="opt ' + (b.ready ? '' : 'muted') + '" data-tbbook="' + b.id + '" style="' + (b.ready ? '' : 'opacity:.55;cursor:not-allowed') + '">' + b.name + (b.ready ? ' ✅' : '<small style="display:block;font-size:.72em;font-weight:400">内容录入中 · 暂未开放</small>') + '</button>';
    }).join('') + '</div></div>';
  $$('#tbBody [data-tbbook]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const b = TB_BOOKS.find(function (x) { return x.id === btn.dataset.tbbook; });
      if (!b || !b.ready) { toast(b.name + '内容还在录入中，暂未开放，先做四年级上册吧'); return; }
      tbBook = b.id; tbTab = 'shizi'; tbUnit = 'all'; tbPoem = null; tbQuiz = null; tbStep = 0; tbRender();
    });
  });
}

function tbRender() {
  document.getElementById('tbBadge').textContent = tbBookName(tbBook);
  const tabs = [['shizi', '识字表'], ['xiezi', '写字表'], ['ciyu', '词语表'], ['gushi', '古诗词'], ['riji', '日积月累'], ['beishu', '背书']];
  $('tbBody').innerHTML = '<div class="tabs" id="tbTabs" style="flex-wrap:wrap">' + tabs.map(function (t) { return '<button class="tab' + (tbTab === t[0] ? ' active' : '') + '" data-tbtab="' + t[0] + '" type="button">' + t[1] + '</button>'; }).join('') +
    '<button class="tab" id="tbChange" type="button" style="margin-left:auto">切换册次</button></div><div id="tbPane"></div>';
  $$('#tbTabs [data-tbtab]').forEach(function (b) { b.addEventListener('click', function () { tbTab = b.dataset.tbtab; tbPoem = null; tbQuiz = null; tbStep = 0; tbRender(); }); });
  $('tbChange').addEventListener('click', tbRenderBooks);
  if (tbTab === 'shizi') tbShizi();
  else if (tbTab === 'xiezi') tbXiezi();
  else if (tbTab === 'ciyu') tbCiyu();
  else if (tbTab === 'gushi') tbGushi();
  else if (tbTab === 'riji') tbRiji();
  else tbBeishu();
}

/* ---------- 识字表 ---------- */
function tbShizi() {
  $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>👀 识字表</span><span>共 ' + tbData().shizi.length + ' 条 · 带拼音</span></div>' +
    '<p class="q-sub">点一下字卡翻看拼音，再点一下盖住自己考自己。</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(74px,1fr));display:grid;gap:8px">' +
    tbData().shizi.map(function (it, i) { return '<button type="button" class="opt" data-sz="' + i + '" style="padding:8px 2px"><b style="font-size:1.45em;font-family:KaiTi,STKaiti,serif">' + it.c + '</b><small class="szp" style="display:block;font-size:.82em">' + it.p + '</small></button>'; }).join('') + '</div></div>';
  $$('#tbPane [data-sz]').forEach(function (b) {
    b.addEventListener('click', function () { const s = b.querySelector('.szp'); s.hidden = !s.hidden; });
  });
}

/* ---------- 写字表 ---------- */
function tbXiezi() {
  const units = tbData().xiezi;
  const cur = units.find(function (u) { return u.unit === tbUnit; }) || null;
  const list = cur ? cur.chars : units.flatMap(function (u) { return u.chars; });
  $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>✍️ 写字表</span><span>共 ' + units.reduce(function (n, u) { return n + u.chars.length; }, 0) + ' 字</span></div>' +
    '<div class="chips" id="tbWrUnits" style="flex-wrap:wrap"><button class="chip' + (tbUnit === 'all' ? ' active' : '') + '" data-u="all" type="button">全部</button>' + units.map(function (u) { return '<button class="chip' + (tbUnit === u.unit ? ' active' : '') + '" data-u="' + u.unit + '" type="button">' + u.unit + '</button>'; }).join('') + '</div>' +
    '<p class="q-sub">田字格里练写：先看拼音读准，再在纸上按笔顺写一个。</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px">' +
    list.map(function (it) { return '<div style="text-align:center"><div style="border:1px dashed #c9a66b;border-radius:8px;padding:6px 0;background:#fffdf7"><div style="font-size:.78em;color:#8a6d3b">' + it.p + '</div><div style="font-size:2em;font-family:KaiTi,STKaiti,serif;line-height:1.15">' + it.c + '</div></div></div>'; }).join('') + '</div></div>';
  $$('#tbWrUnits [data-u]').forEach(function (b) { b.addEventListener('click', function () { tbUnit = b.dataset.u; tbXiezi(); }); });
}

/* ---------- 词语表：看拼音选词语 ---------- */
function tbNewWordQ() {
  const ws = tbData().words, it = pick(ws), opts = shuffle([it].concat(shuffle(ws.filter(function (x) { return x.w !== it.w; })).slice(0, 3)));
  tbQuiz = { it: it, opts: opts, answered: false, chosen: '', right: tbQuiz ? tbQuiz.right || 0 : 0, asked: tbQuiz ? tbQuiz.asked || 0 : 0 };
}
function tbCiyu() {
  if (!tbData().words.length) { $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>📝 词语表</span><span>本册没有词语表</span></div><p class="q-sub">一年级上册、下册的课本附录只有识字表和写字表，没有词语表，可以先练识字和写字。四上、二上起的册次有词语表。</p></div>'; return; }
  if (!tbQuiz) tbNewWordQ();
  const q = tbQuiz, ok = q.answered && q.chosen === q.it.w;
  $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>📝 词语表 · 看拼音选词语</span><span>已答对 ' + q.right + ' / ' + q.asked + '</span></div>' +
    '<p class="q-title" style="letter-spacing:.04em">' + q.it.p + '</p><p class="q-sub">这是四上词语表里的哪个词？共 ' + tbData().words.length + ' 词。</p>' +
    '<div class="opts" style="grid-template-columns:repeat(2,1fr)">' + q.opts.map(function (o) {
      let cls = 'opt'; if (q.answered) cls += o.w === q.it.w ? ' correct' : (o.w === q.chosen ? ' wrong' : ' muted');
      return '<button type="button" class="' + cls + '" data-w="' + o.w + '"' + (q.answered ? ' disabled' : '') + '>' + o.w + '</button>';
    }).join('') + '</div>' + (q.answered ? '<div class="feedback ' + (ok ? 'ok' : 'no') + ' show">' + (ok ? '✅ 对啦！' : '❌ 正确答案是「' + q.it.w + '」。') + ' <b>' + q.it.w + '</b>（' + q.it.p + '）</div><div class="next-row"><button class="btn primary" id="tbWordNext" type="button">下一题 →</button></div>' : '') + '</div>';
  if (!q.answered) $$('#tbPane [data-w]').forEach(function (b) { b.addEventListener('click', function () { q.asked++; q.chosen = b.dataset.w; q.answered = true; if (q.chosen === q.it.w) { q.right++; sfx(true); } else sfx(false); tbCiyu(); }); });
  else $('tbWordNext').addEventListener('click', function () { tbNewWordQ(); tbCiyu(); });
}

/* ---------- 古诗词 / 文言文：注释考查 + 背记 ---------- */
function tbSplitSent(s) { return s.match(/[^，。！？；]+[，。！？；]?/g) || [s]; }
function tbGushi() {
  if (tbPoem) { tbPoemView(); return; }
  const ps = tbData().poems;
  $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>📜 古诗词 · 文言文</span><span>四上 ' + ps.length + ' 篇</span></div>' +
    '<p class="q-sub">共 ' + tbData().poems.length + ' 篇：点开可读原文、看注释和译文，并做「注释考查」「背记填空」。</p><div class="cards" style="display:grid;gap:8px">' +
    ps.map(function (p, i) { return '<button type="button" class="opt" data-poem="' + i + '" style="text-align:left"><b>' + p.title + '</b> <small>[' + p.dynasty + '] ' + p.author + ' · ' + p.unit + ' · ' + p.type + '</small></button>'; }).join('') + '</div></div>';
  $$('#tbPane [data-poem]').forEach(function (b) { b.addEventListener('click', function () { tbPoem = Number(b.dataset.poem); tbQuiz = null; tbStep = 0; tbPoemView(); }); });
}
function tbPoemView() {
  const p = tbData().poems[tbPoem];
  let extra = '';
  if (tbQuiz && tbQuiz.kind === 'note') {
    extra = '<div class="feedback ' + (tbQuiz.answered ? (tbQuiz.ok ? 'ok show' : 'no show') : '') + '" style="display:block;margin-top:10px"><p class="q-title">注释考查：「' + tbQuiz.note.w + '」是什么意思？</p><div class="opts" style="grid-template-columns:1fr">' + tbQuiz.opts.map(function (o) {
      let cls = 'opt'; if (tbQuiz.answered) cls += o === tbQuiz.note.m ? ' correct' : (o === tbQuiz.chosen ? ' wrong' : ' muted');
      return '<button type="button" class="' + cls + '" data-note="' + esc(o) + '"' + (tbQuiz.answered ? ' disabled' : '') + '>' + esc(o) + '</button>';
    }).join('') + '</div>' + (tbQuiz.answered ? (tbQuiz.ok ? '✅ 答对了！' : '❌ 正确答案：' + esc(tbQuiz.note.m)) : '') + '</div>';
  } else if (tbQuiz && tbQuiz.kind === 'fill') {
    extra = '<div class="feedback ' + (tbQuiz.answered ? (tbQuiz.ok ? 'ok show' : 'no show') : '') + '" style="display:block;margin-top:10px"><p class="q-title">背记填空：补出缺少的字词</p><p style="font-size:1.25em;line-height:1.9">' + tbQuiz.masked + '</p><div class="opts" style="grid-template-columns:repeat(2,1fr)">' + tbQuiz.opts.map(function (o) {
      let cls = 'opt'; if (tbQuiz.answered) cls += o === tbQuiz.ans ? ' correct' : (o === tbQuiz.chosen ? ' wrong' : ' muted');
      return '<button type="button" class="' + cls + '" data-fill="' + esc(o) + '"' + (tbQuiz.answered ? ' disabled' : '') + '>' + esc(o) + '</button>';
    }).join('') + '</div>' + (tbQuiz.answered ? (tbQuiz.ok ? '✅ 背得真准！' : '❌ 正确是「' + esc(tbQuiz.ans) + '」') : '') + '</div>';
  }
  $('tbPane').innerHTML = '<div class="game-card"><button class="btn ghost sm" id="tbPoemBack" type="button">← 返回篇目</button>' +
    '<h3 class="pd-title" style="margin-top:10px">' + p.title + '</h3><p class="pd-meta">[' + p.dynasty + '] ' + p.author + ' · ' + p.unit + ' · ' + p.type + '</p>' +
    '<div class="pd-poem" style="font-size:1.28em;line-height:2;text-align:center;margin:12px 0;font-family:KaiTi,STKaiti,serif">' + p.lines.map(function (l) { return '<div>' + l + '</div>'; }).join('') + '</div>' +
    '<div class="set-note" style="text-align:left"><b>注释</b><br>' + p.notes.map(function (n) { return '· <b>' + n.w + '</b>：' + n.m; }).join('<br>') + '</div>' +
    '<div class="set-note" style="text-align:left"><b>译文</b><br>' + p.trans + '</div>' +
    '<div class="next-row" style="flex-wrap:wrap"><button class="btn primary sm" id="tbNoteQ" type="button">🔍 注释考查</button><button class="btn soft-green sm" id="tbFillQ" type="button">🧠 背记填空</button><button class="btn ghost sm" id="tbSpeakPoem" type="button">🔊 朗读</button></div>' + extra + '</div>';
  $('tbPoemBack').addEventListener('click', function () { tbPoem = null; tbQuiz = null; tbGushi(); });
  $('tbSpeakPoem').addEventListener('click', function () { speak(p.lines.join('')); });
  $('tbNoteQ').addEventListener('click', function () {
    const note = pick(p.notes), pool = tbData().poems.flatMap(function (x) { return x.notes; }).filter(function (n) { return n.m !== note.m; });
    tbQuiz = { kind: 'note', note: note, opts: shuffle([note.m].concat(shuffle(pool).slice(0, 3).map(function (n) { return n.m; }))), answered: false, chosen: '', ok: false };
    tbPoemView();
  });
  $('tbFillQ').addEventListener('click', function () {
    const line = pick(p.lines.filter(function (l) { return l.replace(/[，。！？；\s]/g, '').length >= 4; })) || p.lines[0];
    const clean = line.replace(/[，。！？；\s]/g, ''), L = Math.min(2, Math.max(1, clean.length - 2)), start = Math.floor(Math.random() * (clean.length - L + 1));
    const ans = clean.slice(start, start + L), masked = line.replace(clean, clean.slice(0, start) + '＿＿' + clean.slice(start + L));
    const pool = p.lines.join('').replace(/[，。！？；\s]/g, '');
    const opts = shuffle([ans].concat(shuffle(Array.from(pool).filter(function (c) { return ans.indexOf(c) < 0; })).slice(0, 3).map(function (c) { return c + ans.slice(1); })));
    tbQuiz = { kind: 'fill', ans: ans, masked: masked, opts: opts, answered: false, chosen: '', ok: false };
    tbPoemView();
  });
  if (tbQuiz && !tbQuiz.answered) $$('#tbPane [data-note]').forEach(function (b) { b.addEventListener('click', function () { tbQuiz.chosen = b.dataset.note; tbQuiz.answered = true; tbQuiz.ok = tbQuiz.chosen === tbQuiz.note.m; tbQuiz.ok ? sfx(true) : sfx(false); if (tbQuiz.ok) addStars(1); tbPoemView(); }); });
  if (tbQuiz && !tbQuiz.answered) $$('#tbPane [data-fill]').forEach(function (b) { b.addEventListener('click', function () { tbQuiz.chosen = b.dataset.fill; tbQuiz.answered = true; tbQuiz.ok = tbQuiz.chosen === tbQuiz.ans; tbQuiz.ok ? sfx(true) : sfx(false); if (tbQuiz.ok) addStars(1); tbPoemView(); }); });
}

/* ---------- 日积月累 ---------- */
function tbRiji() {
  if (!tbData().riji.length) { $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>🌱 日积月累</span><span>本册待补</span></div><p class="q-sub">本册的日积月累条目还在录入中；古诗已在「古诗词」栏目里。</p></div>'; return; }
  $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>🌱 日积月累</span><span>四上 ' + tbData().riji.length + ' 组</span></div>' +
    tbData().riji.map(function (g) { return '<div style="margin:12px 0"><h4>' + g.unit + ' · ' + g.kind + '</h4>' + g.items.map(function (it, i) {
      return '<div class="opt rjitem" style="text-align:left;margin:6px 0;cursor:pointer" data-full="' + esc(it.t) + '"><span class="rjtext">' + it.t + '</span>' + (it.src ? ' <small>——' + it.src + '</small>' : '') + (it.note ? ' <small>（' + it.note + '）</small>' : '') + '</div>';
    }).join('') + '</div>'; }).join('') + '<p class="q-sub">点任意一条遮住后半句，自己背出来后再点一下看答案。</p></div>';
  $$('#tbPane .rjitem').forEach(function (el) {
    el.addEventListener('click', function () {
      const full = el.dataset.full, sp = el.querySelector('.rjtext');
      if (el.dataset.masked === '1') { sp.textContent = full; el.dataset.masked = '0'; }
      else { const i = full.search(/[，。！？；]/); sp.textContent = i > 0 ? full.slice(0, i + 1) + '＿＿＿＿' : full.slice(0, 2) + '＿＿'; el.dataset.masked = '1'; }
    });
  });
}

/* ---------- 背书 ---------- */
function tbBeishu() {
  const ps = tbData().poems;
  if (tbPoem === null) {
    $('tbPane').innerHTML = '<div class="game-card"><div class="game-head"><span>🎤 背书</span><span>分步提示，逐句背会</span></div><p class="q-sub">选一篇开始：先看全文，再只看首字，最后全遮住背出来。</p><div class="cards" style="display:grid;gap:8px">' +
      ps.map(function (p, i) { let got = false; try { got = !!(JSON.parse(localStorage.getItem('tbBeishu.v1') || '{}')[p.id]); } catch (e) {} return '<button type="button" class="opt" data-bs="' + i + '"><b>' + p.title + '</b> <small>· ' + p.author + (got ? ' · 已会背 ✓' : '') + '</small></button>'; }).join('') + '</div></div>';
    $$('#tbPane [data-bs]').forEach(function (b) { b.addEventListener('click', function () { tbPoem = Number(b.dataset.bs); tbStep = 0; tbBeishu(); }); });
    return;
  }
  const p = ps[tbPoem], labels = ['① 看全文读', '② 只给首字', '③ 全遮背'];
  $('tbPane').innerHTML = '<div class="game-card"><button class="btn ghost sm" id="tbBsBack" type="button">← 换一篇</button><h3 class="pd-title" style="margin-top:10px">' + p.title + '</h3><p class="pd-meta">[' + p.dynasty + '] ' + p.author + ' · 第 ' + (tbStep + 1) + '/3 步：' + labels[tbStep] + '</p>' +
    '<div style="font-size:1.3em;line-height:2.1;text-align:center;margin:14px 0;font-family:KaiTi,STKaiti,serif">' + p.lines.map(function (l) {
      if (tbStep === 0) return '<div>' + l + '</div>';
      return '<div>' + l.replace(/[^，。！？；\s]/g, function (ch, idx) { return (tbStep === 1 && idx === 0) ? ch : '＿'; }) + '</div>';
    }).join('') + '</div>' +
    (tbStep === 2 ? '<details><summary>背完再点开核对</summary><div style="font-size:1.15em;line-height:1.9;text-align:center;font-family:KaiTi,STKaiti,serif;margin-top:8px">' + p.lines.join('') + '</div></details>' : '') +
    '<div class="next-row"><button class="btn ghost sm" id="tbBsSpeak" type="button">🔊 听示范</button>' + (tbStep < 2 ? '<button class="btn primary sm" id="tbBsNext" type="button">下一步 →</button>' : '<button class="btn soft-green sm" id="tbBsDone" type="button">✅ 我会背了</button>') + '</div></div>';
  $('tbBsBack').addEventListener('click', function () { tbPoem = null; tbBeishu(); });
  $('tbBsSpeak').insertAdjacentHTML('afterend', '<button class="btn soft-green sm" id="tbBsRec" type="button" data-label="🎤 录音背诵">🎤 录音背诵</button>');
  $('tbBsRec').addEventListener('click', function () { const b = this; toggleRecord(b, function (url) { playRecorded(url, '点一下播放键听自己的背诵'); }); });
  $('tbBsSpeak').addEventListener('click', function () { speak(p.lines.join('')); });
  if ($('tbBsNext')) $('tbBsNext').addEventListener('click', function () { tbStep++; tbBeishu(); });
  if ($('tbBsDone')) $('tbBsDone').addEventListener('click', function () { addStars(1); try { const k = 'tbBeishu.v1'; const m = JSON.parse(localStorage.getItem(k) || '{}'); m[p.id] = Date.now(); localStorage.setItem(k, JSON.stringify(m)); } catch (e) {} toast('已记下：' + p.title + ' 会背了 ⭐'); tbPoem = null; tbBeishu(); });
}

document.addEventListener('DOMContentLoaded', function () { tbInject(); });
