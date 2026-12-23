/* Neon Snake — tiny WebAudio sound effects (no assets needed). */
(function (global) {
  'use strict';

  var ctx = null;
  var enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    try {
      if (!ctx) {
        var AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) {
          enabled = false;
          return null;
        }
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      return ctx;
    } catch (err) {
      enabled = false;
      return null;
    }
  }

  function tone(audio, opts) {
    var osc = audio.createOscillator();
    var gain = audio.createGain();
    var now = audio.currentTime + (opts.delay || 0);
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.from, now);
    if (opts.to && opts.to !== opts.from) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.to), now + opts.duration);
    }
    var peak = (opts.volume || 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + opts.duration + 0.02);
  }

  var SOUNDS = {
    start: [
      { type: 'triangle', from: 392, to: 392, duration: 0.09, volume: 0.07, delay: 0 },
      { type: 'triangle', from: 523, to: 523, duration: 0.09, volume: 0.07, delay: 0.08 },
      { type: 'triangle', from: 784, to: 784, duration: 0.16, volume: 0.08, delay: 0.16 }
    ],
    eat: [
      { type: 'sine', from: 660, to: 990, duration: 0.09, volume: 0.08, delay: 0 }
    ],
    crash: [
      { type: 'sawtooth', from: 240, to: 60, duration: 0.34, volume: 0.09, delay: 0 }
    ],
    win: [
      { type: 'triangle', from: 523, to: 523, duration: 0.1, volume: 0.08, delay: 0 },
      { type: 'triangle', from: 659, to: 659, duration: 0.1, volume: 0.08, delay: 0.1 },
      { type: 'triangle', from: 784, to: 784, duration: 0.1, volume: 0.08, delay: 0.2 },
      { type: 'triangle', from: 1047, to: 1047, duration: 0.26, volume: 0.08, delay: 0.3 }
    ]
  };

  function play(name) {
    var audio = ensureContext();
    if (!audio || !SOUNDS[name]) return;
    try {
      var notes = SOUNDS[name];
      for (var i = 0; i < notes.length; i++) {
        tone(audio, notes[i]);
      }
    } catch (err) {
      /* Audio is best-effort; never break gameplay. */
    }
  }

  function setEnabled(value) {
    enabled = !!value;
  }

  function isEnabled() {
    return enabled;
  }

  global.NeonSnakeAudio = {
    play: play,
    setEnabled: setEnabled,
    isEnabled: isEnabled
  };
})(typeof window !== 'undefined' ? window : globalThis);
