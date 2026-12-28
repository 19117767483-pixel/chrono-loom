(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});

  // 星穹五声音阶频率
  const SCALE = [
    220.0, 261.63, 293.66, 329.63, 392.0,
    440.0, 523.25, 587.33, 659.25, 783.99,
    880.0, 1046.5, 1174.66, 1318.51
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.delay = null;
      this.muted = false;
      this.initialized = false;
      this.activeVoices = 0;
      this.maxVoices = 16; // 严格控制同时发声数，彻底杜绝移动端音频线程卡死
      this.lastPlayMap = {};
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.38;

        this.delay = this.ctx.createDelay(0.5);
        this.delay.delayTime.value = 0.22;
        const fb = this.ctx.createGain();
        fb.gain.value = 0.24;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 2400;

        this.delay.connect(filter);
        filter.connect(fb);
        fb.connect(this.delay);
        filter.connect(this.master);
        this.master.connect(this.ctx.destination);

        this.startAmbientDrone();
        this.initialized = true;
      } catch (e) {
        this.initialized = false;
      }
    }

    startAmbientDrone() {
      if (!this.ctx) return;
      [110.0, 164.81].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        filter.type = 'lowpass';
        filter.frequency.value = 380;
        gain.gain.value = idx === 0 ? 0.045 : 0.018;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        osc.start();
      });
    }

    _throttled(key, minMs) {
      const now = performance.now();
      if (this.lastPlayMap[key] && now - this.lastPlayMap[key] < minMs) {
        return true;
      }
      this.lastPlayMap[key] = now;
      return false;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.38, this.ctx.currentTime, 0.04);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    // 用 WebAudio 原生定时 start(startTime) 替代 setTimeout，避免堆积和释放泄漏
    _playTone(freq, duration, type = 'sine', volume = 0.15, delaySend = 0.28, slideTo = null, offsetSec = 0) {
      if (this.muted || !this.ctx || this.activeVoices >= this.maxVoices) return;
      try {
        const now = this.ctx.currentTime + offsetSec;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(35, slideTo), now + duration);
        }

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(this.master);

        let send = null;
        if (delaySend > 0 && this.delay) {
          send = this.ctx.createGain();
          send.gain.value = delaySend;
          gain.connect(send);
          send.connect(this.delay);
        }

        this.activeVoices++;
        osc.onended = () => {
          this.activeVoices = Math.max(0, this.activeVoices - 1);
          try {
            osc.disconnect();
            gain.disconnect();
            if (send) send.disconnect();
          } catch (_) {}
        };

        osc.start(now);
        osc.stop(now + duration + 0.03);
      } catch (_) {}
    }

    playLoopCollapse(capturedCount, combo = 1, perfect = false) {
      if (this._throttled('loop', 70)) return;
      const baseIdx = Math.min(SCALE.length - 4, Math.floor((combo - 1) * 0.65));
      const chordSize = Math.min(3, 1 + Math.min(2, capturedCount));
      this._playTone(130, 0.28, 'sine', 0.22, 0.12, 54, 0);
      for (let i = 0; i < chordSize; i++) {
        const freq = SCALE[Math.min(SCALE.length - 1, baseIdx + i * 2)];
        this._playTone(freq, 0.45 + i * 0.06, i === 0 ? 'triangle' : 'sine', 0.14, 0.45, null, i * 0.036);
      }
      if (perfect || capturedCount >= 4) {
        this._playTone(SCALE[SCALE.length - 1], 0.55, 'sine', 0.12, 0.55, null, 0.1);
      }
    }

    playEchoSnap(hitCount = 0) {
      if (this._throttled('snap', 80)) return;
      this._playTone(520, 0.2, 'sawtooth', 0.08, 0.22, 180, 0);
      this._playTone(880, 0.24, 'triangle', 0.11, 0.42, 1318, 0);
      if (hitCount > 0) {
        this._playTone(1046.5, 0.3, 'sine', 0.13, 0.5, null, 0.05);
      }
    }

    playGraze() {
      if (this._throttled('graze', 110)) return;
      const f = SCALE[Math.floor(Math.random() * 5) + 7];
      this._playTone(f, 0.11, 'sine', 0.05, 0.2);
    }

    playHit(pitchScale = 1) {
      if (this._throttled('hit', 65)) return;
      this._playTone(320 * pitchScale, 0.13, 'triangle', 0.12, 0.18, 160);
    }

    playPickup() {
      if (this._throttled('pickup', 80)) return;
      this._playTone(587.33, 0.18, 'sine', 0.13, 0.4, null, 0);
      this._playTone(880, 0.28, 'sine', 0.13, 0.5, null, 0.065);
    }

    playDamage() {
      if (this._throttled('dmg', 180)) return;
      this._playTone(165, 0.34, 'sawtooth', 0.18, 0.15, 55, 0);
      this._playTone(118, 0.38, 'square', 0.1, 0.08, 48, 0);
    }

    playFanfare(isBoss = false) {
      if (this._throttled('fanfare', 250)) return;
      const notes = isBoss ? [220, 207.65, 164.81, 110] : [392, 440, 587.33, 783.99];
      notes.forEach((f, idx) => {
        this._playTone(f, 0.52, isBoss ? 'sawtooth' : 'triangle', isBoss ? 0.1 : 0.13, 0.42, null, idx * 0.09);
      });
    }
  }

  CL.SoundEngine = SoundEngine;
})();
