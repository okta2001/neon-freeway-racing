// NEON FREEWAY — every sound is a tiny WebAudio synth: no audio files,
// no network, just oscillators and filtered noise.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    muted: false,
  };

  function ensure() {
    if (audio.ctx) return true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.5;
      audio.master.connect(audio.ctx.destination);
      // Engine hum: two detuned saws through a lowpass, pitch follows speed.
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 55;
      audio.engineOsc2 = audio.ctx.createOscillator();
      audio.engineOsc2.type = 'square';
      audio.engineOsc2.frequency.value = 28;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(filter);
      audio.engineOsc2.connect(filter);
      filter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc.start();
      audio.engineOsc2.start();
      // Skid: looped noise through a bandpass.
      const noise = audio.ctx.createBuffer(1, audio.ctx.sampleRate, audio.ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const skid = audio.ctx.createBufferSource();
      skid.buffer = noise;
      skid.loop = true;
      const skidFilter = audio.ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 800;
      audio.skidGain = audio.ctx.createGain();
      audio.skidGain.gain.value = 0;
      skid.connect(skidFilter);
      skidFilter.connect(audio.skidGain);
      audio.skidGain.connect(audio.master);
      skid.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, when = 0) {
    if (!ensure() || audio.muted) return;
    const t = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq = 1200) {
    if (!ensure() || audio.muted) return;
    const t = audio.ctx.currentTime;
    const noise = audio.ctx.createBuffer(1, audio.ctx.sampleRate * dur, audio.ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = audio.ctx.createBufferSource();
    src.buffer = noise;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = audio.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    src.start(t);
  }

  return {
    get muted() {
      return audio.muted;
    },
    resume() {
      if (ensure() && audio.ctx.state === 'suspended') void audio.ctx.resume();
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
      return audio.muted;
    },
    /** Engine pitch and skid follow the car, every frame. */
    setEngine(speedPercent, offroad, braking) {
      if (!ensure() || audio.muted) return;
      const freq = 55 + speedPercent * 185;
      audio.engineOsc.frequency.setTargetAtTime(freq, audio.ctx.currentTime, 0.05);
      audio.engineOsc2.frequency.setTargetAtTime(freq / 2, audio.ctx.currentTime, 0.05);
      audio.engineGain.gain.setTargetAtTime(0.02 + speedPercent * 0.06, audio.ctx.currentTime, 0.08);
      const skid = offroad || braking ? 0.09 : 0;
      audio.skidGain.gain.setTargetAtTime(skid, audio.ctx.currentTime, 0.05);
    },
    beep() {
      tone(880, 0.12, 'square', 0.12);
    },
    go() {
      tone(660, 0.1, 'square', 0.14);
      tone(990, 0.28, 'square', 0.16, 0.1);
    },
    chime() {
      tone(880, 0.12, 'sine', 0.18);
      tone(1318, 0.22, 'sine', 0.18, 0.1);
    },
    whoosh() {
      noiseBurst(0.25, 0.25, 2600);
    },
    crash() {
      noiseBurst(0.4, 0.5, 500);
      tone(70, 0.35, 'sine', 0.4);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.22, 'triangle', 0.2, i * 0.12));
    },
  };
}
