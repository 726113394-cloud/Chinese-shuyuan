/* ============================================================
   💧 液态选片动效（仿照「网页液态玻璃」工程的 Dock / 分段胶囊）
   - 静止时：选中的标签是实心墨色胶囊（原有样式，零额外开销）
   - 切换时：实心胶囊化作一片浅色液态玻璃镜片（高光 + 暖/冷色散边），
     带初速度的阻尼弹簧滑向新标签，滑行中随速度横向拉伸、纵向压扁，
     越过后轻微回弹吸附；到位后镜片淡出、新标签变回实心胶囊。
   - 动效 2「标准」：轻量弹簧（小幅拉伸）；动效 3「丰富」：完整液态拉伸与柔光。
     动效 0/1 或系统「减少动态效果」：不启用，保留原样静态切换。
   - 只在切换的那 ~0.7 秒里跑 rAF，停稳即结束；不做任何常驻逐帧循环。
   覆盖范围：各模块标签栏 .tabs（拼音/写字/诗词/教材同步）与设置面板 .seg。
   ============================================================ */
'use strict';
(function () {
  if (typeof document === 'undefined') return;

  var PILL = { raf: 0, last: 0, active: 0, runs: 0, els: {}, seq: 0 };
  var syncing = false, resizeT = 0;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function fxState() {
    try { if (window.ywFx && window.ywFx.getState) return window.ywFx.getState(); } catch (e) {}
    return null;
  }
  function isTabs(el) { return el.classList.contains('tabs'); }
  function keyOf(el) {
    if (el.id) return el.id;
    if (!el.dataset.gmKey) el.dataset.gmKey = 'gm' + (++PILL.seq);
    return el.dataset.gmKey;
  }
  function activeBtn(el) {
    var tabs = isTabs(el), i, c;
    for (i = 0; i < el.children.length; i++) {
      c = el.children[i];
      if (tabs) { if (c.classList.contains('tab') && c.classList.contains('active')) return c; }
      else if (c.tagName === 'BUTTON' && c.classList.contains('on')) return c;
    }
    return null;
  }
  function activeKey(el, btn) {
    /* 只数真正的按钮（.tab / <button>），忽略镜片节点，保证容器重建前后键稳定 */
    var tabs = isTabs(el), idx = 0, i, c;
    for (i = 0; i < el.children.length; i++) {
      c = el.children[i];
      if (tabs ? c.classList.contains('tab') : c.tagName === 'BUTTON') {
        if (c === btn) break;
        idx++;
      }
    }
    var tag = (btn.dataset && (btn.dataset.tab || btn.dataset.v || btn.dataset.tbtab)) || '';
    return idx + ':' + tag;
  }
  function geomOf(el, btn) {
    var c = el.getBoundingClientRect(), b = btn.getBoundingClientRect(), cs = getComputedStyle(el);
    var bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    var x = b.left - c.left - bl, y = b.top - c.top - bt, w = b.width, h = b.height;
    return { cx: x + w / 2, cy: y + h / 2, w: w, h: h };
  }
  function ensureLens(s) {
    var el = s.el, lens = null;
    for (var i = 0; i < el.children.length; i++) { if (el.children[i].classList && el.children[i].classList.contains('lg-pill-lens')) { lens = el.children[i]; break; } }
    if (!lens) {
      lens = document.createElement('span');
      lens.className = 'lg-pill-lens';
      lens.setAttribute('aria-hidden', 'true');
      el.insertBefore(lens, el.firstChild);
    }
    s.lens = lens;
    var r;
    if (isTabs(el)) r = Math.max(6, s.h / 2);
    else {
      var br = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12;
      r = Math.max(2, Math.min(br - 2.5, Math.min(s.w, s.h) / 2));
    }
    s.radius = r;
    lens.style.borderRadius = r.toFixed(2) + 'px';
    return lens;
  }
  function paint(s) {
    var lens = s.lens; if (!lens || !lens.isConnected) lens = ensureLens(s);
    var moving = !!s.anim;
    var speed = moving ? Math.abs(s.vx) : 0;
    var maxSt = s.eff >= 3 ? 24 : 8;
    var st = Math.min(maxSt, speed * (s.eff >= 3 ? 0.032 : 0.014));
    var dw = s.w + st;
    var dh = Math.max(16, s.h - Math.min(s.eff >= 3 ? 5 : 2.5, st * 0.18));
    var biasLim = s.eff >= 3 ? 6 : 3;
    var bias = clamp(s.vx * (s.eff >= 3 ? 0.012 : 0.006), -biasLim, biasLim);
    if (!moving) { dw = s.w; dh = s.h; bias = 0; }
    var left = s.cx - dw / 2 + bias;
    var top = s.cy - dh / 2;
    lens.style.width = dw.toFixed(2) + 'px';
    lens.style.height = dh.toFixed(2) + 'px';
    lens.style.transform = 'translate3d(' + left.toFixed(2) + 'px,' + top.toFixed(2) + 'px,0)';
  }
  function restLens(s) {
    s.vx = s.vy = s.vw = s.vh = 0;
    paint(s);
    /* 只在类真的存在时才动 classList：对不存在的类调用 remove 在 Chromium 里也会记一次 class 属性变更，
       会被我们自己的 MutationObserver 再收回，形成无限同步风暴 */
    if (s.lens && s.lens.classList.contains('show')) s.lens.classList.remove('show');
    if (s.el && s.el.classList.contains('lg-pill-moving')) s.el.classList.remove('lg-pill-moving');
  }
  function copyTarget(s, t) { s.tx = t.cx; s.ty = t.cy; s.tw = t.w; s.th = t.h; }
  function snapTo(s, t) { s.cx = s.tx = t.cx; s.cy = s.ty = t.cy; s.w = s.tw = t.w; s.h = s.th = t.h; }
  function startAnim(s, t, eff, ak) {
    var was = s.anim;
    s.activeKey = ak; s.eff = eff;
    copyTarget(s, t);
    /* 丰富档：仿照液态玻璃网页的「黏滞慢速」弹簧（k 小、阻尼 0.8、约 0.9 秒滑行带轻微回弹）；
       标准档：更轻快克制的弹簧 */
    s.k = eff >= 3 ? 74 : 150;
    s.zeta = eff >= 3 ? 0.80 : 0.90;
    ensureLens(s);
    if (!was) {
      var boost = eff >= 3 ? 3.4 : 2.0;
      s.vx = clamp((s.tx - s.cx) * boost, -900, 900);
      s.vy = clamp((s.ty - s.cy) * 3.0, -600, 600);
      s.vw = clamp((s.tw - s.w) * 1.8, -280, 280);
      s.vh = clamp((s.th - s.h) * 1.8, -280, 280);
      s.anim = true;
      PILL.active++; PILL.runs++;
    }
    if (!s.el.classList.contains('lg-pill-moving')) s.el.classList.add('lg-pill-moving');
    if (s.lens && !s.lens.classList.contains('show')) s.lens.classList.add('show');
    paint(s);
    if (!PILL.raf) { PILL.last = 0; PILL.raf = requestAnimationFrame(pillTick); }
  }
  function finishPill(s) {
    if (!s.anim) return;
    s.anim = false;
    s.cx = s.tx; s.cy = s.ty; s.w = s.tw; s.h = s.th;
    s.vx = s.vy = s.vw = s.vh = 0;
    if (s.lens) { paint(s); if (s.lens.classList.contains('show')) s.lens.classList.remove('show'); }
    if (s.el && s.el.classList.contains('lg-pill-moving')) s.el.classList.remove('lg-pill-moving');
    if (PILL.active > 0) PILL.active--;
  }
  function stepSpring(pos, vel, target, k, c, h) {
    vel += (-k * (pos - target) - c * vel) * h;
    pos += vel * h;
    return [pos, vel];
  }
  function pillTick(ts) {
    PILL.raf = 0;
    var dt = PILL.last ? Math.min(0.033, Math.max(0.001, (ts - PILL.last) / 1000)) : 0.016;
    PILL.last = ts;
    var any = false, k;
    for (k in PILL.els) {
      var s = PILL.els[k];
      if (!s || !s.anim) continue;
      if (!s.el || !s.el.isConnected || !s.el.getClientRects().length) { finishPill(s); continue; }
      var c = 2 * Math.sqrt(s.k) * s.zeta, steps = 3, h = dt / steps, r, i;
      for (i = 0; i < steps; i++) {
        r = stepSpring(s.cx, s.vx, s.tx, s.k, c, h); s.cx = r[0]; s.vx = r[1];
        r = stepSpring(s.cy, s.vy, s.ty, s.k, c, h); s.cy = r[0]; s.vy = r[1];
        r = stepSpring(s.w, s.vw, s.tw, s.k * 1.12, c, h); s.w = r[0]; s.vw = r[1];
        r = stepSpring(s.h, s.vh, s.th, s.k * 1.12, c, h); s.h = r[0]; s.vh = r[1];
      }
      var settled = Math.abs(s.cx - s.tx) < 0.35 && Math.abs(s.cy - s.ty) < 0.35
        && Math.abs(s.w - s.tw) < 0.35 && Math.abs(s.h - s.th) < 0.35
        && Math.abs(s.vx) < 12 && Math.abs(s.vy) < 12 && Math.abs(s.vw) < 20 && Math.abs(s.vh) < 20;
      if (settled) finishPill(s);
      else { paint(s); any = true; }
    }
    if (any) PILL.raf = requestAnimationFrame(pillTick);
    else { PILL.last = 0; PILL.active = 0; }
  }

  /* 扫描当前页面上的标签栏 / 分段控件，处理静止定位、切换动画、布局变化 */
  function sync() {
    if (syncing) return;
    syncing = true;
    try {
      var fx = fxState();
      var eff = fx ? fx.effectiveMotion : 0;
      var els = document.querySelectorAll('.tabs,.seg');
      for (var i = 0; i < els.length; i++) {
        var el = els[i], key = keyOf(el), btn = activeBtn(el), s = PILL.els[key];
        var visible = !!(btn && el.getClientRects().length && btn.getClientRects().length);
        if (!visible) {
          if (s) {
            if (s.anim) finishPill(s);
            s.wasVisible = false;
          }
          continue;
        }
        var target = geomOf(el, btn), ak = activeKey(el, btn);
        if (!s) {
          s = { el: el, lens: null, activeKey: ak, anim: false, cx: target.cx, cy: target.cy, w: target.w, h: target.h, tx: target.cx, ty: target.cy, tw: target.w, th: target.h, vx: 0, vy: 0, vw: 0, vh: 0, k: 188, zeta: 0.9, eff: eff, radius: 12, wasVisible: true };
          PILL.els[key] = s;
          ensureLens(s); restLens(s);
          continue;
        }
        var wasVisible = s.wasVisible !== false;
        if (s.el !== el) {
          /* 容器被整块重建（如教材同步切标签后重新渲染）：沿用旧位置作为起点 */
          if (s.anim) finishPill(s);
          var old = { cx: s.cx, cy: s.cy, w: s.w, h: s.h };
          s.el = el; s.lens = null;
          s.h = target.h; ensureLens(s);
          var moved = Math.abs(old.cx - target.cx) > 0.5 || Math.abs(old.cy - target.cy) > 0.5 || Math.abs(old.w - target.w) > 0.5 || Math.abs(old.h - target.h) > 0.5;
          if (eff >= 2 && wasVisible && moved && s.activeKey !== ak) {
            s.cx = old.cx; s.cy = old.cy; s.w = old.w; s.h = old.h;
            startAnim(s, target, eff, ak);
          } else {
            s.activeKey = ak; snapTo(s, target); ensureLens(s); restLens(s);
          }
          s.wasVisible = true;
          continue;
        }
        s.wasVisible = true;
        if (s.activeKey !== ak) {
          if (eff >= 2 && wasVisible) {
            startAnim(s, target, eff, ak);
          } else {
            if (s.anim) finishPill(s);
            s.activeKey = ak; snapTo(s, target); ensureLens(s); restLens(s);
          }
          continue;
        }
        if (s.anim) {
          if (eff < 2) { finishPill(s); snapTo(s, target); ensureLens(s); restLens(s); }
          else s.eff = eff;
          continue;
        }
        s.eff = eff;
        ensureLens(s);
        var drift = Math.abs(target.cx - s.cx) > 0.1 || Math.abs(target.cy - s.cy) > 0.1 || Math.abs(target.w - s.w) > 0.1 || Math.abs(target.h - s.h) > 0.1;
        if (drift) { snapTo(s, target); ensureLens(s); }
        restLens(s);
      }
    } finally { syncing = false; }
  }

  var watchTimer = 0;
  function scheduleSync() {
    if (watchTimer) return;
    watchTimer = setTimeout(function () { watchTimer = 0; sync(); }, 0);
  }
  function init() {
    sync();
    try {
      var mo = new MutationObserver(function () { sync(); });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    } catch (e) {}
    document.addEventListener('click', function () { scheduleSync(); }, false);
    /* 页面/面板入场动画结束、布局稳定后重新对齐镜片（动画中的 transform 会影响量到的矩形） */
    document.addEventListener('animationend', function (e) {
      if (e.target && e.target.closest && e.target.closest('#app')) scheduleSync();
    }, true);
    window.addEventListener('resize', function () { clearTimeout(resizeT); resizeT = setTimeout(sync, 120); });
    window.addEventListener('orientationchange', function () { clearTimeout(resizeT); resizeT = setTimeout(sync, 160); });
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () { sync(); }).catch(function () {});
    }
  }

  window.ywGlassMotion = {
    sync: sync,
    getState: function () {
      var list = [], k;
      for (k in PILL.els) {
        var s = PILL.els[k];
        if (!s) continue;
        list.push({
          key: k, activeKey: s.activeKey, anim: !!s.anim, eff: s.eff,
          x: Math.round((s.cx - s.w / 2) * 100) / 100, y: Math.round((s.cy - s.h / 2) * 100) / 100,
          w: Math.round(s.w * 100) / 100, h: Math.round(s.h * 100) / 100,
          vx: Math.round(s.vx), moving: !!(s.el && s.el.classList.contains('lg-pill-moving')),
          show: !!(s.lens && s.lens.classList.contains('show')), visible: s.wasVisible !== false
        });
      }
      return { raf: PILL.raf, moving: PILL.active, runs: PILL.runs, pills: list };
    },
    _internal: { PILL: PILL }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
