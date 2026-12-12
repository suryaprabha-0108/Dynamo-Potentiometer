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

      this.energy = this.cfg.ENERGY_MAX ?? 100;
      this.clearingActive = false;
      this.clearTimer = 0;
      this.cooldownTimer = 0;
      this.clearCount = 0;
      this.dangerTimer = 0;
      this.status = this._computeStatus(this.fogDensity);
    }

    _computeStatus(density) {
      if (density >= (this.cfg.CRITICAL_THRESHOLD ?? 0.78)) return 'critical';
      if (density >= (this.cfg.DENSE_THRESHOLD ?? 0.6)) return 'dense';
      if (density >= 0.36) return 'moderate';
      return 'clear';
    }

    /**
     * Attempt Emergency Fog Clearing with energy & cooldown checks.
     * @returns {{ activated: boolean, reason: 'ok'|'active'|'cooldown'|'lowEnergy' }}
     */
    triggerClearWithResult() {
      if (this.clearingActive) return { activated: false, reason: 'active' };
      if (this.cooldownTimer > 0) return { activated: false, reason: 'cooldown' };

      const cost = this.cfg.CLEAR_ENERGY_COST ?? 25;
      if (this.energy < cost) {
        return { activated: false, reason: 'lowEnergy' };
      }

      this.energy = Math.max(0, this.energy - cost);
      this.clearingActive = true;
      this.clearTimer = this.cfg.CLEAR_DURATION_SEC ?? 3.2;
      this.cooldownTimer = this.cfg.CLEAR_COOLDOWN_SEC ?? 5.5;
      this.clearCount += 1;
      this.dangerTimer = 0;
      return { activated: true, reason: 'ok' };
    }

    /**
     * Backwards-compatible boolean trigger for Emergency Fog Clear.
     * @returns {boolean} True if activated
     */
    triggerClear() {
      return this.triggerClearWithResult().activated;
    }

    /**
     * Update fog density wave, purge energy recharge, and clearing blast by dt seconds.
     * @param {number} dt
     * @param {Object} [stageCfg]
     * @returns {{ enteredDense: boolean, enteredCritical: boolean, clearingEnded: boolean, dangerWarning: boolean }}
     */
    update(dt, stageCfg = {}) {
      const prevStatus = this.status;
      const waveSpeed = stageCfg.fogSpeed ?? 1.0;
      this.waveClock += dt * waveSpeed;

      let clearingEnded = false;
      if (this.clearingActive) {
        this.clearTimer = Math.max(0, this.clearTimer - dt);
        const clearTarget = this.cfg.CLEAR_TARGET_DENSITY ?? 0.12;
        const clearRate = this.cfg.CLEAR_RATE_PER_SEC ?? 0.52;
        if (this.fogDensity > clearTarget) {
          this.fogDensity = Math.max(clearTarget, this.fogDensity - clearRate * dt);
        }
        if (this.clearTimer === 0) {
          this.clearingActive = false;
          clearingEnded = true;
        }
      } else {
        // Variable oscillating fog wave rising and falling organically across the vault
        const base = stageCfg.baseFog ?? this.cfg.BASE_MIN_DENSITY ?? 0.44;
        const amp = stageCfg.waveAmp ?? this.cfg.WAVE_AMPLITUDE ?? 0.34;
        const wave = 0.5 + 0.5 * Math.sin(this.waveClock * 0.45 - 0.6);
        const targetDensity = Math.min(
          this.cfg.MAX_DENSITY ?? 0.92,
          Math.max(this.cfg.MIN_DENSITY ?? 0.12, base + wave * amp + Math.sin(this.waveClock * 0.95) * 0.08)
        );
        const delta = targetDensity - this.fogDensity;
        const stepRate = (delta > 0 ? (this.cfg.RISE_RATE_PER_SEC ?? 0.065) : 0.04) * waveSpeed;
        if (Math.abs(delta) <= stepRate * dt) {
          this.fogDensity = targetDensity;
        } else {
          this.fogDensity += Math.sign(delta) * stepRate * dt;
        }

        // Passive trickle recharge when dehumidifier blast is inactive
        const maxE = this.cfg.ENERGY_MAX ?? 100;
        const recharge = this.cfg.ENERGY_RECHARGE_PER_SEC ?? 4.5;
        this.energy = Math.min(maxE, this.energy + recharge * dt);
      }

      if (this.cooldownTimer > 0) {
        this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
      }

      this.visualFogDensity += (this.fogDensity - this.visualFogDensity) * (1 - Math.exp(-8 * dt));
      this.status = this._computeStatus(this.fogDensity);

      if (this.status === 'critical') {
        this.dangerTimer += dt;
      } else {
        this.dangerTimer = 0;
      }

      return {
        enteredDense: prevStatus !== 'dense' && prevStatus !== 'critical' && this.status === 'dense',
        enteredCritical: prevStatus !== 'critical' && this.status === 'critical',
        clearingEnded,
      };
    }

    getSnapshot() {
      const fogPct = Math.round(this.fogDensity * 100);
      const visibilityPct = Math.max(12, Math.min(100, Math.round(100 - this.fogDensity * 78)));
      const obfuscationAlpha = Math.max(0, Math.min(0.92, (this.visualFogDensity - 0.28) / 0.56));
      const energyMax = this.cfg.ENERGY_MAX ?? 100;
      const energyPct = Math.round((this.energy / energyMax) * 100);
      const clearCost = this.cfg.CLEAR_ENERGY_COST ?? 25;
      const lowEnergy = energyPct < (this.cfg.LOW_ENERGY_THRESHOLD ?? 30);

      return {
        fogDensity: this.fogDensity,
        visualFogDensity: this.visualFogDensity,
        fogPct,
        visibilityPct,
        obfuscationAlpha,
        status: this.status,
        isDense: this.status === 'dense' || this.status === 'critical',
        isCritical: this.status === 'critical',
        readoutsHidden: this.fogDensity >= (this.cfg.HIDE_READOUT_THRESHOLD ?? 0.48),
        clearingActive: this.clearingActive,
        clearTimer: this.clearTimer,
        cooldownTimer: this.cooldownTimer,
        energyPct,
        clearCost,
        lowEnergy,
        hasEnoughEnergy: this.energy >= clearCost,
        clearReady: !this.clearingActive && this.cooldownTimer <= 0 && this.energy >= clearCost,
        dangerTimer: this.dangerTimer,
        clearCount: this.clearCount,
      };
    }
  }

  DynamoGame.FogSystem = FogSystem;
})(window);
