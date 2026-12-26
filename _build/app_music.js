/* ============================================================
   🎵 背景音乐播放器 + 播放列表（外置 audio/bgm/*.m4a，按需加载，不内嵌 HTML）
   - 曲目：MUSIC_BANK 由 build.js 从 _build/music/*.m4a 生成并复制到网站根目录 audio/bgm/
   - 第一首《清平乐》；进入站台自动播放；浏览器拦截自动播放时，第一次点按/按键后补启动
   - 设置弹窗：播放/停止、上一首/下一首、曲名与序号、音量（默认 6%，调过之后记忆到本地）
   - 播放列表（侧边栏「音乐播放列表」或设置里的「📋 歌单」打开）：10 首全部列出，点哪首播哪首
   - 播放中 body.music-on：左上角图标与侧边栏「站台设置」出现音乐波纹（见 style_music.css）
   - 朗读 / 听写 / 考试朗读 / 录音回放出声时自动静音音乐，结束后自动恢复
   - 对外验收接口 window.ywMusic（别名 __YW_MUSIC__）
   ============================================================ */
'use strict';
(function () {
  if (typeof document === 'undefined') return;
  var BANK = (typeof MUSIC_BANK !== 'undefined' && Array.isArray(MUSIC_BANK)) ? MUSIC_BANK : [];
  var LS_MUSIC = 'ywMusicOff.v1';
  var LS_TRACK = 'ywMusicTrack.v1';
  var LS_VOL = 'ywMusicVol.v1';
  var VOL_DEFAULT = 6;
  var $ = function (id) { return document.getElementById(id); };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  var bgm = $('bgm');
  if (!bgm) {
    bgm = document.createElement('audio');
    bgm.id = 'bgm';
    bgm.preload = 'auto';
    bgm.setAttribute('playsinline', '');
    document.body.appendChild(bgm);
  }
  var musicBtn = $('musicBtn'), musicHint = $('musicHint'), volInput = $('musicVol'), volLab = $('volLab'), nameEl = $('musicName');
  var plMask = $('plMask'), plList = $('plList'), plNow = $('plNow'), plSub = $('plSub'), plClose = $('plClose');
  var musicListBtn = $('musicListBtn'), sidePlaylist = $('sidePlaylist'), sideMusicNow = $('sideMusicNow');
  var musicOff = lsGet(LS_MUSIC, '0') === '1';
  var vol = parseFloat(lsGet(LS_VOL, String(VOL_DEFAULT)));
  if (isNaN(vol)) vol = VOL_DEFAULT;
  vol = Math.max(0, Math.min(100, vol));

  var trackIdx = 0;
  (function () {
    var t = parseInt(lsGet(LS_TRACK, '0'), 10);
    if (!isNaN(t) && t >= 0 && t < BANK.length) trackIdx = t;
  })();

  var gestureArmed = false, starts = 0, loadCount = 0, endedCount = 0;
  /* 朗读 / 听写 / 考试内容 / 录音回放出声时自动静音背景音乐，结束后自动恢复 */
  var ducked = false, resumeAfterContent = false, resumeTimer = null, duckCount = 0, resumeCount = 0;
  var loadError = false, errorToastShown = false, plRendered = false;

  function trackSrc(i) {
    var t = BANK[i];
    return t ? (t.src || ('audio/bgm/' + t.id + '.m4a')) : '';
  }
  function renderPlaylist() {
    if (!plList || plRendered) return;
    plList.innerHTML = BANK.map(function (t, i) {
      return '<button type="button" class="pl-item" role="option" data-track="' + i + '" aria-selected="false">' +
        '<span class="pl-no">' + (i + 1) + '</span>' +
        '<span class="pl-main"><span class="pl-name">' + esc(t.name) + '</span><span class="pl-meta">' + esc(t.dur || '') + (i === 0 ? ' · 第一首' : '') + '</span></span>' +
        '<span class="pl-eq" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span class="pl-go" aria-hidden="true">▶</span>' +
        '</button>';
    }).join('');
    plRendered = true;
    if (plSub) plSub.textContent = '点一首歌就马上播放 · 共 ' + BANK.length + ' 首';
  }
  function paintPlaylist() {
    var playing = !bgm.paused && !bgm.ended;
    var t = BANK[trackIdx] || null;
    if (plList) {
      var items = plList.querySelectorAll('.pl-item');
      for (var i = 0; i < items.length; i++) {
        var on = i === trackIdx, rowPlaying = on && playing;
        items[i].classList.toggle('on', on);
        items[i].classList.toggle('playing', rowPlaying);
        items[i].setAttribute('aria-selected', on ? 'true' : 'false');
        var go = items[i].querySelector('.pl-go');
        if (go) go.textContent = rowPlaying ? '♪' : '▶';
      }
    }
    if (plNow) {
      if (!t) plNow.textContent = '暂无音乐';
      else if (playing) plNow.textContent = '正在播放：' + t.name + ' · ' + (trackIdx + 1) + '/' + BANK.length + (t.dur ? '（' + t.dur + '）' : '');
      else if (ducked) plNow.textContent = '朗读静音中：' + t.name + '（读完自动恢复）';
      else plNow.textContent = '已暂停：' + t.name + ' · ' + (trackIdx + 1) + '/' + BANK.length + (t.dur ? '（' + t.dur + '）' : '') + '（点歌名继续播放）';
    }
    if (sideMusicNow) {
      if (!t) sideMusicNow.textContent = '共 0 首';
      else if (playing) sideMusicNow.textContent = '正在播放：' + t.name + ' · 点开切歌';
      else if (ducked) sideMusicNow.textContent = '朗读静音中：' + t.name;
      else sideMusicNow.textContent = '共 ' + BANK.length + ' 首 · 点歌即播';
    }
  }
  function paintTrack() {
    if (nameEl) {
      var t = BANK[trackIdx];
      nameEl.textContent = t ? (t.name + ' · ' + (trackIdx + 1) + '/' + BANK.length) : '—';
      nameEl.title = t ? t.name : '';
    }
    paintPlaylist();
  }
  function loadTrack(i, autoplay) {
    if (!BANK.length) return;
    trackIdx = ((i % BANK.length) + BANK.length) % BANK.length;
    loadError = false;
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
    paintPlaylist();
  }

  /* ---------- 播放列表开关与点歌 ---------- */
  function openPlaylist() {
    if (!plMask) return;
    renderPlaylist();
    paintPlaylist();
    plMask.hidden = false;
    document.body.classList.add('pl-open');
    try { var cur = plList && plList.querySelector('.pl-item.on'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    try { if (plClose && plClose.focus) plClose.focus({ preventScroll: true }); } catch (e) {}
  }
  function closePlaylist() {
    if (!plMask) return;
    plMask.hidden = true;
    document.body.classList.remove('pl-open');
  }
  function stopContentForMusic() {
    ['ttsAudio', 'recAudio'].forEach(function (id) {
      var a = $(id); if (a && !a.paused) { try { a.pause(); } catch (e) {} }
    });
  }
  /* 直接切换到第 i 首并从头播放（播放列表点歌 / 外部调用） */
  function playIndex(i) {
    if (!BANK.length) return;
    i = Number(i); if (isNaN(i)) return;
    i = ((i % BANK.length) + BANK.length) % BANK.length;
    stopContentForMusic();
    cancelResume();
    ducked = false; resumeAfterContent = false; musicOff = false; lsSet(LS_MUSIC, '0');
    loadTrack(i, false);
    startMusic();
    paintMusic(); paintPlaylist();
  }
  /* 播放列表里点一行：点别的歌→切歌从头播；点正在播的当前歌→不重来；点已暂停的当前歌→继续播 */
  function chooseTrack(i) {
    if (!BANK.length) return;
    i = ((Number(i) % BANK.length) + BANK.length) % BANK.length;
    var playing = !bgm.paused && !bgm.ended;
    if (i === trackIdx && !ducked) {
      if (playing && !musicOff) { paintPlaylist(); return; }
      stopContentForMusic(); cancelResume();
      ducked = false; resumeAfterContent = false; musicOff = false; lsSet(LS_MUSIC, '0');
      if (bgm.ended || loadError || !bgm.getAttribute('src')) loadTrack(i, false);
      startMusic(); paintMusic(); paintPlaylist();
      return;
    }
    playIndex(i);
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
  bgm.addEventListener('error', function () {
    loadError = true;
    if (!errorToastShown) {
      errorToastShown = true;
      try { if (typeof toast === 'function') toast('背景音乐文件找不到：请确认 audio/bgm 文件夹和网页放在同一目录', 4200); } catch (e) {}
    }
    paintMusic(); paintPlaylist();
  });
  bindContentAudio();
  renderPlaylist();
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
  if (plClose) plClose.addEventListener('click', closePlaylist);
  if (plMask) plMask.addEventListener('click', function (e) { if (e.target === plMask) closePlaylist(); });
  if (plList) plList.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.pl-item') : null; if (!b) return;
    chooseTrack(Number(b.getAttribute('data-track')));
  });
  if (musicListBtn) musicListBtn.addEventListener('click', openPlaylist);
  if (sidePlaylist) sidePlaylist.addEventListener('click', function () {
    try { if (typeof closeSidebar === 'function') closeSidebar(); } catch (e) {}
    openPlaylist();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && plMask && !plMask.hidden) { try { e.stopPropagation(); } catch (x) {} closePlaylist(); }
  });

  function state() {
    var t = BANK[trackIdx] || null;
    var attr = bgm.getAttribute('src') || '';
    return {
      trackIdx: trackIdx, total: BANK.length, id: t ? t.id : '', name: t ? t.name : '', dur: t ? t.dur : '', bytes: t ? t.bytes : 0,
      src: t ? t.src : '', srcAttr: attr, srcIsExternal: !!(t && /^audio\/bgm\/[^\/]+\.m4a$/.test(t.src || '') && attr === t.src && !/^data:/i.test(attr)),
      loadError: loadError,
      paused: bgm.paused, ended: bgm.ended, currentTime: Math.round((bgm.currentTime || 0) * 10) / 10,
      duration: isFinite(bgm.duration) ? Math.round(bgm.duration * 10) / 10 : null,
      volume: Math.round(bgm.volume * 100) / 100, musicOff: musicOff, btnOff: !!(musicBtn && musicBtn.classList.contains('off')),
      hint: musicHint ? musicHint.textContent : '', bodyMusicOn: document.body.classList.contains('music-on'),
      gestureArmed: gestureArmed, starts: starts, loads: loadCount, ended: endedCount,
      ducked: ducked, resumeAfterContent: resumeAfterContent, contentPlaying: contentActive(), duckCount: duckCount, resumeCount: resumeCount,
      playlistOpen: !!(plMask && !plMask.hidden), playlistItems: plList ? plList.querySelectorAll('.pl-item').length : 0
    };
  }
  window.ywMusic = {
    tracks: BANK.map(function (t) { return t.name; }),
    trackMeta: BANK.map(function (t) { return { id: t.id, name: t.name, src: t.src, dur: t.dur, bytes: t.bytes }; }),
    state: state,
    next: function () { stepTrack(1); },
    prev: function () { stepTrack(-1); },
    step: function (d) { stepTrack(d === undefined ? 1 : d); },
    play: function () { cancelResume(); ducked = false; resumeAfterContent = false; musicOff = false; lsSet(LS_MUSIC, '0'); startMusic(); paintMusic(); },
    pause: function () { cancelResume(); ducked = false; resumeAfterContent = false; try { bgm.pause(); } catch (e) {} musicOff = true; lsSet(LS_MUSIC, '1'); paintMusic(); },
    playIndex: playIndex,
    chooseTrack: chooseTrack,
    openPlaylist: openPlaylist,
    closePlaylist: closePlaylist,
    audio: function () { return bgm; }
  };
  window.__YW_MUSIC__ = window.ywMusic;
})();
