/* ============================================================
   拼音认读馆：卡片认读 / 拼读小火车 / 听音辨音 / 标调小屋
   ============================================================ */
let pyTab = 'card';
let pyGroupKey = 'shengmu';
let pyGroupIdx = 0;
let pyTrainState = null;
let pyListenRound = null;
let pyToneRound = null;
let pyLastRecUrl = '';
let pyRecKey = '';

function pyReset() {
  pyTab = 'card'; pyGroupKey = 'shengmu'; pyGroupIdx = 0;
  pyTrainState = null; pyListenRound = null; pyToneRound = null; pyLastRecUrl = ''; pyRecKey = '';
  setPyTab('card');
}
function enterPinyin() {
  setPyTab(pyTab || 'card');
}
function initPinyin() {
  $$('#pyTabs .tab').forEach(function (b) {
    b.addEventListener('click', function () { setPyTab(b.dataset.tab); });
  });
  $('pyGroups').addEventListener('click', function (e) {
    const b = e.target.closest('.stab'); if (!b) return;
    pyGroupKey = b.dataset.g;
    const g = PY_GROUPS.find(function (x) { return x.key === pyGroupKey; });
    const firstUnread = g.items.findIndex(function (it) { return !state.pyRead[pyGroupKey + '|' + it.p]; });
    pyGroupIdx = firstUnread >= 0 ? firstUnread : 0;
    cancelRecording();
    renderPyCard();
  });
  $('pyPrev').addEventListener('click', function () { pyStep(-1); });
  $('pyNext').addEventListener('click', function () { pyStep(1); });
  $('pyUnfamiliar').addEventListener('click', function () {
    const g = PY_GROUPS.find(function (x) { return x.key === pyGroupKey; });
    pyGroupIdx = (pyGroupIdx + 1) % g.items.length;
    cancelRecording();
    renderPyCard();
    toast('没关系，先听两遍范读，再跟着读一读');
  });
  $('pyKnown').addEventListener('click', function () {
    const g = PY_GROUPS.find(function (x) { return x.key === pyGroupKey; });
    const it = g.items[pyGroupIdx];
    const id = pyGroupKey + '|' + it.p;
    const was = !!state.pyRead[id];
    state.pyRead[id] = true; saveState();
    if (!was) addStars(1); else refreshBadges();
    sfx(true);
    const done = g.items.filter(function (x) { return state.pyRead[pyGroupKey + '|' + x.p]; }).length;
    if (done >= g.items.length) {
      renderPyCard();
      toast('🎉 这一组「' + g.name + '」都读会啦！');
      return;
    }
    const start = pyGroupIdx;
    for (let step = 1; step <= g.items.length; step++) {
      const k = (start + step) % g.items.length;
      if (!state.pyRead[pyGroupKey + '|' + g.items[k].p]) { pyGroupIdx = k; break; }
    }
    cancelRecording();
    renderPyCard();
  });
}

function setPyTab(tab) {
  pyTab = tab;
  $$('#pyTabs .tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
  ['card', 'train', 'listen', 'tone'].forEach(function (k) {
    const p = $('py-' + k); if (p) p.classList.toggle('active', k === tab);
  });
  if (tab === 'card') renderPyCard();
  if (tab === 'train') { if (!pyTrainState) nextPyTrain(); else renderPyTrain(); }
  if (tab === 'listen') { if (!pyListenRound) startListenRound(); else renderPyListen(); }
  if (tab === 'tone') { if (!pyToneRound) startToneRound(); else renderPyTone(); }
}

/* ---------------- 卡片认读 ---------------- */
function pyStep(dir) {
  const g = PY_GROUPS.find(function (x) { return x.key === pyGroupKey; });
  pyGroupIdx = (pyGroupIdx + dir + g.items.length) % g.items.length;
  cancelRecording();
  renderPyCard();
}
function renderPyCard() {
  const g = PY_GROUPS.find(function (x) { return x.key === pyGroupKey; });
  if (pyGroupIdx >= g.items.length) pyGroupIdx = 0;
  const it = g.items[pyGroupIdx];
  const done = g.items.filter(function (x) { return state.pyRead[pyGroupKey + '|' + x.p]; }).length;
  $('pyGroups').innerHTML = PY_GROUPS.map(function (grp) {
    const d = grp.items.filter(function (x) { return state.pyRead[grp.key + '|' + x.p]; }).length;
    return '<button class="stab' + (grp.key === pyGroupKey ? ' active' : '') + '" data-g="' + grp.key + '" type="button">' +
      esc(grp.name) + ' <small>' + d + '/' + grp.items.length + '</small></button>';
  }).join('');
  $('pyCardProg').textContent = g.name + ' · 第 ' + (pyGroupIdx + 1) + ' / ' + g.items.length + ' 张 · 已读会 ' + done + ' 张';
  const bigCls = it.p.length > 3 ? 'py-big zheng' : 'py-big';
  const isRead = !!state.pyRead[pyGroupKey + '|' + it.p];
  const cardKey = pyGroupKey + '|' + it.p;
  $('pyCardBox').innerHTML =
    '<div class="' + bigCls + '">' + esc(it.p) + '</div>' +
    '<span class="py-mean">' + esc(g.name) + (isRead ? ' · 已读会 ✓' : '') + '</span>' +
    '<p class="py-ex"><b>' + esc(it.ex) + '</b>' + esc(it.py) + '</p>' +
    '<div class="py-tools">' +
      '<button class="btn ghost" id="pySpeak" type="button">🔊 听例词</button>' +
      '<button class="btn soft-green" id="pyRec" type="button" data-label="🎤 录音跟读">🎤 录音跟读</button>' +
      '<button class="btn ghost" id="pyPlayRec" type="button"' + (pyLastRecUrl && pyRecKey === cardKey ? '' : ' hidden') + '>▶ 听我的录音</button>' +
    '</div>' +
    '<div class="hintbar">' + esc(PY_TIPS[g.key] || '') + '</div>';
  $('pySpeak').addEventListener('click', function () { speak(it.ex); });
  $('pyRec').addEventListener('click', function () {
    const btn = this;
    toggleRecord(btn, function (url) {
      pyLastRecUrl = url; pyRecKey = cardKey;
      const pb = $('pyPlayRec'); if (pb) pb.hidden = false;
      playRecorded(url);
    });
  });
  $('pyPlayRec').addEventListener('click', function () {
    if (pyLastRecUrl) playRecorded(pyLastRecUrl);
  });
}

/* ---------------- 拼读小火车 ---------------- */
function nextPyTrain() {
  let list = PY_TRAIN;
  let it = pick(list);
  if (pyTrainState && pyTrainState.item && list.length > 1) {
    let guard = 0;
    while (it === pyTrainState.item && guard++ < 10) it = pick(list);
  }
  pyTrainState = { item: it, opts: shuffle(it.opts), answered: false, chosen: '', right: pyTrainState ? pyTrainState.right : 0, asked: pyTrainState ? pyTrainState.asked : 0 };
  renderPyTrain();
}
function renderPyTrain() {
  const st = pyTrainState, it = st.item, box = $('py-train');
  const ok = st.answered && st.chosen === it.r;
  const optsHtml = st.opts.map(function (v) {
    let cls = 'opt pyopt';
    if (st.answered) {
      if (v === it.r) cls += ' correct';
      else if (v === st.chosen) cls += ' wrong';
      else cls += ' muted';
    }
    return '<button class="' + cls + '" data-v="' + esc(v) + '" type="button"' + (st.answered ? ' disabled' : '') + '>' + esc(v) + '</button>';
  }).join('');
  let fb = '';
  if (st.answered) {
    fb = ok
      ? '<div class="feedback ok show">✅ <b>拼对啦！</b>' + esc(it.s) + ' — ' + esc(it.y) + ' 拼成 <b>' + esc(it.r) + '</b>。' + esc(it.tip) + '</div>'
      : '<div class="feedback no show">❌ 正确答案是 <b>' + esc(it.r) + '</b>。' + esc(it.tip) + '</div>';
  }
  box.innerHTML =
    '<div class="game-card">' +
      '<div class="game-head"><span>🚂 拼读小火车</span><span>已拼对 ' + st.right + ' / ' + st.asked + ' 列</span></div>' +
      '<p class="q-title">拼一拼，声母和韵母手拉手，变成哪个音节？</p>' +
      '<div class="train-box">' +
        '<div class="train-car a">' + esc(it.s) + '<small>声母</small></div>' +
        '<span class="train-op">+</span>' +
        '<div class="train-car b">' + esc(it.y) + '<small>韵母</small></div>' +
        '<span class="train-op">=</span>' +
        '<div class="train-car res' + (st.answered ? ' on' : '') + '">' + (st.answered ? esc(it.r) : '?') + '<small>音节</small></div>' +
      '</div>' +
      '<div class="train-emoji">' + (st.answered ? it.emoji + ' ' + esc(it.word) : '') + '</div>' +
      '<div class="opts" id="trainOpts">' + optsHtml + '</div>' +
      fb +
      (st.answered ? '<div class="next-row"><button class="btn primary" id="trainNext" type="button">下一列小火车 →</button></div>' : '') +
    '</div>';
  if (!st.answered) {
    $$('#trainOpts .opt', box).forEach(function (b) {
      b.addEventListener('click', function () { answerPyTrain(b.dataset.v); });
    });
  } else {
    $('trainNext', box).addEventListener('click', nextPyTrain);
  }
}
function $idIn(id, root) { return (root || document).querySelector('#' + id); }
function answerPyTrain(val) {
  const st = pyTrainState, it = st.item;
  if (st.answered) return;
  st.answered = true; st.chosen = val; st.asked++;
  if (val === it.r) { st.right++; addStars(1); sfx(true); speak(it.word); }
  else {
    sfx(false);
    addQuizReview({ title: '拼音·拼读小火车', q: '拼一拼：' + it.s + ' — ' + it.y + ' → ？', opts: st.opts.slice(), a: it.r, tip: it.tip });
  }
  renderPyTrain();
}

/* ---------------- 听音辨音 ---------------- */
function startListenRound() {
  pyListenRound = { queue: shuffle(PY_LISTEN).slice(0, 8), idx: 0, right: 0, answered: false, chosen: '', opts: [], revealed: false };
  prepListenQuestion();
  renderPyListen();
}
function prepListenQuestion() {
  const r = pyListenRound; if (!r || r.idx >= r.queue.length) return;
  r.answered = false; r.chosen = ''; r.revealed = false; r.opts = shuffle(r.queue[r.idx].opts);
}
function renderPyListen() {
  const r = pyListenRound, box = $('py-listen');
  if (r.idx >= r.queue.length) {
    box.innerHTML = '<div class="game-card round-summary"><div class="rs-emoji">🎧</div><h3>听音辨音 · 本轮完成！</h3>' +
      '<p>答对 <b>' + r.right + '</b> / ' + r.queue.length + ' 题</p>' +
      '<p>' + (r.right === r.queue.length ? '全对，耳朵真灵！' : '答错的题已经收进小书童复习本，记得回去复习哦。') + '</p>' +
      '<button class="btn primary" id="listenAgain" type="button">再来一轮</button></div>';
    $('listenAgain').addEventListener('click', startListenRound);
    return;
  }
  const it = r.queue[r.idx], ok = r.answered && r.chosen === it.target;
  const optsHtml = r.opts.map(function (v) {
    let cls = 'opt pyopt';
    if (r.answered) {
      if (v === it.target) cls += ' correct';
      else if (v === r.chosen) cls += ' wrong';
      else cls += ' muted';
    }
    return '<button class="' + cls + '" data-v="' + esc(v) + '" type="button"' + (r.answered ? ' disabled' : '') + '>' + esc(v) + '</button>';
  }).join('');
  let fb = '';
  if (r.answered) {
    fb = ok
      ? '<div class="feedback ok show">✅ <b>听对啦！</b>「' + esc(it.say) + '」里的目标字读 <b>' + esc(it.target) + '</b>。' + esc(it.tip) + '</div>'
      : '<div class="feedback no show">❌ 正确答案是 <b>' + esc(it.target) + '</b>。' + esc(it.tip) + '</div>';
  }
  box.innerHTML =
    '<div class="game-card">' +
      '<div class="game-head"><span>👂 听音辨音</span><span>第 ' + (r.idx + 1) + ' / ' + r.queue.length + ' 题 · 答对 ' + r.right + '</span></div>' +
      '<div class="game-progress"><i style="width:' + Math.round(r.idx / r.queue.length * 100) + '%"></i></div>' +
      '<p class="q-title">听一听，选出目标字的正确读音</p>' +
      '<p class="q-sub">低年级练易混音，中高年级练多音字——同一个字在不同词语里读音可能不一样。</p>' +
      '<div class="listen-box">' +
        '<button class="btn primary speak-big" id="listenSpeak" type="button">🔊 点我听词语</button>' +
        '<div class="listen-mini">' +
          '<button class="link-btn" id="listenAgainBtn" type="button">再听一遍</button>' +
          '<button class="link-btn" id="listenReveal" type="button">看文字提示</button>' +
        '</div>' +
        '<div id="listenWordBox">' + (r.revealed || r.answered ? '<span class="word-reveal">' + esc(it.say) + '</span>' : '') + '</div>' +
      '</div>' +
      '<div class="opts" id="listenOpts">' + optsHtml + '</div>' +
      fb +
      (r.answered ? '<div class="next-row"><button class="btn primary" id="listenNext" type="button">' + (r.idx + 1 >= r.queue.length ? '看本轮成绩 →' : '下一题 →') + '</button></div>' : '') +
    '</div>';
  $('listenSpeak').addEventListener('click', function () { speak(it.say); });
  $('listenAgainBtn').addEventListener('click', function () { speak(it.say); });
  $('listenReveal').addEventListener('click', function () {
    r.revealed = true; $('listenWordBox').innerHTML = '<span class="word-reveal">' + esc(it.say) + '</span>';
  });
  if (!r.answered) {
    $$('#listenOpts .opt', box).forEach(function (b) {
      b.addEventListener('click', function () { answerPyListen(b.dataset.v); });
    });
  } else {
    $('listenNext').addEventListener('click', function () { r.idx++; prepListenQuestion(); renderPyListen(); });
  }
}
function answerPyListen(val) {
  const r = pyListenRound; if (!r || r.answered) return;
  const it = r.queue[r.idx];
  r.answered = true; r.chosen = val;
  if (val === it.target) { r.right++; addStars(1); sfx(true); }
  else {
    sfx(false);
    addQuizReview({ title: '拼音·听音辨音', q: '听一听：「' + it.say + '」中目标字的正确读音是？', opts: r.opts.slice(), a: it.target, tip: it.tip, speak: it.say });
  }
  renderPyListen();
}

/* ---------------- 标调小屋 ---------------- */
function startToneRound() {
  pyToneRound = { queue: shuffle(PY_TONE).slice(0, 8), idx: 0, right: 0, answered: false, chosen: '', opts: [] };
  prepToneQuestion(); renderPyTone();
}
function prepToneQuestion() {
  const r = pyToneRound; if (!r || r.idx >= r.queue.length) return;
  r.answered = false; r.chosen = ''; r.opts = shuffle(r.queue[r.idx].opts);
}
function renderPyTone() {
  const r = pyToneRound, box = $('py-tone');
  if (r.idx >= r.queue.length) {
    box.innerHTML = '<div class="game-card round-summary"><div class="rs-emoji">🎩</div><h3>标调小屋 · 本轮完成！</h3>' +
      '<p>答对 <b>' + r.right + '</b> / ' + r.queue.length + ' 题</p>' +
      '<p>记住口诀：有 a 找 a，没 a 找 o e，i u 并列标在后。</p>' +
      '<button class="btn primary" id="toneAgain" type="button">再来一轮</button></div>';
    $('toneAgain').addEventListener('click', startToneRound);
    return;
  }
  const it = r.queue[r.idx], ok = r.answered && r.chosen === it.a;
  const optsHtml = r.opts.map(function (v) {
    let cls = 'opt pyopt';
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
      ? '<div class="feedback ok show">✅ <b>标对啦！</b>「' + esc(it.word) + '」的音节是 <b>' + esc(it.a) + '</b>。' + esc(it.tip) + '</div>'
      : '<div class="feedback no show">❌ 正确答案是 <b>' + esc(it.a) + '</b>。' + esc(it.tip) + '</div>';
  }
  box.innerHTML =
    '<div class="game-card">' +
      '<div class="game-head"><span>🎩 标调小屋</span><span>第 ' + (r.idx + 1) + ' / ' + r.queue.length + ' 题 · 答对 ' + r.right + '</span></div>' +
      '<div class="game-progress"><i style="width:' + Math.round(r.idx / r.queue.length * 100) + '%"></i></div>' +
      '<p class="q-title">「<span class="kai" style="font-size:1.3em">' + esc(it.word) + '</span>」的音节，声调帽子戴在哪里？</p>' +
      '<p class="q-sub">选出标调完全正确的那一个。口诀：有 a 找 a，没 a 找 o e，i u 并列标在后。</p>' +
      '<div class="listen-box"><button class="btn ghost speak-big" id="toneSpeak" type="button">🔊 听一听这个词语</button></div>' +
      '<div class="opts" id="toneOpts">' + optsHtml + '</div>' +
      fb +
      (r.answered ? '<div class="next-row"><button class="btn primary" id="toneNext" type="button">' + (r.idx + 1 >= r.queue.length ? '看本轮成绩 →' : '下一题 →') + '</button></div>' : '') +
    '</div>';
  $('toneSpeak').addEventListener('click', function () { speak(it.word); });
  if (!r.answered) {
    $$('#toneOpts .opt', box).forEach(function (b) {
      b.addEventListener('click', function () { answerPyTone(b.dataset.v); });
    });
  } else {
    $('toneNext').addEventListener('click', function () { r.idx++; prepToneQuestion(); renderPyTone(); });
  }
}
function answerPyTone(val) {
  const r = pyToneRound; if (!r || r.answered) return;
  const it = r.queue[r.idx];
  r.answered = true; r.chosen = val;
  if (val === it.a) { r.right++; addStars(1); sfx(true); speak(it.word); }
  else {
    sfx(false);
    addQuizReview({ title: '拼音·标调小屋', q: '「' + it.word + '」正确的音节是？', opts: r.opts.slice(), a: it.a, tip: it.tip, speak: it.word });
  }
  renderPyTone();
}
