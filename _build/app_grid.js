/* ============================================================
   米字格手写组件 GridWrite.mount(el, text, {onDone})
   - 手指/触控笔在米字格写；每一笔按目标字的笔顺中线校验（起笔、走向、收笔）
   - 写完一个字点「确认这个字」录入；可「撤回一笔」「撤回整字」
   - 全部字确认后点「检验」通过；不出现键盘输入框
   ============================================================ */
'use strict';
(function () {
  if (typeof window === 'undefined') return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function dist(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
  window.GridWrite = {
    mount: function (el, text, opts) {
      opts = opts || {};
      var chars = Array.from(String(text || '')).filter(function (c) { return /[\u4e00-\u9fff]/.test(c); });
      var S = { idx: 0, confirmed: [], strokes: [], si: 0, done: false, msg: '', finished: false };
      function cur() { var c = chars[S.idx]; if (!c) return null; try { if (typeof HANZI !== 'undefined' && HANZI[c]) return HANZI[c]; } catch (e) {} return (window.__HANZI4A && window.__HANZI4A[c]) || null; }
      function render() {
        var ch = chars[S.idx] || '';
        var data = cur();
        var chips = '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0">' + S.confirmed.map(function (c, i) { return '<span style="display:inline-block;min-width:1.5em;text-align:center;font-size:1.45em;font-family:KaiTi,STKaiti,serif;border-bottom:2px solid #2f9e6f;color:#2f9e6f">' + esc(c) + '</span>'; }).join('') +
          (S.idx < chars.length ? '<span style="display:inline-block;min-width:1.5em;text-align:center;font-size:1.45em;color:#d9534f;border-bottom:2px dashed #d9534f">?</span>' : '') +
          Array.from({ length: Math.max(0, chars.length - S.idx - 1) }).map(function () { return '<span style="display:inline-block;min-width:1.5em;text-align:center;font-size:1.45em;border-bottom:2px solid #e5d8bd">　</span>'; }).join('') + '</div>';
        var state = S.finished ? '全部写完了，点「检验」对答案' : (!data ? '这个字没有笔顺数据' : (S.done ? '✅ 这一字的笔顺全对，点「确认这个字」' : '在米字格里写第 ' + (S.idx + 1) + ' / ' + chars.length + ' 个字（已写 ' + S.si + ' / ' + data.m.length + ' 笔）'));
        el.innerHTML = '<div class="gw" style="margin:8px 0">' + chips +
          '<div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">' +
          '<canvas class="gw-c" width="300" height="300" style="width:240px;height:240px;border:2px solid #c9a66b;border-radius:8px;background:#fffdf7;touch-action:none;max-width:100%"></canvas>' +
          '<div style="flex:1;min-width:150px"><p class="gw-msg" style="font-weight:700;min-height:2.6em;color:' + (S.done ? '#2f9e6f' : '#6b5a42') + '">' + esc(state) + '</p>' + (S.msg ? '<p style="color:#d9534f;font-weight:600">' + esc(S.msg) + '</p>' : '') +
          '<div class="next-row" style="margin-top:6px"><button type="button" class="btn soft-green sm" id="gwOk"' + (S.done && !S.finished ? '' : ' disabled') + '>确认这个字</button><button type="button" class="btn ghost sm" id="gwUndo"' + (S.strokes.length ? '' : ' disabled') + '>撤回一笔</button><button type="button" class="btn ghost sm" id="gwUndoChar"' + ((S.confirmed.length || S.strokes.length) ? '' : ' disabled') + '>撤回整字</button>' + (S.finished ? '<button type="button" class="btn primary sm" id="gwCheck">检验</button>' : '') + '</div></div></div></div>';
        var cv = el.querySelector('.gw-c'), ctx = cv.getContext('2d');
        ctx.clearRect(0, 0, 300, 300); ctx.lineWidth = 2; ctx.strokeStyle = '#d9534f'; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(150, 0); ctx.lineTo(150, 300); ctx.moveTo(0, 150); ctx.lineTo(300, 150); ctx.moveTo(0, 0); ctx.lineTo(300, 300); ctx.moveTo(300, 0); ctx.lineTo(0, 300); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = '#d9534f'; ctx.lineWidth = 2; ctx.moveTo(150, 0); ctx.lineTo(150, 300); ctx.moveTo(0, 150); ctx.lineTo(300, 150); ctx.moveTo(0, 0); ctx.lineTo(300, 300); ctx.moveTo(300, 0); ctx.lineTo(0, 300); ctx.stroke();
        ctx.strokeStyle = '#2b2116'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        S.strokes.forEach(function (pts) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke(); });
        var okB = el.querySelector('#gwOk'); if (okB) okB.onclick = function () { if (!S.done) return; S.confirmed.push(chars[S.idx]); S.idx++; S.strokes = []; S.si = 0; S.done = false; S.msg = ''; if (S.idx >= chars.length) S.finished = true; render(); };
        var uB = el.querySelector('#gwUndo'); if (uB) uB.onclick = function () { if (!S.strokes.length) return; S.strokes.pop(); S.si = Math.max(0, S.si - 1); S.done = false; S.msg = ''; render(); };
        var uC = el.querySelector('#gwUndoChar'); if (uC) uC.onclick = function () { if (S.strokes.length) { S.strokes = []; S.si = 0; S.done = false; S.msg = ''; render(); return; } if (S.confirmed.length) { S.confirmed.pop(); S.idx = Math.max(0, S.idx - 1); S.finished = false; S.done = false; S.si = 0; S.strokes = []; S.msg = ''; render(); } };
        var ck = el.querySelector('#gwCheck'); if (ck) ck.onclick = function () { var correct = S.confirmed.join('') === chars.join(''); if (opts.onDone) opts.onDone(correct, S.confirmed.join('')); };
        if (S.finished || !data) return;
        var drawing = null;
        function pos(e) { var r = cv.getBoundingClientRect(); var x = (e.clientX - r.left) * (300 / r.width), y = (e.clientY - r.top) * (300 / r.height); return [Math.max(0, Math.min(300, x)), Math.max(0, Math.min(300, y))]; }
        function toH(p) { return [p[0] / 300 * 1024, (1 - p[1] / 300) * 1024]; }
        cv.onpointerdown = function (e) { if (S.finished || data===null) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} drawing = [pos(e)]; };
        cv.onpointermove = function (e) { if (!drawing) return; var p = pos(e), last = drawing[drawing.length - 1]; if (dist(p, last) >= 2) drawing.push(p); renderLive(); };
        function renderLive() { render(); var c2 = el.querySelector('.gw-c'), x2 = c2.getContext('2d'); x2.strokeStyle = '#2b2116'; x2.lineWidth = 7; x2.lineCap = 'round'; x2.beginPath(); drawing.forEach(function (p, i) { if (i) x2.lineTo(p[0], p[1]); else x2.moveTo(p[0], p[1]); }); x2.stroke(); cv = c2; bindCanvas(); }
        function bindCanvas() { cv.onpointerdown = function (e) { if (S.finished || data===null) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} drawing = [pos(e)]; }; cv.onpointermove = function (e) { if (!drawing) return; var p = pos(e), last = drawing[drawing.length - 1]; if (dist(p, last) >= 2) drawing.push(p); renderLive(); }; cv.onpointerup = up; cv.onpointercancel = function () { drawing = null; }; }
        function up(e) {
          if (!drawing) return; var pts = drawing; drawing = null;
          if (pts.length < 2) { S.msg = '这一笔太短了，写完整一笔'; render(); return; }
          var tgt = data.m[S.si]; if (!tgt) { return; }
          var s0 = toH(pts[0]), s1 = toH(pts[pts.length - 1]), t0 = tgt[0], t1 = tgt[tgt.length - 1];
          var ds = dist(s0, t0), de = dist(s1, t1); var sv = [s1[0] - s0[0], s1[1] - s0[1]], tv = [t1[0] - t0[0], t1[1] - t0[1]];
          var sl = Math.hypot(sv[0], sv[1]) || 1, tl = Math.hypot(tv[0], tv[1]) || 1; var cos = (sv[0] * tv[0] + sv[1] * tv[1]) / (sl * tl);
          var len = 0; for (var i = 1; i < pts.length; i++) len += dist(toH(pts[i]), toH(pts[i - 1]));
          if (ds > 270 || de > 300 || cos < 0.25 || len < tl * 0.35) { S.msg = '这一笔位置或方向不对，笔顺也不对哦，再写一次'; render(); return; }
          S.strokes.push(pts); S.si++; S.msg = ''; if (S.si >= data.m.length) S.done = true; render();
        }
        cv.onpointerup = up; cv.onpointercancel = function () { drawing = null; };
      }
      render();
    }
  };
})();
