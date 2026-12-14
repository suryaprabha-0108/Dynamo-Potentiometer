/**
 * Zero-dependency Web Audio API synthesizer for industrial warning beeps,
 * electrical power surge effects, and recovery/calibration chimes.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class AudioManager {
    constructor() {
      this._ctx = null;
      this.muted = false;
      this.musicEnabled = true;
      this._musicTimerId = null;
      this._musicStep = 0;
    }

    _ensureContext() {
      if (this.muted) return null;
      if (!this._ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          this._ctx = new AudioCtx();
        } catch (_) {
          return null;
        }
      }
      if (this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }
      return this._ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.stopMusic();
      } else if (this.musicEnabled) {
        this.startMusic();
      }
      return this.muted;
    }

    /** Subtle ambient hydroelectric generator synth pad background music. */
    startMusic() {
      if (this.muted || !this.musicEnabled || this._musicTimerId !== null) return;
      const notes = [130.81, 164.81, 196.0, 246.94, 196.0, 164.81, 146.83, 196.0];
      const tick = () => {
        if (this.muted || !this.musicEnabled) return;
        const ctx = this._ensureContext();
        if (!ctx) return;
        try {
          const now = ctx.currentTime;
          const freq = notes[this._musicStep % notes.length];
          this._musicStep += 1;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.0005, now);
          gain.gain.exponentialRampToValueAtTime(0.018, now + 0.14);
          gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.72);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.74);
        } catch (_) {
          // Ignore Web Audio autoplay blocks cleanly
        }
      };

      tick();
      this._musicTimerId = global.setInterval(tick, 750);
    }

    stopMusic() {
      if (this._musicTimerId !== null) {
        global.clearInterval(this._musicTimerId);
        this._musicTimerId = null;
      }
    }

    toggleMusic() {
      this.musicEnabled = !this.musicEnabled;
      if (this.musicEnabled && !this.muted) {
        this.startMusic();
      } else {
        this.stopMusic();
      }
      return this.musicEnabled;
    }

    /** Short industrial warning beep during surge countdown. */
    playSurgeWarningBeep(urgent = false) {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(urgent ? 980 : 740, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } catch (_) {
        // Ignore audio playback issues when blocked by autoplay policy
      }
    }

    /** Electrical crackle & low-frequency surge pulse when a power surge hits. */
    playPowerSurgeHit() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.36);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.4);
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Harmonic chime when the player recovers from a surge or clears a stage. */
    playRecoveryChime() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const freqs = [523.25, 659.25, 783.99];
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.055;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.07, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.24);
        });
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Low warning tone when a surge recovery window is missed. */
    playSurgeFailTone() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.linearRampToValueAtTime(125, now + 0.28);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.32);
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Dramatic rising cue when entering the Final Master Challenge. */
    playMasterUnlockCue() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const notes = [392.0, 493.88, 587.33, 783.99];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.06;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.25);
        });
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** High-temp overheating caution beep for Twin Motors. */
    playOverheatWarningBeep() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.linearRampToValueAtTime(880, now + 0.14);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.075, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Urgent dual-pulse overload klaxon when a motor reaches critical temperature. */
    playOverloadAlarm() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        [0, 0.16].forEach((offset) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + offset;
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(420, start);
          osc.frequency.setValueAtTime(310, start + 0.07);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.085, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.14);
        });
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Crisp cryo-coolant vent sweep when player activates motor cooling. */
    playCoolantVentSound() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(1080, now + 0.18);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.065, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Soft power-down tone when motor cooling fan turns off or runs out of energy. */
    playCoolingDeactivateSound() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.2);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** High-pressure emergency cryo blast across both Twin Motors. */
    playEmergencyCoolingSound() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        [780, 1180].forEach((startFreq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.05;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(startFreq, start);
          osc.frequency.exponentialRampToValueAtTime(360, start + 0.34);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.38);
        });
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Urgent warbling warning when Twin Motor speed synchronization begins drifting. */
    playSyncWarningAlarm() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(580, now);
        osc.frequency.setValueAtTime(840, now + 0.08);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.22);
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Harsh descending alarm when a synchronization failure countdown expires. */
    playSyncFailAlarm() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        [0, 0.14].forEach((offset) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + offset;
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(360, start);
          osc.frequency.exponentialRampToValueAtTime(150, start + 0.12);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.09, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.14);
        });
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Clean magnetic phase-lock chime when Emergency Synchronization engages. */
    playEmergencySyncSound() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        [440, 660, 880].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.045;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.075, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.24);
        });
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** High-velocity dehumidifier air blast when Emergency Fog Clear runs. */
    playFogClearSound() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.32);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.065, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.45);
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Soft low-visibility sonar/warning ping when fog enters critical density. */
    playFogWarningBeep() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.linearRampToValueAtTime(420, now + 0.22);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.26);
      } catch (_) {
        // Ignore audio errors
      }
    }

    /** Celebratory hydroelectric victory chord fanfare on Level 1 completion. */
    playVictoryFanfare() {
      const ctx = this._ensureContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = now + idx * 0.075;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.48);
        });
      } catch (_) {
        // Ignore audio errors
      }
    }
  }

  DynamoGame.AudioManager = AudioManager;
})(window);
