/**
 * Atmospheric Fog Density & Emergency Fog Clearing System for Level 3: Foggy Turbine (Phase 15/30).
 * Simulates surging spillway mist density waves, calculates instrument visibility/obfuscation,
 * and drives the dehumidifier Emergency Fog Clear blast + cooldown cleanly on update(dt).
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class FogSystem {
    /**
     * @param {Object} fogConfig DynamoGame.CONFIG.FOGGY_TURBINE_LEVEL.FOG
     */
    constructor(fogConfig) {
      this.cfg = fogConfig;
      this.reset();
    }

    reset() {
      this.fogDensity = this.cfg.INITIAL_DENSITY ?? 0.56;
      this.visualFogDensity = this.fogDensity;
      this.waveClock = 0;

      this.clearingActive = false;
      this.clearTimer = 0;
      this.cooldownTimer = 0;
      this.clearCount = 0;
      this.status = this._computeStatus(this.fogDensity);
    }

    _computeStatus(density) {
      if (density >= (this.cfg.CRITICAL_THRESHOLD ?? 0.78)) return 'critical';
      if (density >= (this.cfg.DENSE_THRESHOLD ?? 0.6)) return 'dense';
      if (density >= 0.36) return 'moderate';
      return 'clear';
    }

    /**
     * Trigger Emergency Fog Clearing blast if off cooldown.
     * @returns {boolean} True if activated
     */
    triggerClear() {
      if (this.clearingActive || this.cooldownTimer > 0) return false;
      this.clearingActive = true;
      this.clearTimer = this.cfg.CLEAR_DURATION_SEC ?? 3.2;
      this.cooldownTimer = this.cfg.CLEAR_COOLDOWN_SEC ?? 8.5;
      this.clearCount += 1;
      return true;
    }

    /**
     * Update fog density wave & clearing blast by dt seconds.
     * @param {number} dt
     * @returns {{ enteredDense: boolean, enteredCritical: boolean, clearingEnded: boolean }}
     */
    update(dt) {
      const prevStatus = this.status;
      this.waveClock += dt;

      let clearingEnded = false;
      if (this.clearingActive) {
        this.clearTimer = Math.max(0, this.clearTimer - dt);
        const clearTarget = this.cfg.CLEAR_TARGET_DENSITY ?? 0.12;
        const clearRate = this.cfg.CLEAR_RATE_PER_SEC ?? 0.48;
        if (this.fogDensity > clearTarget) {
          this.fogDensity = Math.max(clearTarget, this.fogDensity - clearRate * dt);
        }
        if (this.clearTimer === 0) {
          this.clearingActive = false;
          clearingEnded = true;
        }
      } else {
        // Variable oscillating fog wave rising organically across the vault
        const base = this.cfg.BASE_MIN_DENSITY ?? 0.44;
        const amp = this.cfg.WAVE_AMPLITUDE ?? 0.28;
        const wave = 0.5 + 0.5 * Math.sin(this.waveClock * 0.42 - 0.6);
        const targetDensity = Math.min(
          this.cfg.MAX_DENSITY ?? 0.9,
          Math.max(this.cfg.MIN_DENSITY ?? 0.12, base + wave * amp + Math.sin(this.waveClock * 0.95) * 0.08)
        );
        const delta = targetDensity - this.fogDensity;
        const stepRate = delta > 0 ? (this.cfg.RISE_RATE_PER_SEC ?? 0.055) : 0.035;
        if (Math.abs(delta) <= stepRate * dt) {
          this.fogDensity = targetDensity;
        } else {
          this.fogDensity += Math.sign(delta) * stepRate * dt;
        }
      }

      if (this.cooldownTimer > 0) {
        this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
      }

      this.visualFogDensity += (this.fogDensity - this.visualFogDensity) * (1 - Math.exp(-8 * dt));
      this.status = this._computeStatus(this.fogDensity);

      return {
        enteredDense: prevStatus !== 'dense' && prevStatus !== 'critical' && this.status === 'dense',
        enteredCritical: prevStatus !== 'critical' && this.status === 'critical',
        clearingEnded,
      };
    }

    getSnapshot() {
      const fogPct = Math.round(this.fogDensity * 100);
      const visibilityPct = Math.max(15, Math.min(100, Math.round(100 - this.fogDensity * 78)));
      const obfuscationAlpha = Math.max(0, Math.min(0.9, (this.visualFogDensity - 0.3) / 0.58));

      return {
        fogDensity: this.fogDensity,
        visualFogDensity: this.visualFogDensity,
        fogPct,
        visibilityPct,
        obfuscationAlpha,
        status: this.status,
        isDense: this.status === 'dense' || this.status === 'critical',
        isCritical: this.status === 'critical',
        clearingActive: this.clearingActive,
        clearTimer: this.clearTimer,
        cooldownTimer: this.cooldownTimer,
        clearReady: !this.clearingActive && this.cooldownTimer <= 0,
        clearCount: this.clearCount,
      };
    }
  }

  DynamoGame.FogSystem = FogSystem;
})(window);
