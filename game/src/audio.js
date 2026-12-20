// Emberline sound: WebAudio only, no audio files. A twin-engine drone that
// follows the throttle, water rushing during a scoop, the drop whoosh, a
// stall alarm, radio clicks and a soft hangar bell. Created on the first
// key or click, as browsers require, and silent in screenshot poses.

export class FirewatchAudio {
  constructor() {
    this.context = null;
    this.engineOscillators = [];
    this.engineGain = null;
    this.scoopGain = null;
    this.muted = false;
  }

  startOnFirstGesture() {
    if (this.context || typeof window === "undefined") return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    const ctx = this.context;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    this.engineGain.connect(engineFilter).connect(ctx.destination);
    for (const detune of [-7, 5]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 62;
      osc.detune.value = detune;
      osc.connect(this.engineGain);
      osc.start();
      this.engineOscillators.push(osc);
    }

    const noise = this.makeNoiseSource();
    const scoopFilter = ctx.createBiquadFilter();
    scoopFilter.type = "bandpass";
    scoopFilter.frequency.value = 900;
    this.scoopGain = ctx.createGain();
    this.scoopGain.gain.value = 0;
    noise.connect(scoopFilter).connect(this.scoopGain).connect(ctx.destination);
    noise.start();
  }

  makeNoiseSource() {
    const ctx = this.context;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  updateEngine(throttle, speed, scooping, flying) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const targetGain = this.muted || !flying ? 0 : 0.028 + throttle * 0.075;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.12);
    const baseFrequency = 52 + throttle * 58 + speed * 0.08;
    this.engineOscillators.forEach((osc, i) => {
      osc.frequency.setTargetAtTime(baseFrequency * (i === 0 ? 1 : 1.007), now, 0.1);
    });
    this.scoopGain.gain.setTargetAtTime(this.muted || !scooping ? 0 : 0.16, now, 0.15);
  }

  playDropWhoosh() {
    this.playNoiseBurst(0.9, 500, 0.22);
  }

  playSplashOnFire() {
    this.playNoiseBurst(1.2, 1400, 0.14);
    this.playTone(196, 0.35, "sine", 0.06);
  }

  playStallAlarm() {
    this.playTone(880, 0.16, "square", 0.045);
    setTimeout(() => this.playTone(880, 0.16, "square", 0.045), 210);
  }

  playRadioClick() {
    this.playTone(1320, 0.05, "square", 0.03);
  }

  playHangarBell() {
    this.playTone(659, 0.7, "sine", 0.07);
    setTimeout(() => this.playTone(988, 0.9, "sine", 0.05), 160);
  }

  playCrashThud() {
    this.playNoiseBurst(0.7, 160, 0.3);
    this.playTone(58, 0.8, "sine", 0.16);
  }

  playTone(frequency, seconds, type, volume) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  playNoiseBurst(seconds, filterFrequency, volume) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const source = this.makeNoiseSource();
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFrequency * 1.8, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(filterFrequency, ctx.currentTime + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    source.stop(ctx.currentTime + seconds);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
