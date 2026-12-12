// Procedural Web Audio gothic soundscape & tactile combat SFX (zero external audio files required)
import { VFXStyle } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceStarted = false;
  muted = false;

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.ambienceStarted) {
      this.ambienceStarted = true;
      this.startCathedralAmbience();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.06);
    }
    return this.muted;
  }

  private startCathedralAmbience() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Deep, whisper-quiet gothic cathedral drone (D2 + A2)
    const freqs = [73.42, 110.0];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      g.gain.setValueAtTime(0.0, now);
      g.gain.linearRampToValueAtTime(0.055, now + 2.2);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
    }
  }

  playCardSelect() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Crisp parchment/tarot card slide (filtered short noise + soft gold ping)
    this.playNoiseBurst(0.065, 1800, 0.14);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playAttackSFX(style: VFXStyle, isUltimate: boolean) {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (style === 'goldenShield' || style === 'lucidityHeal' || style === 'starlightBurst') {
      // Shimmering harmonic triad
      const notes = style === 'starlightBurst' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
      notes.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.001, now + idx * 0.045);
        g.gain.linearRampToValueAtTime(0.11, now + idx * 0.045 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.55);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.045);
        osc.stop(now + idx * 0.045 + 0.58);
      });
      return;
    }

    if (style === 'dreadMist' || style === 'seraphJudgement') {
      // Eerie dissonant whisper swell
      this.playNoiseBurst(0.38, 650, 0.22);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.42);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.46);
      return;
    }

    // Impactful melee/arcane slash + sub thud
    this.playNoiseBurst(isUltimate ? 0.28 : 0.14, isUltimate ? 2400 : 1900, isUltimate ? 0.34 : 0.22);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(isUltimate ? 150 : 120, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + (isUltimate ? 0.34 : 0.18));
    sg.gain.setValueAtTime(isUltimate ? 0.42 : 0.28, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + (isUltimate ? 0.36 : 0.20));
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.38);
  }

  playUltimateCutIn() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Dramatic gothic organ/choir fifth swell
    const chord = [146.83, 220.0, 293.66, 440.0];
    for (const f of chord) {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(350, now);
      lp.frequency.exponentialRampToValueAtTime(1600, now + 0.35);
      lp.frequency.exponentialRampToValueAtTime(420, now + 1.2);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.28);
    }
  }

  playResolveBell(isVirtuous: boolean) {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = isVirtuous ? [392.0, 587.33, 783.99] : [130.81, 185.0, 246.94];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.65);
    }
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number) {
    if (!this.ctx || !this.masterGain) return;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start();
  }
}

export const sound = new SoundEngine();
