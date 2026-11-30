// Synthesized sound effects with WebAudio — no audio files. The context is created on
// the first user gesture (a key or click), so browsers allow it; M toggles mute.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (ctx === null) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx !== null && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ac = ensure();
    if (ac === null || muted) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(g).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  function noise(dur, gain, lowpass) {
    const ac = ensure();
    if (ac === null || muted) return;
    if (noiseBuf === null) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    src.connect(filter).connect(g).connect(ac.destination);
    src.start();
    src.stop(ac.currentTime + dur);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    chop() { noise(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.18, 70); },
    pick() { tone(660, 0.12, 'sine', 0.16, 990); },
    eat() { tone(420, 0.1, 'sine', 0.15, 560); tone(560, 0.12, 'sine', 0.12, 760); },
    build() { noise(0.16, 0.2, 1400); tone(220, 0.14, 'triangle', 0.15, 180); },
    hurt() { tone(220, 0.25, 'sawtooth', 0.2, 90); },
    wolfDown() { tone(330, 0.2, 'square', 0.12, 110); },
    howl() { tone(520, 0.9, 'sine', 0.07, 780); tone(780, 0.7, 'sine', 0.04, 1040); },
    dawn() { tone(392, 0.3, 'sine', 0.14, 523); tone(523, 0.4, 'sine', 0.12, 659); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.15), i * 140)); },
    over() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.15), i * 180)); },
  };
}
