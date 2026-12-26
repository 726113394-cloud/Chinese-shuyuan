/* ============================================================
   ✨ 分级动效 与 分级渲染
   · 动效丰富度 state.motion：0 关闭 / 1 简约 / 2 标准（默认）/ 3 丰富
   · 渲染等级   state.render：0 标准 / 1 高级（CSS 磨砂 + 晨光流彩）/
                              2 液态玻璃（WebGL2，移植自老师制作的
                                「网页液态玻璃」工程：FS_SCENE / 半分辨率高斯 /
                                FS_GLASS 圆角 SDF 凸透镜折射 + 色散 + 菲涅尔亮边）
   最高级的场景底图与玻璃都由站台自己的数据生成：标题、模块卡片、
   POEMS 里的诗词竖排、九宫格印章等真实内容，DOM 文字始终留在最上层保持清晰。
   ★ 液态玻璃只做「按需静态折射」：与「网页液态玻璃」工程定稿一致，不跑逐帧实时循环，
     静止时不再重绘；只在切换页面、滚动、窗口/字体/布局变化时请求单帧重绘。
   ============================================================ */
'use strict';
(function () {
  if (typeof document === 'undefined') return;

  var MOTION_NAMES = ['关闭', '简约', '标准', '丰富'];
  var MOTION_NOTES = [
    '关闭：不播放过渡与装饰动效，适合容易分心或需要省电的时候；按钮、答题、判分照常可用。',
    '简约：只保留最轻的淡入和按压反馈，不加任何装饰动效。',
    '标准（默认）：卡片错峰入场、标签选中时液态选片轻滑、按钮涟漪、进度条流光、答对答错回弹、印章呼吸光晕；并覆盖侧边栏与设置弹层、积累与运用题卡选项、教材同步题目、拼音卡、诗词卡、写字格和默写原文逐行入场，以及背景音乐的播放声波。',
    '丰富：在标准之上，加液态玻璃网页同款动效——选中胶囊拉伸成液态镜片的弹簧滑行、页面液体滑入，以及国风氛围粒子、卡片随鼠标 3D 倾斜、循环扫光、答对与高分礼花。'
  ];
  var RENDER_NOTES = [
    '标准：原来的暖纸底色，稳定省电，所有设备都流畅。',
    '高级：晨光流彩动态背景 + 首页玻璃卡片与悬浮控件（纯 CSS 磨砂，不依赖 WebGL，旧电脑也跑得动）。',
    '液态玻璃：正在准备 WebGL2 按需折射…'
  ];
  var KAI = '"KaiTi","STKaiti","Kaiti SC","楷体","Noto Serif CJK SC",serif';

  var REDUCED = false;
  try { REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  var motion = 2, render = 0;
  function clamp(n, a, b, d) { n = Number(n); if (!isFinite(n)) return d; n = Math.round(n); return Math.max(a, Math.min(b, n)); }
  function readState() {
    var s = (typeof state !== 'undefined') ? state : null;
    if (!s) return;
    motion = clamp(s.motion, 0, 3, 2);
    render = clamp(s.render, 0, 2, 0);
  }
  function effMotion() { return REDUCED ? 0 : motion; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pickOne(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* ============================================================
     一、WebGL2 着色器（来自「网页液态玻璃」工程，配色与场景改为站台数据）
     ============================================================ */
  var VS_FULL = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  /* 场景：暖纸底色上缓慢漂移的朱砂 / 鎏金 / 青玉 / 紫藤 / 樱粉 / 天空蓝光斑，
     再叠上由站台诗词与标题生成的 2D Canvas 文字纹理（供玻璃边缘弯折折射） */
  var FS_SCENE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uRes;
uniform float uAspect;
uniform float uTime;
uniform sampler2D uText;
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float blob(vec2 q, vec2 c, float r) {
  vec2 d = q - c;
  return exp(-dot(d, d) / (r * r));
}
void main() {
  float px = vUv.x;
  float py = 1.0 - vUv.y;
  vec2 q = vec2(px * uAspect, py);
  float t = uTime;
  vec3 col = vec3(0.972, 0.960, 0.936);
  col = mix(col, vec3(1.0), 0.34 * blob(q, vec2(0.50 * uAspect, 0.42), 0.58));
  /* ① 朱砂暖橘：左上，慢慢呼吸 */
  {
    vec2 c = vec2((0.14 + 0.050 * sin(t * 0.22) + 0.022 * sin(t * 0.37 + 1.3)) * uAspect,
                  0.24 + 0.060 * cos(t * 0.17));
    col = mix(col, vec3(1.00, 0.58, 0.40), 0.60 * blob(q, c, 0.50));
  }
  /* ② 鎏金：右上，反向漂移 */
  {
    vec2 c = vec2((0.88 + 0.040 * cos(t * 0.20 + 1.0)) * uAspect,
                  0.20 + 0.055 * sin(t * 0.16));
    col = mix(col, vec3(1.00, 0.80, 0.44), 0.64 * blob(q, c, 0.50));
  }
  /* ③ 青玉：左下 */
  {
    vec2 c = vec2((0.10 + 0.045 * cos(t * 0.17 + 0.6)) * uAspect,
                  0.88 + 0.035 * sin(t * 0.21));
    col = mix(col, vec3(0.48, 0.83, 0.71), 0.52 * blob(q, c, 0.46));
  }
  /* ④ 紫藤：右下 */
  {
    vec2 c = vec2((0.80 + 0.055 * sin(t * 0.15 + 2.0)) * uAspect,
                  0.86 + 0.035 * cos(t * 0.19 + 0.4));
    col = mix(col, vec3(0.68, 0.58, 0.96), 0.48 * blob(q, c, 0.46));
  }
  /* ⑤ 樱粉：中间偏右 */
  {
    vec2 c = vec2((0.62 + 0.040 * sin(t * 0.13 + 1.7)) * uAspect,
                  0.52 + 0.045 * cos(t * 0.17 + 0.8));
    col = mix(col, vec3(1.00, 0.68, 0.84), 0.34 * blob(q, c, 0.36));
  }
  /* ⑥ 天空蓝：上沿，延续原工程冷色透光感 */
  {
    vec2 c = vec2((0.50 + 0.050 * sin(t * 0.18 + 0.4)) * uAspect,
                  0.10 + 0.040 * cos(t * 0.14));
    col = mix(col, vec3(0.55, 0.80, 1.00), 0.34 * blob(q, c, 0.42));
  }
  /* 站台诗词 / 标题文字层：画在场景里，被玻璃边缘拉扯出弯折与色散 */
  vec4 tx = texture(uText, vec2(px, 1.0 - py));
  col = col * (1.0 - tx.a) + tx.rgb * tx.a;
  col += (hash21(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  /* 可分离高斯：17 taps，半分辨率输出（与网页液态玻璃工程一致） */
  var FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform vec2 uDir;
uniform float uSigma;
void main() {
  if (uSigma < 0.05) { outColor = vec4(texture(uTex, vUv).rgb, 1.0); return; }
  float stepPx = max(0.75, uSigma / 2.2);
  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  for (int i = -8; i <= 8; i++) {
    float fi = float(i);
    float x = fi * stepPx;
    float w = exp(-0.5 * x * x / (uSigma * uSigma));
    sum += texture(uTex, vUv + uDir * uTexel * (fi * stepPx)).rgb * w;
    wsum += w;
  }
  outColor = vec4(sum / wsum, 1.0);
}`;

  var FS_COPY = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
void main() { outColor = vec4(texture(uTex, vUv).rgb, 1.0); }`;

  /* 液态玻璃：圆角 SDF → 边缘法线 → 凸透镜折射 + RGB 色散 + 着染 +
     菲涅尔亮边 + 左上柔光 + 外投影；着染色改由 JS 按形状传入 */
  var FS_GLASS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uRes;
uniform float uScale;
uniform vec4 uRect;
uniform float uRadius;
uniform float uBevel;
uniform float uBend;
uniform float uDisp;
uniform float uTint;
uniform float uTinted;
uniform float uHighlight;
uniform float uShadowOff;
uniform float uShadowBlur;
uniform float uShadowStr;
uniform float uMilk;
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform sampler2D uBack;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
vec2 gradSDF(vec2 p, vec2 b, float r) {
  float e = 0.35;
  float dx = sdRoundBox(p + vec2(e, 0.0), b, r) - sdRoundBox(p - vec2(e, 0.0), b, r);
  float dy = sdRoundBox(p + vec2(0.0, e), b, r) - sdRoundBox(p - vec2(0.0, e), b, r);
  vec2 g = vec2(dx, dy);
  float l = length(g);
  return l > 1e-5 ? g / l : vec2(0.0);
}
vec3 sampleBack(vec2 pix) {
  vec2 uv = vec2(pix.x / uRes.x, 1.0 - pix.y / uRes.y);
  return texture(uBack, clamp(uv, vec2(0.0), vec2(1.0))).rgb;
}
void main() {
  vec2 pix = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 center = uRect.xy + uRect.zw * 0.5;
  vec2 halfSize = uRect.zw * 0.5;
  vec2 p = pix - center;
  float d = sdRoundBox(p, halfSize, uRadius);
  float aa = max(0.75, 0.85 * uScale);
  float cov = 1.0 - smoothstep(-aa, aa, d);

  vec2 pS = p - vec2(0.0, uShadowOff);
  float dS = sdRoundBox(pS, halfSize, uRadius);
  float sh = 0.0;
  if (dS > -uShadowBlur * 0.25) {
    float k = max(dS + uShadowBlur * 0.25, 0.0) / uShadowBlur;
    sh = uShadowStr * exp(-k * k * 3.2);
  }
  vec3 shadowCol = vec3(0.075, 0.12, 0.28);
  if (cov <= 0.001) {
    outColor = vec4(shadowCol, clamp(sh, 0.0, 1.0));
    return;
  }

  vec2 n = gradSDF(p, halfSize, uRadius);
  float bz = clamp(-d / uBevel, 0.0, 1.0);
  float lens = pow(1.0 - bz, 2.15);
  vec2 off = -n * lens * uBevel * uBend;

  vec2 oR = pix + off * (1.0 - uDisp * 0.10);
  vec2 oG = pix + off * (1.0 + uDisp * 0.02);
  vec2 oB = pix + off * (1.0 + uDisp * 0.14);
  vec3 back;
  back.r = sampleBack(oR).r;
  back.g = sampleBack(oG).g;
  back.b = sampleBack(oB).b;

  vec3 tintCol = mix(uTintA, uTintB, uTinted);
  float t01 = clamp(uTint / 0.6, 0.0, 1.0);
  float amtClear = mix(0.020, 0.34, t01);
  float amtTint = mix(0.50, 0.94, t01);
  float amt = mix(amtClear, amtTint, uTinted);
  vec3 col = mix(back, tintCol, amt);

  if (uMilk > 0.001) {
    float inner = smoothstep(0.06, 0.80, bz);
    vec3 milkCol = mix(tintCol, vec3(1.0), 0.58);
    col = mix(col, milkCol, clamp(uMilk * inner, 0.0, 0.92));
  }

  vec2 L = normalize(vec2(-0.52, -0.85));
  float ndl = dot(n, L);
  float top = clamp(ndl, 0.0, 1.0);
  float bot = clamp(-ndl, 0.0, 1.0);

  float glow = exp(-(-d) / max(uBevel * 0.55, 1.0));
  col += vec3(0.86, 0.93, 1.0) * glow * (0.10 + 0.18 * top) * uHighlight * (1.0 - 0.35 * uTinted);

  vec2 q = p / max(halfSize, vec2(1.0));
  float sheen = smoothstep(1.15, 0.0, length(q - vec2(-0.55, -0.8)));
  col = mix(col, vec3(1.0), sheen * (0.085 + 0.05 * (1.0 - uTinted)) * uHighlight);

  float rimW = max(1.15 * uScale, 0.9);
  float rim = exp(-max(-d, 0.0) / rimW);
  float rimI = rim * (0.34 + 0.66 * top) * uHighlight;
  col = mix(col, vec3(1.0), clamp(rimI, 0.0, 0.98));
  float rim2 = exp(-max(-d, 0.0) / (rimW * 1.9));
  col += vec3(0.16, 0.34, 0.55) * rim2 * bot * 0.30 * uHighlight;
  if (uTinted > 0.5) {
    col = mix(col, vec3(1.0), rim * 0.28 * (0.3 + 0.7 * top));
  }

  float aOut = cov + sh * (1.0 - cov);
  vec3 rgbOut = cov > 0.999 ? col : (col * cov + shadowCol * (sh * (1.0 - cov))) / max(aOut, 1e-4);
  outColor = vec4(clamp(rgbOut, 0.0, 1.0), clamp(aOut, 0.0, 1.0));
}`;

  /* ============================================================
     二、WebGL2 液态玻璃引擎
     ============================================================ */
  var GL = {
    canvas: null, gl: null, progs: null, vao: null, textCanvas: null, textTex: null,
    targets: null, bw: 1, bh: 1, W: 0, H: 0, cssW: 0, cssH: 0, scale: 1,
    ready: false, failed: false, active: false, contextLost: false, error: '',
    backend: '', software: false, time: 0, frames: 0, renderCount: 0, glErr: 0,
    raf: 0, lastTs: 0, lastDraw: 0, lastMeasure: 0, shapes: [], shapeSig: '', shapesDirty: false, timer: 0
  };

  function makeTex(gl, w, h) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  function makeTarget(gl, w, h) {
    var tex = makeTex(gl, w, h);
    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    var st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('FBO incomplete: 0x' + st.toString(16));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex: tex, fbo: fbo };
  }
  function destroyTargets() {
    if (!GL.gl || !GL.targets) { GL.targets = null; return; }
    ['scene', 'blurA', 'blurB'].forEach(function (k) {
      try { GL.gl.deleteFramebuffer(GL.targets[k].fbo); GL.gl.deleteTexture(GL.targets[k].tex); } catch (e) {}
    });
    GL.targets = null;
  }
  function compileShader(gl, type, src, name) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(sh) || '';
      gl.deleteShader(sh);
      throw new Error('shader ' + name + ': ' + log);
    }
    return sh;
  }
  function makeProg(gl, vsSrc, fsSrc, name) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, name + '.vs');
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, name + '.fs');
    var p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      var log = gl.getProgramInfoLog(p) || '';
      gl.deleteProgram(p);
      throw new Error('link ' + name + ': ' + log);
    }
    return { p: p, u: {} };
  }
  function loc(prog, name) {
    if (!(name in prog.u)) prog.u[name] = GL.gl.getUniformLocation(prog.p, name);
    return prog.u[name];
  }
  function bindTex(unit, tex) {
    var gl = GL.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }

  function setGlassFailed(reason) {
    GL.failed = true; GL.ready = false; GL.active = false; GL.error = String(reason || 'WebGL2 不可用');
    if (GL.raf) { try { cancelAnimationFrame(GL.raf); } catch (e) {} GL.raf = 0; }
    if (GL.canvas) { try { GL.canvas.style.display = 'none'; } catch (e) {} }
    if (document.body) { document.body.classList.remove('lg-on'); document.body.classList.add('lg-fallback'); }
    document.documentElement.classList.add('rd-fallback');
    try { console.warn('[ywFx] 液态玻璃不可用：' + GL.error); } catch (e) {}
    paintSettings();
  }

  /* ---------- 场景底图：站台自己的标题、诗词与模块数据 → 2D Canvas → 纹理 ---------- */
  function poemText(id, from) {
    try {
      if (typeof POEMS !== 'undefined' && POEMS && POEMS.length) {
        for (var i = 0; i < POEMS.length; i++) {
          if (POEMS[i].id === id && POEMS[i].lines && POEMS[i].lines.length >= from + 2) {
            return String(POEMS[i].lines[from] + POEMS[i].lines[from + 1]).replace(/[，。！？；：、“”‘’（）《》〈〉—…·\s]/g, '');
          }
        }
      }
    } catch (e) {}
    return '';
  }
  function paintSceneText() {
    if (!GL.ready && !GL.gl) return;
    var W = GL.cssW, H = GL.cssH, sc = GL.scale;
    var canvas = GL.textCanvas;
    if (!canvas) return;
    canvas.width = GL.W; canvas.height = GL.H;
    var ctx = canvas.getContext('2d');
    ctx.setTransform(sc, 0, 0, sc, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var compact = W < 640;
    var appW = Math.min(W, 860);
    var appL = (W - appW) / 2, appR = appL + appW;
    var cL = appL + 16, cR = appR - 16;
    var fs = Math.max(26, Math.round(Math.min(compact ? 36 : 52, (H * 0.86) / (14 * 1.06))));

    /* 巨大的「语」字水印：在卡片后面若隐若现，给玻璃边缘制造可弯折的大笔画 */
    var big = compact ? Math.min(W * 1.0, H * 0.46) : Math.min(H * 0.62, W * 0.36);
    ctx.save();
    ctx.font = '700 ' + big.toFixed(1) + 'px ' + KAI;
    ctx.fillStyle = 'rgba(88,52,24,0.065)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('语', W / 2, H * 0.56);
    ctx.restore();

    /* 竖排诗句（取自站台 POEMS 真实数据）：压在卡片左右边缘上，被液态玻璃拉扯折射 */
    var cols = [];
    var t1 = poemText('tixilinbi', 0) || '横看成岭侧成峰远近高低各不同';
    var t2 = poemText('xiaochujingcisi', 2) || '接天莲叶无穷碧映日荷花别样红';
    cols.push({ t: t1, x: cL + 2, y: H * 0.11, c: 'rgba(43,42,38,0.32)' });
    cols.push({ t: t2, x: cR - 2, y: H * (compact ? 0.19 : 0.10), c: 'rgba(160,52,32,0.34)' });
    if (!compact) {
      cols.push({ t: poemText('wanglushanpubu', 2) || '飞流直下三千尺疑是银河落九天', x: appL - 38, y: H * 0.16, c: 'rgba(45,110,88,0.28)' });
      cols.push({ t: poemText('shanxing', 2) || '停车坐爱枫林晚霜叶红于二月花', x: appR + 38, y: H * 0.20, c: 'rgba(96,76,148,0.26)' });
    }
    cols.forEach(function (col) {
      ctx.save();
      ctx.font = '700 ' + fs + 'px ' + KAI;
      ctx.fillStyle = col.c;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var i = 0; i < col.t.length; i++) ctx.fillText(col.t[i], col.x, col.y + i * fs * 1.06);
      ctx.restore();
    });

    /* 底部小字：站台栏目（同样来自页面数据） */
    ctx.save();
    ctx.font = '600 ' + (compact ? 12 : 14) + 'px ' + KAI;
    ctx.fillStyle = 'rgba(120,85,45,0.30)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    var motto = '拼 音 · 写 字 · 古 诗 文 · 积 累 与 运 用';
    ctx.fillText(motto, W / 2, H - (compact ? 16 : 22));
    ctx.restore();

    var gl = GL.gl;
    if (!gl || !GL.textTex) return;
    gl.bindTexture(gl.TEXTURE_2D, GL.textTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  function allocTargets() {
    var gl = GL.gl;
    destroyTargets();
    if (GL.textTex) { try { gl.deleteTexture(GL.textTex); } catch (e) {} GL.textTex = null; }
    GL.bw = Math.max(1, Math.ceil(GL.W / 2));
    GL.bh = Math.max(1, Math.ceil(GL.H / 2));
    GL.targets = { scene: makeTarget(gl, GL.W, GL.H), blurA: makeTarget(gl, GL.bw, GL.bh), blurB: makeTarget(gl, GL.bw, GL.bh) };
    GL.textTex = makeTex(gl, GL.W, GL.H);
  }

  function resizeGlass() {
    var gl = GL.gl; if (!gl || !GL.canvas) return false;
    var canvas = GL.canvas;
    canvas.style.display = 'block';
    var rect = canvas.getBoundingClientRect();
    var cw = Math.round(rect.width) || window.innerWidth || 390;
    var ch = Math.round(rect.height) || window.innerHeight || 640;
    var sc = GL.software ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    if (cw * sc > 1920) sc = 1920 / cw;
    var W = Math.max(1, Math.round(cw * sc)), H = Math.max(1, Math.round(ch * sc));
    if (W === GL.W && H === GL.H && GL.scale === sc && GL.targets) return true;
    GL.cssW = cw; GL.cssH = ch; GL.scale = sc; GL.W = W; GL.H = H;
    canvas.width = W; canvas.height = H;
    try { allocTargets(); } catch (err) { setGlassFailed('帧缓冲创建失败：' + (err && err.message || err)); return false; }
    GL.shapeSig = ''; GL.lastMeasure = 0;
    paintSceneText();
    return true;
  }

  function initGlass() {
    if (GL.ready) return true;
    if (GL.failed) return false;
    try { if (window.__fxNoGL || /[?&]fxgl=off\b/i.test(location.search)) { setGlassFailed('测试开关 fxgl=off'); return false; } } catch (e) {}
    var canvas = $('lgStage');
    if (!canvas) { setGlassFailed('找不到液态玻璃画布'); return false; }
    GL.canvas = canvas;
    var gl = null;
    try { gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
    if (!gl) { setGlassFailed('当前浏览器 / 设备没有可用的 WebGL2'); return false; }
    GL.gl = gl;
    try {
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      GL.backend = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER) || 'WebGL2');
      GL.software = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(GL.backend);
    } catch (e) { GL.backend = 'WebGL2'; GL.software = false; }
    try {
      GL.progs = {
        scene: makeProg(gl, VS_FULL, FS_SCENE, 'scene'),
        blur: makeProg(gl, VS_FULL, FS_BLUR, 'blur'),
        copy: makeProg(gl, VS_FULL, FS_COPY, 'copy'),
        glass: makeProg(gl, VS_FULL, FS_GLASS, 'glass')
      };
      GL.vao = gl.createVertexArray();
      gl.bindVertexArray(GL.vao);
      var vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    } catch (err) {
      setGlassFailed('WebGL2 着色器初始化失败：' + (err && err.message || err));
      return false;
    }
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);
    GL.textCanvas = document.createElement('canvas');
    GL.W = 0; GL.H = 0; GL.targets = null;
    GL.ready = true; GL.contextLost = false; GL.failed = false;
    if (!resizeGlass()) return false;
    if (!GL.ready) return false;
    /* 不再创建任何定时器 / 逐帧循环：玻璃是静态画面，由事件按需调用 kick() 单帧重绘 */
    return true;
  }

  function onContextLost(ev) {
    try { ev.preventDefault(); } catch (e) {}
    GL.contextLost = true;
    if (GL.raf) { try { cancelAnimationFrame(GL.raf); } catch (e) {} GL.raf = 0; }
    if (document.body) { document.body.classList.remove('lg-on'); document.body.classList.add('lg-fallback'); }
    document.documentElement.classList.add('rd-fallback');
    GL.error = 'WebGL2 上下文丢失';
    paintSettings();
  }
  function onContextRestored() {
    GL.contextLost = false; GL.failed = false; GL.ready = false; GL.progs = null; GL.targets = null; GL.textTex = null; GL.vao = null;
    if (render === 2) { GL.failed = false; if (initGlass()) { if (document.body) { document.body.classList.add('lg-on'); document.body.classList.remove('lg-fallback'); } document.documentElement.classList.remove('rd-fallback'); measureShapes(); kick(); } }
    paintSettings();
  }

  /* ---------- 形状测量：真实 DOM 控件的 getBoundingClientRect ---------- */
  function kindOf(el) {
    var cl = el.classList;
    if (cl.contains('stat-chip')) return 'chip';
    if (cl.contains('card')) return 'card';
    if (cl.contains('review-strip')) return 'strip';
    if (cl.contains('home-tip')) return 'tip';
    if (cl.contains('topbar')) return 'bar';
    if (cl.contains('tabs')) return 'tabs';
    return '';
  }
  function paramsFor(kind, h) {
    if (kind === 'card') return { tinted: 1, tint: 0.20, bevel: Math.min(40, h * 0.21), bend: 0.72, disp: 1.0, highlight: 1.06, milk: 0.05, shadowOff: 11, shadowBlur: 26, shadowStr: 0.21, tintA: [1.0, 0.985, 0.965], tintB: [0.995, 0.975, 0.945] };
    if (kind === 'strip') return { tinted: 1, tint: 0.20, bevel: Math.min(26, h * 0.38), bend: 0.78, disp: 1.0, highlight: 1.12, milk: 0.12, shadowOff: 7, shadowBlur: 18, shadowStr: 0.18, tintA: [1.0, 0.985, 0.965], tintB: [1.0, 0.945, 0.84] };
    if (kind === 'chip') return { tinted: 1, tint: 0.17, bevel: Math.min(14, h * 0.42), bend: 0.85, disp: 1.05, highlight: 1.16, milk: 0.22, shadowOff: 4, shadowBlur: 12, shadowStr: 0.14, tintA: [1.0, 0.985, 0.965], tintB: [0.985, 0.97, 0.94] };
    if (kind === 'tip') return { tinted: 1, tint: 0.16, bevel: Math.min(34, h * 0.17), bend: 0.68, disp: 0.9, highlight: 1.0, milk: 0.06, shadowOff: 8, shadowBlur: 22, shadowStr: 0.14, tintA: [1.0, 0.985, 0.965], tintB: [0.992, 0.975, 0.945] };
    if (kind === 'bar') return { tinted: 1, tint: 0.18, bevel: Math.min(16, h * 0.4), bend: 0.8, disp: 1.05, highlight: 1.16, milk: 0.15, shadowOff: 5, shadowBlur: 16, shadowStr: 0.16, tintA: [1.0, 0.985, 0.965], tintB: [0.985, 0.975, 0.955] };
    return { tinted: 1, tint: 0.18, bevel: Math.min(16, h * 0.42), bend: 0.8, disp: 1.05, highlight: 1.16, milk: 0.15, shadowOff: 5, shadowBlur: 16, shadowStr: 0.16, tintA: [1.0, 0.985, 0.965], tintB: [0.955, 0.972, 1.0] };
  }
  function measureShapes() {
    if (!GL.ready) return GL.shapes;
    var out = [], W = GL.W, H = GL.H, sc = GL.scale, cssH = GL.cssH;
    var els = $$('.stat-chip,.card,.review-strip,.home-tip,.topbar,.tabs');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var view = el.closest ? el.closest('.view') : null;
      if (view && !view.classList.contains('active')) continue;
      if (!el.getClientRects().length) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) continue;
      if (r.bottom < -60 || r.top > cssH + 60) continue;
      var kind = kindOf(el); if (!kind) continue;
      var x = r.left, y = r.top, w = r.width, h = r.height;
      if (kind === 'bar') {
        var padL = parseFloat(getComputedStyle(el).paddingLeft) || 0;
        if (padL > 20) { x += padL; w -= padL; }
        if (w < 40) continue;
      }
      var cs = getComputedStyle(el);
      var rad = parseFloat(cs.borderTopLeftRadius) || 0;
      rad = Math.min(rad, w / 2, h / 2);
      if (kind === 'bar') rad = Math.min(18, h / 2);
      if (kind === 'tabs') rad = Math.min(h / 2, 26);
      if (kind === 'chip') rad = Math.min(h / 2, w / 2);
      var p = paramsFor(kind, h);
      var padCss = p.shadowBlur * 2.4 + p.shadowOff + 8 * sc;
      out.push({
        kind: kind, el: el,
        x: Math.round(x * sc), y: Math.round(y * sc), w: Math.round(w * sc), h: Math.round(h * sc),
        radius: Math.round(rad * sc), bevel: Math.round(Math.min(p.bevel, h * 0.5) * sc * 100) / 100,
        bend: p.bend, disp: p.disp, tint: p.tint, tinted: p.tinted, highlight: p.highlight,
        shadowOff: Math.round(p.shadowOff * sc * 100) / 100, shadowBlur: Math.round(p.shadowBlur * sc * 100) / 100,
        shadowStr: p.shadowStr, milk: p.milk, tintA: p.tintA, tintB: p.tintB, pad: padCss
      });
    }
    GL.shapes = out;
    var sig = out.map(function (s) { return s.kind + ':' + s.x + ',' + s.y + ',' + s.w + ',' + s.h; }).join('|');
    GL.shapesDirty = (sig !== GL.shapeSig);
    GL.shapeSig = sig;
    return out;
  }

  /* ---------- 渲染：场景 → 半分辨率高斯 → 锐利场景铺底 → 逐形状液态玻璃 ---------- */
  function renderGlass() {
    var gl = GL.gl; if (!gl || !GL.ready || GL.contextLost || !GL.progs || !GL.targets) return;
    var W = GL.W, H = GL.H, sc = GL.scale, P = GL.progs, T = GL.targets;
    gl.bindVertexArray(GL.vao);
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);

    /* ① 场景 → sceneTex */
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.scene.fbo);
    gl.viewport(0, 0, W, H);
    gl.useProgram(P.scene.p);
    bindTex(0, GL.textTex);
    gl.uniform1i(loc(P.scene, 'uText'), 0);
    gl.uniform1f(loc(P.scene, 'uAspect'), W / H);
    gl.uniform1f(loc(P.scene, 'uTime'), GL.time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    /* ② 半分辨率可分离高斯：scene → blurA（横）→ blurB（纵） */
    var bw = GL.bw, bh = GL.bh, sigma = 2.4 * sc * 0.5;
    gl.useProgram(P.blur.p);
    gl.uniform1i(loc(P.blur, 'uTex'), 0);
    gl.uniform2f(loc(P.blur, 'uTexel'), 1 / bw, 1 / bh);
    gl.uniform1f(loc(P.blur, 'uSigma'), sigma);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.blurA.fbo);
    gl.viewport(0, 0, bw, bh);
    bindTex(0, T.scene.tex);
    gl.uniform2f(loc(P.blur, 'uDir'), 1, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.blurB.fbo);
    gl.viewport(0, 0, bw, bh);
    bindTex(0, T.blurA.tex);
    gl.uniform2f(loc(P.blur, 'uDir'), 0, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    /* ③ 锐利场景铺满屏幕（玻璃外保持清晰） */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(P.copy.p);
    gl.uniform1i(loc(P.copy, 'uTex'), 0);
    bindTex(0, T.scene.tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    /* ④ 逐个形状画液态玻璃（磨砂背板 blurB） */
    var shapes = GL.shapes;
    if (shapes.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(P.glass.p);
      bindTex(0, T.blurB.tex);
      gl.uniform1i(loc(P.glass, 'uBack'), 0);
      gl.uniform2f(loc(P.glass, 'uRes'), W, H);
      gl.uniform1f(loc(P.glass, 'uScale'), sc);
      for (var i = 0; i < shapes.length; i++) {
        var q = shapes[i], pad = q.pad * sc;
        var sx0 = Math.max(0, Math.floor(q.x - pad));
        var sy0 = Math.max(0, Math.floor(H - q.y - q.h - pad));
        var sx1 = Math.min(W, Math.ceil(q.x + q.w + pad));
        var sy1 = Math.min(H, Math.ceil(H - q.y + pad));
        if (sx1 <= sx0 || sy1 <= sy0) continue;
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(sx0, sy0, sx1 - sx0, sy1 - sy0);
        gl.uniform4f(loc(P.glass, 'uRect'), q.x, q.y, q.w, q.h);
        gl.uniform1f(loc(P.glass, 'uRadius'), q.radius);
        gl.uniform1f(loc(P.glass, 'uBevel'), q.bevel);
        gl.uniform1f(loc(P.glass, 'uBend'), q.bend);
        gl.uniform1f(loc(P.glass, 'uDisp'), q.disp);
        gl.uniform1f(loc(P.glass, 'uMilk'), q.milk);
        gl.uniform1f(loc(P.glass, 'uTint'), q.tint);
        gl.uniform1f(loc(P.glass, 'uTinted'), q.tinted);
        gl.uniform1f(loc(P.glass, 'uHighlight'), q.highlight);
        gl.uniform1f(loc(P.glass, 'uShadowOff'), q.shadowOff);
        gl.uniform1f(loc(P.glass, 'uShadowBlur'), q.shadowBlur);
        gl.uniform1f(loc(P.glass, 'uShadowStr'), q.shadowStr);
        gl.uniform3f(loc(P.glass, 'uTintA'), q.tintA[0], q.tintA[1], q.tintA[2]);
        gl.uniform3f(loc(P.glass, 'uTintB'), q.tintB[0], q.tintB[1], q.tintB[2]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
    GL.renderCount++;
    try { GL.glErr = gl.getError(); } catch (e) {}
  }

  /* ---------- 按需单帧重绘（禁止逐帧实时刷新）----------
     与「网页液态玻璃」工程定稿的 live=false 一致：GL.time 永远停在 0，
     不推进时间、不挂常驻 rAF、不挂定时器。kick() 只在有事发生时请求一帧：
     切换页面/标签、滚动、窗口或字体/布局变化；画完这一帧就停，静止时零重绘。 */
  function kick() {
    if (!GL.ready || !GL.active || GL.contextLost) return;
    if (GL.raf) return;
    GL.raf = requestAnimationFrame(renderOnDemand);
  }
  function renderOnDemand() {
    GL.raf = 0;
    if (!GL.ready || !GL.active || GL.contextLost || !GL.gl) return;
    if (document.hidden) return;
    measureShapes();
    renderGlass();
    GL.frames++;
  }

  /* ============================================================
     三、国风氛围粒子（动效 丰富）
     ============================================================ */
  var AMB = { canvas: null, ctx: null, w: 0, h: 0, dpr: 1, parts: [], raf: 0, last: 0, on: false, time: 0 };
  var GLYPHS = ['诗', '书', '墨', '韵', '读', '写', '文', '语'];
  function resizeAmbient() {
    var c = AMB.canvas; if (!c) return;
    var w = window.innerWidth || 390, h = window.innerHeight || 640;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (AMB.w === w && AMB.h === h && AMB.dpr === dpr) return;
    AMB.w = w; AMB.h = h; AMB.dpr = dpr;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    AMB.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function seedAmbient() {
    var w = AMB.w, h = AMB.h, parts = [];
    var compact = w < 640;
    var nMote = compact ? 10 : 18, nPetal = compact ? 6 : 12, nGlyph = compact ? 3 : 6;
    var moteCols = ['224,122,63', '217,164,65', '61,122,92', '107,91,149', '63,111,159'];
    var petalCols = ['232,124,98', '240,170,88', '214,140,170', '130,180,150'];
    var i;
    for (i = 0; i < nMote; i++) parts.push({ type: 0, x: rnd(0, w), y: rnd(0, h), r: rnd(1.2, 3.2), vx: rnd(-9, 5), vy: rnd(-16, -5), c: pickOne(moteCols), a: rnd(.22, .5), tw: rnd(0, 6.28) });
    for (i = 0; i < nPetal; i++) parts.push({ type: 1, x: rnd(0, w), y: rnd(-h * 0.2, h), w: rnd(6, 12), h: rnd(4, 7), vx: rnd(-16, -4), vy: rnd(10, 24), rot: rnd(0, 6.28), vr: rnd(-.7, .7), sway: rnd(0, 6.28), c: pickOne(petalCols), a: rnd(.22, .46) });
    for (i = 0; i < nGlyph; i++) parts.push({ type: 2, ch: pickOne(GLYPHS), x: rnd(w * 0.06, w * 0.94), y: rnd(h * 0.1, h * 0.96), size: rnd(compact ? 34 : 46, compact ? 64 : 92), vx: rnd(-5, 4), vy: rnd(-9, -3), rot: rnd(-.25, .25), vr: rnd(-.06, .06), a: rnd(.05, .105) });
    AMB.parts = parts;
  }
  function syncAmbient() {
    var on = effMotion() >= 3;
    var c = $('fxAmbient'); if (!c) return;
    if (!on) {
      if (AMB.raf) { try { cancelAnimationFrame(AMB.raf); } catch (e) {} AMB.raf = 0; }
      AMB.on = false;
      if (AMB.ctx) AMB.ctx.clearRect(0, 0, c.width, c.height);
      return;
    }
    if (AMB.on) return;
    AMB.canvas = c; AMB.ctx = c.getContext('2d');
    AMB.w = 0; AMB.h = 0; AMB.on = true; AMB.last = 0;
    resizeAmbient(); seedAmbient();
    AMB.raf = requestAnimationFrame(ambientTick);
  }
  function ambientTick(ts) {
    AMB.raf = 0;
    if (!AMB.on || effMotion() < 3) return;
    if (document.hidden) return;
    var dt = AMB.last ? Math.min(0.05, Math.max(0, (ts - AMB.last) / 1000)) : 0;
    AMB.last = ts; AMB.time += dt;
    var ctx = AMB.ctx, w = AMB.w, h = AMB.h, t = AMB.time;
    ctx.clearRect(0, 0, w, h);
    var parts = AMB.parts;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += (p.vx + (p.type === 1 ? Math.sin(t * 0.7 + p.sway) * 9 : 0)) * dt;
      p.y += p.vy * dt;
      if (p.type === 1) p.rot += p.vr * dt; else if (p.type === 2) p.rot += p.vr * dt;
      if (p.y < -90) { p.y = h + 60; p.x = rnd(0, w); }
      if (p.type === 1 && p.y > h + 40) { p.y = rnd(-80, -20); p.x = rnd(0, w); }
      if (p.x < -70) p.x = w + 60; else if (p.x > w + 70) p.x = -60;
      if (p.type === 0) {
        var tw = 0.72 + 0.28 * Math.sin(t * 1.6 + p.tw);
        ctx.beginPath(); ctx.fillStyle = 'rgba(' + p.c + ',' + (p.a * 0.22 * tw).toFixed(3) + ')'; ctx.arc(p.x, p.y, p.r * 2.5, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.fillStyle = 'rgba(' + p.c + ',' + (p.a * tw).toFixed(3) + ')'; ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      } else if (p.type === 1) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + Math.sin(t * 0.9 + p.sway) * 0.35);
        ctx.beginPath(); ctx.fillStyle = 'rgba(' + p.c + ',' + p.a.toFixed(3) + ')';
        ctx.ellipse(0, 0, p.w, p.h, 0, 0, 6.2832); ctx.fill(); ctx.restore();
      } else {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + Math.sin(t * 0.35 + i) * 0.12);
        ctx.font = '700 ' + p.size.toFixed(1) + 'px ' + KAI;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(92,58,34,' + p.a.toFixed(3) + ')';
        ctx.fillText(p.ch, 0, 0); ctx.restore();
      }
    }
    AMB.raf = requestAnimationFrame(ambientTick);
  }

  /* ============================================================
     四、礼花 / 答对火花
     ============================================================ */
  var CONF = { canvas: null, ctx: null, w: 0, h: 0, dpr: 1, parts: [], raf: 0, last: 0, stats: { bursts: 0, pieces: 0 } };
  var CONF_COLORS = ['#c3472f', '#e07a3f', '#d9a441', '#3d7a5c', '#6b5b95', '#e99ab5', '#5b9bd5'];
  function confettiCtx() {
    if (!CONF.canvas) {
      CONF.canvas = $('fxConfetti');
      if (!CONF.canvas) return null;
      CONF.ctx = CONF.canvas.getContext('2d');
    }
    var w = window.innerWidth || 390, h = window.innerHeight || 640;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (CONF.w !== w || CONF.h !== h || CONF.dpr !== dpr) {
      CONF.w = w; CONF.h = h; CONF.dpr = dpr;
      CONF.canvas.width = Math.round(w * dpr); CONF.canvas.height = Math.round(h * dpr);
      CONF.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return CONF.ctx;
  }
  function pushConfetti(x, y, n, mode) {
    if (effMotion() < 3 || REDUCED) return 0;
    if (!confettiCtx()) return 0;
    if (CONF.parts.length > 240) CONF.parts.splice(0, CONF.parts.length - 200);
    var count = n || (mode === 'spark' ? 10 : 80);
    for (var i = 0; i < count; i++) {
      var ang, sp;
      if (mode === 'spark') { ang = rnd(0, 6.2832); sp = rnd(90, 300); }
      else if (mode === 'soft') { ang = rnd(-2.5, -0.65); sp = rnd(120, 420); }
      else { ang = rnd(-2.5, -0.65); sp = rnd(180, 640); }
      CONF.parts.push({
        x: x + rnd(-8, 8), y: y + rnd(-6, 6),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        g: mode === 'spark' ? 520 : 760, drag: 0.992,
        rot: rnd(0, 6.28), vr: rnd(-9, 9),
        w: mode === 'spark' ? rnd(3, 6) : rnd(5, 11), h: mode === 'spark' ? rnd(3, 6) : rnd(3, 7),
        c: pickOne(CONF_COLORS), life: mode === 'spark' ? rnd(.45, .8) : rnd(1.25, 2.2), age: 0,
        shape: Math.random() < 0.32 ? 'dot' : 'piece', phase: rnd(0, 6.28)
      });
    }
    CONF.canvas.style.display = 'block';
    CONF.stats.bursts++; CONF.stats.pieces += count;
    if (!CONF.raf) { CONF.last = 0; CONF.raf = requestAnimationFrame(confettiTick); }
    return count;
  }
  function confettiTick(ts) {
    CONF.raf = 0;
    if (!CONF.ctx) return;
    var dt = CONF.last ? Math.min(0.04, Math.max(0, (ts - CONF.last) / 1000)) : 0.016;
    CONF.last = ts;
    var ctx = CONF.ctx, w = CONF.w, h = CONF.h;
    ctx.clearRect(0, 0, w, h);
    var parts = CONF.parts, keep = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.age += dt;
      if (p.age >= p.life || p.y > h + 30) continue;
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      var fade = Math.max(0, Math.min(1, (p.life - p.age) / 0.45));
      ctx.save(); ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      if (p.shape === 'dot') { ctx.beginPath(); ctx.arc(0, 0, p.w * 0.45, 0, 6.2832); ctx.fill(); }
      else { ctx.scale(1, 0.55 + 0.45 * Math.sin(p.age * 11 + p.phase)); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      ctx.restore();
      keep.push(p);
    }
    CONF.parts = keep;
    if (keep.length) { CONF.raf = requestAnimationFrame(confettiTick); }
    else { try { CONF.canvas.style.display = 'none'; } catch (e) {} CONF.last = 0; }
  }
  function celebrateBig() {
    var w = window.innerWidth || 390, h = window.innerHeight || 640;
    var a = pushConfetti(w * 0.5, h * 0.24, 78, 'rain');
    var b = pushConfetti(w * 0.12, h * 0.32, 26, 'soft');
    var c = pushConfetti(w * 0.88, h * 0.32, 26, 'soft');
    return a + b + c;
  }
  function celebrateSoft(x, y) { return pushConfetti(x, y, 36, 'soft'); }
  function sparkAt(x, y, n) { return pushConfetti(x, y, n || 10, 'spark'); }

  /* ============================================================
     五、交互反馈：涟漪、答对火花、鼠标 3D 倾斜、DOM 变化礼花
     ============================================================ */
  var lastCelebrateAt = 0;
  /* 涟漪从原来的 .btn 扩到全站主要可点控件，让按压反馈覆盖更广 */
  var RIPPLE_SEL = '.btn,.card,.review-strip,.home-guide,.side-item,.side-close,.back-btn,.tab,.stab,.chip,.opt,.jy-opt,.pk-opt,.pkb-tool,.tile,.char-cell,.poem-card,.jy-quick,.jy-wordchip,.jy-lchip,.jy-type,.jy-link,.jy-qrow,.jy-modebar button,.rv-wchar,.link-danger,.music-toggle,.music-pl-open,.mnav,.pl-item,.dt-switch button,.tpin-pad button,.tpin-btns .btn';
  function bindRipple() {
    document.addEventListener('pointerdown', function (e) {
      if (effMotion() < 2) return;
      var t = e.target;
      var btn = t && t.closest ? t.closest(RIPPLE_SEL) : null;
      if (!btn || btn.disabled) return;
      var r = btn.getBoundingClientRect();
      var d = Math.max(r.width, r.height) * 2.1;
      if (!d) return;
      var sp = document.createElement('span');
      sp.className = 'fx-ripple';
      sp.style.width = sp.style.height = d + 'px';
      sp.style.left = (e.clientX - r.left - d / 2) + 'px';
      sp.style.top = (e.clientY - r.top - d / 2) + 'px';
      btn.classList.add('fx-ripple-host');
      btn.appendChild(sp);
      setTimeout(function () {
        if (sp.parentNode) sp.parentNode.removeChild(sp);
        if (!btn.querySelector('.fx-ripple')) btn.classList.remove('fx-ripple-host');
      }, 680);
    }, { passive: true });
    document.addEventListener('click', function (e) {
      if (effMotion() < 3) return;
      var t = e.target;
      var opt = t && t.closest ? t.closest('.opt') : null;
      if (!opt) return;
      setTimeout(function () {
        if (!opt.classList.contains('correct')) return;
        var r = opt.getBoundingClientRect();
        sparkAt(r.left + r.width / 2, r.top + r.height / 2, 12);
      }, 140);
    }, true);
  }
  function initTilt() {
    $$('.card').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        if (effMotion() < 3 || document.body.classList.contains('lg-on')) return;
        var r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        var py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
        card.style.setProperty('--fx-rx', ((0.5 - py) * 4.5).toFixed(2) + 'deg');
        card.style.setProperty('--fx-ry', ((px - 0.5) * 5.5).toFixed(2) + 'deg');
        card.style.setProperty('--fx-mx', (px * 100).toFixed(1) + '%');
        card.style.setProperty('--fx-my', (py * 100).toFixed(1) + '%');
      });
      card.addEventListener('pointerleave', function () {
        card.style.setProperty('--fx-rx', '0deg');
        card.style.setProperty('--fx-ry', '0deg');
      });
    });
  }
  function checkResultCelebrate(root) {
    if (effMotion() < 3 || REDUCED) return;
    var box = null;
    try {
      if (root.matches && root.matches('.jy-result-box')) box = root;
      else if (root.querySelector) box = root.querySelector('.jy-result-box');
    } catch (e) {}
    if (!box) return;
    if (box.classList.contains('mid') || box.classList.contains('low')) return;
    var scEl = box.querySelector('.jy-score');
    var val = parseInt((scEl ? scEl.textContent : '').replace(/[^\d]/g, ''), 10) || 0;
    if (val < 85) return;
    var now = Date.now();
    if (now - lastCelebrateAt < 1700) return;
    lastCelebrateAt = now;
    celebrateBig();
  }
  function initObservers() {
    var app = $('app'); if (!app || !window.MutationObserver) return;
    var mo = new MutationObserver(function (muts) {
      if (effMotion() >= 3) {
        for (var i = 0; i < muts.length; i++) {
          var added = muts[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var n = added[j]; if (!n || n.nodeType !== 1) continue;
            checkResultCelebrate(n);
            var soft = null;
            try {
              if (n.matches && (n.matches('.round-summary') || n.matches('.trace-done'))) soft = n;
              else if (n.querySelector) soft = n.querySelector('.round-summary,.trace-done');
            } catch (e) {}
            if (soft && Date.now() - lastCelebrateAt > 1700) {
              lastCelebrateAt = Date.now();
              var r = soft.getBoundingClientRect();
              celebrateSoft(r.left + r.width / 2, r.top + Math.min(r.height * 0.35, 160));
            }
          }
        }
      }
      /* 按需重绘：只有页面内容/类名/布局真的变了才请求一帧；液态选片自己的镜片节点与动画类不算 */
      if (GL.ready && GL.active) {
        var relevant = false;
        for (var mi = 0; mi < muts.length && !relevant; mi++) {
          var mu = muts[mi];
          if (mu.type === 'attributes') {
            var mt = mu.target;
            if (mt && mt.classList && (mt.classList.contains('lg-pill-lens') || mt.classList.contains('lg-pill-moving'))) continue;
            relevant = true;
          } else if (mu.type === 'childList') {
            var lists = [mu.addedNodes, mu.removedNodes];
            for (var li = 0; li < lists.length && !relevant; li++) {
              for (var ni = 0; ni < lists[li].length; ni++) {
                var node = lists[li][ni];
                if (node && node.nodeType === 1) {
                  if (!node.classList || !node.classList.contains('lg-pill-lens')) { relevant = true; break; }
                }
              }
            }
          }
        }
        if (relevant) kick();
      }
    });
    try { mo.observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); } catch (e) {}
  }

  /* ============================================================
     六、套用设置：写 html 类、更新说明、开关各渲染层
     ============================================================ */
  function glassNote() {
    if (render !== 2) return RENDER_NOTES[render] || RENDER_NOTES[0];
    if (document.body && document.body.classList.contains('lg-on')) {
      return '液态玻璃：WebGL2 按需折射（套用「网页液态玻璃」工程的着色器与光学配方）。不逐帧刷新——只在切换页面、滚动、窗口或布局变化时重绘一次，静止时不耗电。' + (GL.software ? '当前检测到软件渲染，已自动降低内部清晰度。' : '');
    }
    if (GL.failed) return '液态玻璃：这台设备暂时用不了（' + (GL.error || 'WebGL2 不可用') + '），已自动退回「高级」渲染，其余功能不受影响。';
    return RENDER_NOTES[2];
  }
  function paintSettings() {
    $$('#setMotion button').forEach(function (b) { var on = Number(b.dataset.v) === motion; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $$('#setRender button').forEach(function (b) { var on = Number(b.dataset.v) === render; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    var mn = $('setMotionNote');
    if (mn) mn.textContent = (MOTION_NOTES[motion] || '') + (REDUCED ? ' 系统已开启「减少动态效果」，动画会自动停用。' : '');
    var rn = $('setRenderNote');
    if (rn) rn.textContent = glassNote();
  }
  function writeClasses() {
    var root = document.documentElement, body = document.body;
    if (!root) return;
    for (var i = 0; i <= 3; i++) root.classList.toggle('fx-' + i, i === motion);
    for (var r = 0; r <= 2; r++) root.classList.toggle('rd-' + r, r === render);
    root.classList.toggle('fx-reduced', REDUCED);
    root.setAttribute('data-fx', String(motion));
    root.setAttribute('data-render', String(render));
    root.setAttribute('data-fx-active', String(effMotion()));
    if (render !== 2 && body) { body.classList.remove('lg-on', 'lg-fallback'); root.classList.remove('rd-fallback'); }
  }
  function syncGlass() {
    if (render !== 2) {
      GL.active = false;
      if (GL.raf) { try { cancelAnimationFrame(GL.raf); } catch (e) {} GL.raf = 0; }
      if (document.body) document.body.classList.remove('lg-on', 'lg-fallback');
      document.documentElement.classList.remove('rd-fallback');
      if (GL.canvas) { try { GL.canvas.style.display = 'none'; } catch (e) {} }
      return;
    }
    if (GL.failed) {
      if (document.body) { document.body.classList.remove('lg-on'); document.body.classList.add('lg-fallback'); }
      document.documentElement.classList.add('rd-fallback');
      if (GL.canvas) { try { GL.canvas.style.display = 'none'; } catch (e) {} }
      return;
    }
    if (!GL.ready) { if (!initGlass()) return; }
    GL.active = true;
    if (GL.canvas) { try { GL.canvas.style.display = 'block'; } catch (e) {} }
    if (document.body) { document.body.classList.add('lg-on'); document.body.classList.remove('lg-fallback'); }
    document.documentElement.classList.remove('rd-fallback');
    if (resizeGlass()) { GL.shapeSig = ''; measureShapes(); kick(); }
  }
  function apply() {
    readState();
    writeClasses();
    syncGlass();
    syncAmbient();
    paintSettings();
    if (window.ywGlassMotion && window.ywGlassMotion.sync) window.ywGlassMotion.sync();
    if (GL.ready && GL.active) { GL.lastMeasure = 0; measureShapes(); kick(); }
  }
  function setMotion(v) {
    var nv = clamp(v, 0, 3, motion);
    if (typeof state !== 'undefined' && state) { state.motion = nv; if (typeof saveState === 'function') saveState(); }
    motion = nv;
    apply();
  }
  function setRender(v) {
    var nv = clamp(v, 0, 2, render);
    if (typeof state !== 'undefined' && state) { state.render = nv; if (typeof saveState === 'function') saveState(); }
    render = nv;
    apply();
    if (nv === 2) {
      if (document.body.classList.contains('lg-on')) { if (typeof toast === 'function') toast('液态玻璃渲染已开启', 2200); }
      else if (GL.failed) { if (typeof toast === 'function') toast('这台设备用不了 WebGL2，已自动改用高级渲染', 2800); }
    }
  }

  /* ---------- 尺寸 / 滚动 / 可见性 ---------- */
  var resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (GL.ready && GL.active) {
        if (resizeGlass()) { GL.shapeSig = ''; measureShapes(); GL.lastMeasure = 0; kick(); }
      }
      if (AMB.on) { AMB.w = 0; resizeAmbient(); }
    }, 120);
  }
  function onScroll() {
    if (!GL.ready || !GL.active) return;
    kick();
  }
  function onVis() {
    if (document.hidden) return;
    if (GL.ready && GL.active) kick();
    if (AMB.on && !AMB.raf) { AMB.last = 0; AMB.raf = requestAnimationFrame(ambientTick); }
  }

  /* ============================================================
     七、初始化与对外接口
     ============================================================ */
  function initFx() {
    readState();
    writeClasses();
    var sm = $('setMotion'), sr = $('setRender');
    if (sm) sm.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('button') : null; if (b && b.dataset.v !== undefined) setMotion(Number(b.dataset.v)); });
    if (sr) sr.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('button') : null; if (b && b.dataset.v !== undefined) setRender(Number(b.dataset.v)); });
    bindRipple(); initTilt(); initObservers();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    /* 入场/切换动画结束、位置稳定后，按需补画一帧让玻璃贴合最终位置 */
    document.addEventListener('animationend', function (e) {
      if (GL.ready && GL.active && e.target && e.target.closest && e.target.closest('#app')) kick();
    }, true);
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () { if (GL.ready) { paintSceneText(); kick(); } }).catch(function () {});
    }
    apply();
  }

  function snapshot() {
    return {
      motion: motion, render: render, effectiveMotion: effMotion(), reduced: REDUCED,
      glass: {
        ready: GL.ready, failed: GL.failed, active: GL.active, error: GL.error, backend: GL.backend, software: GL.software,
        scale: GL.scale, width: GL.W, height: GL.H, cssW: GL.cssW, cssH: GL.cssH,
        mode: 'on-demand', realtime: false, timer: GL.timer, rafPending: !!GL.raf,
        time: Math.round(GL.time * 1000) / 1000, frames: GL.frames, renderCount: GL.renderCount, glErr: GL.glErr,
        shapes: GL.shapes.map(function (s) { return { kind: s.kind, x: s.x, y: s.y, w: s.w, h: s.h, bevel: s.bevel, tint: s.tint, tinted: s.tinted }; })
      },
      ambient: { on: AMB.on, count: AMB.parts.length, time: Math.round(AMB.time * 1000) / 1000 },
      confetti: { bursts: CONF.stats.bursts, pieces: CONF.stats.pieces, alive: CONF.parts.length }
    };
  }

  window.ywFx = {
    apply: apply, paintSettings: paintSettings, setMotion: setMotion, setRender: setRender,
    getState: snapshot,
    celebrate: celebrateBig, sparkAt: sparkAt,
    glass: {
      getState: function () { return snapshot().glass; },
      measure: function () { return measureShapes(); },
      renderOnce: function () { if (GL.ready && GL.active) { measureShapes(); renderGlass(); } return snapshot().glass; },
      retry: function () { GL.failed = false; GL.ready = false; apply(); return snapshot().glass; }
    },
    _internal: { GL: GL, AMB: AMB, CONF: CONF }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initFx); else initFx();
})();
