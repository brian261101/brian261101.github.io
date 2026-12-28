/* Background music: one YouTube track, looped, played by YouTube's own player.
   Browsers block sound until the visitor touches the page, so the music starts
   at once where allowed, otherwise at the first click, tap or key press.
   The button remembers "off" in localStorage; when off, YouTube is not loaded. */
(function () {
  'use strict';

  var VIDEO = 'yDIPLn0shUA';   // Touliver - All These Years of "Bâng Khuâng"
  var VOLUME = 35;             // 0-100
  var KEY = 'psat-music';
  var GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];

  var btn = document.getElementById('music-btn');
  if (!btn) return;

  var player = null, ready = false, loading = false, playing = false;
  var wanted = true;
  try { wanted = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* ignore */ }

  function render() {
    var vi = document.documentElement.lang === 'vi';
    var text = playing ? (vi ? 'Tắt nhạc' : 'Mute music') : (vi ? 'Bật nhạc' : 'Play music');
    btn.classList.toggle('on', playing);
    btn.setAttribute('aria-label', text);
    btn.title = text + ' · Touliver – All These Years of “Bâng Khuâng”';
  }

  function start() {
    if (!wanted) return;
    if (ready) { player.setVolume(VOLUME); player.unMute(); player.playVideo(); }
    else load();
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
              listen(false);
            } else if (e.data === YT.PlayerState.ENDED) {
              start();                       // in case the playlist loop does not fire
            } else if (e.data !== YT.PlayerState.BUFFERING) {
              playing = false;
            }
            render();
          },
          onError: function () { playing = false; listen(false); btn.hidden = true; }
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
    start();
  }

  function listen(on) {
    GESTURES.forEach(function (n) {
      document[on ? 'addEventListener' : 'removeEventListener'](n, onGesture, { capture: true, passive: true });
    });
  }

  btn.addEventListener('click', function () {
    wanted = !playing;
    try { localStorage.setItem(KEY, wanted ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (wanted) start();
    else { listen(false); player.pauseVideo(); }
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
