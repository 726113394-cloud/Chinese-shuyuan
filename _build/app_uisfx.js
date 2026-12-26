/* ============================================================
   界面按键小音效（WebAudio 实时合成，不占音频文件）
   ------------------------------------------------------------
   · 所有按钮 / 卡片 / 标签页 / 选项 / 引导按钮 / 米字格按钮，
     以及键盘输入框打字，都有轻而短的按压反馈音；
   · 统一受设置里的「音效」开关（state.sound）控制，关掉后完全静音；
   · 只响应真实用户操作（e.isTrusted），自动播放引导里的程序化 click 不会出声；
   · window.ywUiSfx = { play, render, classify, getState, reset, voices }，render 可离线渲染供验收。
   ============================================================ */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, noiseBuf = null;
  var log = [], counts = {}, last = null, total = 0, blocked = 0, errors = 0;
  var MASTER_GAIN = 0.75;
  var NOISE_SEC = 0.3, NOISE_DATA = null;

  function isOn() {
    try { return !(typeof state !== 'undefined' && state && state.sound === false); } catch (e) { return true; }
  }

  /* ---------- 合成基础 ---------- */
  function baseNoise() {
    if (!NOISE_DATA) {
      var n = Math.floor(48000 * NOISE_SEC);
      NOISE_DATA = new Float32Array(n);
      for (var i = 0; i < n; i++) NOISE_DATA[i] = Math.random() * 2 - 1;
    }
    return NOISE_DATA;
  }
  function makeNoise(c) {
    var sr = c.sampleRate || 44100, len = Math.max(1, Math.floor(sr * NOISE_SEC));
    var buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0), base = baseNoise();
    for (var i = 0; i < len; i++) d[i] = base[Math.floor(i * base.length / len)];
    return buf;
  }
  function tone(c, out, type, f0, f1, t0, dur, peak, attack) {
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    attack = attack || 0.004;
    if (attack > dur * 0.5) attack = dur * 0.3;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(out);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function hiss(c, out, t0, peak, type, freq, dur, buf) {
    var s = c.createBufferSource(); s.buffer = buf;
    var f = c.createBiquadFilter(); f.type = type || 'highpass'; f.frequency.setValueAtTime(freq || 3000, t0);
    var g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, peak), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t0); s.stop(t0 + dur + 0.02);
  }

  /* ---------- 音色表：每种音都很短、音量克制 ---------- */
  var VOICES = {
    /* 普通小按钮：清脆的「嗒」 */
    tap: { dur: 0.08, play: function (c, o, t, n) {
      tone(c, o, 'triangle', 780, 580, t, 0.055, 0.12, 0.003);
      tone(c, o, 'sine', 1560, 1200, t, 0.03, 0.032, 0.002);
      hiss(c, o, t, 0.04, 'highpass', 4200, 0.015, n);
    } },
    /* 大卡片 / 入口按钮：温暖木鱼「笃」 */
    card: { dur: 0.17, play: function (c, o, t, n) {
      tone(c, o, 'sine', 430, 320, t, 0.15, 0.18, 0.005);
      tone(c, o, 'triangle', 860, 640, t, 0.055, 0.045, 0.003);
      hiss(c, o, t, 0.035, 'lowpass', 1600, 0.025, n);
    } },
    /* 标签页 / 小胶囊：短促的「嘀」 */
    tab: { dur: 0.065, play: function (c, o, t, n) {
      tone(c, o, 'sine', 1060, 900, t, 0.048, 0.095, 0.002);
      tone(c, o, 'triangle', 2120, 1800, t, 0.026, 0.025, 0.002);
      hiss(c, o, t, 0.022, 'highpass', 5200, 0.012, n);
    } },
    /* 答题选项 / 字词块：圆润的「啵」 */
    select: { dur: 0.10, play: function (c, o, t, n) {
      tone(c, o, 'sine', 500, 820, t, 0.08, 0.125, 0.006);
      tone(c, o, 'sine', 1000, 1320, t, 0.045, 0.032, 0.004);
      hiss(c, o, t, 0.018, 'highpass', 3600, 0.012, n);
    } },
    /* 作答方式切换：一低一高的拨动「嗒嘀」 */
    mode: { dur: 0.16, play: function (c, o, t, n) {
      tone(c, o, 'triangle', 620, 540, t, 0.06, 0.105, 0.003);
      hiss(c, o, t, 0.025, 'highpass', 4200, 0.012, n);
      tone(c, o, 'sine', 940, 1040, t + 0.065, 0.075, 0.09, 0.004);
    } },
    /* 米字格书写按钮：更像毛笔/铅笔落在木桌上的「笃」 */
    grid: { dur: 0.12, play: function (c, o, t, n) {
      tone(c, o, 'sine', 370, 290, t, 0.09, 0.145, 0.004);
      tone(c, o, 'triangle', 740, 600, t, 0.035, 0.045, 0.002);
      hiss(c, o, t, 0.03, 'highpass', 2600, 0.016, n);
    } },
    /* 引导上一步/下一步：柔和的两音小风铃 */
    guide: { dur: 0.30, play: function (c, o, t, n) {
      tone(c, o, 'sine', 659.25, 659.25, t, 0.16, 0.085, 0.008);
      tone(c, o, 'triangle', 1318.5, 1318.5, t, 0.07, 0.018, 0.004);
      tone(c, o, 'sine', 987.77, 987.77, t + 0.105, 0.18, 0.078, 0.008);
      tone(c, o, 'triangle', 1975.5, 1975.5, t + 0.105, 0.06, 0.012, 0.004);
    } },
    /* 引导完成 / 去练习：上行三音小奖励 */
    done: { dur: 0.46, play: function (c, o, t, n) {
      var notes = [783.99, 987.77, 1318.51];
      for (var i = 0; i < notes.length; i++) {
        tone(c, o, 'sine', notes[i], notes[i], t + i * 0.085, 0.2, [0.075, 0.068, 0.062][i], 0.006);
        tone(c, o, 'triangle', notes[i] * 2, notes[i] * 2, t + i * 0.085, 0.06, 0.014, 0.004);
      }
      hiss(c, o, t + 0.17, 0.012, 'highpass', 6000, 0.12, n);
    } },
    /* 设置里打开音效：轻快上行两声 */
    soundOn: { dur: 0.28, play: function (c, o, t, n) {
      tone(c, o, 'sine', 659.25, 659.25, t, 0.14, 0.08, 0.007);
      tone(c, o, 'sine', 987.77, 987.77, t + 0.085, 0.18, 0.075, 0.007);
      hiss(c, o, t, 0.012, 'highpass', 5600, 0.02, n);
    } },
    /* 设置里关闭音效：柔和下行两声 */
    soundOff: { dur: 0.24, play: function (c, o, t, n) {
      tone(c, o, 'sine', 620, 620, t, 0.11, 0.075, 0.006);
      tone(c, o, 'sine', 415.3, 415.3, t + 0.075, 0.15, 0.07, 0.006);
      hiss(c, o, t, 0.01, 'highpass', 4000, 0.016, n);
    } },
    /* 键盘打字：很轻的薄膜键盘「嗒」 */
    key: { dur: 0.06, play: function (c, o, t, n) {
      tone(c, o, 'triangle', 230, 150, t, 0.04, 0.07, 0.002);
      tone(c, o, 'sine', 720, 640, t, 0.018, 0.014, 0.002);
      hiss(c, o, t, 0.022, 'highpass', 2400, 0.018, n);
    } },
    /* 退格键：低一点、闷一点 */
    keyDel: { dur: 0.07, play: function (c, o, t, n) {
      tone(c, o, 'triangle', 180, 120, t, 0.05, 0.075, 0.002);
      hiss(c, o, t, 0.02, 'highpass', 1800, 0.02, n);
    } }
  };

  /* ---------- 实时播放 ---------- */
  function ensureCtx() {
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = MASTER_GAIN; master.connect(ctx.destination);
        noiseBuf = makeNoise(ctx);
      } catch (e) { errors++; ctx = null; master = null; noiseBuf = null; return null; }
    }
    if (ctx.state === 'suspended') {
      try { var p = ctx.resume(); if (p && p.then) p.then(function () {}, function () {}); } catch (e) {}
    }
    return ctx;
  }
  function play(name, opts) {
    opts = opts || {};
    if (!VOICES[name]) name = 'tap';
    if (!opts.force && !isOn()) { blocked++; return false; }
    var c = ensureCtx();
    if (!c) return false;
    try {
      VOICES[name].play(c, master, c.currentTime + 0.002, noiseBuf);
    } catch (e) { errors++; return false; }
    total++;
    counts[name] = (counts[name] || 0) + 1;
    last = { name: name, via: opts.via || 'api', key: opts.key || '', at: Date.now(), ctx: c.state };
    log.push(last);
    if (log.length > 100) log.shift();
    return true;
  }

  /* ---------- 离线渲染（验收：返回峰值/能量，不需要真实声卡） ---------- */
  function render(name) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC || !VOICES[name]) return Promise.resolve(null);
    var sr = 44100, dur = VOICES[name].dur + 0.06;
    var oc;
    try { oc = new OAC(1, Math.ceil(sr * dur), sr); } catch (e) { return Promise.resolve(null); }
    var g = oc.createGain(); g.gain.value = 1; g.connect(oc.destination);
    var nb = makeNoise(oc);
    try { VOICES[name].play(oc, g, 0.01, nb); } catch (e) { return Promise.resolve(null); }
    return oc.startRendering().then(function (buf) {
      var d = buf.getChannelData(0), peak = 0, sum = 0;
      for (var i = 0; i < d.length; i++) { var v = d[i]; if (v < 0) v = -v; if (v > peak) peak = v; sum += v * v; }
      return { name: name, dur: VOICES[name].dur, peak: Math.round(peak * 10000) / 10000, rms: Math.round(Math.sqrt(sum / d.length) * 10000) / 10000 };
    });
  }

  /* ---------- 元素归类 ---------- */
  function matches(el, sel) { try { return !!(el && el.matches && el.matches(sel)); } catch (e) { return false; } }
  function labelOf(el) {
    if (!el) return '';
    if (el.id) return '#' + el.id;
    var cls = '';
    try { cls = typeof el.className === 'string' ? el.className : ''; } catch (e) {}
    cls = cls.split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    var tag = (el.tagName || '').toLowerCase();
    return tag + (cls ? '.' + cls : '');
  }
  function classify(el) {
    if (!el) return 'tap';
    try {
      if (el.closest('#guideLayer')) {
        if (el.id === 'guideNext') return /完成/.test(el.textContent || '') ? 'done' : 'guide';
        if (el.id === 'guidePrev' || el.id === 'guideSkip') return 'tab';
        if (el.closest('[data-guideaction]')) return 'done';
        return 'tap';
      }
      if (matches(el, '.home-guide')) return 'guide';
      if (el.hasAttribute && el.hasAttribute('data-jymode')) return 'mode';
      if (el.closest('.gw') && matches(el, 'button')) return 'grid';
      if (el.closest('.opts') || el.closest('.jy-opts') || el.closest('.jy-qrow') || matches(el, '.opt,.jy-opt,.pk-opt,.tile,.char-cell,.rv-wchar,.tile-bank button,.pl-item')) return 'select';
      if (matches(el, '.card,.review-strip,.side-item,.jy-quick,.jy-wordchip')) return 'card';
      if (matches(el, '.tab,.stab,.chip,.subtabs button,.seg button,.dt-switch button,.tpin-pad button,.music-toggle,.music-pl-open,.mnav,.back-btn,.jy-link,.jy-type,.jy-lchip,.side-close,.home-fab')) return 'tab';
    } catch (e) {}
    return 'tap';
  }

  var INTERACTIVE = 'button, input[type="checkbox"], input[type="radio"], label.jy-qrow, [role="button"], a[href], summary';
  function interactive(target) {
    if (!target || !target.closest) return null;
    var el = target.closest(INTERACTIVE);
    if (!el) return null;
    if (el.closest('#setSound')) return null;      /* 音效开关由 app_core 在状态更新后单独发声 */
    if (el.id === 'pkbSndBtn') return null;         /* PK 音效按钮自带提示音 */
    if (el.closest('#bootScreen')) return null;     /* 加载屏跳过不发声 */
    if (el.disabled === true || el.getAttribute('aria-disabled') === 'true') return null;
    return el;
  }

  function onPointerDown(e) {
    if (!e.isTrusted) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.button !== undefined && e.button !== 0) return;
    var el = interactive(e.target);
    if (!el) return;
    play(classify(el), { via: 'pointer', key: labelOf(el) });
  }
  /* 键盘 Enter / 空格激活按钮时浏览器会补发 detail === 0 的 click */
  function onClick(e) {
    if (!e.isTrusted || e.detail !== 0) return;
    var el = interactive(e.target);
    if (!el) return;
    play(classify(el), { via: 'keyboard', key: labelOf(el) });
  }

  /* ---------- 键盘输入框打字音 ---------- */
  function isTextEntry(t) {
    if (!t || !t.tagName) return false;
    var tag = t.tagName.toLowerCase();
    if (tag === 'textarea') return !t.readOnly && !t.disabled;
    if (tag === 'input') {
      var ty = String(t.type || 'text').toLowerCase();
      return /^(text|search|tel|url|email|password|number)$/.test(ty) && !t.readOnly && !t.disabled;
    }
    return !!t.isContentEditable;
  }
  var lastKeyAt = 0;
  function onKeyDown(e) {
    if (!e.isTrusted || !isTextEntry(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.isComposing || e.keyCode === 229) return;
    var k = e.key || '';
    if (k === 'Backspace' || k === 'Delete') { lastKeyAt = Date.now(); play('keyDel', { via: 'type', key: k }); }
    else if (k === 'Enter') { lastKeyAt = Date.now(); play('key', { via: 'type', key: k }); }
    else if (k.length === 1) { lastKeyAt = Date.now(); play('key', { via: 'type', key: k }); }
  }
  /* 手机虚拟键盘 / 输入法提交 / 粘贴：没有逐键 keydown 时用 input 补一声 */
  function onInput(e) {
    if (!e.isTrusted || e.isComposing || !isTextEntry(e.target)) return;
    if (Date.now() - lastKeyAt < 45) return;
    var it = e.inputType || 'insertText';
    play(/^delete/.test(it) ? 'keyDel' : 'key', { via: 'type', key: it });
  }
  function onChange(e) {
    if (!e.isTrusted || !e.target || e.target.tagName !== 'SELECT' || e.target.disabled) return;
    play('tab', { via: 'change', key: labelOf(e.target) });
  }

  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('input', onInput, true);
  document.addEventListener('change', onChange, true);

  function getState() {
    return {
      on: isOn(), supported: !!AC, ctx: ctx ? ctx.state : 'none', created: !!ctx,
      total: total, blocked: blocked, errors: errors, counts: JSON.parse(JSON.stringify(counts)),
      last: last ? JSON.parse(JSON.stringify(last)) : null, log: log.map(function (x) { return { name: x.name, via: x.via, key: x.key }; }),
      voices: Object.keys(VOICES)
    };
  }
  function reset() {
    log = []; counts = {}; last = null; total = 0; blocked = 0; errors = 0;
  }

  window.ywUiSfx = {
    play: play, render: render, classify: classify, labelOf: labelOf,
    getState: getState, reset: reset, voices: Object.keys(VOICES),
    _internal: { VOICES: VOICES, getCtx: function () { return ctx; }, isOn: isOn }
  };
})();
