/* Background music: one YouTube track, looped, played by YouTube's own player.
   Browsers block sound until the visitor touches the page, so the music starts
   at once where allowed, otherwise at the first click, tap or key press.
   YouTube may put an ad first. It reports no "playing" state then, so the small
   player is shown until the ad ends: visitors can see it and skip it.
   The button remembers "off" in localStorage; when off, YouTube is not loaded. */
(function () {
  'use strict';

  var VIDEO = 'yDIPLn0shUA';   // Touliver - All These Years of "Bâng Khuâng"
  var VOLUME = 35;             // 0-100
  var KEY = 'psat-music';
  var GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];

  var btn = document.getElementById('music-btn');
  if (!btn) return;

  var frameBox = document.querySelector('.music-frame');
  var player = null, ready = false, loading = false, playing = false;
  var touched = false;         // the visitor has clicked, so sound is allowed
  var adTimer = 0;
  var wanted = true;
  try { wanted = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* ignore */ }

  function isOn() { return wanted && (playing || touched); }

  function render() {
    var vi = document.documentElement.lang === 'vi';
    var text = isOn() ? (vi ? 'Tắt nhạc' : 'Mute music') : (vi ? 'Bật nhạc' : 'Play music');
    btn.classList.toggle('on', isOn());
    btn.setAttribute('aria-label', text);
    btn.title = text + ' · Touliver – All These Years of “Bâng Khuâng”';
  }

  function start() {
    if (!wanted) return;
    if (ready) {
      player.setVolume(VOLUME); player.unMute(); player.playVideo();
      if (touched) watchAd();
    } else load();
  }

  function showFrame(on) {
    frameBox.classList.toggle('show', on);
    if (on) frameBox.removeAttribute('aria-hidden'); else frameBox.setAttribute('aria-hidden', 'true');
  }

  function watchAd() {
    clearTimeout(adTimer);
    adTimer = setTimeout(function () {
      if (wanted && !playing && player.getPlayerState() === YT.PlayerState.UNSTARTED) showFrame(true);
    }, 1200);
  }

  function silence() {
    listen(false);
    clearTimeout(adTimer);
    showFrame(false);
    if (ready) { player.mute(); player.pauseVideo(); }
  }

  function load() {
    if (loading) return;
    loading = true;
    window.onYouTubeIframeAPIReady = function () {
      player = new YT.Player('music-player', {
        width: 200, height: 200, videoId: VIDEO,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { loop: 1, playlist: VIDEO, controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: function () {
            ready = true;
            var frame = player.getIframe();
            frame.tabIndex = -1;
            frame.title = 'Background music';
            start();
          },
          onStateChange: function (e) {
            if (e.data === YT.PlayerState.PLAYING) {
              if (!wanted) { player.pauseVideo(); return; }
              playing = true;
              clearTimeout(adTimer);
              showFrame(false);
              listen(false);
            } else if (e.data === YT.PlayerState.ENDED) {
              start();                       // in case the playlist loop does not fire
            } else if (e.data !== YT.PlayerState.BUFFERING) {
              playing = false;
              if (wanted && touched) watchAd();
            }
            render();
          },
          onError: function () { playing = false; listen(false); showFrame(false); btn.hidden = true; }
        }
      });
    };
    var s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = function () { loading = false; };
    document.head.appendChild(s);
  }

  function onGesture(e) {
    if (e.target && e.target.closest && e.target.closest('#music-btn')) return;  // the button decides itself
    if (touched && ready) return;            // already asked; an ad may be running
    touched = true;
    start();
    render();
  }

  function listen(on) {
    GESTURES.forEach(function (n) {
      document[on ? 'addEventListener' : 'removeEventListener'](n, onGesture, { capture: true, passive: true });
    });
  }

  btn.addEventListener('click', function () {
    wanted = !isOn();
    touched = true;
    try { localStorage.setItem(KEY, wanted ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (wanted) start(); else silence();
    render();
  });

  document.addEventListener('psat:lang', render);
  render();
  btn.hidden = false;

  if (wanted) {
    listen(true);
    if (document.readyState === 'complete') load();
    else window.addEventListener('load', load);
  }
})();
