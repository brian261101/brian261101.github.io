/* Background music: one MP3 from this site, looped.
   Browsers block sound until the visitor touches the page, so the music starts
   at once where allowed, otherwise at the first click, tap or key press.
   The button remembers "off" in localStorage; when off, the MP3 is not loaded. */
(function () {
  'use strict';

  var SRC = 'assets/audio/kulishov-funny-cartoon.mp3';
  var VOLUME = 0.35;           // 0-1
  var BASS_DB = 4;             // small lift below 120 Hz: bass fades first at low volume
  var KEY = 'psat-music';
  var GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];

  var btn = document.getElementById('music-btn');
  if (!btn) return;

  var audio = null, ctx = null;
  var wanted = true;
  try { wanted = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* ignore */ }

  function isOn() {
    return !!audio && !audio.paused && (!ctx || ctx.state === 'running');
  }

  function render() {
    var vi = document.documentElement.lang === 'vi';
    var on = isOn();
    var text = on ? (vi ? 'Tắt nhạc' : 'Mute music') : (vi ? 'Bật nhạc' : 'Play music');
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-label', text);
    btn.title = text;
    if (on) listen(false);
  }

  function build() {
    audio = new Audio();
    audio.preload = 'metadata';
    audio.loop = true;
    audio.src = SRC;
    ['playing', 'pause'].forEach(function (n) { audio.addEventListener(n, render); });
    audio.addEventListener('error', function () { listen(false); btn.hidden = true; });

    // a gain node, because iPhones ignore audio.volume
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { audio.volume = VOLUME; return; }
    ctx = new AC();
    var bass = ctx.createBiquadFilter(), gain = ctx.createGain();
    bass.type = 'lowshelf'; bass.frequency.value = 120; bass.gain.value = BASS_DB;
    gain.gain.value = VOLUME;
    ctx.createMediaElementSource(audio).connect(bass);
    bass.connect(gain); gain.connect(ctx.destination);
    ctx.onstatechange = render;
  }

  function start() {
    if (!wanted) return;
    if (!audio) build();
    if (ctx && ctx.state !== 'running') ctx.resume();
    var p = audio.play();
    if (p) p.then(render, render);           // refused before the first touch: wait for it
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
    wanted = !isOn();
    try { localStorage.setItem(KEY, wanted ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (wanted) start();
    else { listen(false); audio.pause(); }
  });

  // phones stop the sound when the tab goes to the background
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && wanted && audio && !isOn()) { listen(true); start(); }
  });

  document.addEventListener('psat:lang', render);
  render();
  btn.hidden = false;

  if (wanted) {
    listen(true);
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
  }
})();
