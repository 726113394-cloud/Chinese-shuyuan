/* 语文站台 · PKFX 引擎（原样移植自英语站台 / 数学思维闯关共用引擎；仅额外暴露 mute / lastPlayed 供音效开关与验收） */
var PKFX = (function () {
    var NOTE = null;          // 各工具接进来的发声函数（heal / death 仍用它）
    var lastVignette = 0;     // 一次多人同时挨打只闪一层屏幕红，别叠成常亮
    var queue = null;         // 110ms 内的连续打击合成一次 —— 「大剑横扫全场」要一次算清几个人
    var WEAPONS = ['sword', 'staff', 'bow', 'gun'];

    /* 🪶 画质档位（2026-12-08 老师："画质自动的时候卡顿了，画质降级，做降级的攻击动画"）
       full = 原来那套完整动作；low = 一条光带 + 一个闪点（不开 blur / 碎裂纹 / 冲击环 / 屏幕红晕）；
       off  = 只飘伤害数字 + 面板抖一下。
       来源：墙注入 window.__PKFX_QUALITY__，或随时 PKFX.setQuality('low')。
       另带"自动降档"：一套动作里连续 ≥3 个长帧（>34ms）→ 自动降到 low 并钉住（老师要的"画质自动"）。 */
    var QUALITY = 'full';
    var AUTO_LOW = false;
    /* 🔒 画质是不是"别人定的"（墙注入 __PKFX_QUALITY__，或谁调过 setQuality）：
       是 → **不许自动降档**。老师 2026-12-08："画质调最高时 PK 的攻击特效频繁了会不显示…
       我希望特效常驻" —— 原来这套自动降档一见 3 个长帧就把画质钉死在 low，
       那一整局后面的攻击都只剩轻特效/数字，看起来就是"特效没了"。 */
    var LOCKED = false;
    var LOW_OK = 0;                       /* 独立打开时：降档后连续几次采样健康就回升 */
    (function () {
      var q = window.__PKFX_QUALITY__;
      if (q === 'low' || q === 'off' || q === 'full') { QUALITY = q; LOCKED = true; }
    })();
    function setQuality(q) {
      QUALITY = (q === 'low' || q === 'off') ? q : 'full';
      LOCKED = true;                      /* 有人主动调过 = 以他为准，别自降 */
      AUTO_LOW = false;
      return QUALITY;
    }
    function quality() { return QUALITY; }
    function autoLow() { return AUTO_LOW; }
    function locked() { return LOCKED; }

    var sampling = false;
    function watchFrames() {
      if (LOCKED || sampling || reduced()) return;      /* 画质是别人定的 → 只管播 */
      if (QUALITY === 'off') return;
      sampling = true;
      var wasLow = (QUALITY === 'low');
      var t0 = now(), last = t0, long = 0;
      function tick() {
        var t = now(), d = t - last;
        last = t;
        if (d > 34) long++;
        if (t - t0 < 700) { raf(tick); return; }
        sampling = false;
        if (long >= 3) {
          if (!wasLow) { QUALITY = 'low'; AUTO_LOW = true; LOW_OK = 0; }
        } else if (wasLow && AUTO_LOW) {
          if (++LOW_OK >= 3) { QUALITY = 'full'; AUTO_LOW = false; LOW_OK = 0; }
        }
      }
      raf(tick);
    }
    function now() { try { return performance.now(); } catch (e) { return Date.now(); } }
    function raf(fn) {
      try { requestAnimationFrame(fn); } catch (e) { setTimeout(fn, 16); }
    }

    function reduced() {
      /* 🖥 墙可以覆盖系统偏好（2026-12-09）：教室一体机 / 浏览器把「减少动画」打开时
         （老师常常是误开的），这里命中就直接 return —— 枪 / 弓箭 / 砍刀的攻击动效、
         血条受伤动效会整段不播，看起来就是「特效全没了」，而且调设置怎么都不回来。
         墙按自己的「动效」档注入 window.PKFX_FORCE_ANIM：
           true  → 忽略系统偏好，照常播（本工具的「动效」设置为准）
           false → 听系统的（老师的「动效」= 关闭 时走这条）
           不设   → 保持原行为，听系统的 */
      if (window.PKFX_FORCE_ANIM) return false;
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function setNote(fn) { NOTE = fn; }

    function emit(f, d, type, vol) {
      if (!NOTE) return;
      try { NOTE(f, d, type, vol); } catch (e) {}
    }

    function note(f, d, type, vol, delay) {
      if (!NOTE) return;
      if (!delay) { emit(f, d, type, vol); return; }
      setTimeout(function () { emit(f, d, type, vol); }, delay * 1000);
    }

    /* 吸血回血：往上走的三连音 */
    function healSound() {
      note(660, 0.09, 'sine', 0.20, 0);
      note(880, 0.10, 'sine', 0.20, 0.08);
      note(1180, 0.16, 'sine', 0.18, 0.17);
    }
    /* 死亡音：往下掉的闷音 */
    function deathSound() {
      note(420, 0.16, 'sawtooth', 0.24, 0);
      note(280, 0.20, 'sawtooth', 0.22, 0.13);
      note(150, 0.38, 'square', 0.20, 0.28);
    }

    /* ══════════ 动作音效（自带 WebAudio，不依赖工具）══════════
       每个音效都写成 fn(ctx, noiseBuf, t0, vol)，这样同一套图既能实时播
       （AudioContext），也能离线渲染出来做验收（OfflineAudioContext）。 */
    var SFX = (function () {
      var live = null, liveNoise = null, muted = false, last = null;

      function ctxNow() {
        if (live) return live;
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { live = new AC(); } catch (e) { live = null; }
        return live;
      }
      function master(c) {
        if (!c.__pkm) {
          c.__pkm = c.createGain();
          c.__pkm.gain.value = 0.75;
          c.__pkm.connect(c.destination);
        }
        return c.__pkm;
      }
      function noiseOf(c) {
        if (c.__pkn) return c.__pkn;
        var n = Math.floor(c.sampleRate * 1.2);
        var buf = c.createBuffer(1, n, c.sampleRate);
        var d = buf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        c.__pkn = buf;
        return buf;
      }
      /* 一段噪声：带通/低通/高通 + 频率扫动 + 音量包络 */
      function nz(c, t, o) {
        var src = c.createBufferSource();
        src.buffer = noiseOf(c);
        var f = c.createBiquadFilter();
        f.type = o.type || 'bandpass';
        f.frequency.setValueAtTime(o.f0 || 800, t);
        if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.f1), t + o.dur);
        f.Q.value = o.q == null ? 1.1 : o.q;
        var g = c.createGain();
        var peak = o.vol == null ? 0.5 : o.vol;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + (o.atk || 0.012));
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
        src.connect(f); f.connect(g); g.connect(master(c));
        src.start(t); src.stop(t + o.dur + 0.02);
        return g;
      }
      /* 一个音：类型 + 起止频率 + 时长 */
      function tn(c, t, o) {
        var osc = c.createOscillator();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(o.f0, t);
        if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
        var g = c.createGain();
        var peak = o.vol == null ? 0.4 : o.vol;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + (o.atk || 0.008));
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
        osc.connect(g); g.connect(master(c));
        osc.start(t); osc.stop(t + o.dur + 0.02);
        return osc;
      }

      var LIB = {
        /* 挥砍：刀风 + 金属嘶鸣，短促 */
        slash: function (c, t, v) {
          nz(c, t, { type: 'bandpass', f0: 520, f1: 2600, dur: 0.24, vol: 0.58 * v, q: 1.4 });
          nz(c, t + 0.16, { type: 'highpass', f0: 1800, dur: 0.20, vol: 0.42 * v });
          tn(c, t + 0.15, { type: 'triangle', f0: 2400, f1: 1500, dur: 0.16, vol: 0.24 * v });
          tn(c, t + 0.17, { type: 'sine', f0: 3200, f1: 2100, dur: 0.12, vol: 0.18 * v });
        },
        /* 大剑横扫：一圈长长的风声 */
        sweep: function (c, t, v) {
          nz(c, t, { type: 'bandpass', f0: 320, f1: 1900, dur: 0.55, vol: 1.0 * v, q: 0.7, atk: 0.08 });
          nz(c, t + 0.42, { type: 'bandpass', f0: 1900, f1: 420, dur: 0.60, vol: 0.88 * v, q: 0.7, atk: 0.05 });
          tn(c, t + 0.30, { type: 'sawtooth', f0: 160, f1: 90, dur: 0.55, vol: 0.20 * v });
        },
        /* 咒语聚能：往上爬的琶音 + 高频闪光 */
        spell: function (c, t, v) {
          tn(c, t, { type: 'triangle', f0: 220, f1: 660, dur: 0.34, vol: 0.38 * v });
          tn(c, t + 0.12, { type: 'sine', f0: 440, f1: 1320, dur: 0.30, vol: 0.26 * v });
          tn(c, t + 0.24, { type: 'sine', f0: 1320, f1: 2640, dur: 0.22, vol: 0.20 * v });
          nz(c, t + 0.05, { type: 'highpass', f0: 3000, dur: 0.45, vol: 0.10 * v, atk: 0.12 });
        },
        /* 雷击：爆裂 + 低频滚雷 + 次声 */
        thunder: function (c, t, v) {
          nz(c, t, { type: 'highpass', f0: 2400, dur: 0.09, vol: 0.62 * v, atk: 0.004 });
          nz(c, t + 0.02, { type: 'lowpass', f0: 1400, f1: 180, dur: 0.75, vol: 0.52 * v, atk: 0.02, q: 0.8 });
          nz(c, t + 0.10, { type: 'bandpass', f0: 700, f1: 120, dur: 0.65, vol: 0.26 * v, q: 0.7, atk: 0.05 });
          tn(c, t, { type: 'square', f0: 90, f1: 40, dur: 0.42, vol: 0.30 * v });
          tn(c, t + 0.03, { type: 'sine', f0: 55, f1: 28, dur: 0.70, vol: 0.28 * v });
        },
        /* 拉弓：弦的"噔" + 箭出筒的风 */
        bow: function (c, t, v) {
          tn(c, t, { type: 'sawtooth', f0: 270, f1: 96, dur: 0.13, vol: 0.55 * v, atk: 0.004 });
          tn(c, t, { type: 'triangle', f0: 520, f1: 180, dur: 0.10, vol: 0.24 * v });
          nz(c, t + 0.05, { type: 'bandpass', f0: 1600, f1: 3200, dur: 0.26, vol: 0.32 * v, q: 1.6 });
        },
        /* 箭落下：一声越来越尖的哨音 */
        arrow: function (c, t, v) {
          tn(c, t, { type: 'sine', f0: 900, f1: 1700, dur: 0.20, vol: 0.26 * v });
          nz(c, t, { type: 'highpass', f0: 2200, dur: 0.22, vol: 0.20 * v, atk: 0.03 });
        },
        /* 🔫 手枪：脆响 + 低频冲击 + 短回声（沙鹰那种"砰"） */
        gun: function (c, t, v) {
          nz(c, t, { type: 'highpass', f0: 2600, dur: 0.06, vol: 0.86 * v, atk: 0.002 });
          nz(c, t, { type: 'bandpass', f0: 900, f1: 260, dur: 0.20, vol: 0.70 * v, q: 0.9, atk: 0.002 });
          tn(c, t, { type: 'square', f0: 190, f1: 60, dur: 0.16, vol: 0.34 * v });
          tn(c, t, { type: 'sine', f0: 95, f1: 32, dur: 0.34, vol: 0.40 * v });
          tn(c, t + 0.055, { type: 'triangle', f0: 3400, f1: 2200, dur: 0.05, vol: 0.12 * v });
          nz(c, t + 0.16, { type: 'bandpass', f0: 1400, f1: 500, dur: 0.45, vol: 0.16 * v, q: 0.7, atk: 0.06 });
        },
        /* 🔫 AK 扫射：一串越来越散的爆音 + 一条底层轰鸣 */
        ak: function (c, t, v) {
          for (var i = 0; i < 8; i++) {
            var d = i * 0.072;
            nz(c, t + d, { type: 'highpass', f0: 2200, dur: 0.05, vol: (0.62 - i * 0.03) * v, atk: 0.001 });
            nz(c, t + d, { type: 'bandpass', f0: 800, f1: 240, dur: 0.14, vol: (0.50 - i * 0.025) * v, q: 0.9, atk: 0.002 });
            tn(c, t + d, { type: 'square', f0: 170, f1: 55, dur: 0.11, vol: (0.24 - i * 0.012) * v });
          }
          tn(c, t, { type: 'sine', f0: 80, f1: 30, dur: 0.90, vol: 0.26 * v });
        },
        /* 🪓 冷兵器砍击：闷而利的一记"剁"，比 slash 更重 */
        chop: function (c, t, v) {
          nz(c, t, { type: 'bandpass', f0: 300, f1: 1200, dur: 0.10, vol: 0.66 * v, q: 1.1, atk: 0.002 });
          tn(c, t, { type: 'triangle', f0: 420, f1: 120, dur: 0.14, vol: 0.40 * v, atk: 0.002 });
          tn(c, t, { type: 'sine', f0: 130, f1: 44, dur: 0.28, vol: 0.44 * v });
          nz(c, t + 0.05, { type: 'highpass', f0: 2400, dur: 0.12, vol: 0.22 * v, atk: 0.004 });
        },
        /* 🗡 刀光：一条拉开的长风声（比 slash 更长、更亮） */
        whoosh: function (c, t, v) {
          nz(c, t, { type: 'bandpass', f0: 400, f1: 3000, dur: 0.30, vol: 0.52 * v, q: 1.2, atk: 0.03 });
          nz(c, t + 0.14, { type: 'highpass', f0: 2600, f1: 4200, dur: 0.26, vol: 0.30 * v, atk: 0.02 });
          tn(c, t + 0.10, { type: 'sine', f0: 2800, f1: 1600, dur: 0.20, vol: 0.14 * v });
        },
        /* 命中闷响 */
        thud: function (c, t, v) {
          tn(c, t, { type: 'sine', f0: 150, f1: 46, dur: 0.22, vol: 0.46 * v, atk: 0.004 });
          nz(c, t, { type: 'lowpass', f0: 900, f1: 260, dur: 0.16, vol: 0.30 * v, atk: 0.004 });
        },
        /* 面板碎裂：一串玻璃碴 + 底部"咔" */
        shatter: function (c, t, v) {
          for (var i = 0; i < 7; i++) {
            var f0 = 2000 + Math.random() * 3600;
            nz(c, t + Math.random() * 0.22, {
              type: 'bandpass', f0: f0, f1: f0 * 0.7,
              dur: 0.07 + Math.random() * 0.06, vol: (0.16 + Math.random() * 0.12) * v, q: 3.2, atk: 0.002
            });
          }
          nz(c, t, { type: 'highpass', f0: 1500, dur: 0.30, vol: 0.34 * v, atk: 0.003 });
          tn(c, t, { type: 'square', f0: 220, f1: 90, dur: 0.18, vol: 0.20 * v });
        }
      };

      function play(name, vol, delay) {
        if (muted || !LIB[name]) return;
        last = { name: name, vol: vol == null ? 1 : vol, at: Date.now() };
        var go = function () {
          var c = ctxNow();
          if (!c) return;
          if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
          try { LIB[name](c, c.currentTime + 0.01, vol == null ? 1 : vol); } catch (e) {}
        };
        if (delay) setTimeout(go, delay * 1000); else go();
      }

      /* 离线渲染一个音效，给验收用：返回 {dur, peak, rms} */
      function render(name) {
        var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!OAC || !LIB[name]) return Promise.reject('no ctx');
        var oc = new OAC(1, Math.floor(44100 * 1.6), 44100);
        LIB[name](oc, 0, 1);
        return oc.startRendering().then(function (b) {
          var d = b.getChannelData(0), peak = 0, sum = 0, last = 0;
          for (var i = 0; i < d.length; i++) {
            var a = Math.abs(d[i]);
            if (a > peak) peak = a;
            sum += d[i] * d[i];
            if (a > 0.002) last = i;
          }
          return { name: name, peak: +peak.toFixed(4), rms: +Math.sqrt(sum / d.length).toFixed(4),
            dur: +(last / 44100).toFixed(3) };
        });
      }

      /* 离线渲染成 16bit/22050Hz 单声道 PCM（base64），只给"导出试听文件"用 */
      function pcm(name) {
        var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!OAC || !LIB[name]) return Promise.reject('no ctx');
        var SR = 22050, LEN = Math.floor(SR * 1.6);
        var oc = new OAC(1, LEN, SR);
        LIB[name](oc, 0, 1);
        return oc.startRendering().then(function (b) {
          var d = b.getChannelData(0);
          var out = new Int16Array(d.length);
          for (var i = 0; i < d.length; i++) {
            var v = Math.max(-1, Math.min(1, d[i]));
            out[i] = v < 0 ? v * 32768 : v * 32767;
          }
          var u8 = new Uint8Array(out.buffer), bin = '';
          for (var k = 0; k < u8.length; k++) bin += String.fromCharCode(u8[k]);
          return { sr: SR, b64: btoa(bin) };
        });
      }

      function setMuted(m) { muted = !!m; }
      function lastPlayed() { return last; }
      return { play: play, render: render, pcm: pcm, setMuted: setMuted, lastPlayed: lastPlayed, names: Object.keys(LIB) };
    })();

    function layer() {
      var el = document.getElementById('pkfxFx');
      if (!el) {
        el = document.createElement('div');
        el.id = 'pkfxFx';
        el.className = 'pkfx-fx';
        document.body.appendChild(el);
      }
      return el;
    }

    function add(l, html, cls, dur) {
      var el = document.createElement('div');
      el.className = 'pkfx-item' + (cls ? ' ' + cls : '');
      el.innerHTML = html;
      l.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, dur || 600);
      return el;
    }

    function drop(el, ms) {
      setTimeout(function () { if (el && el.parentNode) el.parentNode.removeChild(el); }, ms);
    }

    function rectOf(el) {
      var r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height,
        cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    }

    /* 定位：先把元素中心挪到 (x,y)，再叠 rotate/scale */
    function at(x, y, extra) {
      return 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)' + (extra ? ' ' + extra : '');
    }

    /* ⚠️ easing 一定要放在「关键帧」上，不能放动画级 options：
       动画级 easing 会先把整条时间轴扭一遍，offset 30%/70% 的“保持段”会被吃掉，
       法术/剑看着就提前散了。 */
    function run(el, frames, dur, ease) {
      var e = ease || 'linear';
      var fs = [];
      for (var i = 0; i < frames.length; i++) {
        var f = frames[i], o = { transform: f.transform };
        if (f.opacity !== undefined) o.opacity = f.opacity;
        if (f.offset !== undefined) o.offset = f.offset;
        if (i < frames.length - 1) o.easing = e;
        fs.push(o);
      }
      try {
        el.animate(fs, { duration: dur, easing: 'linear', fill: 'forwards' });
      } catch (err) {}
    }

    /* ── 武器图形（用 SVG 画，缩放不糊；emoji 放到大屏上会被系统字体画歪） ── */
    var ART = {
      sword: function (k) {
        return '<svg class="pkfx-wp" width="' + Math.round(78 * k) + '" height="' + Math.round(186 * k) +
          '" viewBox="0 0 78 186">' +
          '<defs><linearGradient id="pkfxBlade" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0" stop-color="#7789A3"/><stop offset=".3" stop-color="#FFFFFF"/>' +
          '<stop offset=".56" stop-color="#E9F1FB"/><stop offset="1" stop-color="#6C7E98"/></linearGradient></defs>' +
          '<path d="M39 3 L56 36 L56 122 L39 142 L22 122 L22 36 Z" fill="url(#pkfxBlade)" ' +
          'stroke="#38495F" stroke-width="2.6"/>' +
          '<path d="M39 14 L39 130" stroke="#FFFFFF" stroke-width="2.4" opacity=".92"/>' +
          '<path d="M10 142 h58 v12 h-58 z" fill="#EBC24A" stroke="#876711" stroke-width="2"/>' +
          '<path d="M33 154 h12 v22 h-12 z" fill="#59381A" stroke="#876711" stroke-width="1.8"/>' +
          '<circle cx="39" cy="180" r="6" fill="#EBC24A" stroke="#876711" stroke-width="2"/></svg>';
      },
      gun: function (k) {
        /* 沙鹰：方套筒 + 露出的枪管 + 握把 + 扳机护圈 */
        return '<svg class="pkfx-wp" width="' + Math.round(128 * k) + '" height="' + Math.round(86 * k) +
          '" viewBox="0 0 128 86">' +
          '<path d="M12 26 h74 v20 h-74 z" fill="#4B5563" stroke="#1F2937" stroke-width="2.4"/>' +
          '<path d="M12 26 h74 v7 h-74 z" fill="#9CA3AF"/>' +
          '<path d="M86 30 h30 v12 h-30 z" fill="#6B7280" stroke="#1F2937" stroke-width="2.2"/>' +
          '<circle cx="116" cy="36" r="4.4" fill="#111827"/>' +
          '<path d="M30 46 l10 0 6 26 -18 0 z" fill="#374151" stroke="#111827" stroke-width="2.2"/>' +
          '<path d="M42 50 q10 6 0 12" fill="none" stroke="#111827" stroke-width="3"/>' +
          '<path d="M20 38 h50" stroke="#F3F4F6" stroke-width="2" opacity=".55"/></svg>';
      },
      ak: function (k) {
        /* AK：长机匣 + 弯弹匣 + 木托 + 准星 */
        return '<svg class="pkfx-wp" width="' + Math.round(196 * k) + '" height="' + Math.round(74 * k) +
          '" viewBox="0 0 196 74">' +
          '<path d="M26 24 h108 v16 h-108 z" fill="#4B5563" stroke="#1F2937" stroke-width="2.4"/>' +
          '<path d="M134 28 h52 v8 h-52 z" fill="#6B7280" stroke="#1F2937" stroke-width="2.2"/>' +
          '<path d="M138 22 v6" stroke="#111827" stroke-width="3"/>' +
          '<path d="M62 40 l26 0 8 26 -24 0 z" fill="#374151" stroke="#111827" stroke-width="2.2"/>' +
          '<path d="M6 26 l20 -8 v28 l-20 -8 z" fill="#8B5E34" stroke="#4A2E17" stroke-width="2.2"/>' +
          '<path d="M96 40 l8 0 4 14 -8 0 z" fill="#374151" stroke="#111827" stroke-width="2"/>' +
          '<path d="M36 30 h84" stroke="#F3F4F6" stroke-width="2" opacity=".5"/></svg>';
      },
      bow: function (k, pull) {
        /* 弓：弓臂 + 弓弦。pull 0~1 控制弦被拉开多少（弓臂同步往里收一点） */
        var p = Math.max(0, Math.min(1, pull == null ? 0 : pull));
        var tipX = 8 + p * 4, midX = 30 - p * 16;
        return '<svg class="pkfx-wp" width="' + Math.round(120 * k) + '" height="' + Math.round(190 * k) +
          '" viewBox="0 0 120 190">' +
          '<path d="M' + tipX + ' 8 C' + (midX + 26) + ' 52,' + (midX + 26) + ' 138,' + tipX + ' 182" ' +
          'fill="none" stroke="#8B5E34" stroke-width="9" stroke-linecap="round"/>' +
          '<path d="M' + tipX + ' 8 C' + (midX + 26) + ' 52,' + (midX + 26) + ' 138,' + tipX + ' 182" ' +
          'fill="none" stroke="#EBC24A" stroke-width="3" stroke-linecap="round" opacity=".8"/>' +
          '<path d="M' + tipX + ' 8 L' + midX + ' 95 L' + tipX + ' 182" fill="none" ' +
          'stroke="#F8FAFC" stroke-width="2.2" stroke-linejoin="round"/>' +
          (p > .02 ? '<path d="M' + midX + ' 95 l52 0" stroke="#DC2626" stroke-width="3" opacity=".9"/>' : '') +
          '</svg>';
      },
      axe: function (k) {
        return '<svg class="pkfx-wp" width="' + Math.round(104 * k) + '" height="' + Math.round(186 * k) +
          '" viewBox="0 0 104 186">' +
          '<rect x="46" y="20" width="12" height="150" rx="6" fill="#7C4A19" stroke="#472A11" stroke-width="2.4"/>' +
          '<path d="M52 24 C24 26 8 44 6 62 C4 80 22 92 52 92 Z" fill="#C9D3E0" stroke="#38495F" stroke-width="2.6"/>' +
          '<path d="M52 24 C24 26 8 44 6 62" fill="none" stroke="#FFFFFF" stroke-width="2.6" opacity=".85"/>' +
          '<path d="M52 92 h14 v-14 h-14 z" fill="#8B5E34" stroke="#472A11" stroke-width="2"/></svg>';
      },
      halberd: function (k) {
        return '<svg class="pkfx-wp" width="' + Math.round(110 * k) + '" height="' + Math.round(196 * k) +
          '" viewBox="0 0 110 196">' +
          '<rect x="50" y="34" width="11" height="152" rx="5" fill="#7C4A19" stroke="#472A11" stroke-width="2.4"/>' +
          '<path d="M55 4 L66 30 L58 34 L55 26 L52 34 L44 30 Z" fill="#E8EEF7" stroke="#38495F" stroke-width="2.2"/>' +
          '<path d="M56 30 C84 36 96 52 92 66 C88 52 76 44 56 42 Z" fill="#C9D3E0" stroke="#38495F" stroke-width="2.4"/>' +
          '<path d="M56 30 C28 36 16 52 20 66 C24 52 36 44 56 42 Z" fill="#C9D3E0" stroke="#38495F" stroke-width="2.4"/>' +
          '<path d="M50 44 h11 v8 h-11 z" fill="#EBC24A" stroke="#876711" stroke-width="2"/></svg>';
      },
      cleaver: function (k) {
        return '<svg class="pkfx-wp" width="' + Math.round(104 * k) + '" height="' + Math.round(190 * k) +
          '" viewBox="0 0 104 190">' +
          '<rect x="44" y="62" width="13" height="116" rx="6" fill="#3F2A18" stroke="#20140A" stroke-width="2.4"/>' +
          '<path d="M50 60 L50 6 C82 10 96 30 94 56 C92 66 76 70 50 60 Z" ' +
          'fill="#D7DEE9" stroke="#38495F" stroke-width="2.6"/>' +
          '<path d="M52 12 C78 18 90 34 89 54" fill="none" stroke="#FFFFFF" stroke-width="2.4" opacity=".8"/>' +
          '<path d="M44 62 h20 v10 h-20 z" fill="#EBC24A" stroke="#876711" stroke-width="2"/></svg>';
      },
      hammer: function (k) {
        return '<svg class="pkfx-wp" width="' + Math.round(112 * k) + '" height="' + Math.round(190 * k) +
          '" viewBox="0 0 112 190">' +
          '<rect x="50" y="46" width="13" height="132" rx="6" fill="#7C4A19" stroke="#472A11" stroke-width="2.4"/>' +
          '<path d="M18 18 h76 v34 h-76 z" rx="6" fill="#8A93A3" stroke="#2F3A48" stroke-width="2.8"/>' +
          '<path d="M18 18 h76 v10 h-76 z" fill="#C9D3E0" opacity=".85"/>' +
          '<path d="M18 26 v18 M94 26 v18" stroke="#2F3A48" stroke-width="3"/></svg>';
      },
      staff: function (k) {
        return '<svg class="pkfx-wp" width="' + Math.round(96 * k) + '" height="' + Math.round(190 * k) +
          '" viewBox="0 0 96 190">' +
          '<defs><radialGradient id="pkfxOrb" cx=".36" cy=".32" r=".72">' +
          '<stop offset="0" stop-color="#FFFFFF"/><stop offset=".42" stop-color="#A5D8FF"/>' +
          '<stop offset="1" stop-color="#2F6FE0"/></radialGradient></defs>' +
          '<rect x="43" y="58" width="10" height="126" rx="5" fill="#8A5A32" stroke="#472A11" stroke-width="2"/>' +
          '<circle cx="48" cy="42" r="21" fill="url(#pkfxOrb)" stroke="#1D4ED8" stroke-width="3"/>' +
          '<circle cx="48" cy="42" r="8" fill="#FFFFFF" opacity=".95"/>' +
          '<path d="M48 8 v12 M48 64 v12 M14 42 h12 M70 42 h12" stroke="#9CC7FF" ' +
          'stroke-width="4.5" stroke-linecap="round"/></svg>';
      },
      arrow: function (k) {
        return '<svg class="pkfx-wp" width="' + Math.round(130 * k) + '" height="' + Math.round(24 * k) +
          '" viewBox="0 0 130 24">' +
          '<path d="M8 12 H96" stroke="#8B5E34" stroke-width="5" stroke-linecap="round"/>' +
          '<path d="M96 12 L128 12 L112 2 Z" fill="#E8EEF7" stroke="#38495F" stroke-width="1.8"/>' +
          '<path d="M96 12 L128 12 L112 22 Z" fill="#E8EEF7" stroke="#38495F" stroke-width="1.8"/>' +
          '<path d="M16 12 L4 2 M16 12 L4 22" stroke="#F87171" stroke-width="4.5" ' +
          'stroke-linecap="round"/></svg>';
      }
    };

    /* ── 面板碎裂：暗缝 + 白高光（纯白在浅色面板上看不见，得配暗线） ── */
    function crack(el, l) {
      if (!el) return;
      var r = rectOf(el);
      if (!r.w || !r.h) return;
      var W = Math.round(r.w), H = Math.round(r.h);
      var cx = W / 2, cy = H / 2, paths = '', i, s;
      /* 裂痕：短促、折角多（直线拉满整块面板会看成蜘蛛网），总长压在 min 边的一半以内 */
      var step0 = Math.min(W, H) * 0.12;
      for (i = 0; i < 7; i++) {
        var a = (Math.PI * 2 / 7) * i + (Math.random() - 0.5) * 0.42;
        var x = cx, y = cy;
        var d = 'M' + cx.toFixed(0) + ',' + cy.toFixed(0);
        for (s = 0; s < 3; s++) {
          a += (Math.random() - 0.5) * 1.05;
          var step = step0 * (0.7 + Math.random() * 0.6);
          x = Math.min(W - 3, Math.max(3, x + Math.cos(a) * step));
          y = Math.min(H - 3, Math.max(3, y + Math.sin(a) * step));
          d += ' L' + x.toFixed(0) + ',' + y.toFixed(0);
        }
        paths += '<path d="' + d + '"/>';
      }
      var box = document.createElement('div');
      box.className = 'pkfx-crack';
      box.style.left = r.x + 'px';
      box.style.top = r.y + 'px';
      box.style.width = W + 'px';
      box.style.height = H + 'px';
      box.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
        '<g fill="none" stroke="#3B2A5E" stroke-width="5" stroke-linecap="round" ' +
        'stroke-linejoin="round" opacity=".55">' + paths + '</g>' +
        '<g fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" ' +
        'stroke-linejoin="round">' + paths + '</g></svg>';
      (l || layer()).appendChild(box);
      drop(box, 1000);
    }

    /* 命中落点：优先用 shakeEl（大面板），消消乐的 toEl 只是泳道顶部那条细标题，
       打在标题上特效会挤在屏幕最上沿 */
    function downPoint(t) { return rectOf(t.shake || t.el); }

    /* 命中：屏幕红闪 + 白光 + 冲击环 + 面板碎裂 + 掉血数字 + 那一格抖一下 */
    function impact(l, toEl, shakeEl, dmgText, withCrack) {
      var b = rectOf(shakeEl || toEl);
      if (!b.w) return;
      SFX.play('thud', 1);
      var now = Date.now();
      if (now - lastVignette > 140) {
        lastVignette = now;
        var vg = document.createElement('div');
        vg.className = 'pkfx-vignette';
        document.body.appendChild(vg);
        setTimeout(function () { if (vg.parentNode) vg.parentNode.removeChild(vg); }, 620);
      }
      var fl = add(l, '', 'pkfx-flash', 430);
      fl.style.left = b.cx + 'px';
      fl.style.top = b.cy + 'px';
      var ring = add(l, '', 'pkfx-ring', 640);
      ring.style.left = b.cx + 'px';
      ring.style.top = b.cy + 'px';
      if (withCrack !== false) { crack(shakeEl || toEl, l); SFX.play('shatter', 0.95); }
      if (dmgText) {
        var d = add(l, dmgText, 'pkfx-dmg', 1150);
        d.style.left = b.cx + 'px';
        d.style.top = b.cy + 'px';
        d.style.setProperty('--tilt', ((Math.random() * 10 - 5).toFixed(1)) + 'deg');
      }
      shake(shakeEl || toEl);
    }

    /* 被打的格子抖一下（0.4s），和数学站台同一条曲线 */
    function shake(el) {
      if (!el || reduced()) return;
      el.classList.remove('pk-hit-shake');
      void el.offsetWidth;
      el.classList.add('pk-hit-shake');
      setTimeout(function () {
        el.classList.remove('pk-hit-shake');
        el.style.transform = '';
      }, 460);
    }

    /* ══ 剑刃劈砍 ══ 单人：A 面板升起一柄剑 → 劈到 B 面板 */
    function playSword(l, from, targets) {
      var a = rectOf(from);
      if (targets.length === 1) {
        var t = downPoint(targets[0]);
        /* 冷兵器**随机**：刀 / 斧 / 戟 / 锤 / 剑，不再是每次一柄剑 */
        var MELEE = ['sword', 'cleaver', 'axe', 'halberd', 'hammer'];
        var mk = MELEE[Math.floor(Math.random() * MELEE.length)];
        var sw = add(l, ART[mk](1.15), '', 1600);
        SFX.play('whoosh', 1);              /* 挥动：拉长的刀光风声 */
        run(sw, [
          { transform: at(a.cx, a.cy + 26, 'rotate(-34deg) scale(.5)'), opacity: 0 },
          { transform: at(a.cx, a.cy - 34, 'rotate(-24deg) scale(1)'), opacity: 1, offset: .24 },
          { transform: at(a.cx + (t.cx - a.cx) * 0.5, Math.min(a.cy, t.cy) - 96,
            'rotate(4deg) scale(1.16)'), opacity: 1, offset: .56 },
          { transform: at(t.cx, t.cy - 34, 'rotate(62deg) scale(1.3)'), opacity: 1, offset: .84 },
          { transform: at(t.cx, t.cy + 14, 'rotate(72deg) scale(1.16)'), opacity: 0 }
        ], 820, 'cubic-bezier(.36,.02,.28,1)');
        setTimeout(function () {
          var bl = add(l, '', 'pkfx-blade', 540);
          bl.style.left = t.cx + 'px';
          bl.style.top = t.cy + 'px';
          SFX.play('chop', 0.85);          /* 命中：一记闷而利的"剁" */
          impact(l, targets[0].el, targets[0].shake, targets[0].text);
        }, 660);
        drop(sw, 1500);
        return;
      }
      /* 多人：A 处出现一柄大剑 → 绕全场扫一圈 → 每个受击者依次碎裂 */
      var W = window.innerWidth, H = window.innerHeight;
      var MELEE2 = ['sword', 'cleaver', 'axe', 'halberd', 'hammer'];
      var mk2 = MELEE2[Math.floor(Math.random() * MELEE2.length)];
      var big = add(l, ART[mk2](1.12), '', 1900);
      SFX.play('sweep', 1);
      SFX.play('whoosh', 0.8);
      run(big, [
        { transform: at(a.cx, a.cy, 'rotate(-96deg) scale(.5)'), opacity: 0 },
        { transform: at(W / 2, H * .44, 'rotate(-18deg) scale(.95)'), opacity: 1, offset: .22 },
        { transform: at(W / 2, H * .44, 'rotate(118deg) scale(1.18)'), opacity: 1, offset: .48 },
        { transform: at(W / 2, H * .44, 'rotate(266deg) scale(1.32)'), opacity: 1, offset: .74 },
        { transform: at(W / 2, H * .44, 'rotate(390deg) scale(1.05)'), opacity: 0 }
      ], 880, 'cubic-bezier(.4,0,.34,1)');
      setTimeout(function () {
        var rp = add(l, '', 'pkfx-sweep', 900);
        rp.style.left = W / 2 + 'px';
        rp.style.top = H / 2 + 'px';
      }, 240);
      targets.forEach(function (t, i) {
        setTimeout(function () {
          SFX.play('chop', 0.55);
          impact(l, t.el, t.shake, t.text);
        }, 380 + i * 165);
      });
      drop(big, 1400);
    }

    /* ══ 法杖唤雷 ══ 法杖从 A 升起 → 杖顶聚光 → 雷劈到每个受击者 */
    function playStaff(l, from, targets) {
      var a = rectOf(from);
      var st = add(l, ART.staff(1.5), '', 1900);
      SFX.play('spell', 1);
      run(st, [
        { transform: at(a.cx, a.cy + 60, 'scale(.35)'), opacity: 0 },
        { transform: at(a.cx, a.cy - 46, 'scale(1)'), opacity: 1, offset: .3 },
        { transform: at(a.cx, a.cy - 58, 'scale(1.08)'), opacity: 1, offset: .7 },
        { transform: at(a.cx, a.cy - 40, 'scale(.92)'), opacity: 0 }
      ], 1020, 'cubic-bezier(.2,.8,.2,1)');
      setTimeout(function () {
        var gl = add(l, '', 'pkfx-flash', 480);
        gl.style.left = a.cx + 'px';
        gl.style.top = (a.cy - 58) + 'px';
        gl.style.setProperty('--fw2', '150px');
      }, 340);
      targets.forEach(function (t, i) {
        setTimeout(function () {
          var b = downPoint(t);
          var topY = Math.max(0, b.y - 130);
          var BW = 170, HH = Math.max(90, b.cy - topY);
          var segs = 7, pts = [], k;
          for (k = 0; k <= segs; k++) {
            var tt = k / segs;
            var xx = BW / 2 + (k === 0 || k === segs ? 0 : (Math.random() * 54 - 27));
            pts.push(xx.toFixed(0) + ',' + (tt * HH).toFixed(0));
          }
          var d = 'M' + pts.join(' L');
          var bolt = '<svg width="' + BW + '" height="' + HH + '" viewBox="0 0 ' + BW + ' ' + HH + '">' +
            '<path d="' + d + '" stroke="#8B6BFF" stroke-width="13" opacity=".5"/>' +
            '<path d="' + d + '" stroke="#FDE047" stroke-width="6.5" opacity=".85"/>' +
            '<path d="' + d + '" stroke="#FFFFFF" stroke-width="2.8"/></svg>';
          var bo = add(l, bolt, 'pkfx-bolt', 640);
          bo.style.left = (b.cx - BW / 2) + 'px';
          bo.style.top = topY + 'px';
          SFX.play('thunder', 1);
          setTimeout(function () { impact(l, t.el, t.shake, t.text); }, 110);
        }, 520 + i * 170);
      });
      drop(st, 1900);
    }

    /* ══ 箭矢射击 ══ 单人：瞄准射出一箭；多人：朝天一箭，再逐支落到各自面板 */
    function playBow(l, from, targets) {
      var a = rectOf(from);
      if (targets.length === 1) {
        var t = downPoint(targets[0]);
        var ang = Math.atan2(t.cy - a.cy, t.cx - a.cx) * 180 / Math.PI;
        /* ① 弓先出现，弦被拉开（弓臂跟着弯）② 搭箭蓄一下 ③ 放 */
        var bw = add(l, ART.bow(1.5, 0), '', 1200);
        var angB = (t.cx >= a.cx) ? 0 : 180;       /* 目标在左就镜像，弓口朝左 */
        bw.style.transformOrigin = '50% 50%';
        run(bw, [
          { transform: at(a.cx, a.cy, 'rotate(' + angB + 'deg) scale(.6)'), opacity: 0 },
          { transform: at(a.cx, a.cy, 'rotate(' + angB + 'deg) scale(1)'), opacity: 1, offset: .22 },
          { transform: at(a.cx, a.cy, 'rotate(' + angB + 'deg) scale(1.06)'), opacity: 1, offset: .72 },
          { transform: at(a.cx, a.cy, 'rotate(' + angB + 'deg) scale(1)'), opacity: 0 }
        ], 620, 'cubic-bezier(.2,.8,.3,1)');
        /* 拉弦：换一张 pull 更大的弓图，视觉上弦被拉到满 */
        setTimeout(function () {
          try { bw.innerHTML = ART.bow(1.5, 1); } catch (e) { }
        }, 170);
        SFX.play('bow', 1);
        drop(bw, 1000);
        var ar = add(l, ART.arrow(1.3), '', 900);
        setTimeout(function () { SFX.play('bow', 0.7); }, 210);
        run(ar, [
          { transform: at(a.cx, a.cy, 'rotate(' + ang + 'deg) scale(.7)'), opacity: 0 },
          { transform: at(a.cx + (t.cx - a.cx) * 0.3, a.cy + (t.cy - a.cy) * 0.3 - 42,
            'rotate(' + ang + 'deg) scale(1)'), opacity: 1, offset: .34 },
          { transform: at(t.cx, t.cy, 'rotate(' + ang + 'deg) scale(1)'), opacity: 1, offset: .9 },
          { transform: at(t.cx + 26, t.cy + 8, 'rotate(' + ang + 'deg) scale(.9)'), opacity: 0 }
        ], 640, 'cubic-bezier(.3,.05,.45,1)');
        setTimeout(function () { impact(l, targets[0].el, targets[0].shake, targets[0].text); }, 580);
        drop(ar, 780);
        return;
      }
      /* 多人：弓先朝上举起来拉弦，再速射 */
      var bwu = add(l, ART.bow(1.35, 0), '', 1100);
      run(bwu, [
        { transform: at(a.cx, a.cy, 'rotate(-88deg) scale(.6)'), opacity: 0 },
        { transform: at(a.cx, a.cy - 40, 'rotate(-88deg) scale(1)'), opacity: 1, offset: .3 },
        { transform: at(a.cx, a.cy - 46, 'rotate(-88deg) scale(1.05)'), opacity: 1, offset: .8 },
        { transform: at(a.cx, a.cy - 40, 'rotate(-88deg) scale(.9)'), opacity: 0 }
      ], 620, 'cubic-bezier(.2,.8,.3,1)');
      setTimeout(function () { try { bwu.innerHTML = ART.bow(1.35, 1); } catch (e) { } }, 160);
      SFX.play('bow', 1);
      drop(bwu, 1000);
      var up = add(l, ART.arrow(1.4), '', 820);
      setTimeout(function () { SFX.play('bow', 0.7); }, 200);
      run(up, [
        { transform: at(a.cx, a.cy, 'rotate(-86deg) scale(.7)'), opacity: 0 },
        { transform: at(a.cx, a.cy - 150, 'rotate(-86deg) scale(1)'), opacity: 1, offset: .55 },
        { transform: at(a.cx, -170, 'rotate(-86deg) scale(.7)'), opacity: 0 }
      ], 560, 'cubic-bezier(.2,.7,.4,1)');
      drop(up, 720);
      targets.forEach(function (t, i) {
        setTimeout(function () {
          var r = downPoint(t);
          var dn = add(l, ART.arrow(1.3), '', 820);
          SFX.play('arrow', 0.9);
          run(dn, [
            { transform: at(r.cx, -90, 'rotate(92deg) scale(.8)'), opacity: 0 },
            { transform: at(r.cx, r.cy - 110, 'rotate(92deg) scale(1)'), opacity: 1, offset: .6 },
            { transform: at(r.cx, r.cy, 'rotate(92deg) scale(1)'), opacity: 1, offset: .95 },
            { transform: at(r.cx, r.cy + 18, 'rotate(92deg) scale(.9)'), opacity: 0 }
          ], 520, 'cubic-bezier(.4,0,.75,1)');
          setTimeout(function () { impact(l, t.el, t.shake, t.text); }, 470);
          drop(dn, 720);
        }, 460 + i * 145);
      });
    }


    /* ══ 枪击 ══ 单人：旋转掏枪 → 转身瞄准（自动分左右）→ 一枪；
       多人：端出 AK → 枪口横扫 → 依次点到每个人身上 */
    function playGun(l, from, targets) {
      var a = rectOf(from);
      if (targets.length === 1) {
        var t = downPoint(targets[0]);
        var toRight = t.cx >= a.cx;
        var gun = add(l, ART.gun(1.25), '', 1500);
        /* 旋转掏枪：原地转两圈甩出来，再摆到瞄准姿态（目标在左就翻转 180°） */
        run(gun, [
          { transform: at(a.cx, a.cy + 16, 'rotate(-520deg) scale(.4)'), opacity: 0 },
          { transform: at(a.cx, a.cy - 12, 'rotate(-180deg) scale(.9)'), opacity: 1, offset: .34 },
          { transform: at(a.cx, a.cy - 18, 'rotate(0deg) scale(1)'), opacity: 1, offset: .56 },
          { transform: at(a.cx + (toRight ? 10 : -10), a.cy - 22, 'rotate(' + (toRight ? 0 : 180) +
            'deg) scale(1.06)'), opacity: 1, offset: .78 },
          { transform: at(a.cx + (toRight ? 4 : -4), a.cy - 24, 'rotate(' + (toRight ? 0 : 180) +
            'deg) scale(1)'), opacity: 0 }
        ], 760, 'cubic-bezier(.3,.05,.4,1)');
        /* 开火：枪口焰 + 后座 + 弹道线 + 弹壳 */
        setTimeout(function () {
          var mx = a.cx + (toRight ? 56 : -56), my = a.cy - 24;
          var fl = add(l, '', 'pkfx-flash', 320);
          fl.style.left = mx + 'px'; fl.style.top = my + 'px';
          fl.style.setProperty('--fw2', '120px');
          fl.style.background = 'radial-gradient(circle,#FFFFFF 0%,#FDE68A 34%,#FB923C 58%,transparent 74%)';
          var tr = document.createElement('div');
          tr.className = 'pkfx-item';
          tr.style.position = 'absolute';
          tr.style.left = mx + 'px'; tr.style.top = my + 'px';
          tr.style.width = Math.abs(t.cx - mx) + 'px';
          tr.style.height = '3px';
          tr.style.transformOrigin = '0 50%';
          tr.style.background = 'linear-gradient(90deg,#FFFFFF,#FDE68A,rgba(251,146,60,0))';
          tr.style.opacity = '.95';
          l.appendChild(tr);
          var angT = Math.atan2(t.cy - my, t.cx - mx) * 180 / Math.PI;
          if (!toRight) angT += 180;
          run(tr, [{ transform: 'rotate(' + angT + 'deg) scaleX(.1)', opacity: .95 },
                   { transform: 'rotate(' + angT + 'deg) scaleX(1)', opacity: 0 }], 240, 'ease-out');
          drop(tr, 320);
          /* 弹壳：往反方向弹一下 */
          var cs = document.createElement('div');
          cs.className = 'pkfx-item';
          cs.style.position = 'absolute';
          cs.style.left = a.cx + 'px'; cs.style.top = (a.cy - 30) + 'px';
          cs.style.width = '7px'; cs.style.height = '14px'; cs.style.borderRadius = '2px';
          cs.style.background = 'linear-gradient(180deg,#FDE68A,#B45309)';
          l.appendChild(cs);
          run(cs, [
            { transform: 'translate(0,0) rotate(0)', opacity: 1 },
            { transform: 'translate(' + (toRight ? -34 : 34) + 'px,-46px) rotate(320deg)', opacity: .9, offset: .6 },
            { transform: 'translate(' + (toRight ? -52 : 52) + 'px,26px) rotate(680deg)', opacity: 0 }
          ], 620, 'ease-in');
          drop(cs, 700);
          SFX.play('gun', 1);
          impact(l, targets[0].el, targets[0].shake, targets[0].text);
        }, 420);
        drop(gun, 1500);
        return;
      }
      /* 多人：AK **端在自己手上** —— 枪身钉在攻击者卡片上，只做小幅摆动和后座，
         枪口焰在枪口位置，弹道线从枪口射向每个敌人（不再飞到场中央去）。 */
      var W = window.innerWidth, H = window.innerHeight;
      var gunX = a.cx, gunY = a.cy - 6;
      /* 枪口在枪身右前方（敌人多在右边就往右摆，否则镜像） */
      var avgX = 0;
      targets.forEach(function (t) { var pp = downPoint(t); avgX += pp.cx; });
      avgX = avgX / targets.length;
      var faceRight = avgX >= a.cx;
      var baseRot = 0;
      var muzzleX = gunX + (faceRight ? 62 : -62);
      var muzzleY = gunY - 10;

      var ak = add(l, ART.ak(1.05), '', 2100);
      var f0 = 'translate(' + Math.round(gunX) + 'px,' + Math.round(gunY) + 'px) rotate(' + baseRot + 'deg)';
      run(ak, [
        { transform: 'translate(' + Math.round(gunX) + 'px,' + Math.round(gunY + 26) + 'px) rotate(-18deg) scale(.55)',
          opacity: 0 },
        { transform: f0 + ' scale(1)', opacity: 1, offset: .22 },
        { transform: f0 + ' scale(1.02) translate(-4px,2px)', opacity: 1, offset: .34 },
        { transform: f0 + ' scale(1) translate(2px,-1px)', opacity: 1, offset: .5 },
        { transform: f0 + ' scale(1.01) translate(-3px,1px)', opacity: 1, offset: .68 },
        { transform: f0 + ' scale(1) translate(0,0)', opacity: 1, offset: .86 },
        { transform: f0 + ' scale(.98) translate(0,4px)', opacity: 0 }
      ], 1000, 'cubic-bezier(.2,.8,.3,1)');
      SFX.play('ak', 1);

      targets.forEach(function (t, i) {
        setTimeout(function () {
          var b2 = downPoint(t);
          /* 枪口焰（就在自己枪口），沿弹道方向稍微拉长 */
          var fl = add(l, '', 'pkfx-flash', 240);
          fl.style.left = muzzleX + 'px';
          fl.style.top = muzzleY + 'px';
          fl.style.setProperty('--fw2', '86px');
          fl.style.background = 'radial-gradient(circle,#FFFFFF 0%,#FDE68A 34%,#FB923C 56%,transparent 74%)';
          /* 弹道线：从自己枪口 → 这个敌人 */
          var dx = b2.cx - muzzleX, dy = b2.cy - muzzleY;
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          var tr = document.createElement('div');
          tr.className = 'pkfx-item';
          tr.style.position = 'absolute';
          tr.style.left = muzzleX + 'px';
          tr.style.top = muzzleY + 'px';
          tr.style.width = len + 'px';
          tr.style.height = '3px';
          tr.style.transformOrigin = '0 50%';
          tr.style.background = 'linear-gradient(90deg,#FFFFFF,#FDE68A,rgba(251,146,60,0))';
          l.appendChild(tr);
          var ang = Math.atan2(dy, dx) * 180 / Math.PI;
          run(tr, [{ transform: 'rotate(' + ang + 'deg) scaleX(.08)', opacity: .95 },
                   { transform: 'rotate(' + ang + 'deg) scaleX(1)', opacity: 0 }], 200, 'ease-out');
          drop(tr, 280);
          SFX.play('gun', 0.55);
          impact(l, t.el, t.shake, t.text);
        }, 240 + i * 145);
      });
      drop(ak, 2100);
    }

    /* 武器：外层/调用方指定了就用指定的，否则**每次随机**（老师 2026-12-07：
       "每次都随机，不固定"）。 */
    function weaponOf(w) {
      var forced = window.PKFX_WEAPON || '';
      if (forced === 'bolt') forced = 'staff';
      if (forced === 'arrow') forced = 'bow';
      if (forced === 'gun' || forced === 'pistol' || forced === 'ak') return 'gun';
      if (forced === 'sword' || forced === 'bow' || forced === 'staff') return forced;
      if (w === 'gun' || w === 'pistol' || w === 'ak') return 'gun';
      if (w === 'sword' || w === 'bow' || w === 'staff') return w;
      return WEAPONS[Math.floor(Math.random() * WEAPONS.length)];
    }

    /* ══ 🪶 降级攻击（画质 low）══
       每个受害者只画两样：① 从攻击者射向目标的一条细光带 ② 目标处一个小闪点；
       伤害数字和面板抖动保留（那是"看得懂发生了什么"的信息，不能省）。
       刻意不做：碎裂纹、冲击环、屏幕红晕、多层残影、大面积 blur —— 这几样是帧率杀手。 */
    function playLite(l, from, targets) {
      var a = rectOf(from);
      SFX.play('swing', 0.85);
      for (var i = 0; i < targets.length; i++) {
        (function (t, i) {
          var b = downPoint(t);
          if (!b.w) return;
          var dx = b.cx - a.cx, dy = b.cy - a.cy;
          var len = Math.max(60, Math.sqrt(dx * dx + dy * dy));
          var ang = Math.atan2(dy, dx) * 180 / Math.PI;
          var sEl = add(l, '', 'pkfx-lite-streak', 300 + i * 60);
          sEl.style.left = a.cx + 'px';
          sEl.style.top = a.cy + 'px';
          sEl.style.width = len + 'px';
          sEl.style.transform = 'rotate(' + ang + 'deg)';
          sEl.style.animationDelay = (i * 55) + 'ms';
          setTimeout(function () {
            SFX.play('thud', 1);
            var fl = add(l, '', 'pkfx-flash lite', 260);
            fl.style.left = b.cx + 'px';
            fl.style.top = b.cy + 'px';
            if (t.text) {
              var d = add(l, t.text, 'pkfx-dmg lite', 900);
              d.style.left = b.cx + 'px';
              d.style.top = b.cy + 'px';
            }
            shake(t.shake || t.el);
          }, 130 + i * 55);
        })(targets[i], i);
      }
    }

    /* ══ 🚫 关掉特效（画质 off）══ 只留"谁掉了几滴血"这一条信息 */
    function playOff(from, targets) {
      for (var i = 0; i < targets.length; i++) {
        (function (t) {
          var b = downPoint(t);
          if (!b.w) return;
          if (t.text) {
            var d = add(layer(), t.text, 'pkfx-dmg lite', 820);
            d.style.left = b.cx + 'px';
            d.style.top = b.cy + 'px';
          }
          shake(t.shake || t.el);
        })(targets[i]);
      }
    }

    function flush() {
      var q = queue;
      queue = null;
      if (!q || !q.targets.length) return;
      var l = layer();
      PKFX.__lastWeapon = q.weapon;      /* 调试/验收用：这一下随机到了哪件武器 */
      /* 🪶 画质档位：low / off 走降级动作（老师 2026-12-08："要降级的攻击动画"） */
      if (QUALITY === 'off') { playOff(q.from, q.targets); return; }
      if (QUALITY === 'low') { playLite(l, q.from, q.targets); return; }
      if (q.weapon === 'staff') playStaff(l, q.from, q.targets);
      else if (q.weapon === 'bow') playBow(l, q.from, q.targets);
      else if (q.weapon === 'gun') playGun(l, q.from, q.targets);
      else playSword(l, q.from, q.targets);
    }

    /* 从 fromEl 打到 toEl；w 传玩家序号或 'sword'/'bow'/'staff'，dmg 传数字。
       shakeEl 可选：打中的位置按 toEl 算，但碎的是 shakeEl（消消乐泳道很大，
       落点对准泳道头/血条，碎整条泳道）。

       一次攻击 = 一套动作（老师 2026-12-07："英语、数学都是一道题一次攻击，
       只有消消乐是一批次一次攻击"）。攻击方的多次 strike 合成一次播：
         · 静默 260ms 才收尾 —— 工具逐个受害者调 strike、中间可能隔一两百毫秒
         · 最多拖 900ms —— 防止有人一直打导致永远不放
       所以「一个批次打 3 个人」是一把大剑横扫，而不是三把小剑各砍一下。 */
    var QUIET = 260, QMAX = 900;

    function strike(fromEl, toEl, w, dmg, shakeEl) {
      if (!fromEl || !toEl || reduced()) return;
      var weapon = weaponOf(w);
      watchFrames();          /* 自动降档：一套动作里数长帧 */
      var a = fromEl.getBoundingClientRect();
      if (!a.width || !toEl.getBoundingClientRect().width) return;
      /* 🎯 同一波沿用同一件武器：一波打 3 个人是 3 次 strike，每次都重新随机的话
         会抽到不同武器、被下面的 flush 切成两套动作 —— 屏幕上就同时出现两种攻击手段。 */
      if (queue && queue.from === fromEl) weapon = queue.weapon;
      if (queue && (queue.from !== fromEl || queue.weapon !== weapon)) flush();
      var now = Date.now();
      if (!queue) queue = { from: fromEl, weapon: weapon, targets: [], timer: 0, t0: now };
      queue.targets.push({
        el: toEl,
        shake: shakeEl || toEl,
        text: (typeof dmg === 'number') ? '−' + dmg : (dmg || '')
      });
      clearTimeout(queue.timer);
      var left = QMAX - (now - queue.t0);
      queue.timer = setTimeout(flush, Math.max(0, Math.min(QUIET, left)));
    }

    /* 血条受伤：抖一下 + 闪一下（配合宽度过渡的掉血） */
    function bar(el) {
      if (!el || reduced()) return;
      el.classList.remove('pkfx-hit');
      void el.offsetWidth;
      el.classList.add('pkfx-hit');
      setTimeout(function () { el.classList.remove('pkfx-hit'); }, 470);
    }

    /* 吸血回血：自己的血条亮绿一下，并在卡片中央飘一个绿色 +N */
    function heal(hostEl, barEl, n) {
      healSound();
      if (barEl && !reduced()) {
        barEl.classList.remove('pkfx-gain');
        void barEl.offsetWidth;
        barEl.classList.add('pkfx-gain');
        setTimeout(function () { barEl.classList.remove('pkfx-gain'); }, 520);
      }
      if (!hostEl || !n || reduced()) return;
      var r = hostEl.getBoundingClientRect();
      if (!r.width) return;
      var d = add(layer(), '+' + n, 'pkfx-heal', 1000);
      d.style.left = (r.left + r.width / 2) + 'px';
      d.style.top = (r.top + r.height / 2) + 'px';
    }

    /* 开局充能：血条从 0 涨到 pct%（下一帧再设值，transition 才会跑） */
    function charge(el, pct) {
      if (!el) return;
      var fill = el.querySelector('i');
      if (!fill) return;
      if (reduced()) { fill.style.width = pct + '%'; return; }
      fill.style.width = '0%';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { fill.style.width = pct + '%'; });
      });
    }

    /* 死亡：整格震颤一下（再交给各工具自己的 .dead / 灰化样式） */
    function death(el) {
      deathSound();
      if (!el || reduced()) return;
      el.classList.add('pkfx-dying');
      setTimeout(function () { el.classList.remove('pkfx-dying'); }, 900);
    }

    return {
      strike: strike, bar: bar, heal: heal, charge: charge, death: death,
      setQuality: setQuality, quality: quality, autoLow: autoLow, locked: locked,
      shake: shake, reduced: reduced, setNote: setNote,
      sfx: SFX.play, sfxRender: SFX.render, sfxPcm: SFX.pcm, sfxNames: SFX.names,
      mute: SFX.setMuted, lastPlayed: SFX.lastPlayed
    };
  })();

