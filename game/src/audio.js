// Pancing Senja — tiny WebAudio synth. No audio files, no network.
(function () {
  'use strict';
  var ctx = null, master = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, delay) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq || 900;
    var g = ctx.createGain(); g.gain.value = vol || 0.25;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  window.PS_AUDIO = {
    unlock: ensure,
    toggleMute: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; },
    cast: function () { noise(0.35, 0.18, 2400); tone(700, 0.3, 'sine', 0.05, 180); },
    splash: function () { noise(0.3, 0.3, 700); tone(320, 0.18, 'sine', 0.12, 90); },
    plip: function () { tone(880, 0.09, 'sine', 0.14, 520); },
    bite: function () { tone(1180, 0.1, 'square', 0.1); tone(1180, 0.14, 'square', 0.1, null, 0.13); },
    hook: function () { tone(240, 0.16, 'triangle', 0.25, 520); noise(0.15, 0.2, 1200); },
    reel: function () { tone(1500 + Math.random() * 500, 0.03, 'square', 0.035); },
    strain: function () { tone(110, 0.12, 'sawtooth', 0.06, 90); },
    snap: function () { noise(0.12, 0.35, 4000); tone(900, 0.25, 'sawtooth', 0.12, 120); },
    escape: function () { tone(520, 0.35, 'sine', 0.14, 190); },
    coin: function () { tone(1320, 0.09, 'square', 0.08); tone(1760, 0.16, 'square', 0.08, null, 0.08); },
    catchJingle: function (rare) {
      var base = [523, 659, 784, 1047];
      for (var i = 0; i < base.length; i++) tone(base[i], 0.22, 'triangle', 0.18, null, i * 0.11);
      if (rare) { tone(1319, 0.4, 'triangle', 0.2, null, 0.46); tone(1568, 0.55, 'triangle', 0.18, null, 0.58); }
    },
    ui: function () { tone(660, 0.06, 'sine', 0.08); }
  };
})();
