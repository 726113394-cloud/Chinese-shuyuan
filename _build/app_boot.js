/* 首次进入加载动画：小猪撞头表情包 + 进度条，加载完淡出进入首页；看过一次后不再出现 */
'use strict';
(function () {
  if (typeof document === 'undefined') return;
  var KEY = 'ywBootSeen.v1';
  var el = document.getElementById('bootScreen');
  if (!el) return;

  var seen = false;
  try { seen = localStorage.getItem(KEY) === '1'; } catch (e) {}
  if (seen) {
    if (el.parentNode) el.parentNode.removeChild(el);
    document.documentElement.classList.remove('boot-skip');
    return;
  }

  var fill = document.getElementById('bootFill');
  var pct = document.getElementById('bootPct');
  var sub = document.getElementById('bootSub');
  var bar = document.getElementById('bootBar');
  var TIPS = [
    [0, '小猪正在撞开书院大门…'],
    [20, '正在收拾拼音卡片…'],
    [42, '正在给毛笔蘸墨…'],
    [62, '正在把古诗摆上书架…'],
    [82, '正在叫醒小书童…'],
    [99, '马上就好啦…']
  ];
  var DUR = 1900;        // 最短展示时长
  var MAX_WAIT = 5000;   // 等 window.load 的上限，超时也照常放行
  var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
  var loaded = document.readyState === 'complete';
  var finished = false;
  var lastP = -1, lastTip = -1;

  document.body.classList.add('boot-lock');
  if (!loaded) window.addEventListener('load', function () { loaded = true; });

  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  function paint(p) {
    if (p !== lastP) {
      lastP = p;
      fill.style.width = p + '%';
      pct.textContent = p + '%';
      bar.setAttribute('aria-valuenow', String(p));
    }
    var tip = 0;
    for (var i = 0; i < TIPS.length; i++) if (p >= TIPS[i][0]) tip = i;
    if (tip !== lastTip) { lastTip = tip; sub.textContent = TIPS[tip][1]; }
  }

  function finish() {
    if (finished) return;
    finished = true;
    paint(100);
    sub.textContent = '出发！';
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    el.classList.add('boot-out');
    document.body.classList.remove('boot-lock');
    var removed = false;
    function remove() {
      if (removed) return;
      removed = true;
      if (el.parentNode) el.parentNode.removeChild(el);
    }
    function onEnd(ev) {
      if (ev.target !== el || ev.propertyName !== 'opacity') return;
      el.removeEventListener('transitionend', onEnd);
      remove();
    }
    el.addEventListener('transitionend', onEnd);
    setTimeout(remove, 700);
  }

  function tick() {
    if (finished) return;
    var t = now() - t0;
    var raw = Math.min(1, t / DUR);
    // 先快后慢地涨到 99%，等页面真正 load 且满最短时长后再到 100%
    var p = Math.round(99 * (1 - Math.pow(1 - raw, 2.4)));
    if (raw >= 1 && (loaded || t >= MAX_WAIT)) { finish(); return; }
    paint(p);
    requestAnimationFrame(tick);
  }

  el.addEventListener('click', finish);
  paint(0);
  requestAnimationFrame(tick);
})();
