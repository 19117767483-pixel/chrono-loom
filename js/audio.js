(() => {
  const CL = (window.ChronoLoom = window.ChronoLoom || {});

  // D 小调 / F 大调星穹五声音阶频率（永远和谐空灵）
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
      this.droneOscs = [];
      this.initialized = false;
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

      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;

      // 空间延迟回响（营造深空星象厅堂感）
      this.delay = this.ctx.createDelay(0.6);
      this.delay.delayTime.value = 0.24;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.3;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2600;

      this.delay.connect(filter);
      filter.connect(fb);
      fb.connect(this.delay);
      filter.connect(this.master);
      this.master.connect(this.ctx.destination);

      this.startAmbientDrone();
      this.initialized = true;
    }

    startAmbientDrone() {
      if (!this.ctx) return;
      const freqs = [110.0, 164.81, 220.0];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        gain.gain.value = idx === 0 ? 0.055 : 0.024;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        osc.start();
        this.droneOscs.push({ osc, gain });
      });
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    _playTone(freq, duration, type = 'sine', volume = 0.16, delaySend = 0.35, slideTo = null) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.master);
      if (delaySend > 0 && this.delay) {
        const send = this.ctx.createGain();
        send.gain.value = delaySend;
        gain.connect(send);
        send.connect(this.delay);
      }

      osc.start(now);
      osc.stop(now + duration + 0.03);
    }

    // 闭环坍缩和弦：根据捕获数量与连击弹奏清澈水晶琶音
    playLoopCollapse(capturedCount, combo = 1, perfect = false) {
      if (this.muted || !this.ctx) return;
      const baseIdx = Math.min(SCALE.length - 4, Math.floor((combo - 1) * 0.7));
      const chordSize = Math.min(4, 1 + Math.max(1, Math.min(3, capturedCount)));

      // 低频坍缩脉冲
      this._playTone(130, 0.32, 'sine', 0.24, 0.15, 52);

      for (let i = 0; i < chordSize; i++) {
        const freq = SCALE[Math.min(SCALE.length - 1, baseIdx + i * 2)];
        setTimeout(() => {
          this._playTone(freq, 0.55 + i * 0.08, i === 0 ? 'triangle' : 'sine', 0.15, 0.55);
        }, i * 38);
      }

      if (perfect || capturedCount >= 4) {
        setTimeout(() => {
          this._playTone(SCALE[SCALE.length - 1], 0.7, 'sine', 0.13, 0.7);
        }, 120);
      }
    }

    // 时弦折跃：空间撕裂 + 拨弦高频
    playEchoSnap(hitCount = 0) {
      if (this.muted || !this.ctx) return;
      this._playTone(540, 0.22, 'sawtooth', 0.09, 0.3, 180);
      this._playTone(880, 0.26, 'triangle', 0.12, 0.5, 1320);
      if (hitCount > 0) {
        setTimeout(() => {
          this._playTone(1046.5, 0.35, 'sine', 0.14, 0.6);
        }, 55);
      }
    }

    // 擦弹微鸣
    playGraze() {
      if (this.muted || !this.ctx) return;
      const f = SCALE[Math.floor(Math.random() * 5) + 7];
      this._playTone(f, 0.12, 'sine', 0.055, 0.25);
    }

    // 敌人破盾 / 命中
    playHit(pitchScale = 1) {
      if (this.muted || !this.ctx) return;
      this._playTone(320 * pitchScale, 0.14, 'triangle', 0.14, 0.2, 160);
    }

    // 拾取星髓 / 回复
    playPickup() {
      if (this.muted || !this.ctx) return;
      this._playTone(587.33, 0.2, 'sine', 0.14, 0.5);
      setTimeout(() => this._playTone(880, 0.34, 'sine', 0.14, 0.6), 70);
    }

    // 玩家受击
    playDamage() {
      if (this.muted || !this.ctx) return;
      this._playTone(170, 0.38, 'sawtooth', 0.2, 0.2, 55);
      this._playTone(122, 0.42, 'square', 0.12, 0.1, 48);
    }

    // 纪元跃迁 / Boss 降临 / 选卡
    playFanfare(isBoss = false) {
      if (this.muted || !this.ctx) return;
      const notes = isBoss ? [220, 207.65, 164.81, 110] : [392, 440, 587.33, 783.99];
      notes.forEach((f, idx) => {
        setTimeout(() => {
          this._playTone(f, 0.65, isBoss ? 'sawtooth' : 'triangle', isBoss ? 0.11 : 0.14, 0.55);
        }, idx * 95);
      });
    }
  }

  CL.SoundEngine = SoundEngine;
})();
