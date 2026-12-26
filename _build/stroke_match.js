/* ============================================================
   笔顺单笔判定 StrokeMatch（米字格手写 GridWrite 使用）
   - 输入：手写轨迹点 pts、目标笔画中线 tgt（同一坐标系，y 向上）
   - 不再死卡固定起终点像素：位置、走向、长短都留了较宽的余量；特征值另供打分
   - 照顾真实手写：点画轻点/短促、笔画写小写短、起笔收笔略欠或略超、手抖弯曲都能认
   - judge() 返回 ok 及各项指标；score()/best() 用来识别“写成了后面才该写的笔画”
   ============================================================ */
(function (global) {
  'use strict';
  var N = 24;
  function dist(a, b) { var dx = a[0] - b[0], dy = a[1] - b[1]; return Math.sqrt(dx * dx + dy * dy); }
  function polyLen(pts) { var s = 0; for (var i = 1; i < pts.length; i++) s += dist(pts[i], pts[i - 1]); return s; }
  function resample(poly, n) {
    if (!poly || !poly.length) return [];
    if (poly.length === 1) { var only = []; for (var q = 0; q < n; q++) only.push([poly[0][0], poly[0][1]]); return only; }
    var cum = [0], i;
    for (i = 1; i < poly.length; i++) cum.push(cum[i - 1] + dist(poly[i], poly[i - 1]));
    var total = cum[cum.length - 1];
    if (total < 1e-9) { var same = []; for (var z = 0; z < n; z++) same.push([poly[0][0], poly[0][1]]); return same; }
    var out = [], j = 0;
    for (var k = 0; k < n; k++) {
      var target = total * k / (n - 1);
      while (j < poly.length - 2 && cum[j + 1] < target) j++;
      var seg = cum[j + 1] - cum[j];
      var t = seg > 1e-9 ? Math.max(0, Math.min(1, (target - cum[j]) / seg)) : 0;
      out.push([poly[j][0] + (poly[j + 1][0] - poly[j][0]) * t, poly[j][1] + (poly[j + 1][1] - poly[j][1]) * t]);
    }
    return out;
  }
  function pointPolyDist(p, poly) {
    if (!poly || !poly.length) return Infinity;
    if (poly.length === 1) return dist(p, poly[0]);
    var best = Infinity;
    for (var i = 1; i < poly.length; i++) {
      var a = poly[i - 1], b = poly[i];
      var vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy;
      var t = l2 > 1e-12 ? ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      var dx = p[0] - (a[0] + vx * t), dy = p[1] - (a[1] + vy * t);
      var dd = dx * dx + dy * dy;
      if (dd < best) best = dd;
    }
    return Math.sqrt(best);
  }
  /* 目标笔画特征（同一目标可复用于 judge/score） */
  function targetInfo(tgt) {
    return { raw: tgt, lt: polyLen(tgt), rs: resample(tgt, N), t0: tgt[0], t1: tgt[tgt.length - 1] };
  }
  function features(pts, ti) {
    var tgt = ti.raw, lt = ti.lt;
    var u0 = pts[0], u1 = pts[pts.length - 1];
    var len = polyLen(pts);
    var ds = dist(u0, ti.t0), de = dist(u1, ti.t1);
    var ux = u1[0] - u0[0], uy = u1[1] - u0[1];
    var tx = ti.t1[0] - ti.t0[0], ty = ti.t1[1] - ti.t0[1];
    var ul = Math.hypot(ux, uy), tlch = Math.hypot(tx, ty);
    var cos = (ul > 1e-6 && tlch > 1e-6) ? (ux * tx + uy * ty) / (ul * tlch) : 0;
    /* 手写笔迹均匀取点，量每条到目标中线的最短距离 */
    var us = resample(pts, N), fwd = 0, fwdMax = 0, mid = dist(pts[Math.floor(pts.length / 2)], tgt[Math.floor(tgt.length / 2)]);
    for (var i = 0; i < us.length; i++) {
      var d = pointPolyDist(us[i], tgt);
      fwd += d; if (d > fwdMax) fwdMax = d;
    }
    fwd /= us.length;
    /* 目标中线被手写笔迹“盖住”的比例（半径 230 宽松） */
    var cover = 0, cR = 230;
    for (var j = 0; j < ti.rs.length; j++) if (pointPolyDist(ti.rs[j], pts) <= cR) cover++;
    cover /= ti.rs.length;
    return { ds: ds, de: de, cos: cos, len: len, lt: lt, ul: ul, fwd: fwd, fwdMax: fwdMax, cover: cover, mid: mid, tap: len < 8 };
  }
  /* 判定一条笔迹是否算写对当前目标笔
     opts: {guided:true} 照着橙色笔顺描红模式（容错更大） */
  function judge(pts, tgt, opts) {
    opts = opts || {};
    var ti = tgt && tgt.__ti ? tgt : targetInfo(tgt);
    var res = { ok: false, why: '', guided: !!opts.guided };
    if (!pts || !pts.length || !ti.raw || !ti.raw.length) { res.why = 'empty'; return res; }
    var f = features(pts, ti); for (var k in f) res[k] = f[k];
    var guided = !!opts.guided, Lt = ti.lt;
    var shortT = Lt < 155;              /* 点、短撇、短提这类短笔画 */
    res.shortT = shortT;
    var ok;
    if (f.tap) {
      /* 轻点一下：只对短笔画算数，且落点要在目标笔画附近 */
      if (shortT) ok = pointPolyDist(pts[0], ti.raw) <= (guided ? 240 : 185);
      else ok = false;
      res.why = ok ? '' : 'short';
      res.ok = !!ok; return res;
    }
    if (shortT) {
      if (guided) {
        ok = f.ds <= 580 && f.de <= 620 && f.cos >= -0.7;
      } else {
        ok = f.ds <= 400 && f.de <= 420;
      }
      res.why = ok ? '' : (f.ds > 400 || f.de > 420 ? 'far' : 'shape');
      res.ok = !!ok; return res;
    }
    /* 长笔画：起收笔位置宽松 + 大致走向一致 + 写够一定长度即可
       （不再要求像素级贴住中线：手抖、弯曲、带小钩、写大一点都能认） */
    if (guided) {
      ok = f.ds <= 560 && f.de <= 620 && f.cos >= -0.65 && f.len >= Lt * 0.07;
    } else {
      ok = f.ds <= 365 && f.de <= 385 && f.cos >= 0.05 && f.len >= Lt * 0.14;
    }
    res.why = ok ? '' : (f.ds > 365 || f.de > 385 ? 'far' : 'shape');
    res.ok = !!ok; return res;
  }
  /* 匹配得分（越小越像）：用来判断学生是不是把后面才该写的笔画先写了 */
  function score(pts, tgt) {
    var ti = tgt && tgt.__ti ? tgt : targetInfo(tgt);
    if (!pts || !pts.length || !ti.raw || !ti.raw.length) return 1e9;
    var f = features(pts, ti);
    var ratio = Math.log((f.len + 40) / (f.lt + 40));
    var s = f.fwd * 1.0 + (f.ds + f.de) * 0.24 + (1 - Math.min(1, Math.max(-1, f.cos))) * 95 + Math.abs(ratio) * 65;
    if (f.tap) s += f.lt < 155 ? 0 : 180;
    return s;
  }
  /* 在当前字还没写的笔画里找最像的一条；返回 {idx, score, ok} */
  function best(pts, targets, opts) {
    var bestIdx = -1, bestScore = Infinity, bestOk = false;
    for (var i = 0; i < targets.length; i++) {
      var sc = score(pts, targets[i]);
      if (sc < bestScore) { bestScore = sc; bestIdx = i; bestOk = judge(pts, targets[i], opts).ok; }
    }
    return { idx: bestIdx, score: bestScore, ok: bestOk };
  }
  global.StrokeMatch = {
    N: N, dist: dist, polyLen: polyLen, resample: resample, pointPolyDist: pointPolyDist,
    targetInfo: targetInfo, features: features, judge: judge, score: score, best: best
  };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).StrokeMatch;
