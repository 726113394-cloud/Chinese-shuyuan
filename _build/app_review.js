/* ============================================================
   小书童复习本：错题重做 + 要再练的字
   答对一次 → 排到 1 天后复习；再答对一次 → 从小本本里毕业
   ============================================================ */
let rvSession = null;
let rvClearArm = 0;

function truncateText(s, n) {
  s = String(s || '').replace(/\s+/g, ' ');
  return s.length > n ? s.slice(0, n) + '…' : s;
}
function reviewLaterLabel(r) {
  if (!r.due) return '待复习';
  const d = new Date(r.due);
  return '排期 ' + (d.getMonth() + 1) + '/' + d.getDate() + ' 再复习';
}
function renderReview() {
  const box = $('rvBody');
  if (rvSession) { renderReviewSession(); return; }
  const quizAll = state.review.filter(function (r) { return r.kind === 'quiz'; });
  const quiz = quizAll.filter(reviewDue);
  const later = quizAll.filter(function (r) { return !reviewDue(r); });
  const writes = state.review.filter(function (r) { return r.kind === 'write'; });
  const dueTotal = quiz.length + writes.length;
  let html =
    '<div class="rv-summary">' +
      '<div class="rv-stat"><b>' + quiz.length + '</b><span>道题要复习</span></div>' +
      '<div class="rv-stat"><b>' + writes.length + '</b><span>个字要再练</span></div>' +
    '</div>';
  if (!state.review.length) {
    html += '<div class="rv-empty"><div class="re-ico">📒</div><h3>复习本还是空的</h3>' +
      '<p>去拼音馆、写字台、诗词小馆练一练。</p>' +
      '<p>答错的题目和写错的字会自动收进来，过几天再来复习。</p>' +
      '<button class="btn primary" style="margin-top:14px" data-go="home" type="button">回书院看看</button></div>';
    box.innerHTML = html;
    return;
  }
  if (!dueTotal) {
    html += '<div class="rv-empty"><div class="re-ico">🎉</div><h3>今天的复习都完成啦</h3>' +
      '<p>' + (later.length ? '还有 ' + later.length + ' 道题已经排到明天再复习，明天再来看看。' : '去三座小馆学点新的吧。') + '</p>' +
      '<button class="btn primary" style="margin-top:14px" data-go="home" type="button">回书院看看</button></div>';
  } else {
    if (quiz.length) {
      html += '<div class="rv-block"><h3>📝 要复习的题目</h3>' +
        '<p class="rv-desc">答对一次隔 1 天再复习，再答对一次就毕业；答错会重新排进来。</p>' +
        '<div class="rv-list">' + quiz.map(function (r) {
          return '<div class="rv-item"><span class="ri-kind">' + esc(truncateText(r.title, 10)) + '</span><span class="ri-q">' + esc(truncateText(r.q, 46)) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="rv-actions"><button class="btn purple" id="rvStart" type="button">▶️ 开始复习（' + quiz.length + ' 题）</button></div></div>';
    }
    if (writes.length) {
      html += '<div class="rv-block"><h3>🖌️ 要再练的字</h3>' +
        '<p class="rv-desc">这些字在写字台里跳过笔画或提示用得多，点一下去描一遍；一次写对就自动去掉。</p>' +
        '<div class="rv-write-grid">' + writes.map(function (r) {
          return '<button class="rv-wchar" data-char="' + r.char + '" type="button"><span class="rw-ch">' + r.char + '</span><small>' + esc(r.pinyin || '') + ' · 去描一遍</small></button>';
        }).join('') + '</div></div>';
    }
  }
  if (later.length) {
    html += '<div class="rv-block"><h3>⏰ 已排期</h3>' +
      '<p class="rv-desc">这些题答对过一次，已经排好下次复习的时间；到日子会自动回到上面的复习清单。</p>' +
      '<div class="rv-list">' + later.map(function (r) {
        return '<div class="rv-item"><span class="ri-kind">' + esc(truncateText(r.title, 10)) + '</span><span class="ri-q">' + esc(truncateText(r.q, 38)) + '<br><small style="color:#a08a6a">' + reviewLaterLabel(r) + '</small></span></div>';
      }).join('') + '</div></div>';
  }
  html += '<div class="rv-danger"><button class="link-danger" id="rvClear" type="button">清空复习本</button></div>';
  box.innerHTML = html;

  const startBtn = $('rvStart');
  if (startBtn) startBtn.addEventListener('click', startReviewSession);
  $$('.rv-wchar', box).forEach(function (b) {
    b.addEventListener('click', function () {
      const c = b.dataset.char;
      rvSession = null; rvClearArm = 0;
      openTrace(c); showView('write');
    });
  });
  $('rvClear').addEventListener('click', function () {
    const btn = this, now = Date.now();
    if (now - rvClearArm > 4000) {
      rvClearArm = now; btn.textContent = '⚠️ 再点一次确认清空';
      setTimeout(function () { if (rvClearArm && Date.now() - rvClearArm >= 3900) { rvClearArm = 0; btn.textContent = '清空复习本'; } }, 4100);
      return;
    }
    rvClearArm = 0; state.review = []; saveState(); refreshBadges(); renderReview(); toast('复习本已清空');
  });
}

function startReviewSession() {
  const quiz = state.review.filter(function (r) { return r.kind === 'quiz' && reviewDue(r); });
  if (!quiz.length) { toast('今天的复习题都完成啦'); renderReview(); return; }
  rvSession = {
    queue: shuffle(quiz).map(function (r) {
      return { id: r.id, title: r.title, q: r.q, opts: shuffle(r.opts.slice()), a: r.a, tip: r.tip || '', speak: r.speak || '' };
    }),
    idx: 0, right: 0, answered: false, chosen: ''
  };
  renderReviewSession();
}
function renderReviewSession() {
  const box = $('rvBody'), s = rvSession;
  if (s.idx >= s.queue.length) {
    box.innerHTML = '<div class="game-card round-summary"><div class="rs-emoji">📒</div><h3>复习完成！</h3>' +
      '<p>这轮答对 <b>' + s.right + '</b> / ' + s.queue.length + ' 题</p>' +
      '<p>答对的题已经排到明天再复习，明天再答对一次就毕业；答错的已经重新排回今天的清单。</p>' +
      '<button class="btn purple" id="rvDone" type="button">完成，返回复习本</button></div>';
    $('rvDone').addEventListener('click', function () { rvSession = null; renderReview(); });
    return;
  }
  const q = s.queue[s.idx], ok = s.answered && s.chosen === q.a;
  const optsHtml = q.opts.map(function (v) {
    let cls = 'opt list';
    if (s.answered) {
      if (v === q.a) cls += ' correct';
      else if (v === s.chosen) cls += ' wrong';
      else cls += ' muted';
    }
    return '<button class="' + cls + '" data-v="' + esc(v) + '" type="button"' + (s.answered ? ' disabled' : '') + '>' + esc(v) + '</button>';
  }).join('');
  let fb = '';
  if (s.answered) {
    fb = ok
      ? '<div class="feedback ok show">✅ <b>答对啦！</b>' + esc(q.tip || '') + '</div>'
      : '<div class="feedback no show">❌ 正确答案已用绿框标出。' + esc(q.tip || '') + '</div>';
  }
  box.innerHTML =
    '<div class="game-card">' +
      '<div class="game-head"><span>📒 复习 · ' + esc(q.title) + '</span><span>第 ' + (s.idx + 1) + ' / ' + s.queue.length + ' 题 · 答对 ' + s.right + '</span></div>' +
      '<div class="game-progress"><i style="width:' + Math.round(s.idx / s.queue.length * 100) + '%"></i></div>' +
      '<p class="q-title">' + esc(q.q) + '</p>' +
      (q.speak ? '<div class="listen-box"><button class="btn ghost speak-big" id="rvSpeak" type="button">🔊 再听一遍</button></div>' : '') +
      '<div class="opts list" id="rvOpts">' + optsHtml + '</div>' +
      fb +
      (s.answered ? '<div class="next-row"><button class="btn purple" id="rvNext" type="button">' + (s.idx + 1 >= s.queue.length ? '看本轮成绩 →' : '下一题 →') + '</button></div>' : '') +
    '</div>';
  if (q.speak) $('rvSpeak').addEventListener('click', function () { speak(q.speak); });
  if (!s.answered) {
    $$('#rvOpts .opt', box).forEach(function (b) {
      b.addEventListener('click', function () { answerReviewQuestion(b.dataset.v); });
    });
  } else {
    $('rvNext').addEventListener('click', function () {
      s.idx++; s.answered = false; s.chosen = '';
      renderReviewSession();
    });
  }
}
function answerReviewQuestion(val) {
  const s = rvSession; if (!s || s.answered) return;
  const q = s.queue[s.idx];
  s.answered = true; s.chosen = val;
  const ok = val === q.a;
  if (ok) { s.right++; addStars(1); sfx(true); answerReviewItem(q.id, true); }
  else { sfx(false); answerReviewItem(q.id, false); }
  renderReviewSession();
}
