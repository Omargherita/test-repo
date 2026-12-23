/* Neon Snake — tiny WebAudio sound effects (no assets needed). */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'neon-snake-sound-enabled';
  var ctx = null;
  var unavailable = false;
  var enabled = readEnabled();

  function readEnabled() {
    try {
      if (!global.localStorage || typeof global.localStorage.getItem !== 'function') {
        return true;
      }
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw === 'false') return false;
      if (raw === 'true') return true;
      return true;
    } catch (err) {
      return true;
    }
  }

  function writeEnabled(value) {
    try {
      if (!global.localStorage || typeof global.localStorage.setItem !== 'function') {
        return;
      }
      global.localStorage.setItem(STORAGE_KEY, String(!!value));
    } catch (err) {
      /* Storage can be blocked; keep going. */
    }
  }

  function ensureContext() {
    if (!enabled || unavailable) return null;
    try {
      if (!ctx) {
        var AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (typeof AudioCtx !== 'function') {
          unavailable = true;
          return null;
        }
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var resumed = ctx.resume();
        if (resumed && typeof resumed.catch === 'function') {
          resumed.catch(function () {
            /* Ignore autoplay rejections; next gesture will retry. */
          });
        }
      }
      return ctx;
    } catch (err) {
      unavailable = true;
      return null;
    }
  }

  function tone(audio, opts) {
    var duration = Math.max(0.02, opts.duration || 0.1);
    var attack = Math.min(duration * 0.35, opts.attack || 0.01);
    var now = (typeof audio.currentTime === 'number' ? audio.currentTime : 0) + (opts.delay || 0);
    var startFreq = Math.max(1, opts.from || 440);
    var endFreq = Math.max(1, opts.to || startFreq);
    var peak = Math.max(0.0002, opts.volume || 0.07);

    var osc = audio.createOscillator();
    var gain = audio.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    if (typeof osc.onended !== 'undefined' || 'onended' in osc) {
      osc.onended = function () {
        try {
          if (typeof osc.disconnect === 'function') osc.disconnect();
          if (typeof gain.disconnect === 'function') gain.disconnect();
        } catch (err) {
          /* Ignore disconnect errors on torn-down contexts. */
        }
      };
    }
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  var SOUNDS = {
    start: [
      { type: 'triangle', from: 392, to: 392, duration: 0.08, volume: 0.065, delay: 0 },
      { type: 'triangle', from: 494, to: 494, duration: 0.08, volume: 0.065, delay: 0.07 },
      { type: 'triangle', from: 587, to: 587, duration: 0.08, volume: 0.07, delay: 0.14 },
      { type: 'triangle', from: 784, to: 792, duration: 0.18, volume: 0.08, delay: 0.21 }
    ],
    eat: [
      { type: 'sine', from: 587, to: 988, duration: 0.085, volume: 0.075, delay: 0, attack: 0.006 },
      { type: 'triangle', from: 1175, to: 1319, duration: 0.09, volume: 0.04, delay: 0.035, attack: 0.006 }
    ],
    crash: [
      { type: 'sawtooth', from: 220, to: 55, duration: 0.34, volume: 0.085, delay: 0, attack: 0.008 },
      { type: 'square', from: 147, to: 44, duration: 0.26, volume: 0.045, delay: 0.02, attack: 0.008 }
    ],
    win: [
      { type: 'triangle', from: 523, to: 523, duration: 0.095, volume: 0.07, delay: 0 },
      { type: 'triangle', from: 659, to: 659, duration: 0.095, volume: 0.07, delay: 0.09 },
      { type: 'triangle', from: 784, to: 784, duration: 0.095, volume: 0.075, delay: 0.18 },
      { type: 'triangle', from: 1047, to: 1047, duration: 0.32, volume: 0.085, delay: 0.27 },
      { type: 'sine', from: 1568, to: 1568, duration: 0.3, volume: 0.04, delay: 0.27 }
    ]
  };

  function hasSound(name) {
    return typeof name === 'string' && Object.prototype.hasOwnProperty.call(SOUNDS, name);
  }

  function play(name) {
    if (!hasSound(name)) return false;
    var audio = ensureContext();
    if (!audio) return false;
    try {
      var notes = SOUNDS[name];
      for (var i = 0; i < notes.length; i++) {
        tone(audio, notes[i]);
      }
      return true;
    } catch (err) {
      /* Audio is best-effort; never break gameplay. */
      return false;
    }
  }

  function setEnabled(value) {
    enabled = !!value;
    writeEnabled(enabled);
  }

  function isEnabled() {
    return enabled;
  }

  var api = {
    play: play,
    setEnabled: setEnabled,
    isEnabled: isEnabled
  };

  global.NeonSnakeAudio = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
