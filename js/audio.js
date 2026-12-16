// Motor de sonido 100% procedural con WebAudio: ambiente, música suave y efectos.
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.musicOn = false;
    this.step = 0;
    this.timer = null;
    this.mood = 0; // 0 = calma, 1 = jefe
    this.tension = 0;
    this._stepFlip = false;
    this.stepDur = 0.44;
    this.wind = null;
    this.windGain = null;
    this._ambienceOn = false;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.26;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.6;
    this.sfxGain.connect(this.master);
    this._setupAmbience();
  }

  ensure() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.6, this.ctx.currentTime, 0.05);
    }
  }

  _setupAmbience() {
    if (!this.ctx || this._ambienceOn) return;
    try {
      const len = this.ctx.sampleRate * 3;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      lp.Q.value = 0.4;
      const g = this.ctx.createGain();
      g.gain.value = 0.05;
      src.connect(lp).connect(g).connect(this.master);
      src.start();
      this.wind = src;
      this.windGain = g;
      this._ambienceOn = true;
    } catch (e) {
      // Sin ambiente si el navegador no lo permite; no es crítico.
    }
  }

  setWind(level) {
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(0.025 + 0.06 * level, this.ctx.currentTime, 0.4);
    }
  }

  // ---------- Síntesis básica ----------
  _tone(freq, endFreq, dur, gainVal, type, delay = 0, dest) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq && endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainVal), t0 + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(dest || this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noise(dur, gainVal, filterType, freq, q, delay = 0, dest) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(0.05, dur);
    const buf = this.ctx.createBuffer(1, Math.ceil(this.ctx.sampleRate * len), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType || 'bandpass';
    f.frequency.setValueAtTime(freq || 1200, t0);
    f.Q.value = q || 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(dest || this.sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // ---------- Efectos ----------
  attack() {
    this.ensure();
    this._noise(0.16, 0.22, 'bandpass', 1700, 1.2);
    this._tone(340, 150, 0.14, 0.1, 'triangle');
  }
  hit() {
    this._tone(190, 70, 0.12, 0.22, 'square');
    this._noise(0.09, 0.18, 'bandpass', 900, 1.0);
  }
  hurt() {
    this._tone(320, 85, 0.3, 0.26, 'sawtooth');
    this._noise(0.16, 0.16, 'lowpass', 700, 0.5);
  }
  dash() {
    this._noise(0.22, 0.2, 'highpass', 900, 0.6);
    this._tone(520, 260, 0.16, 0.06, 'sine');
  }
  pickup() {
    this._tone(880, 880, 0.28, 0.16, 'sine');
    this._tone(1174.7, 1174.7, 0.34, 0.13, 'sine', 0.08);
    this._tone(1568, 1568, 0.45, 0.1, 'sine', 0.16);
  }
  heal() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone(f, f, 0.5, 0.11, 'triangle', i * 0.07));
  }
  interact() {
    this._tone(620, 880, 0.18, 0.13, 'triangle');
  }
  blip() {
    this._tone(520, 560, 0.07, 0.08, 'triangle');
  }
  slam() {
    this._tone(95, 32, 0.6, 0.5, 'sine');
    this._noise(0.35, 0.3, 'lowpass', 220, 0.6);
  }
  roar() {
    this._tone(82, 46, 1.1, 0.32, 'sawtooth');
    this._tone(88, 49, 1.1, 0.24, 'sawtooth');
    this._noise(0.9, 0.2, 'lowpass', 300, 0.8);
  }
  spore() {
    this._tone(520, 240, 0.18, 0.1, 'sine');
  }
  dashEnemy() {
    this._noise(0.12, 0.1, 'bandpass', 500, 1.0);
  }
  death() {
    this._tone(220, 55, 0.9, 0.28, 'sawtooth');
    this._noise(0.5, 0.16, 'lowpass', 320, 0.5);
  }
  victory() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) =>
      this._tone(f, f, 1.4, 0.14, 'triangle', i * 0.13)
    );
    [130.8, 196, 261.6].forEach((f, i) => this._tone(f, f, 2.6, 0.12, 'sine', i * 0.05));
  }
  footstep(region) {
    if (!this.ctx) return;
    const dark = region === 3;
    this._stepFlip = !this._stepFlip;
    const f = (dark ? 300 : 520) * (this._stepFlip ? 1 : 0.86);
    this._noise(0.07, 0.05, 'lowpass', f, 0.7);
    this._tone(dark ? 92 : 120, dark ? 70 : 84, 0.06, 0.03, 'sine');
  }
  heartbeat() {
    this._tone(62, 42, 0.16, 0.2, 'sine');
    this._tone(56, 38, 0.18, 0.14, 'sine', 0.17);
  }
  chime() {
    this._tone(1174.66, 1174.66, 0.5, 0.08, 'sine');
    this._tone(1567.98, 1567.98, 0.65, 0.06, 'sine', 0.09);
  }
  heavy() {
    this._tone(150, 50, 0.26, 0.28, 'triangle');
    this._noise(0.18, 0.24, 'bandpass', 700, 0.9);
  }
  setTension(v) {
    const t = Number.isFinite(v) ? v : 0;
    this.tension = Math.max(0, Math.min(1, t));
  }

  // ---------- Música ----------
  startMusic() {
    this.ensure();
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    if (!this.timer) {
      this.timer = setInterval(() => this._schedule(), 140);
    }
    this._schedule();
  }

  stopMusic() {
    this.musicOn = false;
  }

  setMood(mood) {
    this.mood = mood;
    this.stepDur = mood ? 0.31 : 0.44;
  }

  _schedule() {
    if (!this.ctx || !this.musicOn) return;
    if (!this._nextTime) this._nextTime = this.ctx.currentTime + 0.1;
    if (this._nextTime < this.ctx.currentTime - 0.6) this._nextTime = this.ctx.currentTime + 0.05;
    while (this._nextTime < this.ctx.currentTime + 0.35) {
      this._playStep(this.step, this._nextTime);
      this.step++;
      this._nextTime += this.stepDur;
    }
  }

  _playStep(step, t) {
    if (!this.ctx) return;
    const chords = [
      [45, 57, 60, 64, 69], // Am
      [41, 53, 57, 60, 65], // F
      [48, 55, 60, 64, 67], // C
      [43, 55, 59, 62, 67], // G
    ];
    const bar = Math.floor(step / 8) % 4;
    const pos = step % 8;
    const chord = chords[bar];
    const ctx = this.ctx;
    const mg = this.musicGain;

    // Pad + bajo al inicio de cada compás
    if (pos === 0) {
      const padNotes = [chord[1], chord[2], chord[3]];
      padNotes.forEach((n, i) => {
        const f = midi(n);
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        const t0 = t + i * 0.04;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.7);
        g.gain.setValueAtTime(0.07, t0 + this.stepDur * 7);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + this.stepDur * 9);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        osc.connect(lp).connect(g).connect(mg);
        osc.start(t0);
        osc.stop(t0 + this.stepDur * 9.5);
      });
      // Bajo
      const bass = ctx.createOscillator();
      bass.type = 'sine';
      bass.frequency.value = midi(chord[0] - 12);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.exponentialRampToValueAtTime(0.13, t + 0.08);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + this.stepDur * 7.5);
      bass.connect(bg).connect(mg);
      bass.start(t);
      bass.stop(t + this.stepDur * 8);
    }

    // Arpegio suave
    const pattern = [0, 1, 2, 1, 3, 2, 1, 0];
    if (!(pos === 7 && bar % 2 === 1)) {
      const note = chord[1 + pattern[pos]] + 12 + (this.mood && pos % 3 === 0 ? 12 : 0);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midi(note);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(this.mood ? 0.075 : 0.055, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + this.stepDur * 2.2);
      osc.connect(g).connect(mg);
      osc.start(t);
      osc.stop(t + this.stepDur * 2.4);
    }

    // Capa de tensión: percusión y nota grave suave cuando hay peligro cerca
    if (this.tension > 0.5) {
      if (pos % 2 === 0) this._noise(0.05, 0.028 * this.tension, 'highpass', 4200, 0.8, 0, mg);
      if (pos % 4 === 2) {
        const low = ctx.createOscillator();
        low.type = 'triangle';
        low.frequency.setValueAtTime(midi(chord[1] - 12), t);
        const lg = ctx.createGain();
        lg.gain.setValueAtTime(0.0001, t);
        lg.gain.exponentialRampToValueAtTime(0.05 * this.tension, t + 0.03);
        lg.gain.exponentialRampToValueAtTime(0.0001, t + this.stepDur * 1.4);
        low.connect(lg).connect(mg);
        low.start(t);
        low.stop(t + this.stepDur * 1.5);
      }
    }

    // Pulso grave en modo jefe
    if (this.mood && pos % 2 === 0) {
      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(74, t);
      thump.frequency.exponentialRampToValueAtTime(42, t + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      thump.connect(g).connect(mg);
      thump.start(t);
      thump.stop(t + 0.3);
    }
  }
}
