/* ============================================================
   核心：状态、星星、复习本、音效、朗读、录音、导航、设置
   ============================================================ */
'use strict';
const $ = function (id) { return document.getElementById(id); };
const $$ = function (sel, root) { return Array.from((root || document).querySelectorAll(sel)); };
function esc(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function uniq(arr) { const out = []; arr.forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); return out; }
function todayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

const STORE_KEY = 'ywState.v1';
const DEFAULT_STATE = { stars: 0, review: [], pyRead: {}, writeDone: {}, poemProg: {}, sound: true, motion: 2, render: 0 };
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return JSON.parse(JSON.stringify(DEFAULT_STATE));
    const obj = JSON.parse(raw);
    return Object.assign(JSON.parse(JSON.stringify(DEFAULT_STATE)), obj || {});
  } catch (e) { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
}
let state = loadState();
function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }

/* ---------- 星星 / 徽标 ---------- */
function addStars(n) {
  state.stars = Math.max(0, (state.stars || 0) + (n || 1));
  saveState(); refreshBadges();
}
function reviewDue(r) { return r.kind === 'write' || !r.due || r.due <= Date.now(); }
function reviewDueCount() { return state.review.filter(reviewDue).length; }
function refreshBadges() {
  const py = $('pyBadge'), pm = $('pmBadge'), rv = $('rvBadge');
  if (py) py.textContent = '⭐ ' + state.stars;
  if (pm) pm.textContent = '⭐ ' + state.stars;
  const dueCount = reviewDueCount();
  if (rv) rv.textContent = dueCount + ' 项待复习';
  const hs = $('homeStats');
  if (hs) {
    const writeCount = Object.keys(state.writeDone || {}).length;
    const poemLearned = POEMS.filter(function (p) { return poemStars(p.id) >= 2; }).length;
    hs.innerHTML =
      '<span class="stat-chip">⭐ ' + state.stars + ' 颗星</span>' +
      '<span class="stat-chip">📒 ' + dueCount + ' 项待复习</span>' +
      '<span class="stat-chip">🖌️ 描过 ' + writeCount + ' 个字</span>' +
      '<span class="stat-chip">📜 背会 ' + poemLearned + ' 首诗</span>';
  }
  const hrt = $('homeReviewText');
  if (hrt) {
    if (!state.review.length) hrt.textContent = '还没有要复习的内容';
    else if (!dueCount) hrt.textContent = '今天的复习都完成啦，已排好下次复习';
    else {
      const q = state.review.filter(function (r) { return r.kind === 'quiz' && reviewDue(r); }).length;
      const w = state.review.filter(function (r) { return r.kind === 'write'; }).length;
      const parts = [];
      if (q) parts.push(q + ' 道题');
      if (w) parts.push(w + ' 个字');
      hrt.textContent = parts.join(' · ') + '等你复习';
    }
  }
}

/* ---------- 复习本数据 ---------- */
function addQuizReview(item) {
  const id = item.id || ('q:' + (item.title || '') + '|' + item.q + '|' + item.a);
  const ex = state.review.find(function (r) { return r.id === id; });
  if (ex) {
    ex.stage = 0; ex.due = Date.now(); ex.count = (ex.count || 1) + 1;
    ex.opts = item.opts; ex.a = item.a; ex.tip = item.tip || ex.tip || ''; ex.speak = item.speak || ex.speak || '';
  } else {
    state.review.push({
      kind: 'quiz', id: id, title: item.title || '复习题', q: item.q, opts: item.opts.slice(),
      a: item.a, tip: item.tip || '', speak: item.speak || '', stage: 0, due: Date.now(), count: 1
    });
  }
  saveState(); refreshBadges();
}
function addWriteReview(char) {
  const id = 'w:' + char;
  if (state.review.find(function (r) { return r.id === id; })) return;
  const meta = (typeof WRITE_META !== 'undefined') ? WRITE_META.find(function (m) { return m.c === char; }) : null;
  state.review.push({ kind: 'write', id: id, char: char, pinyin: meta ? meta.p : '', word: meta ? meta.w : '' });
  saveState(); refreshBadges();
}
function clearWriteReview(char) {
  const before = state.review.length;
  state.review = state.review.filter(function (r) { return r.id !== 'w:' + char; });
  if (state.review.length !== before) { saveState(); refreshBadges(); }
}
function removeReviewItem(id) {
  state.review = state.review.filter(function (r) { return r.id !== id; });
  saveState(); refreshBadges();
}
function answerReviewItem(id, ok) {
  const r = state.review.find(function (x) { return x.id === id; });
  if (!r) return;
  if (ok) {
    r.stage = (r.stage || 0) + 1;
    if (r.stage >= 2) state.review = state.review.filter(function (x) { return x.id !== id; });
    else r.due = Date.now() + 86400000;
  } else {
    r.stage = 0; r.due = Date.now(); r.count = (r.count || 1) + 1;
  }
  saveState(); refreshBadges();
}

/* ---------- 音效（WebAudio 合成，不占文件） ---------- */
let audioCtx = null;
function sfx(ok) {
  if (!state.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine';
    if (ok) { o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(880, t + 0.09); }
    else { o.frequency.setValueAtTime(240, t); o.frequency.setValueAtTime(180, t + 0.1); }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + 0.28);
  } catch (e) {}
}

/* ---------- 朗读（只播放内置普通话示范音 mp3，不调用浏览器自带语音） ---------- */
let speechAlias = null;
function normalizeSpeechText(text) {
  return String(text == null ? '' : text)
    .replace(/[\s\u3000]/g, '')
    .replace(/[，。！？；：、“”‘’（）()《》〈〉—…·,.!?;:'"\-_＿]/g, '');
}
function getSpeechAlias() {
  if (speechAlias) return speechAlias;
  speechAlias = {};
  if (typeof TTS_BANK === 'undefined') return speechAlias;
  const seen = {};
  Object.keys(TTS_BANK).forEach(function (key) {
    const norm = normalizeSpeechText(key);
    if (!norm) return;
    if (seen[norm] === undefined) seen[norm] = key;
    else seen[norm] = null; // 归一化后有歧义的不做别名映射
  });
  Object.keys(seen).forEach(function (norm) { if (seen[norm]) speechAlias[norm] = seen[norm]; });
  return speechAlias;
}
function speechBankKey(text) {
  if (typeof TTS_BANK === 'undefined') return null;
  const raw = String(text == null ? '' : text);
  if (Object.prototype.hasOwnProperty.call(TTS_BANK, raw) && TTS_BANK[raw]) return raw;
  const norm = normalizeSpeechText(raw);
  if (!norm) return null;
  const alias = getSpeechAlias();
  return (alias && alias[norm]) || null;
}
function stopSpeak() {
  const au = $('ttsAudio');
  if (au) { try { au.pause(); } catch (e) {} }
}
function speakWithBank(text) {
  const key = speechBankKey(text);
  if (!key) return false;
  const au = $('ttsAudio');
  if (!au) return false;
  try {
    au.pause();
    au.src = 'data:audio/mpeg;base64,' + TTS_BANK[key];
    try { au.currentTime = 0; } catch (e) {}
    const p = au.play();
    if (p && p.catch) p.catch(function (err) { if (!err || err.name !== 'AbortError') toast('再点一下就能听到朗读'); });
    return true;
  } catch (e) { return false; }
}
function speak(text) {
  if (!text) return;
  stopSpeak();
  const key = speechBankKey(text);
  if (!key) {
    try { (window.__ttsMissing = window.__ttsMissing || []).push(String(text)); } catch (e) {}
    toast('这段内容暂无内置示范音，可以请老师带读', 2600);
    return;
  }
  if (speakWithBank(key)) return;
  toast('内置示范音播放失败，请再点一次', 2400);
}

/* ---------- 录音跟读 / 背诵录音（MediaRecorder） ---------- */
const recState = { mr: null, stream: null, chunks: [], timer: null, btn: null };
let recUrl = null;
function stopRecUI() {
  if (recState.btn) {
    recState.btn.textContent = recState.btn.dataset.label || '🎤 录音跟读';
    recState.btn.classList.remove('recording');
  }
  if (recState.timer) { clearTimeout(recState.timer); recState.timer = null; }
  recState.btn = null;
}
function cancelRecording() {
  if (recState.mr) {
    try { recState.mr.onstop = null; if (recState.mr.state === 'recording') recState.mr.stop(); } catch (e) {}
  }
  if (recState.stream) { try { recState.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
  recState.mr = null; recState.stream = null; recState.chunks = [];
  stopRecUI();
}
function toggleRecord(btn, onDone) {
  if (recState.mr && recState.mr.state === 'recording') {
    try { recState.mr.stop(); } catch (e) {}
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    toast('这台设备不支持录音，可以先听范读跟读'); return;
  }
  const label = btn.dataset.label || btn.textContent;
  btn.dataset.label = label;
  navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
    recState.stream = stream; recState.chunks = []; recState.btn = btn;
    let mr;
    try { mr = new MediaRecorder(stream); }
    catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); toast('这台设备不支持录音'); return; }
    recState.mr = mr;
    btn.textContent = '⏹ 点击停止';
    mr.ondataavailable = function (e) { if (e.data && e.data.size) recState.chunks.push(e.data); };
    mr.onstop = function () {
      if (recState.stream) { try { recState.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
      recState.mr = null; recState.stream = null;
      stopRecUI();
      if (!recState.chunks.length) { toast('没有录到声音，再试一次'); return; }
      const blob = new Blob(recState.chunks, { type: recState.chunks[0].type || 'audio/webm' });
      recState.chunks = [];
      if (recUrl) { try { URL.revokeObjectURL(recUrl); } catch (e) {} }
      recUrl = URL.createObjectURL(blob);
      if (onDone) onDone(recUrl);
      else if (btn.__onDone) btn.__onDone(recUrl);
    };
    btn.__onDone = onDone || null;
    mr.start();
    recState.timer = setTimeout(function () { if (recState.mr && recState.mr.state === 'recording') try { recState.mr.stop(); } catch (e) {} }, 8000);
  }).catch(function () {
    toast('没有拿到麦克风权限，可以点范读跟着读');
    stopRecUI();
  });
}
function playRecorded(url, fallbackMsg) {
  const au = $('recAudio');
  if (!au) return;
  au.src = url;
  const p = au.play();
  if (p && p.catch) p.catch(function () { toast(fallbackMsg || '点一下播放键听听自己的录音'); });
}

/* ---------- toast ---------- */
let toastTimer = null;
function toast(msg, ms) {
  const t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2200);
}

/* ---------- 侧边栏 ---------- */
function openSidebar() {
  document.body.classList.add('side-open');
  const d = $('sideDrawer'), f = $('homeFab');
  if (d) d.setAttribute('aria-hidden', 'false');
  if (f) f.setAttribute('aria-expanded', 'true');
}
function closeSidebar() {
  if (!document.body.classList.contains('side-open')) return;
  document.body.classList.remove('side-open');
  const d = $('sideDrawer'), f = $('homeFab');
  if (d) d.setAttribute('aria-hidden', 'true');
  if (f) f.setAttribute('aria-expanded', 'false');
}

/* ---------- 导航 ---------- */
let currentView = 'home';
function showView(name) {
  closeSidebar();
  stopSpeak();
  if (currentView === 'pinyin' || currentView === 'write' || currentView === 'poem') {
    if (recState.mr && recState.mr.state === 'recording') { try { recState.mr.stop(); } catch (e) {} }
  }
  currentView = name;
  $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + name); });
  try { window.scrollTo(0, 0); } catch (e) {}
  if (name === 'home') { refreshBadges(); }
  if (name === 'pinyin' && typeof enterPinyin === 'function') enterPinyin();
  if (name === 'write' && typeof enterWrite === 'function') enterWrite();
  if (name === 'poem' && typeof enterPoem === 'function') enterPoem();
  if (name === 'review' && typeof renderReview === 'function') renderReview();
}

/* ---------- 设置 ---------- */
let resetArm = 0;
function paintSoundSeg() {
  $$('#setSound button').forEach(function (b) { b.classList.toggle('on', (b.dataset.v === 'on') === !!state.sound); });
}
function openSettings() { $('setMask').hidden = false; paintSoundSeg(); if (window.ywFx && window.ywFx.paintSettings) window.ywFx.paintSettings(); }
function resetAllModules() {
  if (typeof pyReset === 'function') pyReset();
  if (typeof wrReset === 'function') wrReset();
  if (typeof pmReset === 'function') pmReset();
}
function initCore() {
  document.addEventListener('click', function (e) {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); showView(g.dataset.go); }
  });
  $('homeFab').addEventListener('click', openSidebar);
  $('sideClose').addEventListener('click', closeSidebar);
  $('sideMask').addEventListener('click', closeSidebar);
  $('sideHome').addEventListener('click', function () { closeSidebar(); showView('home'); });
  $('sideSettings').addEventListener('click', function () { closeSidebar(); openSettings(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSidebar(); });
  $('setClose').addEventListener('click', function () { $('setMask').hidden = true; });
  $('setMask').addEventListener('click', function (e) { if (e.target === $('setMask')) $('setMask').hidden = true; });
  $('setSound').addEventListener('click', function (e) {
    const b = e.target.closest('button'); if (!b) return;
    const was = !!state.sound;
    state.sound = b.dataset.v === 'on'; saveState(); paintSoundSeg();
    /* 切换时给一声明确反馈：打开是上行轻音，关闭是下行轻音（之后按键静音） */
    if (was !== state.sound && window.ywUiSfx) {
      try { window.ywUiSfx.play(state.sound ? 'soundOn' : 'soundOff', { force: true, via: 'toggle', key: 'sound' }); } catch (err) {}
    }
  });
  $('setReset').addEventListener('click', function () {
    const b = $('setReset'); const now = Date.now();
    if (now - resetArm > 4000) {
      resetArm = now; b.textContent = '⚠️ 再点一次清空';
      setTimeout(function () { if (resetArm && Date.now() - resetArm >= 3900) { b.textContent = '重置全部记录'; resetArm = 0; } }, 4100);
      return;
    }
    resetArm = 0; b.textContent = '重置全部记录';
    state = JSON.parse(JSON.stringify(DEFAULT_STATE)); saveState();
    resetAllModules(); refreshBadges(); if (window.ywFx && window.ywFx.apply) window.ywFx.apply(); $('setMask').hidden = true;
    showView('home'); toast('已重置全部记录');
  });
}

/* ---------- 启动 ---------- */
document.addEventListener('DOMContentLoaded', function () {
  initCore();
  if (typeof initPinyin === 'function') initPinyin();
  if (typeof initWrite === 'function') initWrite();
  if (typeof initPoem === 'function') initPoem();
  refreshBadges();
});
