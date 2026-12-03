// Lightweight Web Audio synthesizer for observatory UI & capsule feedback

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone({ freq = 440, endFreq = null, duration = 0.14, type = "sine", gain = 0.08, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  release() {
    this.playTone({ freq: 330, endFreq: 520, duration: 0.12, type: "triangle", gain: 0.09 });
    this.playTone({ freq: 660, endFreq: 780, duration: 0.09, type: "sine", gain: 0.05, delay: 0.04 });
  }

  exitTransfer() {
    this.playTone({ freq: 523.25, duration: 0.16, type: "sine", gain: 0.08 });
    this.playTone({ freq: 659.25, duration: 0.2, type: "sine", gain: 0.07, delay: 0.07 });
  }

  land() {
    this.playTone({ freq: 240, endFreq: 170, duration: 0.1, type: "triangle", gain: 0.07 });
  }

  zap() {
    this.playTone({ freq: 210, endFreq: 68, duration: 0.26, type: "sawtooth", gain: 0.1 });
    this.playTone({ freq: 880, endFreq: 190, duration: 0.18, type: "square", gain: 0.05 });
  }

  penumbraDrain() {
    this.playTone({ freq: 185, endFreq: 75, duration: 0.34, type: "triangle", gain: 0.11 });
  }

  fall() {
    this.playTone({ freq: 340, endFreq: 95, duration: 0.36, type: "sine", gain: 0.09 });
  }

  phaseClear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playTone({ freq: f, duration: 0.28, type: "sine", gain: 0.07, delay: idx * 0.075 });
    });
  }

  victory() {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      this.playTone({ freq: f, duration: 0.42, type: "triangle", gain: 0.075, delay: idx * 0.09 });
    });
  }
}
