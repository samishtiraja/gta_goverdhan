// Web Audio API Synthesizer for Desi Sound Effects

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastSirenTime = 0;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMuted(muted) {
    this.muted = muted;
  }

  playTone(freq, duration, type = 'sine', volume = 0.14, slideTo = null) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playHorn(type = 'car') {
    if (this.muted || !this.ctx) return;
    if (type === 'auto') {
      this.playTone(520, 0.12, 'sawtooth', 0.12);
      setTimeout(() => this.playTone(580, 0.16, 'sawtooth', 0.12), 140);
    } else if (type === 'bike') {
      this.playTone(680, 0.14, 'square', 0.08);
    } else if (type === 'bus') {
      this.playTone(180, 0.35, 'sawtooth', 0.15);
      this.playTone(220, 0.35, 'sawtooth', 0.12);
    } else {
      this.playTone(340, 0.22, 'sawtooth', 0.12);
      this.playTone(425, 0.22, 'sawtooth', 0.1);
    }
  }

  playCoin() {
    this.playTone(880, 0.1, 'sine', 0.14);
    setTimeout(() => this.playTone(1320, 0.18, 'sine', 0.14), 80);
  }

  playStunt() {
    this.playTone(440, 0.15, 'triangle', 0.15, 880);
    setTimeout(() => this.playTone(880, 0.2, 'triangle', 0.15, 1180), 120);
  }

  playPurchase() {
    [523, 659, 784].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.18, 'sine', 0.15), i * 70);
    });
  }

  playMissionComplete() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.22, 'triangle', 0.16), idx * 110);
    });
  }

  playBump() {
    this.playTone(110, 0.14, 'square', 0.12, 45);
  }

  playSirenTick() {
    if (this.muted || !this.ctx) return;
    const now = performance.now();
    if (now - this.lastSirenTime < 700) return;
    this.lastSirenTime = now;
    this.playTone(680, 0.3, 'sine', 0.06, 920);
  }
}

export const sound = new SoundManager();
