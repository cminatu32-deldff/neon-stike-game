import type { LootType, WeaponId } from '../types/game';

class NeonAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.85;
  private heartbeatTimer: number | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopHeartbeat();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  public unlock(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.noiseBuffer) {
        const length = this.ctx.sampleRate * 0.6;
        const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getOut(): AudioNode {
    return this.masterGain ?? this.ctx!.destination;
  }

  public playFire(weapon: WeaponId): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const out = this.getOut();
    const now = ctx.currentTime;

    if (weapon === 'pulse_blaster') {
      // Tactical pistol snap + crisp metallic slide pop
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.11);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.13);
      this.playNoiseBurst(ctx, now, 0.085, 2200, 420, 0.2);
      return;
    }

    if (weapon === 'burst_smg') {
      // Snappy tight SMG crack
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420 + Math.random() * 40, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.065);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, now);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.08);
      this.playNoiseBurst(ctx, now, 0.06, 2600, 560, 0.19);
      return;
    }

    if (weapon === 'assault_rifle') {
      // Punchy tactical carbine bark + chamber thump
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(240, now);
      thump.frequency.exponentialRampToValueAtTime(58, now + 0.12);
      tGain.gain.setValueAtTime(0.32, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      thump.connect(tGain);
      tGain.connect(out);
      thump.start(now);
      thump.stop(now + 0.14);
      this.playNoiseBurst(ctx, now, 0.12, 2400, 290, 0.28);
      this.playTone(ctx, now + 0.015, 1180, 480, 0.04, 'square', 0.07);
      return;
    }

    if (weapon === 'scatter_shotgun') {
      // Deep punchy combat shotgun boom + rack noise
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
      gain.gain.setValueAtTime(0.36, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(860, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + 0.29);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.32);

      this.playNoiseBurst(ctx, now, 0.26, 1500, 160, 0.32);
      // Pump rack sound
      this.playNoiseBurst(ctx, now + 0.24, 0.07, 1800, 900, 0.08);
      this.playNoiseBurst(ctx, now + 0.34, 0.07, 1100, 2100, 0.09);
      return;
    }

    if (weapon === 'rail_sniper') {
      // Electric charging rail whine + supersonic crack
      const charge = ctx.createOscillator();
      const chargeGain = ctx.createGain();
      charge.type = 'sawtooth';
      charge.frequency.setValueAtTime(280, now);
      charge.frequency.exponentialRampToValueAtTime(2600, now + 0.07);
      charge.frequency.exponentialRampToValueAtTime(110, now + 0.38);
      chargeGain.gain.setValueAtTime(0.06, now);
      chargeGain.gain.linearRampToValueAtTime(0.28, now + 0.06);
      chargeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      charge.connect(chargeGain);
      chargeGain.connect(out);
      charge.start(now);
      charge.stop(now + 0.44);

      const crack = ctx.createOscillator();
      const crackGain = ctx.createGain();
      crack.type = 'square';
      crack.frequency.setValueAtTime(1850, now + 0.02);
      crack.frequency.exponentialRampToValueAtTime(60, now + 0.24);
      crackGain.gain.setValueAtTime(0.18, now + 0.02);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      crack.connect(crackGain);
      crackGain.connect(out);
      crack.start(now + 0.02);
      crack.stop(now + 0.28);

      this.playNoiseBurst(ctx, now + 0.02, 0.22, 3200, 320, 0.24);
      return;
    }

    // plasma_cannon rapid rotary zap
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620 + Math.random() * 95, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.075);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.setValueAtTime(2.0, now);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.085);
    this.playNoiseBurst(ctx, now, 0.045, 1800, 600, 0.09);
  }

  public playReload(weapon: WeaponId): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchScale =
      weapon === 'pulse_blaster' ? 1.25 : weapon === 'burst_smg' ? 1.15 : weapon === 'assault_rifle' ? 1.0 : weapon === 'scatter_shotgun' ? 0.78 : weapon === 'rail_sniper' ? 0.92 : 0.85;

    this.playTone(ctx, now, 420 * pitchScale, 210 * pitchScale, 0.06, 'square', 0.09);
    this.playTone(ctx, now + 0.2, 220 * pitchScale, 680 * pitchScale, 0.26, 'sine', 0.11);
    this.playTone(ctx, now + 0.52, 860 * pitchScale, 520 * pitchScale, 0.07, 'triangle', 0.14);
  }

  public playHitmarker(isCrit: boolean, style: 'crisp' | 'arcade' | 'heavy' = 'crisp'): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (style === 'arcade') {
      if (isCrit) {
        this.playTone(ctx, now, 1046, 1568, 0.06, 'square', 0.12);
        this.playTone(ctx, now + 0.04, 1568, 2093, 0.09, 'square', 0.12);
      } else {
        this.playTone(ctx, now, 784, 1046, 0.05, 'square', 0.08);
      }
      return;
    }
    if (style === 'heavy') {
      if (isCrit) {
        this.playTone(ctx, now, 420, 140, 0.12, 'sawtooth', 0.16);
        this.playTone(ctx, now + 0.02, 1680, 2240, 0.09, 'triangle', 0.15);
      } else {
        this.playTone(ctx, now, 320, 110, 0.09, 'triangle', 0.15);
      }
      return;
    }
    if (isCrit) {
      this.playTone(ctx, now, 1320, 1760, 0.07, 'triangle', 0.16);
      this.playTone(ctx, now + 0.045, 1980, 2400, 0.12, 'sine', 0.15);
    } else {
      this.playTone(ctx, now, 980, 740, 0.055, 'triangle', 0.11);
    }
  }

  public playElimination(streak = 1): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = 523.25 * Math.min(1.4, 1 + (streak - 1) * 0.08);
    this.playTone(ctx, now, base, base, 0.11, 'triangle', 0.16);
    this.playTone(ctx, now + 0.08, base * 1.25, base * 1.25, 0.12, 'triangle', 0.16);
    this.playTone(ctx, now + 0.16, base * 1.5, base * 2, 0.24, 'sine', 0.18);
  }

  public playLootPickup(type: LootType): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (type === 'airdrop' || type === 'scatter_shotgun' || type === 'rail_sniper' || type === 'plasma_cannon') {
      const notes = [440, 554.37, 659.25, 880, 1108.73];
      notes.forEach((freq, i) => {
        this.playTone(ctx, now + i * 0.06, freq, freq * 1.02, 0.18, 'triangle', 0.14);
      });
    } else if (type === 'health') {
      this.playTone(ctx, now, 523.25, 523.25, 0.12, 'sine', 0.14);
      this.playTone(ctx, now + 0.09, 659.25, 659.25, 0.14, 'sine', 0.14);
      this.playTone(ctx, now + 0.18, 783.99, 1046.5, 0.22, 'sine', 0.15);
    } else {
      this.playTone(ctx, now, 587.33, 587.33, 0.09, 'triangle', 0.13);
      this.playTone(ctx, now + 0.07, 880, 1174.66, 0.18, 'sine', 0.14);
    }
  }

  public playShieldBreak(): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, now, 0.28, 4200, 900, 0.24);
    this.playTone(ctx, now, 1600, 260, 0.26, 'sawtooth', 0.16);
    this.playTone(ctx, now + 0.04, 2100, 420, 0.22, 'sine', 0.12);
  }

  public playDamageTaken(): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 145, 52, 0.18, 'sawtooth', 0.22);
    this.playNoiseBurst(ctx, now, 0.14, 680, 120, 0.18);
  }

  public playEmpPulse(): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.72);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(80, now + 0.72);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.getOut());
    osc.start(now);
    osc.stop(now + 0.78);
    this.playNoiseBurst(ctx, now, 0.35, 1800, 160, 0.2);
  }

  public playDash(): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, now, 0.18, 2200, 380, 0.15);
    this.playTone(ctx, now, 280, 680, 0.14, 'sine', 0.08);
  }

  public playCountdownBeep(isGo: boolean): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isGo) {
      this.playTone(ctx, now, 880, 880, 0.32, 'triangle', 0.2);
      this.playTone(ctx, now + 0.04, 1318.5, 1318.5, 0.36, 'sine', 0.18);
    } else {
      this.playTone(ctx, now, 440, 440, 0.14, 'square', 0.1);
    }
  }

  public playEmptyClick(): void {
    const ctx = this.unlock();
    if (!ctx) return;
    this.playTone(ctx, ctx.currentTime, 320, 180, 0.045, 'square', 0.07);
  }

  public playVictory(): void {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      this.playTone(ctx, now + i * 0.09, f, f, 0.45, 'triangle', 0.14);
    });
  }

  public setLowHpHeartbeat(active: boolean): void {
    if (!active || this.muted) {
      this.stopHeartbeat();
      return;
    }
    if (this.heartbeatTimer !== null) return;
    const pulse = () => {
      const ctx = this.unlock();
      if (!ctx || this.muted) return;
      const now = ctx.currentTime;
      this.playTone(ctx, now, 72, 42, 0.11, 'sine', 0.18);
      this.playTone(ctx, now + 0.16, 62, 36, 0.13, 'sine', 0.14);
    };
    pulse();
    this.heartbeatTimer = window.setInterval(pulse, 920);
  }

  public stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private playTone(
    ctx: AudioContext,
    startTime: number,
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.getOut());
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    startFreq: number,
    endFreq: number,
    volume: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), startTime + duration);
    filter.Q.setValueAtTime(1.1, startTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOut());
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }
}

export const audio = new NeonAudioEngine();
