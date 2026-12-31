// Procedural Web Audio API horror sound engine (zero external audio loading failures)
export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.ambientGain = null;
    this._stepTimer = 0;
    this._beatTimer = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this._startAmbient();
  }

  _startAmbient() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    this.ambientGain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 46;
    osc2.type = 'sine';
    osc2.frequency.value = 69.5;

    filter.type = 'lowpass';
    filter.frequency.value = 135;

    this.ambientGain.gain.value = 0.04;
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.ctx.destination);
    osc.start();
    osc2.start();
  }

  playFootstep(sprinting = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sprinting ? 105 : 78, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.09);
    gain.gain.setValueAtTime(sprinting ? 0.1 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playDoor() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.32);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playPickup() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playHeartbeat(intensity = 0.5) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const beat = (delay, vol) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(64, now + delay);
      osc.frequency.exponentialRampToValueAtTime(32, now + delay + 0.14);
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.18);
    };
    beat(0, 0.16 * intensity);
    beat(0.22, 0.11 * intensity);
  }

  playJumpscare() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [190, 277, 415, 740].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 1.18, now + 0.65);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.88);
    });
  }

  update(player, yunaDist, dt) {
    if (!this.ctx) return;
    if (player.isMoving && player.isAlive) {
      const interval = player.isSprinting ? 0.31 : player.isCrouching ? 0.66 : 0.48;
      this._stepTimer += dt;
      if (this._stepTimer >= interval) {
        this._stepTimer = 0;
        this.playFootstep(player.isSprinting);
      }
    } else {
      this._stepTimer = 0;
    }

    if (yunaDist < 12) {
      const closeness = Math.max(0.2, 1 - yunaDist / 12);
      const beatInterval = Math.max(0.45, 1.35 - closeness * 0.85);
      this._beatTimer += dt;
      if (this._beatTimer >= beatInterval) {
        this._beatTimer = 0;
        this.playHeartbeat(closeness);
      }
    }
  }
}
