// Synthesised rink sound, no audio files: granite clack on collisions,
// brush swish while sweeping, the low rumble of a sliding stone, and a
// small chime when an end is scored. Everything is WebAudio oscillators
// and filtered noise, started on the first user gesture.
export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    // Looping noise beds for sliding and sweeping, gain-driven per frame.
    this.noise = this.makeNoise();
    this.slideGain = this.noiseBed(220, 0.7);
    this.sweepGain = this.noiseBed(2400, 0.9);
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  noiseBed(freq, q) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    return gain;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  // Per-frame levels: slide rumble follows stone speed, sweep swish
  // follows how hard the brushes are working.
  update(slideLevel, sweepLevel) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.slideGain.gain.setTargetAtTime(Math.min(0.16, slideLevel), t, 0.08);
    this.sweepGain.gain.setTargetAtTime(Math.min(0.2, sweepLevel), t, 0.05);
  }

  clack(strength) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    // Granite on granite: a short bright knock with a woody body under it.
    for (const [freq, gain, decay] of [[2100, 0.5, 0.05], [840, 0.35, 0.09], [320, 0.22, 0.14]]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq * (0.94 + Math.random() * 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain * strength, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + decay);
      osc.connect(g).connect(this.master);
      osc.start(t); osc.stop(t + decay + 0.02);
    }
  }

  release() { this.tone(180, 0.08, 0.12, 'triangle'); }
  click() { this.tone(660, 0.05, 0.06, 'sine'); }

  scoreChime(good) {
    if (!this.ctx || this.muted) return;
    const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
    notes.forEach((f, i) => setTimeout(() => this.tone(f, 0.28, 0.14, 'sine'), i * 130));
  }

  tone(freq, dur, gain, type) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type; osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
}
