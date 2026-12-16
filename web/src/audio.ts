import type { VFXStyle } from './types';

const lengths = {
  select: 0.15, deny: 0.14, confirm: 0.24, modal: 0.16, modalClose: 0.14, tick: 0.06,
  support: 0.72, mantle: 0.78, dread: 0.5, hit: 0.4,
  heavy: 0.4, ultimate: 1.3, virtue: 1.7, affliction: 1.7
};
type Cue = keyof typeof lengths;
type AttackCue = 'support' | 'mantle' | 'dread' | 'hit' | 'heavy';

// Supply relative paths here as recorded effects arrive. Missing entries
// and failed file decodes retain the original synthesized sound.
const files: Partial<Record<Cue, string>> = {};

async function prepareCue(ctx: AudioContext, cue: Cue) {
  const path = files[cue];
  if (path) {
    try {
      const response = await fetch(path);
      if (!response.ok) throw new Error(path);
      return await ctx.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.warn('Using synthesized sound for', cue, error);
    }
  }
  const offline = new OfflineAudioContext(1, Math.ceil(ctx.sampleRate * lengths[cue]), ctx.sampleRate);
  new Synth(offline, offline.destination).play(cue);
  return offline.startRendering();
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceStarted = false;
  muted = false;

  private initialize() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return; // Audio is optional on devices without an available context.
      }
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
  }

  unlock() {
    this.initialize();
    if (!this.ctx) return;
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

  private buffers = new Map<Cue, AudioBuffer>();
  private preparing?: Promise<void>;

  prepareBattle() {
    this.initialize();
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    this.preparing ??= Promise.all((Object.keys(lengths) as Cue[]).map(async cue => {
      try {
        this.buffers.set(cue, await prepareCue(ctx, cue));
      } catch {
        // Live synthesis remains available if offline rendering is unsupported.
      }
    })).then(() => {});
    return this.preparing;
  }

  private play(cue: Cue) {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const buffer = this.buffers.get(cue);
    if (!buffer) {
      new Synth(this.ctx, this.masterGain).play(cue);
      return;
    }
    // Source nodes are single-use. Overlapping voices share the decoded data.
    const voice = this.ctx.createBufferSource();
    voice.buffer = buffer;
    voice.connect(this.masterGain);
    voice.start();
  }

  playCardSelect() { this.play('select'); }
  playDeny() { this.play('deny'); }
  playConfirm() { this.play('confirm'); }
  playModal() { this.play('modal'); }
  playModalClose() { this.play('modalClose'); }
  playTargetTick() { this.play('tick'); }
  playUltimateCutIn() { this.play('ultimate'); }
  playResolveBell(isVirtuous: boolean) { this.play(isVirtuous ? 'virtue' : 'affliction'); }

  playAttackSFX(style: VFXStyle, isUltimate: boolean) {
    if (style === 'riposte' || style === 'swornWard') this.play('support');
    else if (style === 'prismaticMantle') this.play('mantle');
    else if (style === 'dreadMist' || style === 'seraphJudgement') this.play('dread');
    else this.play(isUltimate ? 'heavy' : 'hit');
  }
}

class Synth {
  constructor(private readonly ctx: BaseAudioContext, private readonly masterGain: AudioNode) {}

  play(cue: Cue) {
    switch (cue) {
      case 'select': return this.playCardSelect();
      case 'deny': return this.playDeny();
      case 'confirm': return this.playConfirm();
      case 'modal': return this.playModal();
      case 'modalClose': return this.playModalClose();
      case 'tick': return this.playTargetTick();
      case 'ultimate': return this.playUltimateCutIn();
      case 'virtue':
      case 'affliction': return this.playResolveBell(cue === 'virtue');
      default: return this.attack(cue);
    }
  }

  playCardSelect() {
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

  playDeny() {
    const now = this.ctx.currentTime;
    // Muted low wood/stone thud for unavailable or cooling actions
    this.playNoiseBurst(0.055, 520, 0.09);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(76, now + 0.11);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playConfirm() {
    const now = this.ctx.currentTime;
    // Warm resonant seal/commit chime (fifth interval + soft parchment snap)
    this.playNoiseBurst(0.05, 1600, 0.1);
    for (const [f, delay, gain] of [[440, 0, 0.075], [659.25, 0.028, 0.06]] as const) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + delay);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(gain, now + delay + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.19);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.21);
    }
  }

  playModal() {
    const now = this.ctx.currentTime;
    // Quiet rising parchment/stone settle when opening Profile or Battle Menu
    this.playNoiseBurst(0.065, 1050, 0.07);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(270, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.11);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playModalClose() {
    const now = this.ctx.currentTime;
    // Softer descending settle when dismissing Profile or Battle Menu
    this.playNoiseBurst(0.055, 780, 0.055);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(215, now + 0.1);
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playTargetTick() {
    const now = this.ctx.currentTime;
    // Subtle low tick when shifting focus between targets
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.04);
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  attack(cue: AttackCue) {
    const now = this.ctx.currentTime;

    if (cue === 'support' || cue === 'mantle') {
      // Shimmering harmonic triad
      const notes = cue === 'mantle' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
      notes.forEach((f, idx) => {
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

    if (cue === 'dread') {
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

    const isUltimate = cue === 'heavy';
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
