// Web Audio API Synthesizer + SpeechSynthesis GPS Voice

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastSirenTime = 0;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _ensureReady() {
    if (this.muted) return false;
    if (!this.ctx) this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  speak(text) {
    if (this.muted || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'hi-IN';
      utter.rate = 1.05;
      utter.volume = 0.9;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech errors
    }
  }

  playTone(freq, duration, type = 'sine', volume = 0.22, slideTo = null) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playHorn(type = 'car') {
    if (!this._ensureReady()) return;
    if (type === 'auto') {
      this.playTone(520, 0.14, 'sawtooth', 0.22);
      setTimeout(() => this.playTone(580, 0.18, 'sawtooth', 0.22), 150);
    } else if (type === 'bike') {
      this.playTone(680, 0.16, 'square', 0.16);
    } else if (type === 'bus') {
      this.playTone(180, 0.38, 'sawtooth', 0.25);
      this.playTone(220, 0.38, 'sawtooth', 0.22);
    } else {
      this.playTone(340, 0.25, 'sawtooth', 0.22);
      this.playTone(425, 0.25, 'sawtooth', 0.18);
    }
  }

  playCoin() {
    this.playTone(880, 0.12, 'sine', 0.22);
    setTimeout(() => this.playTone(1320, 0.2, 'sine', 0.22), 85);
  }

  playStunt() {
    this.playTone(440, 0.16, 'triangle', 0.24, 880);
    setTimeout(() => this.playTone(880, 0.22, 'triangle', 0.24, 1180), 120);
  }

  playPurchase() {
    [523, 659, 784].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.2, 'sine', 0.22), i * 75);
    });
  }

  playMissionComplete() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.24, 'triangle', 0.24), idx * 110);
    });
  }

  playBump() {
    this.playTone(120, 0.16, 'square', 0.2, 45);
  }

  playSirenTick() {
    if (!this._ensureReady()) return;
    const now = performance.now();
    if (now - this.lastSirenTime < 700) return;
    this.lastSirenTime = now;
    this.playTone(680, 0.3, 'sine', 0.12, 920);
  }
}

export const sound = new SoundManager();
