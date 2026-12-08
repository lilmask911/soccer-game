// Synthesised sound, no audio files: a whistle, a kick thump, a crowd cheer and
// a UI click, all from the Web Audio API. The context starts on the first user
// gesture (a key or pointer press), so loading the page never makes a sound.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  function noiseBuffer(seconds) {
    const ctx = ensure();
    if (!ctx) return null;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function whistleBlast(when, seconds) {
    const ctx = ensure();
    if (!ctx || muted) return;
    // A referee's whistle is a piercing tone with a fast warble.
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    lfo.type = 'sine';
    lfo.frequency.value = 28;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.16, when + 0.02);
    gain.gain.setValueAtTime(0.16, when + seconds - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(when);
    lfo.start(when);
    osc.stop(when + seconds + 0.05);
    lfo.stop(when + seconds + 0.05);
  }

  return {
    /** Call from any key or pointer handler so the context may start. */
    unlock() {
      ensure();
    },
    setMuted(value) {
      muted = value;
    },
    isMuted() {
      return muted;
    },
    click() {
      const ctx = ensure();
      if (!ctx || muted) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    },
    kick(power) {
      const ctx = ensure();
      if (!ctx || muted) return;
      // A low thump: a sine dropping 160 Hz to 55 Hz plus a short noise click.
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
      gain.gain.setValueAtTime(0.25 + 0.35 * power, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.16);
      const buffer = noiseBuffer(0.05);
      if (buffer) {
        const src = ctx.createBufferSource();
        const ngain = ctx.createGain();
        src.buffer = buffer;
        ngain.gain.setValueAtTime(0.12, t);
        ngain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        src.connect(ngain);
        ngain.connect(master);
        src.start(t);
      }
    },
    cheer() {
      const ctx = ensure();
      if (!ctx || muted) return;
      // The crowd: band-passed noise swelling up and fading over two seconds.
      const t = ctx.currentTime;
      const buffer = noiseBuffer(2.2);
      if (!buffer) return;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
      gain.gain.setValueAtTime(0.5, t + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t);
    },
    whistle(kind) {
      const ctx = ensure();
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      if (kind === 'goal') {
        whistleBlast(t, 0.35);
        whistleBlast(t + 0.45, 0.7);
      } else if (kind === 'fulltime') {
        whistleBlast(t, 0.3);
        whistleBlast(t + 0.4, 0.3);
        whistleBlast(t + 0.8, 0.9);
      } else {
        whistleBlast(t, 0.4);
      }
    },
  };
}
