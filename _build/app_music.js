/* ============================================================
   🎵 背景音乐播放器（按数学站台同款交互，内嵌 m4a 原曲，离线可用）
   - 曲目：MUSIC_BANK 由 build.js 从 _build/music/*.m4a 生成，第一首《清平乐》
   - 进入站台自动播放；浏览器拦截自动播放时，等第一次点按/按键后补启动
   - 设置弹窗里：播放/停止、上一首/下一首、曲名与序号、音量（记忆到本地）
   - 播放中 body.music-on：左上角图标与侧边栏「站台设置」出现音乐波纹（见 style_music.css）
   - 对外验收接口 window.ywMusic（别名 __YW_MUSIC__）：{tracks,state,next,prev,step,play,pause}
   ============================================================ */
'use strict';
(function () {
  if (typeof document === 'undefined') return;
  var BANK = (typeof MUSIC_BANK !== 'undefined' && Array.isArray(MUSIC_BANK)) ? MUSIC_BANK : [];
  var LS_MUSIC = 'ywMusicOff.v1';
  var LS_TRACK = 'ywMusicTrack.v1';
  var LS_VOL = 'ywMusicVol.v1';
  var VOL_DEFAULT = 30;
  var $ = function (id) { return document.getElementById(id); };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var bgm = $('bgm');
  if (!bgm) {
    bgm = document.createElement('audio');
    bgm.id = 'bgm';
    bgm.preload = 'auto';
    bgm.setAttribute('playsinline', '');
    document.body.appendChild(bgm);
  }
  var musicBtn = $('musicBtn'), musicHint = $('musicHint'), volInput = $('musicVol'), volLab = $('volLab'), nameEl = $('musicName');
  var musicOff = lsGet(LS_MUSIC, '0') === '1';
  var vol = parseFloat(lsGet(LS_VOL, String(VOL_DEFAULT)));
  if (isNaN(vol)) vol = VOL_DEFAULT;
  vol = Math.max(0, Math.min(100, vol));

  var trackIdx = 0;
  (function () {
    var t = parseInt(lsGet(LS_TRACK, '0'), 10);
    if (!isNaN(t) && t >= 0 && t < BANK.length) trackIdx = t;
  })();

  var gestureArmed = false, starts = 0, loadCount = 0, endedCount = 0, gestureCount = 0;
  /* 朗读 / 听写 / 考试内容 / 录音回放出声时自动静音背景音乐，结束后自动恢复 */
  var ducked = false, resumeAfterContent = false, resumeTimer = null, duckCount = 0, resumeCount = 0;
  function trackSrc(i) {
    var t = BANK[i];
    return 'data:' + (t.mime || 'audio/mp4') + ';base64,' + t.b64;
  }
  function paintTrack() {
    if (!nameEl) return;
    var t = BANK[trackIdx];
    nameEl.textContent = t ? (t.name + ' · ' + (trackIdx + 1) + '/' + BANK.length) : '—';
    nameEl.title = t ? t.name : '';
  }
  function loadTrack(i, autoplay) {
    if (!BANK.length) return;
    trackIdx = ((i % BANK.length) + BANK.length) % BANK.length;
    bgm.src = trackSrc(trackIdx);
    lsSet(LS_TRACK, String(trackIdx));
    loadCount++;
    paintTrack();
    if (autoplay) {
      try { var p = bgm.play(); if (p && p.catch) p.catch(armGestureStart); } catch (e) { armGestureStart(); }
    }
  }
  function paintMusic() {
    var playing = !bgm.paused && !bgm.ended;
    if (musicBtn) {
      musicBtn.classList.toggle('off', !playing);
      musicBtn.classList.toggle('ducked', !!ducked);
      var ico = musicBtn.querySelector('.mt-ico');
      if (ico) ico.textContent = playing ? '🎵' : '🔇';
      musicBtn.title = playing ? '音乐播放中，点击停止' : (ducked ? '正在播放朗读/听力内容，背景音乐已自动静音，读完后自动恢复；点击可彻底关闭音乐' : '音乐已停止，点击继续播放');
      musicBtn.setAttribute('aria-label', playing ? '停止背景音乐' : (ducked ? '朗读中已自动静音，点击彻底关闭背景音乐' : '继续播放背景音乐'));
      musicBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    }
    if (musicHint) musicHint.textContent = playing ? '播放中' : (ducked ? '朗读静音' : '已停止');
    document.body.classList.toggle('music-on', playing);
    document.body.classList.toggle('music-ducked', !!ducked);
  }

  /* ---------- 朗读 / 听力 / 录音回放自动静音音乐 ---------- */
  function contentActive() {
    var a = $('ttsAudio'), b = $('recAudio');
    if (a && !a.paused && !a.ended) return true;
    if (b && !b.paused && !b.ended) return true;
    return false;
  }
  function cancelResume() {
    if (resumeTimer) { try { clearTimeout(resumeTimer); } catch (e) {} resumeTimer = null; }
  }
  function duckForContent() {
    cancelResume();
    if (ducked) return;
    if (bgm.paused || bgm.ended) return;
    ducked = true; resumeAfterContent = true; duckCount++;
    try { bgm.pause(); } catch (e) {}
    paintMusic();
  }
  function scheduleResume(delay) {
    if (!ducked) return;
    cancelResume();
    resumeTimer = setTimeout(function () {
      resumeTimer = null;
      if (!ducked) return;
      if (contentActive()) return; /* 还在播放：等它的 ended/pause 再排一次 */
      var shouldResume = resumeAfterContent && !musicOff;
      ducked = false; resumeAfterContent = false;
      if (shouldResume) { resumeCount++; startMusic(); }
      paintMusic();
    }, delay || 260);
  }
  function bindContentAudio() {
    ['ttsAudio', 'recAudio'].forEach(function (id) {
      var a = $(id); if (!a) return;
      ['play', 'playing'].forEach(function (ev) {
        a.addEventListener(ev, function () { if (contentActive()) duckForContent(); });
      });
      ['ended', 'pause', 'emptied', 'abort', 'error'].forEach(function (ev) {
        a.addEventListener(ev, function () {
          if (resumeTimer) cancelResume();
          if (ducked && !contentActive()) scheduleResume(ev === 'ended' ? 240 : 320);
        });
      });
    });
  }
  function armGestureStart() {
    if (gestureArmed) return;
    gestureArmed = true;
    var once = function (ev) {
      document.removeEventListener('pointerdown', once, true);
      document.removeEventListener('keydown', once, true);
      gestureArmed = false;
      /* 第一次点按正好落在播放/停止按钮上时交给它的 click 处理，避免刚补启动又被这一次点击关掉 */
      var tg = ev && ev.target;
      if (ev && ev.type === 'pointerdown' && tg && tg.closest && tg.closest('#musicBtn')) return;
      startMusic();
    };
    document.addEventListener('pointerdown', once, true);
    document.addEventListener('keydown', once, true);
  }
  function startMusic() {
    if (musicOff) return;
    if (!BANK.length) return;
    try {
      var p = bgm.play();
      starts++;
      if (p && p.catch) p.catch(armGestureStart);
    } catch (e) { armGestureStart(); }
  }
  function stepTrack(d) {
    if (!BANK.length) return;
    var wasPlaying = !bgm.paused && !bgm.ended;
    loadTrack(trackIdx + d, false);
    if (wasPlaying) { try { var p = bgm.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    paintMusic();
  }

  bgm.volume = vol / 100;
  if (volInput) volInput.value = String(vol);
  if (volLab) volLab.textContent = vol + '%';
  bgm.addEventListener('play', paintMusic);
  bgm.addEventListener('pause', paintMusic);
  bgm.addEventListener('ended', function () { endedCount++; loadTrack(trackIdx + 1, true); });
  bindContentAudio();
  if (BANK.length) bgm.src = trackSrc(trackIdx);
  paintTrack();
  paintMusic();
  startMusic();

  var prevBtn = $('musicPrev'), nextBtn = $('musicNext');
  if (prevBtn) prevBtn.addEventListener('click', function () { stepTrack(-1); });
  if (nextBtn) nextBtn.addEventListener('click', function () { stepTrack(1); });
  if (musicBtn) {
    musicBtn.addEventListener('click', function () {
      if (ducked) {
        /* 朗读静音期间点按钮 = 彻底关闭背景音乐，读完也不再恢复 */
        cancelResume(); ducked = false; resumeAfterContent = false; musicOff = true;
      } else if (!bgm.paused) {
        try { bgm.pause(); } catch (e) {}
        musicOff = true;
      } else {
        musicOff = false;
        startMusic();
      }
      lsSet(LS_MUSIC, musicOff ? '1' : '0');
      paintMusic();
    });
  }
  if (volInput) {
    volInput.addEventListener('input', function () {
      var v = parseInt(volInput.value, 10);
      if (isNaN(v)) return;
      v = Math.max(0, Math.min(100, v));
      vol = v;
      bgm.volume = v / 100;
      if (volLab) volLab.textContent = v + '%';
      lsSet(LS_VOL, String(v));
    });
  }

  function state() {
    var t = BANK[trackIdx] || null;
    return {
      trackIdx: trackIdx, total: BANK.length, id: t ? t.id : '', name: t ? t.name : '', bytes: t ? t.bytes : 0,
      srcIsDataMp4: /^data:audio\/mp4;base64,[A-Za-z0-9+/]/.test(bgm.getAttribute('src') || ''),
      paused: bgm.paused, ended: bgm.ended, currentTime: Math.round((bgm.currentTime || 0) * 10) / 10,
      duration: isFinite(bgm.duration) ? Math.round(bgm.duration * 10) / 10 : null,
      volume: Math.round(bgm.volume * 100) / 100, musicOff: musicOff, btnOff: !!(musicBtn && musicBtn.classList.contains('off')),
      hint: musicHint ? musicHint.textContent : '', bodyMusicOn: document.body.classList.contains('music-on'),
      gestureArmed: gestureArmed, starts: starts, loads: loadCount, ended: endedCount,
      ducked: ducked, resumeAfterContent: resumeAfterContent, contentPlaying: contentActive(), duckCount: duckCount, resumeCount: resumeCount
    };
  }
  window.ywMusic = {
    tracks: BANK.map(function (t) { return t.name; }),
    state: state,
    next: function () { stepTrack(1); },
    prev: function () { stepTrack(-1); },
    step: function (d) { stepTrack(d === undefined ? 1 : d); },
    play: function () { cancelResume(); ducked = false; resumeAfterContent = false; musicOff = false; lsSet(LS_MUSIC, '0'); startMusic(); paintMusic(); },
    pause: function () { cancelResume(); ducked = false; resumeAfterContent = false; try { bgm.pause(); } catch (e) {} musicOff = true; lsSet(LS_MUSIC, '1'); paintMusic(); },
    audio: function () { return bgm; }
  };
  window.__YW_MUSIC__ = window.ywMusic;
})();
