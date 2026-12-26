/* ============================================================
   米字格手写组件 GridWrite.mount(el, text, {onDone})
   - 手指/触控笔在米字格写；每一笔按目标字的笔顺中线校验，判定见 stroke_match.js：
     位置、走向、长短给宽容范围，点画轻点/短促、写小写短、手抖弯曲、起收笔略欠略超都能认；
     如果写出了后面才该写的笔画，会明确告诉学生“这一笔是第几笔，现在先写第几笔”
   - 写完一个字点「确认这个字」录入；可「撤回一笔」「撤回整字」
   - 同一字连错 3 次：自动出示答案（淡淡的目标字）+ 当前笔顺橙色描红，
     学生必须照着笔顺描出来才算过；onDone(ok, text, info) 的 info.helped 标记看过答案
   - 全部字确认后点「检验」通过；不出现键盘输入框
   ============================================================ */
'use strict';
(function () {
  if (typeof window === 'undefined') return;
  var HELP_AFTER = 3;
  var SIZE = 300;        /* 画布逻辑坐标 300×300 */
  var BACK = 720;        /* 画布实际像素 720×720（2.4 倍，高清屏下线条与示范字也清晰） */
  var TRACE_Y = 900;     /* 楷书数据坐标 → 画面坐标：y画面 = 900 - y数据（与写字台笔顺跟写一致） */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function dist(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
  var MATCH = (typeof window !== 'undefined' && window.StrokeMatch) ? window.StrokeMatch : null;
  function toCanvas(p) { var k = SIZE / 1024; return [p[0] * k, (TRACE_Y - p[1]) * k]; }
  var outlineCache = {};
  function outlinePaths(ch, data) {
    var hit = outlineCache[ch];
    if (hit) return hit;
    var arr = [];
    for (var i = 0; i < data.s.length; i++) arr.push(new Path2D(data.s[i]));
    outlineCache[ch] = arr;
    return arr;
  }
  window.GridWrite = {
    HELP_AFTER: HELP_AFTER,
    mount: function (el, text, opts) {
      opts = opts || {};
      var chars = Array.from(String(text || '')).filter(function (c) { return /[\u4e00-\u9fff]/.test(c); });
      var helpAfter = Math.max(1, parseInt(opts.helpAfter, 10) || HELP_AFTER);
      var passes = Math.max(1, parseInt(opts.guidedPasses, 10) || 1);
      var S = { idx: 0, confirmed: [], strokes: [], si: 0, pass: 0, done: false, msg: '', finished: false, fails: [], help: [], traceMisses: 0 };
      function cur() { var c = chars[S.idx]; if (!c) return null; try { if (typeof HANZI !== 'undefined' && HANZI[c]) return HANZI[c]; } catch (e) {} return (window.__HANZI4A && window.__HANZI4A[c]) || null; }
      function isGuided(idx) { return !!S.help[idx === undefined ? S.idx : idx]; }
      function info() { return { helped: S.help.some(function (x) { return !!x; }), helpCount: S.help.filter(function (x) { return !!x; }).length, fails: S.fails.slice(), traceMisses: S.traceMisses, guidedPasses: passes }; }

      function render() {
        var ch = chars[S.idx] || '';
        var data = cur();
        var guided = isGuided();
        var chips = '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0">' + S.confirmed.map(function (c, i) { return '<span style="display:inline-block;min-width:1.5em;text-align:center;font-size:1.45em;font-family:KaiTi,STKaiti,serif;border-bottom:2px solid #2f9e6f;color:#2f9e6f">' + esc(c) + '</span>'; }).join('') +
          (S.idx < chars.length ? '<span style="display:inline-block;min-width:1.5em;text-align:center;font-size:1.45em;border-bottom:2px dashed ' + (guided ? '#e07a3f' : '#d9534f') + ';color:' + (guided ? '#c3472f' : '#d9534f') + ';font-family:KaiTi,STKaiti,serif">' + (guided ? esc(ch) : '?') + '</span>' : '') +
          Array.from({ length: Math.max(0, chars.length - S.idx - 1) }).map(function () { return '<span style="display:inline-block;min-width:1.5em;text-align:center;font-size:1.45em;border-bottom:2px solid #e5d8bd">　</span>'; }).join('') + '</div>';

        var state, stateColor = '#6b5a42';
        if (S.finished) state = '全部写完了，点「检验」对答案';
        else if (!data) state = '这个字没有笔顺数据';
        else if (S.done) { state = (guided && passes > 1) ? ('✅ 已经照着笔顺描完 ' + passes + ' 遍了，点「确认这个字」') : '✅ 这一字的笔顺全对，点「确认这个字」'; stateColor = '#2f9e6f'; }
        else if (guided) {
          var passTxt = passes > 1 ? ('第 ' + (S.pass + 1) + ' / ' + passes + ' 遍 · ') : '';
          state = '📖 答案已出示：照着橙色笔顺描第 ' + (S.idx + 1) + ' / ' + chars.length + ' 个字（' + passTxt + '第 ' + (S.si + 1) + ' / ' + data.m.length + ' 笔）';
          stateColor = '#c3472f';
        }
        else state = '在米字格里写第 ' + (S.idx + 1) + ' / ' + chars.length + ' 个字（已写 ' + S.si + ' / ' + data.m.length + ' 笔）';

        var hint = '';
        if (!S.finished && data && !S.done && !guided) {
          var used = S.fails[S.idx] || 0;
          hint = '<p class="gw-tip" style="font-size:12.5px;color:#8a7a60;margin:2px 0 0;line-height:1.55">提示：笔顺写错满 ' + helpAfter + ' 次会出示答案，再照着笔顺描出来' + (passes > 1 ? '（要完整描 ' + passes + ' 遍）' : '') + '。' + (used ? '（这个字已经错了 ' + used + ' 次）' : '') + '</p>';
        }

        el.innerHTML = '<div class="gw" style="margin:8px 0">' + chips +
          '<div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">' +
          '<div class="gw-wrap" style="position:relative;flex:0 0 auto;width:240px;max-width:100%;box-sizing:border-box;background:#fffdf7;border:2px solid #c9a66b;border-radius:8px;overflow:hidden">' +
            '<div style="width:100%;padding-top:100%" aria-hidden="true"></div>' +
            (guided ? '<span class="gw-ghost" aria-hidden="true" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;opacity:0;pointer-events:none;user-select:none">' + esc(ch) + '</span>' : '') +
            '<canvas class="gw-c" width="' + BACK + '" height="' + BACK + '" style="position:absolute;inset:0;z-index:1;display:block;width:100%;height:100%;background:transparent;touch-action:none"></canvas>' +
          '</div>' +
          '<div style="flex:1;min-width:150px"><p class="gw-msg" style="font-weight:700;min-height:2.6em;color:' + stateColor + '">' + esc(state) + '</p>' + (S.msg ? '<p class="gw-err" style="color:' + (guided ? '#c3472f' : '#d9534f') + ';font-weight:600;line-height:1.6">' + esc(S.msg) + '</p>' : '') + hint +
          '<div class="next-row" style="margin-top:6px"><button type="button" class="btn soft-green sm" id="gwOk"' + (S.done && !S.finished ? '' : ' disabled') + '>确认这个字</button><button type="button" class="btn ghost sm" id="gwUndo"' + (S.strokes.length ? '' : ' disabled') + '>撤回一笔</button><button type="button" class="btn ghost sm" id="gwUndoChar"' + ((S.confirmed.length || S.strokes.length) ? '' : ' disabled') + '>撤回整字</button>' + (S.finished ? '<button type="button" class="btn primary sm" id="gwCheck">检验</button>' : '') + '</div></div></div></div>';

        var cv = el.querySelector('.gw-c'), ctx = cv.getContext('2d');
        var sc = BACK / SIZE;
        ctx.setTransform(sc, 0, 0, sc, 0, 0);
        ctx.clearRect(0, 0, SIZE, SIZE);

        /* 看过答案后：淡淡的目标字直接用笔顺库的楷书轮廓画在这块画布上，
           与下面的橙色笔顺中线共用同一套坐标（900 基线）和同一个缩放，
           不依赖设备上的楷体字体，任何宽度/长宽比/缩放下都与橙色笔顺严丝合缝 */
        if (guided && data && data.s && data.s.length && typeof Path2D === 'function') {
          var gk = BACK / 1024, gpaths = outlinePaths(ch, data);
          ctx.save();
          ctx.setTransform(gk, 0, 0, -gk, 0, gk * TRACE_Y);
          ctx.fillStyle = 'rgba(43,33,22,.16)';
          for (var gi = 0; gi < gpaths.length; gi++) ctx.fill(gpaths[gi]);
          ctx.restore();
        }

        ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = '#d9534f'; ctx.setLineDash([5, 5]); ctx.beginPath();
        ctx.moveTo(150, 0); ctx.lineTo(150, 300); ctx.moveTo(0, 150); ctx.lineTo(300, 150); ctx.moveTo(0, 0); ctx.lineTo(300, 300); ctx.moveTo(300, 0); ctx.lineTo(0, 300); ctx.stroke(); ctx.restore();

        /* 看过答案后：当前笔顺橙色描红（绿点起笔，箭头收笔） */
        if (guided && data && S.si < data.m.length) {
          var gt = data.m[S.si].map(toCanvas);
          ctx.save();
          ctx.strokeStyle = 'rgba(224,122,63,.78)'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); gt.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
          var tip = gt[gt.length - 1], prev = gt[Math.max(0, gt.length - 2)];
          var ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
          ctx.fillStyle = 'rgba(224,122,63,.92)'; ctx.beginPath();
          ctx.moveTo(tip[0], tip[1]);
          ctx.lineTo(tip[0] - 15 * Math.cos(ang - 0.45), tip[1] - 15 * Math.sin(ang - 0.45));
          ctx.lineTo(tip[0] - 15 * Math.cos(ang + 0.45), tip[1] - 15 * Math.sin(ang + 0.45));
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#2f9e6f'; ctx.beginPath(); ctx.arc(gt[0][0], gt[0][1], 8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(S.si + 1), gt[0][0], gt[0][1] + 0.5);
          ctx.restore();
        }

        /* 已经写对的笔画 */
        ctx.strokeStyle = '#2b2116'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        S.strokes.forEach(function (pts) {
          if (pts.length === 1) { ctx.fillStyle = '#2b2116'; ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], 4.5, 0, Math.PI * 2); ctx.fill(); return; }
          ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke();
        });

        var okB = el.querySelector('#gwOk'); if (okB) okB.onclick = function () { if (!S.done) return; S.confirmed.push(chars[S.idx]); S.idx++; S.strokes = []; S.si = 0; S.pass = 0; S.done = false; S.msg = ''; if (S.idx >= chars.length) S.finished = true; render(); };
        var uB = el.querySelector('#gwUndo'); if (uB) uB.onclick = function () { if (!S.strokes.length) return; S.strokes.pop(); S.si = Math.max(0, S.si - 1); S.done = false; S.msg = ''; render(); };
        var uC = el.querySelector('#gwUndoChar'); if (uC) uC.onclick = function () { if (S.strokes.length) { S.strokes = []; S.si = 0; S.pass = 0; S.done = false; S.msg = ''; render(); return; } if (S.confirmed.length) { S.confirmed.pop(); S.idx = Math.max(0, S.idx - 1); S.finished = false; S.done = false; S.si = 0; S.pass = 0; S.strokes = []; S.msg = ''; render(); } };
        var ck = el.querySelector('#gwCheck'); if (ck) ck.onclick = function () { var correct = S.confirmed.join('') === chars.join(''); if (opts.onDone) opts.onDone(correct, S.confirmed.join(''), info()); };
        if (S.finished || !data) return;

        var drawing = null;
        function pos(e) { var r = cv.getBoundingClientRect(); var x = (e.clientX - r.left) * (SIZE / r.width), y = (e.clientY - r.top) * (SIZE / r.height); return [Math.max(0, Math.min(SIZE, x)), Math.max(0, Math.min(SIZE, y))]; }
        function toH(p) { return [p[0] / SIZE * 1024, TRACE_Y - p[1] / SIZE * 1024]; }
        function bindCanvas() {
          cv.onpointerdown = function (e) { if (S.finished || data === null) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} drawing = [pos(e)]; };
          cv.onpointermove = function (e) { if (!drawing) return; var p = pos(e), last = drawing[drawing.length - 1]; if (dist(p, last) >= 2) drawing.push(p); renderLive(); };
          cv.onpointerup = up;
          cv.onpointercancel = function () { drawing = null; };
        }
        /* 书写过程中只在当前画布上叠画笔迹，不重建 DOM：
           保持指针捕获，手指/鼠标连续移动时不会丢点，写起来跟手 */
        function renderLive() {
          var c2 = el.querySelector('.gw-c'); if (!c2) return;
          var x2 = c2.getContext('2d');
          x2.strokeStyle = '#2b2116'; x2.lineWidth = 7; x2.lineCap = 'round'; x2.lineJoin = 'round';
          x2.beginPath(); drawing.forEach(function (p, i) { if (i) x2.lineTo(p[0], p[1]); else x2.moveTo(p[0], p[1]); }); x2.stroke();
        }

        /* 兼容旧判定（仅当 stroke_match.js 意外缺失时兜底） */
        function legacyJudge(pts, tgt, guidedNow) {
          if (pts.length < 2) return false;
          var s0 = toH(pts[0]), s1 = toH(pts[pts.length - 1]), t0 = tgt[0], t1 = tgt[tgt.length - 1];
          var ds = dist(s0, t0), de = dist(s1, t1); var sv = [s1[0] - s0[0], s1[1] - s0[1]], tv = [t1[0] - t0[0], t1[1] - t0[1]];
          var sl = Math.hypot(sv[0], sv[1]) || 1, tl = Math.hypot(tv[0], tv[1]) || 1; var cos = (sv[0] * tv[0] + sv[1] * tv[1]) / (sl * tl);
          var len = 0; for (var i = 1; i < pts.length; i++) len += dist(toH(pts[i]), toH(pts[i - 1]));
          if (guidedNow) return !(ds > 560 || de > 620 || cos < -0.65 || len < tl * 0.07);
          return !(ds > 365 || de > 385 || cos < 0.05 || len < tl * 0.14);
        }
        /* 学生写的这一笔，是不是其实属于后面某一笔？返回最像的后面那一笔的序号（从 1 数）
           strict=true 用于“当前这一笔本来也像”的情况：只有后面那一笔明显更像、而且不是把字写小
           （笔迹长度 >= 当前笔画的 70%）时才提醒，避免小朋友把字写小时被误判成写错顺序 */
        function laterStrokeMatch(sPts, curScore, tgt, strict) {
          var bestK = 0, bestScore = Infinity;
          if (strict && MATCH.polyLen(sPts) < MATCH.polyLen(tgt) * 0.70) return 0;
          for (var bi = 1; bi < data.m.length - S.si; bi++) {
            var t = data.m[S.si + bi];
            if (!MATCH.judge(sPts, t, {}).ok) continue;
            var sc = MATCH.score(sPts, t);
            if (sc < bestScore) { bestScore = sc; bestK = S.si + bi + 1; }
          }
          if (!bestK) return 0;
          if (strict) return (bestScore < 130 && bestScore + 160 < curScore) ? bestK : 0;
          return (bestScore + 70 < curScore) ? bestK : 0;
        }
        function noteFail(detail) {
          S.fails[S.idx] = (S.fails[S.idx] || 0) + 1;
          if (S.fails[S.idx] >= helpAfter) {
            S.help[S.idx] = true;
            /* 从第一笔重新开始，把整个字的正确笔顺完整描出来；guidedPasses>1 时还要描多遍 */
            S.si = 0; S.strokes = []; S.pass = 0; S.done = false;
            S.msg = '已经错了 ' + helpAfter + ' 次，答案和笔顺已经给你啦！照着橙色的笔顺，从绿点开始一笔一笔描出来' + (passes > 1 ? '，完整描 ' + passes + ' 遍才算过。' : '吧。');
            render(); return;
          }
          var left = helpAfter - S.fails[S.idx];
          S.msg = detail + ' 再写一次吧（还可以试 ' + left + ' 次，错满 ' + helpAfter + ' 次会出示答案）';
          render();
        }

        function up(e) {
          if (!drawing) return; var pts = drawing; drawing = null;
          var tgt = data.m[S.si]; if (!tgt) { return; }
          var sPts = pts.map(toH);
          var guidedNow = isGuided();
          var res = MATCH ? MATCH.judge(sPts, tgt, { guided: guidedNow }) : { ok: legacyJudge(pts, tgt, guidedNow), why: '' };
          if (guidedNow) {
            /* 描红模式：照着橙色笔顺从绿点附近描绘到箭头附近即可，手抖、画歪一点都没关系 */
            if (!res.ok) {
              S.traceMisses++;
              S.msg = '还没描对：请从绿点开始，沿着橙色笔顺描到箭头那里（第 ' + (S.si + 1) + ' 笔）' + (passes > 1 ? ' · 当前第 ' + (S.pass + 1) + ' / ' + passes + ' 遍' : '');
              render(); return;
            }
            S.strokes.push(pts); S.si++; S.msg = '';
            if (S.si >= data.m.length) {
              if (passes > 1 && S.pass + 1 < passes) {
                S.pass++;
                S.strokes = []; S.si = 0;
                S.msg = '第 ' + S.pass + ' 遍描完啦，写得不错！再描第 ' + (S.pass + 1) + ' 遍加深记忆，描完 ' + passes + ' 遍就可以确认了。';
                render(); return;
              }
              S.done = true;
            }
            render(); return;
          }
          if (!res.ok) {
            if (res.why === 'short') {
              S.msg = '这一笔太短了，或落点离当前笔画有点远。对着要写的笔画再写一次吧（点、短撇这类小笔画可以轻点一下）';
              render(); return;
            }
            var curScore = MATCH ? MATCH.score(sPts, tgt) : 0;
            var laterK = MATCH ? laterStrokeMatch(sPts, curScore, tgt, false) : 0;
            if (laterK) noteFail('这一笔像是第 ' + laterK + ' 笔哦！笔顺要按顺序来，现在先写第 ' + (S.si + 1) + ' 笔。');
            else noteFail('这一笔还没认出来：位置或走向和现在要写的第 ' + (S.si + 1) + ' 笔对不上。');
            return;
          }
          /* 虽然形状像当前笔，但更像后面某一笔（写错顺序）→ 不算过，明确提示先写第几笔 */
          if (MATCH) {
            var curSc = MATCH.score(sPts, tgt);
            var wrongK = laterStrokeMatch(sPts, curSc, tgt, true);
            if (wrongK) {
              noteFail('这一笔像是第 ' + wrongK + ' 笔哦！笔顺要按顺序来，现在先写第 ' + (S.si + 1) + ' 笔。');
              return;
            }
          }
          S.strokes.push(pts); S.si++; S.msg = ''; if (S.si >= data.m.length) S.done = true; render();
        }
        bindCanvas();
      }
      render();
    }
  };
})();
