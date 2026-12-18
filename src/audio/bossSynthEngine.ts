import { BossPhase, SynthTimbre } from '../data/bosses';

const NOTE_MAP: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function noteToFreq(note: string): number {
  const match = note.match(/^([A-G][#b]?)(-?\d)$/);
  if (!match) return 440;
  const pitch = NOTE_MAP[match[1]] ?? 0;
  const octave = parseInt(match[2], 10);
  const midi = (octave + 1) * 12 + pitch;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface PlaybackSnapshot {
  isPlaying: boolean;
  /** 0-based continuous beat position inside current measure (e.g. 0..2.999 for 3/4) */
  beatInMeasure: number;
  /** 1-based integer beat (1..beatsPerMeasure) */
  currentBeat: number;
  measureIndex: number;
  totalBeatsElapsed: number;
  effectiveBpm: number;
}

class BossSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;

  private isPlaying = false;
  private phase: BossPhase | null = null;
  private speedMultiplier = 1;
  private metronomeEnabled = true;
  private metronomeOnly = false;
  private volume = 0.78;

  private timerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private currentMeasure = 0;
  private totalStepsScheduled = 0;

  // Timeline reference for precise visual synchronization
  private lastAnchorAudioTime = 0;
  private lastAnchorMeasure = 0;
  private lastAnchorStep = 0;
  private lastAnchorStepDuration = 0.25;

  private listeners = new Set<() => void>();

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.2;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.68;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = 0.42;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createCathedralIR(this.ctx, 2.4, 2.8);

      this.dryGain.connect(compressor);
      this.wetGain.connect(this.reverbNode);
      this.reverbNode.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createCathedralIR(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft exponential tail with early reflection smoothing
        const env = Math.pow(1 - t, decay) * (i < 400 ? i / 400 : 1);
        data[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
    }
    return impulse;
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit() {
    this.listeners.forEach((cb) => cb());
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    this.emit();
  }

  getVolume(): number {
    return this.volume;
  }

  setMetronome(enabled: boolean) {
    this.metronomeEnabled = enabled;
    this.emit();
  }

  getMetronome(): boolean {
    return this.metronomeEnabled;
  }

  setMetronomeOnly(only: boolean) {
    this.metronomeOnly = only;
    if (only) {
      this.metronomeEnabled = true;
    }
    this.emit();
  }

  getMetronomeOnly(): boolean {
    return this.metronomeOnly;
  }

  setSpeedMultiplier(mult: number) {
    this.speedMultiplier = Math.max(0.5, Math.min(1.3, mult));
    this.emit();
  }

  getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  getIsPlaying(): boolean {
    return this.isPlaying;
  }

  playPhase(phase: BossPhase, restart = true) {
    this.ensureContext();
    this.phase = phase;
    if (restart) {
      this.currentStep = 0;
      this.currentMeasure = 0;
      this.totalStepsScheduled = 0;
      if (this.ctx) {
        this.nextStepTime = this.ctx.currentTime + 0.05;
        this.lastAnchorAudioTime = this.nextStepTime;
        this.lastAnchorMeasure = 0;
        this.lastAnchorStep = 0;
      }
    }

    if (!this.isPlaying) {
      this.isPlaying = true;
      if (this.ctx && this.nextStepTime < this.ctx.currentTime) {
        this.nextStepTime = this.ctx.currentTime + 0.05;
      }
      this.startSchedulerLoop();
    }
    this.emit();
  }

  updatePhaseLive(phase: BossPhase) {
    this.phase = phase;
    this.currentStep = 0;
    this.currentMeasure = 0;
    if (this.ctx && this.isPlaying) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }
    this.emit();
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.emit();
  }

  toggle(phase: BossPhase) {
    if (this.isPlaying) {
      this.stop();
    } else {
      this.playPhase(phase, true);
    }
  }

  private getStepDuration(phase: BossPhase): number {
    const effectiveBpm = phase.bpm * this.speedMultiplier;
    // If beatUnit is 8 (e.g. 6/8), each beat in BPM is either dotted quarter or eighth;
    // our 6/8 phases store BPM as eighth-note beat pulse = 2x or direct pulse per beat:
    // For 3/4 and 4/4, 1 beat = quarter note, and subdivisions = 2 per beat (eighth notes).
    // For 6/8, 6 beatsPerMeasure and 6 subdivisionsPerMeasure -> 1 subdivision = 1 eighth beat!
    const subsPerBeat = phase.subdivisionsPerMeasure / phase.beatsPerMeasure;
    const beatDur = 60 / effectiveBpm;
    return beatDur / subsPerBeat;
  }

  private startSchedulerLoop() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
    }
    const lookaheadMs = 25;
    const scheduleAheadSec = 0.12;

    this.timerId = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx || !this.phase) return;
      while (this.nextStepTime < this.ctx.currentTime + scheduleAheadSec) {
        this.scheduleStep(this.phase, this.currentMeasure, this.currentStep, this.nextStepTime);
        const stepDur = this.getStepDuration(this.phase);

        this.lastAnchorAudioTime = this.nextStepTime;
        this.lastAnchorMeasure = this.currentMeasure;
        this.lastAnchorStep = this.currentStep;
        this.lastAnchorStepDuration = stepDur;

        this.nextStepTime += stepDur;
        this.currentStep += 1;
        this.totalStepsScheduled += 1;
        if (this.currentStep >= this.phase.subdivisionsPerMeasure) {
          this.currentStep = 0;
          this.currentMeasure = (this.currentMeasure + 1) % this.phase.measures.length;
        }
      }
    }, lookaheadMs);
  }

  private scheduleStep(phase: BossPhase, measureIdx: number, stepIdx: number, time: number) {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const measure = phase.measures[measureIdx % phase.measures.length];
    const stepDur = this.getStepDuration(phase);
    const subsPerBeat = phase.subdivisionsPerMeasure / phase.beatsPerMeasure;
    const isBeatBoundary = stepIdx % subsPerBeat === 0;
    const beatNumber = Math.floor(stepIdx / subsPerBeat) + 1;

    if (!this.metronomeOnly) {
      // 1. Sustained chord pad on beat 1
      if (stepIdx === 0 && measure.chord && measure.chord.length > 0) {
        const chordDur = stepDur * phase.subdivisionsPerMeasure * 0.95;
        this.playChordPad(measure.chord, time, chordDur, phase.timbre);
      }

      // 2. Bass note
      const bassNote = measure.bass[stepIdx];
      if (bassNote) {
        this.playBass(noteToFreq(bassNote), time, stepDur * 1.6, phase.timbre);
      }

      // 3. Lead melody note
      const melodyNote = measure.melody[stepIdx];
      if (melodyNote) {
        this.playMelody(noteToFreq(melodyNote), time, stepDur * 1.45, phase.timbre);
      }

      // 4. Percussion
      const perc = measure.percussion?.[stepIdx];
      if (perc) {
        this.playPercussion(perc, time);
      }
    }

    // 5. Metronome click & strike accent cue
    const shouldTick = this.metronomeOnly || this.metronomeEnabled;
    if (shouldTick && isBeatBoundary) {
      const isDownbeat = beatNumber === 1;
      const isStrikeBeat = phase.strikeBeats.some((sb) => Math.abs(sb - beatNumber) < 0.05);
      this.playMetronomeTick(time, isDownbeat, isStrikeBeat);
    } else if (shouldTick && !isBeatBoundary) {
      // Check half-beat strike (e.g. 2.5)
      const exactBeat = stepIdx / subsPerBeat + 1;
      const isHalfStrike = phase.strikeBeats.some((sb) => Math.abs(sb - exactBeat) < 0.05);
      if (isHalfStrike) {
        this.playMetronomeTick(time, false, true);
      }
    }
  }

  private playMelody(freq: number, time: number, dur: number, timbre: SynthTimbre) {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (timbre === 'solo-piano') {
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 2, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, time);
      filter.frequency.exponentialRampToValueAtTime(700, time + dur * 1.2);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.26, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 1.5);
    } else if (timbre === 'brass-war' || timbre === 'anvil-order') {
      osc.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 1.003, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(650, time);
      filter.frequency.exponentialRampToValueAtTime(1950, time + 0.07);
      filter.frequency.exponentialRampToValueAtTime(900, time + dur);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.14, time + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 1.1);
    } else if (timbre === 'cello-lament') {
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.5, time);
      osc2.frequency.setValueAtTime(freq, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1350, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.16, time + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 1.25);
    } else {
      // waltz-strings / cathedral-choir
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 0.997, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.14, time + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 1.3);
    }

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryGain);
    gain.connect(this.wetGain);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur * 1.6);
    osc2.stop(time + dur * 1.6);
  }

  private playChordPad(notes: string[], time: number, dur: number, timbre: SynthTimbre) {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(timbre === 'cathedral-choir' ? 1200 : 880, time);

    const padGain = this.ctx.createGain();
    const peak = timbre === 'solo-piano' ? 0.055 : 0.085;
    padGain.gain.setValueAtTime(0.0001, time);
    padGain.gain.linearRampToValueAtTime(peak, time + Math.min(0.25, dur * 0.25));
    padGain.gain.setValueAtTime(peak * 0.85, time + dur * 0.72);
    padGain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    filter.connect(padGain);
    padGain.connect(this.dryGain);
    padGain.connect(this.wetGain);

    notes.forEach((n) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = timbre === 'solo-piano' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(noteToFreq(n), time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    });
  }

  private playBass(freq: number, time: number, dur: number, timbre: SynthTimbre) {
    if (!this.ctx || !this.dryGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = timbre === 'solo-piano' ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.22, time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryGain);

    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  private playPercussion(type: 'kick' | 'timpani' | 'bell' | 'anvil' | 'snare', time: number) {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    if (type === 'kick' || type === 'timpani') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const startF = type === 'timpani' ? 125 : 105;
      const endF = type === 'timpani' ? 52 : 40;
      osc.frequency.setValueAtTime(startF, time);
      osc.frequency.exponentialRampToValueAtTime(endF, time + 0.14);

      gain.gain.setValueAtTime(0.35, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + (type === 'timpani' ? 0.42 : 0.25));

      osc.connect(gain);
      gain.connect(this.dryGain);
      if (type === 'timpani') gain.connect(this.wetGain);
      osc.start(time);
      osc.stop(time + 0.45);
    } else if (type === 'bell' || type === 'anvil') {
      const baseFreq = type === 'anvil' ? 680 : 440;
      const ratios = type === 'anvil' ? [1, 1.52, 2.41] : [1, 2.0, 2.76];
      ratios.forEach((r, idx) => {
        if (!this.ctx || !this.dryGain || !this.wetGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * r, time);
        const amp = (type === 'anvil' ? 0.15 : 0.12) / (idx + 1);
        const tail = type === 'anvil' ? 0.7 : 1.4;
        gain.gain.setValueAtTime(amp, time);
        gain.gain.exponentialRampToValueAtTime(0.0005, time + tail);
        osc.connect(gain);
        gain.connect(this.dryGain);
        gain.connect(this.wetGain);
        osc.start(time);
        osc.stop(time + tail + 0.05);
      });
    } else if (type === 'snare') {
      const bufSize = Math.floor(this.ctx.sampleRate * 0.14);
      const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.11, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.dryGain);
      gain.connect(this.wetGain);
      noise.start(time);
    }
  }

  private playMetronomeTick(time: number, isDownbeat: boolean, isStrikeBeat: boolean) {
    if (!this.ctx || !this.dryGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const freq = isStrikeBeat ? 1320 : isDownbeat ? 980 : 660;
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, time + 0.035);

    const amp = isStrikeBeat ? 0.16 : isDownbeat ? 0.12 : 0.065;
    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    osc.connect(gain);
    gain.connect(this.dryGain);
    osc.start(time);
    osc.stop(time + 0.045);
  }

  /**
   * Returns live, sub-millisecond beat phase synchronized to AudioContext.currentTime
   */
  getSnapshot(): PlaybackSnapshot {
    if (!this.isPlaying || !this.ctx || !this.phase) {
      return {
        isPlaying: false,
        beatInMeasure: 0,
        currentBeat: 1,
        measureIndex: 0,
        totalBeatsElapsed: 0,
        effectiveBpm: this.phase ? Math.round(this.phase.bpm * this.speedMultiplier) : 112,
      };
    }

    const stepDur = this.lastAnchorStepDuration || this.getStepDuration(this.phase);
    const dt = Math.max(0, this.ctx.currentTime - this.lastAnchorAudioTime);
    const subsPerBeat = this.phase.subdivisionsPerMeasure / this.phase.beatsPerMeasure;

    const exactStep = this.lastAnchorStep + dt / stepDur;
    const wrappedStep = exactStep % this.phase.subdivisionsPerMeasure;
    const beatInMeasure = wrappedStep / subsPerBeat;
    const currentBeat = Math.floor(beatInMeasure) + 1;

    return {
      isPlaying: true,
      beatInMeasure,
      currentBeat: Math.min(this.phase.beatsPerMeasure, Math.max(1, currentBeat)),
      measureIndex: this.lastAnchorMeasure,
      totalBeatsElapsed: (this.totalStepsScheduled + dt / stepDur) / subsPerBeat,
      effectiveBpm: Math.round(this.phase.bpm * this.speedMultiplier),
    };
  }
}

export const bossSynth = new BossSynthEngine();
