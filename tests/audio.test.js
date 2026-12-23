'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const AUDIO_PATH = path.join(__dirname, '..', 'game', 'js', 'audio.js');
const AUDIO_SRC = fs.readFileSync(AUDIO_PATH, 'utf8');

function createStorage(initial, throwOnAccess) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(key) {
      if (throwOnAccess) throw new Error('storage blocked');
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (throwOnAccess) throw new Error('storage blocked');
      map.set(key, String(value));
    },
    _map: map
  };
}

function createMockAudioContext(options) {
  options = options || {};
  const createdOscillators = [];
  const createdGains = [];
  let resumeCalls = 0;
  let instances = 0;

  function AudioContext() {
    instances += 1;
    if (options.throwOnConstruct) {
      throw new Error('AudioContext unsupported');
    }
    this.currentTime = 1;
    this.state = options.initialState || 'running';
    this.destination = { id: 'dest' };
    this.resume = () => {
      resumeCalls += 1;
      if (options.rejectResume) {
        return Promise.reject(new Error('autoplay blocked'));
      }
      this.state = 'running';
      return Promise.resolve();
    };
    this.createOscillator = () => {
      const osc = {
        type: 'sine',
        startedAt: null,
        stoppedAt: null,
        disconnected: false,
        onended: null,
        frequency: {
          events: [],
          setValueAtTime(v, t) {
            this.events.push(['set', v, t]);
          },
          exponentialRampToValueAtTime(v, t) {
            assert.ok(v > 0, 'exponentialRamp frequency must be > 0');
            this.events.push(['ramp', v, t]);
          }
        },
        connect() {},
        disconnect() {
          this.disconnected = true;
        },
        start(t) {
          this.startedAt = t;
        },
        stop(t) {
          this.stoppedAt = t;
        }
      };
      createdOscillators.push(osc);
      return osc;
    };
    this.createGain = () => {
      const gain = {
        disconnected: false,
        gain: {
          events: [],
          setValueAtTime(v, t) {
            this.events.push(['set', v, t]);
          },
          exponentialRampToValueAtTime(v, t) {
            assert.ok(v > 0, 'exponentialRamp gain must be > 0');
            this.events.push(['ramp', v, t]);
          }
        },
        connect() {},
        disconnect() {
          this.disconnected = true;
        }
      };
      createdGains.push(gain);
      return gain;
    };
  }

  return {
    AudioContext,
    createdOscillators,
    createdGains,
    getResumeCalls: () => resumeCalls,
    getInstances: () => instances
  };
}

function loadAudio(sandboxProps) {
  const windowObj = Object.assign({}, sandboxProps);
  const context = {
    window: windowObj,
    globalThis: windowObj,
    module: { exports: {} }
  };
  vm.runInNewContext(AUDIO_SRC, context, { filename: AUDIO_PATH });
  return windowObj.NeonSnakeAudio;
}

const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

test('exposes play, setEnabled, isEnabled contract', () => {
  const mock = createMockAudioContext();
  const audio = loadAudio({ AudioContext: mock.AudioContext, localStorage: createStorage() });
  assert.strictEqual(typeof audio.play, 'function');
  assert.strictEqual(typeof audio.setEnabled, 'function');
  assert.strictEqual(typeof audio.isEnabled, 'function');
  assert.strictEqual(audio.isEnabled(), true);
});

test('plays all required sounds (start, eat, crash, win) and schedules oscillators', () => {
  const mock = createMockAudioContext();
  const audio = loadAudio({ AudioContext: mock.AudioContext, localStorage: createStorage() });

  for (const name of ['start', 'eat', 'crash', 'win']) {
    const before = mock.createdOscillators.length;
    assert.strictEqual(audio.play(name), true);
    assert.ok(mock.createdOscillators.length > before, `expected notes for ${name}`);
  }

  for (const osc of mock.createdOscillators) {
    assert.ok(osc.startedAt !== null && osc.stoppedAt > osc.startedAt);
    assert.strictEqual(typeof osc.onended, 'function');
    osc.onended();
    assert.strictEqual(osc.disconnected, true);
  }
});

test('ignores unknown and prototype sound names without creating AudioContext', () => {
  const mock = createMockAudioContext();
  const audio = loadAudio({ AudioContext: mock.AudioContext, localStorage: createStorage() });
  assert.strictEqual(audio.play('unknown'), false);
  assert.strictEqual(audio.play('toString'), false);
  assert.strictEqual(audio.play(null), false);
  assert.strictEqual(mock.getInstances(), 0);
});

test('never crashes or mutates enabled preference when AudioContext is missing', () => {
  const storage = createStorage();
  const audio = loadAudio({ localStorage: storage });
  assert.strictEqual(audio.isEnabled(), true);
  assert.strictEqual(audio.play('eat'), false);
  assert.strictEqual(audio.isEnabled(), true);
  assert.strictEqual(storage._map.has('neon-snake-sound-enabled'), false);
});

test('handles AudioContext constructor errors gracefully', () => {
  const mock = createMockAudioContext({ throwOnConstruct: true });
  const audio = loadAudio({ AudioContext: mock.AudioContext, localStorage: createStorage() });
  assert.strictEqual(audio.play('start'), false);
  assert.strictEqual(audio.isEnabled(), true);
});

test('persists mute preference in localStorage and respects muted state on reload', () => {
  const storage = createStorage();
  const mock1 = createMockAudioContext();
  const audio1 = loadAudio({ AudioContext: mock1.AudioContext, localStorage: storage });

  audio1.setEnabled(false);
  assert.strictEqual(audio1.isEnabled(), false);
  assert.strictEqual(storage._map.get('neon-snake-sound-enabled'), 'false');
  assert.strictEqual(audio1.play('eat'), false);
  assert.strictEqual(mock1.getInstances(), 0);

  const mock2 = createMockAudioContext();
  const audio2 = loadAudio({ AudioContext: mock2.AudioContext, localStorage: storage });
  assert.strictEqual(audio2.isEnabled(), false);
  assert.strictEqual(audio2.play('start'), false);
  assert.strictEqual(mock2.getInstances(), 0);

  audio2.setEnabled(true);
  assert.strictEqual(storage._map.get('neon-snake-sound-enabled'), 'true');
  assert.strictEqual(audio2.play('eat'), true);
});

test('handles blocked localStorage without throwing', () => {
  const mock = createMockAudioContext();
  const storage = createStorage({}, true);
  const audio = loadAudio({ AudioContext: mock.AudioContext, localStorage: storage });
  assert.strictEqual(audio.isEnabled(), true);
  audio.setEnabled(false);
  assert.strictEqual(audio.isEnabled(), false);
  audio.setEnabled(true);
  assert.strictEqual(audio.play('eat'), true);
});

test('resumes suspended AudioContext and swallows rejected resume promises', async () => {
  const mock = createMockAudioContext({ initialState: 'suspended', rejectResume: true });
  const audio = loadAudio({ AudioContext: mock.AudioContext, localStorage: createStorage() });
  assert.strictEqual(audio.play('start'), true);
  assert.strictEqual(mock.getResumeCalls(), 1);
  await new Promise((resolve) => setImmediate(resolve));
});

let passed = 0;

(async () => {
  for (const t of tests) {
    try {
      await t.fn();
      passed += 1;
      console.log('PASS:', t.name);
    } catch (err) {
      console.error('FAIL:', t.name);
      console.error(err && err.stack ? err.stack : err);
      process.exitCode = 1;
    }
  }
  console.log(`\n${passed}/${tests.length} audio tests passed.`);
})();
