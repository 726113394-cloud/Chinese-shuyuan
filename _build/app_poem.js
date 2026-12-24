/* ============================================================
   诗词小馆：书架 / 补全诗句 / 排诗句 / 诗意问答 / 情境猜诗
   ============================================================ */
let pmTab = 'shelf';
let pmShelfFilter = 'all';
let pmDetailId = null;

let pmFillFilter = 'all';
let pmFillPoemId = null;
let pmFillDiff = 1;
let pmFillState = null;

let pmOrderFilter = 'all';
let pmOrderPoemId = null;
let pmOrderState = null;

let pmQuizFilter = 'all';
let pmQuizRound = null;

let pmSceneRound = null;

const POEM_PUNCT = '，。！？、；：';
function isPoemPunct(ch) { return POEM_PUNCT.indexOf(ch) >= 0; }
function poemsByLevel(lv) { return POEMS.filter(function (p) { return lv === 'all' || String(p.lv) === String(lv); }); }
function poemById(id) { return POEMS.find(function (p) { return p.id === id; }); }
function poemStars(id) {
  const p = state.poemProg[id] || {};
  let s = 0;
  if (p.read) s++;
  if (p.order && (p.fill1 || p.fill2 || p.fill3)) s++;
  if (p.fill3) s++;
  return s;
}
function poemStarsHtml(id) {
  const s = poemStars(id);
  let out = '';
  for (let i = 0; i < 3; i++) out += i < s ? '★' : '<span class="off">☆</span>';
  return out;
}
function markPoemProg(id, key) {
  const before = poemStars(id);
  const p = state.poemProg[id] || (state.poemProg[id] = {});
  p[key] = true; saveState();
  const after = poemStars(id);
  if (after > before) addStars(after - before); else refreshBadges();
}

function pmReset() {
  pmTab = 'shelf'; pmShelfFilter = 'all'; pmDetailId = null;
  pmFillFilter = 'all'; pmFillPoemId = null; pmFillDiff = 1; pmFillState = null;
  pmOrderFilter = 'all'; pmOrderPoemId = null; pmOrderState = null;
  pmQuizFilter = 'all'; pmQuizRound = null; pmSceneRound = null;
  setPmTab('shelf');
}
function enterPoem() { setPmTab(pmTab || 'shelf'); }
function initPoem() {
  $$('#pmTabs .tab').forEach(function (b) {
    b.addEventListener('click', function () { setPmTab(b.dataset.tab); });
  });
}
function setPmTab(tab) {
  stopSpeak();
  if (recState.mr && recState.mr.state === 'recording') { try { recState.mr.stop(); } catch (e) {} }
  pmTab = tab;
  $$('#pmTabs .tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
  ['shelf', 'fill', 'order', 'quiz', 'scene'].forEach(function (k) {
    const p = $('pm-' + k); if (p) p.classList.toggle('active', k === tab);
  });
  if (tab === 'shelf') renderShelf();
  if (tab === 'fill') renderFillTab();
  if (tab === 'order') renderOrderTab();
  if (tab === 'quiz') renderQuizTab();
  if (tab === 'scene') renderSceneTab();
}

/* ================= 1. 诗词书架 ================= */
function renderShelf() {
  const box = $('pm-shelf');
  if (pmDetailId) { renderPoemDetail(pmDetailId); return; }
  const list = poemsByLevel(pmShelfFilter);
  box.innerHTML =
    '<div class="chips" id="pmShelfLv">' + POEM_LEVELS.map(function (l) {
      return '<button class="chip' + (String(pmShelfFilter) === String(l.key) ? ' active' : '') + '" data-lv="' + l.key + '" type="button">' + l.name + '</button>';
    }).join('') + '</div>' +
    '<p class="hintbar">点一首诗，可以听朗读、看注释、录音背诵；每首诗有 3 颗星：会读 ★ · 会背 ★ · 会默 ★</p>' +
    '<div class="poem-grid">' + list.map(function (p) {
      return '<button class="poem-card" data-id="' + p.id + '" type="button">' +
        '<span class="pc-lv">' + (p.lv === 1 ? '低年级' : '中高年级') + '</span>' +
        '<span class="pc-title">' + p.title + '</span>' +
        '<span class="pc-author">' + p.dynasty + ' · ' + p.author + '</span>' +
        '<span class="pc-first">' + p.lines[0] + '</span>' +
        '<span class="pc-stars">' + poemStarsHtml(p.id) + '</span>' +
      '</button>';
    }).join('') + '</div>';
  $$('#pmShelfLv .chip', box).forEach(function (b) {
    b.addEventListener('click', function () { pmShelfFilter = b.dataset.lv; pmDetailId = null; renderShelf(); });
  });
  $$('.poem-card', box).forEach(function (b) {
    b.addEventListener('click', function () { pmDetailId = b.dataset.id; renderShelf(); });
  });
}
function renderPoemDetail(id) {
  const box = $('pm-shelf');
  const p = poemById(id); if (!p) { pmDetailId = null; renderShelf(); return; }
  const prog = state.poemProg[id] || {};
  box.innerHTML =
    '<button class="back-btn" id="pmBackShelf" type="button">← 返回书架</button>' +
    '<div class="poem-detail" style="margin-top:10px">' +
      '<div class="pd-top"><div><h3 class="pd-title">' + p.title + '</h3><p class="pd-meta">' + p.dynasty + ' · ' + p.author + ' · 共 ' + p.lines.length + ' 句</p></div><div class="pd-stars" title="会读 / 会背 / 会默">' + poemStarsHtml(p.id) + '</div></div>' +
      '<div class="poem-text">' + p.lines.map(function (ln) { return '<div class="poem-line">' + ln + '</div>'; }).join('') + '</div>' +
      '<div class="pd-actions">' +
        '<button class="btn primary sm" id="pdSpeak" type="button">🔊 朗读</button>' +
        '<button class="btn soft-green sm" id="pdRec" type="button" data-label="🎤 录音背诵">🎤 录音背诵</button>' +
        '<button class="btn ghost sm" id="pdToggle" type="button">📖 注释与译文</button>' +
        '<button class="btn soft-red sm" id="pdRead" type="button">' + (prog.read ? '✅ 已读会' : '✅ 我读会了') + '</button>' +
      '</div>' +
      '<div class="pd-extra" id="pdExtra" hidden>' +
        '<h4>字词注释</h4>' + p.notes.map(function (n) { return '<p><span class="note-word">' + n.w + '</span>' + n.m + '</p>'; }).join('') +
        '<h4 style="margin-top:10px">诗意</h4><p>' + p.trans + '</p>' +
      '</div>' +
      '<div class="pd-actions" style="margin-top:12px">' +
        '<button class="btn ghost sm" id="pdGoFill" type="button">✍️ 去补全诗句</button>' +
        '<button class="btn ghost sm" id="pdGoOrder" type="button">🔀 去排诗句</button>' +
        '<button class="btn ghost sm" id="pdGoQuiz" type="button">🧠 去诗意问答</button>' +
      '</div>' +
    '</div>';
  $('pmBackShelf').addEventListener('click', function () { stopSpeak(); pmDetailId = null; renderShelf(); });
  $('pdSpeak').addEventListener('click', function () { speak(p.lines.join('')); });
  $('pdRec').addEventListener('click', function () {
    const btn = this;
    toggleRecord(btn, function (url) { toast('录好了！正在回放你的背诵'); playRecorded(url); });
  });
  $('pdToggle').addEventListener('click', function () {
    const ex = $('pdExtra'); ex.hidden = !ex.hidden;
    this.textContent = ex.hidden ? '📖 注释与译文' : '📖 收起注释与译文';
  });
  $('pdRead').addEventListener('click', function () {
    if (prog.read) { toast('这首诗你已经读过啦，去练补全诗句吧'); return; }
    markPoemProg(id, 'read'); sfx(true); toast('✅ 读会《' + p.title + '》啦！'); renderShelf();
  });
  $('pdGoFill').addEventListener('click', function () { pmFillFilter = 'all'; pmFillPoemId = id; pmFillState = null; setPmTab('fill'); });
  $('pdGoOrder').addEventListener('click', function () { pmOrderFilter = 'all'; pmOrderPoemId = id; pmOrderState = null; setPmTab('order'); });
  $('pdGoQuiz').addEventListener('click', function () { pmQuizFilter = 'all'; pmQuizRound = null; setPmTab('quiz'); });
}

/* ================= 2. 补全诗句 ================= */
function ensureFillPoem() {
  const list = poemsByLevel(pmFillFilter);
  if (!pmFillPoemId || !list.find(function (p) { return p.id === pmFillPoemId; })) pmFillPoemId = list[0].id;
  return poemById(pmFillPoemId);
}
function buildFillState(poem, diff) {
  const lines = poem.lines, blanks = [];
  if (diff === 1) {
    const cands = shuffle(lines.map(function (_, i) { return i; }).filter(function (i) {
      return lines[i].split('').some(function (ch) { return !isPoemPunct(ch); });
    })).slice(0, Math.min(2, lines.length));
    cands.forEach(function (li) {
      const cs = lines[li].split('');
      const contentIdx = cs.map(function (ch, i) { return isPoemPunct(ch) ? -1 : i; }).filter(function (i) { return i >= 0; });
      const ci = pick(contentIdx);
      blanks.push({ li: li, ci: ci, ch: cs[ci] });
    });
  } else if (diff === 2) {
    const cands = lines.map(function (ln, i) { return { ln: ln, i: i, c: ln.split('').filter(function (ch) { return !isPoemPunct(ch); }).length }; }).filter(function (o) { return o.c >= 4; });
    const chosen = pick(cands);
    chosen.ln.split('').forEach(function (ch, ci) { if (!isPoemPunct(ch)) blanks.push({ li: chosen.i, ci: ci, ch: ch }); });
  } else {
    const idxs = shuffle(lines.map(function (_, i) { return i; })).slice(0, Math.min(2, lines.length));
    idxs.forEach(function (li) { lines[li].split('').forEach(function (ch, ci) { if (!isPoemPunct(ch)) blanks.push({ li: li, ci: ci, ch: ch }); }); });
  }
  blanks.sort(function (a, b) { return a.li - b.li || a.ci - b.ci; });
  const allContent = [];
  lines.forEach(function (ln) { ln.split('').forEach(function (ch) { if (!isPoemPunct(ch)) allContent.push(ch); }); });
  const missingSet = blanks.map(function (b) { return b.ch; });
  const common = '山水风花月日天地人心火木鸟鱼云雨星光明亮春秋冬夏'.split('');
  const pool = shuffle(uniq(allContent.concat(common)).filter(function (ch) { return missingSet.indexOf(ch) < 0; }));
  const needDistr = diff === 1 ? 3 : 2;
  const distr = pool.slice(0, needDistr);
  const tiles = shuffle(blanks.map(function (b) { return b.ch; }).concat(distr)).map(function (ch, i) { return { ch: ch, used: false, id: i }; });
  return { poem: poem, diff: diff, blanks: blanks, tiles: tiles, next: 0, mistakes: 0, done: false, usedTiles: {} };
}
function renderFillTab() {
  const box = $('pm-fill');
  const poem = ensureFillPoem();
  const list = poemsByLevel(pmFillFilter);
  box.innerHTML =
    '<div class="chips" id="pmFillLv">' + POEM_LEVELS.map(function (l) {
      return '<button class="chip small' + (String(pmFillFilter) === String(l.key) ? ' active' : '') + '" data-lv="' + l.key + '" type="button">' + l.name + '</button>';
    }).join('') + '</div>' +
    '<div class="chips" id="pmFillPoems">' + list.map(function (p) {
      return '<button class="chip small' + (p.id === pmFillPoemId ? ' active' : '') + '" data-id="' + p.id + '" type="button">' + p.title + '</button>';
    }).join('') + '</div>' +
    '<div class="chips" id="pmFillDiff">' +
      '<button class="chip small' + (pmFillDiff === 1 ? ' active' : '') + '" data-d="1" type="button">⭐ 挖两个字</button>' +
      '<button class="chip small' + (pmFillDiff === 2 ? ' active' : '') + '" data-d="2" type="button">⭐⭐ 挖一句</button>' +
      '<button class="chip small' + (pmFillDiff === 3 ? ' active' : '') + '" data-d="3" type="button">⭐⭐⭐ 挑战两句</button>' +
    '</div>' +
    '<div id="pmFillBoard"></div>';
  $$('#pmFillLv .chip', box).forEach(function (b) { b.addEventListener('click', function () { pmFillFilter = b.dataset.lv; pmFillPoemId = null; pmFillState = null; renderFillTab(); }); });
  $$('#pmFillPoems .chip', box).forEach(function (b) { b.addEventListener('click', function () { pmFillPoemId = b.dataset.id; pmFillState = null; renderFillTab(); }); });
  $$('#pmFillDiff .chip', box).forEach(function (b) { b.addEventListener('click', function () { pmFillDiff = Number(b.dataset.d); pmFillState = null; renderFillTab(); }); });
  if (!pmFillState || pmFillState.poem.id !== poem.id || pmFillState.diff !== pmFillDiff) {
    pmFillState = buildFillState(poem, pmFillDiff);
  }
  renderFillBoard();
}
function renderFillBoard() {
  const board = $('pmFillBoard'); if (!board) return;
  const st = pmFillState; if (!st) return;
  const poem = st.poem;
  const blankOf = function (li, ci) {
    return st.blanks.findIndex(function (b) { return b.li === li && b.ci === ci; });
  };
  let poemHtml = '<div class="fill-poem">';
  poem.lines.forEach(function (ln, li) {
    poemHtml += '<div class="poem-line">';
    ln.split('').forEach(function (ch, ci) {
      const bi = blankOf(li, ci);
      if (bi < 0) poemHtml += '<span class="fch">' + esc(ch) + '</span>';
      else if (bi < st.next) poemHtml += '<span class="fill-blank ok">' + esc(st.blanks[bi].ch) + '</span>';
      else if (bi === st.next) poemHtml += '<span class="fill-blank cur"></span>';
      else poemHtml += '<span class="fill-blank"></span>';
    });
    poemHtml += '</div>';
  });
  poemHtml += '</div>';
  let html = '<div class="game-card">' +
    '<div class="game-head"><span>✍️ 补全诗句</span><span>' + poem.title + ' · ' + poem.dynasty + ' ' + poem.author + '</span></div>';
  if (st.done) {
    html += poemHtml +
      '<div class="trace-done"><h4>🎉 补全成功！《' + poem.title + '》</h4>' +
      '<p>' + (st.mistakes ? '用了 ' + st.mistakes + ' 次尝试，多读几遍就更熟啦。' : '一次就全对，背得真牢！') + '</p>' +
      '<div><button class="btn purple" id="fillNextPoem" type="button">换一首 →</button>' +
      '<button class="btn ghost" id="fillAgain" type="button">再来一组</button>' +
      '<button class="btn ghost" id="fillGoOrder" type="button">去排诗句</button></div></div>';
  } else {
    const tilesHtml = st.tiles.map(function (t, i) {
      return '<button class="tile' + (st.usedTiles[i] ? ' used' : '') + '" data-i="' + i + '" type="button"' + (st.usedTiles[i] ? ' disabled' : '') + '>' + esc(t.ch) + '</button>';
    }).join('');
    html += poemHtml +
      '<p class="hintbar">把下面的字卡按顺序点进空格里（当前要填第 ' + (st.next + 1) + ' / ' + st.blanks.length + ' 个空）</p>' +
      '<div class="tile-bank" id="pmFillTiles">' + tilesHtml + '</div>' +
      '<div class="feedback" id="pmFillFb"></div>';
  }
  html += '</div>';
  board.innerHTML = html;
  if (st.done) {
    $('fillAgain').addEventListener('click', function () { pmFillState = buildFillState(poem, pmFillDiff); renderFillBoard(); });
    $('fillNextPoem').addEventListener('click', function () {
      const list = poemsByLevel(pmFillFilter);
      let i = list.findIndex(function (p) { return p.id === pmFillPoemId; });
      i = (i + 1) % list.length; pmFillPoemId = list[i].id; pmFillState = null; renderFillTab();
    });
    $('fillGoOrder').addEventListener('click', function () { pmOrderFilter = 'all'; pmOrderPoemId = poem.id; pmOrderState = null; setPmTab('order'); });
    return;
  }
  $$('#pmFillTiles .tile', board).forEach(function (b) {
    b.addEventListener('click', function () { answerFillTile(Number(b.dataset.i)); });
  });
}
function makeFourOpts(correct, poolLike, extraPool) {
  let opts = [correct];
  shuffle(poolLike).forEach(function (ch) { if (opts.length < 4 && ch !== correct && opts.indexOf(ch) < 0) opts.push(ch); });
  shuffle(extraPool || '山水风花月日天地人心火木鸟鱼云雨星光明亮春秋冬夏'.split('')).forEach(function (ch) {
    if (opts.length < 4 && ch !== correct && opts.indexOf(ch) < 0) opts.push(ch);
  });
  return shuffle(opts);
}
function answerFillTile(i) {
  const st = pmFillState; if (!st || st.done) return;
  const tile = st.tiles[i]; if (!tile || st.usedTiles[i]) return;
  const need = st.blanks[st.next].ch;
  if (tile.ch === need) {
    st.usedTiles[i] = true; st.next++; sfx(true);
    if (st.next >= st.blanks.length) {
      st.done = true; markPoemProg(st.poem.id, 'fill' + st.diff);
      sfx(true);
      renderFillBoard();
    } else {
      renderFillBoard();
      const fb = $('pmFillFb'); if (fb) { fb.className = 'feedback ok show'; fb.innerHTML = '✅ 填对了！继续下一个空。'; }
    }
  } else {
    st.mistakes++; sfx(false);
    const el = document.querySelector('#pmFillTiles .tile[data-i="' + i + '"]');
    if (el) { el.classList.remove('shake'); void el.getBoundingClientRect(); el.classList.add('shake'); }
    const poem = st.poem, b = st.blanks[st.next];
    const line = poem.lines[b.li];
    const masked = line.split('').map(function (ch, ci) { return ci === b.ci ? '____' : ch; }).join('');
    const otherChars = st.tiles.filter(function (t, ti) { return !st.usedTiles[ti] && t.ch !== need; }).map(function (t) { return t.ch; });
    addQuizReview({
      title: '诗词·补全诗句', q: '补全《' + poem.title + '》：「' + masked + '」',
      opts: makeFourOpts(need, otherChars), a: need,
      tip: '出自《' + poem.title + '》：' + line + ' 全诗：' + poem.lines.join('')
    });
    const fb = $('pmFillFb'); if (fb) { fb.className = 'feedback no show'; fb.innerHTML = '❌ 这个字放进去读不通，再想想这一句～'; }
  }
}

/* ================= 3. 排诗句 ================= */
function ensureOrderPoem() {
  const list = poemsByLevel(pmOrderFilter);
  if (!pmOrderPoemId || !list.find(function (p) { return p.id === pmOrderPoemId; })) pmOrderPoemId = list[0].id;
  return poemById(pmOrderPoemId);
}
function buildOrderState(poem) {
  return { poem: poem, cards: shuffle(poem.lines.map(function (line, idx) { return { line: line, idx: idx, placed: false }; })), placed: 0, mistakes: 0, done: false };
}
function renderOrderTab() {
  const box = $('pm-order');
  const poem = ensureOrderPoem();
  const list = poemsByLevel(pmOrderFilter);
  box.innerHTML =
    '<div class="chips" id="pmOrderLv">' + POEM_LEVELS.map(function (l) {
      return '<button class="chip small' + (String(pmOrderFilter) === String(l.key) ? ' active' : '') + '" data-lv="' + l.key + '" type="button">' + l.name + '</button>';
    }).join('') + '</div>' +
    '<div class="chips" id="pmOrderPoems">' + list.map(function (p) {
      return '<button class="chip small' + (p.id === pmOrderPoemId ? ' active' : '') + '" data-id="' + p.id + '" type="button">' + p.title + '</button>';
    }).join('') + '</div>' +
    '<div id="pmOrderBoard"></div>';
  $$('#pmOrderLv .chip', box).forEach(function (b) { b.addEventListener('click', function () { pmOrderFilter = b.dataset.lv; pmOrderPoemId = null; pmOrderState = null; renderOrderTab(); }); });
  $$('#pmOrderPoems .chip', box).forEach(function (b) { b.addEventListener('click', function () { pmOrderPoemId = b.dataset.id; pmOrderState = null; renderOrderTab(); }); });
  if (!pmOrderState || pmOrderState.poem.id !== poem.id) pmOrderState = buildOrderState(poem);
  renderOrderBoard();
}
function renderOrderBoard() {
  const board = $('pmOrderBoard'); if (!board) return;
  const st = pmOrderState; if (!st) return;
  const poem = st.poem, n = poem.lines.length;
  let slots = '';
  for (let i = 0; i < n; i++) {
    const card = st.cards.find(function (c) { return c.idx === i && c.placed; });
    slots += '<div class="order-slot' + (card ? ' filled' : '') + '"><span class="num">' + (i + 1) + '</span>' + (card ? esc(card.line) : '<span style="font-family:var(--ui);font-size:13px;color:#b3a48e">第 ' + (i + 1) + ' 句</span>') + '</div>';
  }
  let html = '<div class="game-card">' +
    '<div class="game-head"><span>🔀 排诗句</span><span>' + poem.title + ' · ' + poem.dynasty + ' ' + poem.author + '</span></div>';
  if (st.done) {
    html += '<div class="order-slots">' + slots + '</div>' +
      '<div class="trace-done"><h4>🎉 顺序全对！《' + poem.title + '》</h4>' +
      '<p>' + (st.mistakes ? '用了 ' + st.mistakes + ' 次尝试，再读一遍就背下来啦。' : '一次就排对，记得真清楚！') + '</p>' +
      '<div><button class="btn purple" id="ordNextPoem" type="button">换一首 →</button>' +
      '<button class="btn ghost" id="ordAgain" type="button">再排一遍</button>' +
      '<button class="btn ghost" id="ordGoFill" type="button">去补全诗句</button></div></div>';
  } else {
    const bank = st.cards.filter(function (c) { return !c.placed; }).map(function (c, i) {
      return '<button class="order-card" data-idx="' + c.idx + '" type="button">' + esc(c.line) + '</button>';
    }).join('');
    html += '<p class="q-title">把打乱的诗句按正确顺序排好</p>' +
      '<p class="q-sub">从上到下点选诗句，它就是第 ' + (st.placed + 1) + ' 句。</p>' +
      '<div class="order-slots" id="pmOrderSlots">' + slots + '</div>' +
      '<div class="order-bank" id="pmOrderBank">' + bank + '</div>' +
      '<div class="feedback" id="pmOrderFb"></div>';
  }
  html += '</div>';
  board.innerHTML = html;
  if (st.done) {
    $('ordAgain').addEventListener('click', function () { pmOrderState = buildOrderState(poem); renderOrderBoard(); });
    $('ordNextPoem').addEventListener('click', function () {
      const list = poemsByLevel(pmOrderFilter);
      let i = list.findIndex(function (p) { return p.id === pmOrderPoemId; });
      i = (i + 1) % list.length; pmOrderPoemId = list[i].id; pmOrderState = null; renderOrderTab();
    });
    $('ordGoFill').addEventListener('click', function () { pmFillFilter = 'all'; pmFillPoemId = poem.id; pmFillState = null; setPmTab('fill'); });
    return;
  }
  $$('#pmOrderBank .order-card', board).forEach(function (b) {
    b.addEventListener('click', function () { answerOrderCard(Number(b.dataset.idx), b); });
  });
}
function answerOrderCard(idx, btn) {
  const st = pmOrderState; if (!st || st.done) return;
  const poem = st.poem, n = poem.lines.length;
  const card = st.cards.find(function (c) { return c.idx === idx; });
  if (!card || card.placed) return;
  if (idx === st.placed) {
    card.placed = true; st.placed++; sfx(true);
    if (st.placed >= n) {
      st.done = true; markPoemProg(poem.id, 'order'); sfx(true);
    }
    renderOrderBoard();
    if (!st.done) { const fb = $('pmOrderFb'); if (fb) { fb.className = 'feedback ok show'; fb.innerHTML = '✅ 对啦！接着找第 ' + (st.placed + 1) + ' 句。'; } }
  } else {
    st.mistakes++; sfx(false);
    if (btn) { btn.classList.remove('shake'); void btn.getBoundingClientRect(); btn.classList.add('shake'); }
    const correctLine = poem.lines[st.placed];
    const others = poem.lines.filter(function (l) { return l !== correctLine; });
    const opts = shuffle([correctLine].concat(shuffle(others).slice(0, 3)));
    addQuizReview({
      title: '诗词·排诗句', q: '《' + poem.title + '》中，第 ' + (st.placed + 1) + ' 句是？',
      opts: opts, a: correctLine, tip: '《' + poem.title + '》正确顺序：' + poem.lines.join('')
    });
    const fb = $('pmOrderFb'); if (fb) { fb.className = 'feedback no show'; fb.innerHTML = '❌ 这一句还不是第 ' + (st.placed + 1) + ' 句，再读一读整首诗的顺序～'; }
  }
}

/* ================= 4. 诗意问答 ================= */
function buildPoemQuizPool(lv) {
  const pool = [], list = poemsByLevel(lv);
  const allAuthors = uniq(POEMS.map(function (p) { return p.author; }));
  list.forEach(function (p) {
    /* 作者 */
    const authorOpts = shuffle([p.author].concat(shuffle(allAuthors.filter(function (a) { return a !== p.author; })).slice(0, 3)));
    pool.push({ title: '诗词·诗意问答', q: '《' + p.title + '》的作者是？', opts: authorOpts, a: p.author, tip: p.author + '（' + p.dynasty + '），代表作《' + p.title + '》。' });
    /* 主旨 */
    const themeOpts = shuffle([p.theme].concat(p.themeW.slice(0, 3)));
    pool.push({ title: '诗词·诗意问答', q: '《' + p.title + '》主要表达了什么？', opts: themeOpts, a: p.theme, tip: '《' + p.title + '》' + p.theme });
    /* 字词解释：取其中一条注释 */
    const note = pick(p.notes);
    const otherMeanings = shuffle(p.notes.filter(function (n) { return n.m !== note.m; }).map(function (n) { return n.m; })).slice(0, 3);
    const noteOpts = shuffle([note.m].concat(otherMeanings));
    pool.push({ title: '诗词·诗意问答', q: '《' + p.title + '》中「' + note.w + '」的意思是？', opts: noteOpts, a: note.m, tip: '「' + note.w + '」的意思是：' + note.m + '。' });
  });
  return pool;
}
function startPoemQuizRound() {
  const pool = buildPoemQuizPool(pmQuizFilter);
  pmQuizRound = { queue: shuffle(pool).slice(0, 8), idx: 0, right: 0, answered: false, chosen: '', opts: [] };
  prepQuizQuestion(); renderQuizTab();
}
function prepQuizQuestion() {
  const r = pmQuizRound; if (!r || r.idx >= r.queue.length) return;
  r.answered = false; r.chosen = ''; r.opts = shuffle(r.queue[r.idx].opts);
}
function renderQuizTab() {
  const box = $('pm-quiz');
  const filters = '<div class="chips" id="pmQuizLv">' + POEM_LEVELS.map(function (l) {
    return '<button class="chip small' + (String(pmQuizFilter) === String(l.key) ? ' active' : '') + '" data-lv="' + l.key + '" type="button">' + l.name + '</button>';
  }).join('') + '</div>';
  if (!pmQuizRound) {
    box.innerHTML = filters +
      '<div class="game-card round-summary"><div class="rs-emoji">🧠</div><h3>诗意问答</h3>' +
      '<p>考考你：作者是谁、字词什么意思、这首诗表达了什么。</p>' +
      '<p class="q-sub">每轮随机 8 题，答错的题会收进复习本。</p>' +
      '<button class="btn purple" id="pmQuizStart" type="button">开始答题</button></div>';
    bindQuizFilter(box);
    $('pmQuizStart').addEventListener('click', startPoemQuizRound);
    return;
  }
  const r = pmQuizRound;
  if (r.idx >= r.queue.length) {
    box.innerHTML = filters +
      '<div class="game-card round-summary"><div class="rs-emoji">🧠</div><h3>诗意问答 · 本轮完成！</h3>' +
      '<p>答对 <b>' + r.right + '</b> / ' + r.queue.length + ' 题</p>' +
      '<p>' + (r.right === r.queue.length ? '全对！你不仅会背，还读懂了诗。' : '做错的题已经收进小书童复习本啦。') + '</p>' +
      '<button class="btn purple" id="pmQuizAgain" type="button">再来一轮</button></div>';
    bindQuizFilter(box);
    $('pmQuizAgain').addEventListener('click', startPoemQuizRound);
    return;
  }
  const it = r.queue[r.idx], ok = r.answered && r.chosen === it.a;
  const optsHtml = r.opts.map(function (v) {
    let cls = 'opt list';
    if (r.answered) {
      if (v === it.a) cls += ' correct';
      else if (v === r.chosen) cls += ' wrong';
      else cls += ' muted';
    }
    return '<button class="' + cls + '" data-v="' + esc(v) + '" type="button"' + (r.answered ? ' disabled' : '') + '>' + esc(v) + '</button>';
  }).join('');
  let fb = '';
  if (r.answered) {
    fb = ok
      ? '<div class="feedback ok show">✅ <b>答对啦！</b>' + esc(it.tip) + '</div>'
      : '<div class="feedback no show">❌ 正确答案已用绿框标出。' + esc(it.tip) + '</div>';
  }
  box.innerHTML = filters +
    '<div class="game-card">' +
      '<div class="game-head"><span>🧠 诗意问答</span><span>第 ' + (r.idx + 1) + ' / ' + r.queue.length + ' 题 · 答对 ' + r.right + '</span></div>' +
      '<div class="game-progress"><i style="width:' + Math.round(r.idx / r.queue.length * 100) + '%"></i></div>' +
      '<p class="q-title">' + esc(it.q) + '</p>' +
      '<div class="opts list" id="pmQuizOpts">' + optsHtml + '</div>' +
      fb +
      (r.answered ? '<div class="next-row"><button class="btn purple" id="pmQuizNext" type="button">' + (r.idx + 1 >= r.queue.length ? '看本轮成绩 →' : '下一题 →') + '</button></div>' : '') +
    '</div>';
  bindQuizFilter(box);
  if (!r.answered) {
    $$('#pmQuizOpts .opt', box).forEach(function (b) {
      b.addEventListener('click', function () { answerPoemQuiz(b.dataset.v); });
    });
  } else {
    $('pmQuizNext').addEventListener('click', function () { r.idx++; prepQuizQuestion(); renderQuizTab(); });
  }
}
function bindQuizFilter(box) {
  $$('#pmQuizLv .chip', box).forEach(function (b) {
    b.addEventListener('click', function () { pmQuizFilter = b.dataset.lv; pmQuizRound = null; renderQuizTab(); });
  });
}
function answerPoemQuiz(val) {
  const r = pmQuizRound; if (!r || r.answered) return;
  const it = r.queue[r.idx];
  r.answered = true; r.chosen = val;
  if (val === it.a) { r.right++; addStars(1); sfx(true); }
  else { sfx(false); addQuizReview({ title: it.title, q: it.q, opts: r.opts.slice(), a: it.a, tip: it.tip }); }
  renderQuizTab();
}

/* ================= 5. 情境猜诗 ================= */
function startSceneRound() {
  pmSceneRound = { queue: shuffle(SCENES).slice(0, 6), idx: 0, right: 0, answered: false, chosen: '', opts: [] };
  prepSceneQuestion(); renderSceneTab();
}
function prepSceneQuestion() {
  const r = pmSceneRound; if (!r || r.idx >= r.queue.length) return;
  r.answered = false; r.chosen = ''; r.opts = shuffle(r.queue[r.idx].opts);
}
function renderSceneTab() {
  const box = $('pm-scene');
  if (!pmSceneRound) {
    box.innerHTML = '<div class="game-card round-summary"><div class="rs-emoji">🖼️</div><h3>情境猜诗</h3>' +
      '<p>读一个小场景，选出最贴切的那一句诗。</p>' +
      '<p class="q-sub">每轮随机 6 题，考的是会不会用、懂没懂。</p>' +
      '<button class="btn purple" id="sceneStart" type="button">开始猜诗</button></div>';
    $('sceneStart').addEventListener('click', startSceneRound);
    return;
  }
  const r = pmSceneRound;
  if (r.idx >= r.queue.length) {
    box.innerHTML = '<div class="game-card round-summary"><div class="rs-emoji">🖼️</div><h3>情境猜诗 · 本轮完成！</h3>' +
      '<p>答对 <b>' + r.right + '</b> / ' + r.queue.length + ' 题</p>' +
      '<p>' + (r.right === r.queue.length ? '诗情画意都懂啦！' : '没答对的题已经收进小书童复习本。') + '</p>' +
      '<button class="btn purple" id="sceneAgain" type="button">再来一轮</button></div>';
    $('sceneAgain').addEventListener('click', startSceneRound);
    return;
  }
  const it = r.queue[r.idx], ok = r.answered && r.chosen === it.a;
  const optsHtml = r.opts.map(function (v) {
    let cls = 'opt kai-line list';
    if (r.answered) {
      if (v === it.a) cls += ' correct';
      else if (v === r.chosen) cls += ' wrong';
      else cls += ' muted';
    }
    return '<button class="' + cls + '" data-v="' + esc(v) + '" type="button"' + (r.answered ? ' disabled' : '') + '>' + esc(v) + '</button>';
  }).join('');
  let fb = '';
  if (r.answered) {
    fb = ok
      ? '<div class="feedback ok show">✅ <b>猜对啦！</b>' + esc(it.tip) + '</div>'
      : '<div class="feedback no show">❌ 正确答案已用绿框标出。' + esc(it.tip) + '</div>';
  }
  box.innerHTML =
    '<div class="game-card">' +
      '<div class="game-head"><span>🖼️ 情境猜诗</span><span>第 ' + (r.idx + 1) + ' / ' + r.queue.length + ' 题 · 答对 ' + r.right + '</span></div>' +
      '<div class="game-progress"><i style="width:' + Math.round(r.idx / r.queue.length * 100) + '%"></i></div>' +
      '<div class="scene-box"><div class="sc-emoji">' + it.emoji + '</div><p>' + esc(it.text) + '</p></div>' +
      '<p class="q-sub">下面哪一句诗最贴切？</p>' +
      '<div class="opts list" id="pmSceneOpts">' + optsHtml + '</div>' +
      fb +
      (r.answered ? '<div class="next-row"><button class="btn purple" id="sceneNext" type="button">' + (r.idx + 1 >= r.queue.length ? '看本轮成绩 →' : '下一题 →') + '</button></div>' : '') +
    '</div>';
  if (!r.answered) {
    $$('#pmSceneOpts .opt', box).forEach(function (b) {
      b.addEventListener('click', function () { answerScene(b.dataset.v); });
    });
  } else {
    $('sceneNext').addEventListener('click', function () { r.idx++; prepSceneQuestion(); renderSceneTab(); });
  }
}
function answerScene(val) {
  const r = pmSceneRound; if (!r || r.answered) return;
  const it = r.queue[r.idx];
  r.answered = true; r.chosen = val;
  if (val === it.a) { r.right++; addStars(1); sfx(true); }
  else {
    sfx(false);
    addQuizReview({ title: '诗词·情境猜诗', q: it.text + ' 想到哪一句诗？', opts: r.opts.slice(), a: it.a, tip: it.tip });
  }
  renderSceneTab();
}
