/**
 * Gameplay model for Level 3: Foggy Turbine (Phase 15/30).
 * Combines potentiometer voltage balancing, variable fog density & reduced instrument
 * visibility, emergency fog clearing, and turbine/generator animations.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class FoggyTurbineLevel {
    /**
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.StorageManager} [storage]
     * @param {DynamoGame.AudioManager} [audio]
     */
    constructor(eventBus, storage, audio) {
      this.eventBus = eventBus;
      this.storage = storage || new DynamoGame.StorageManager();
      this.audio = audio || new DynamoGame.AudioManager();
      this.cfg = DynamoGame.CONFIG.FOGGY_TURBINE_LEVEL;

      this.calibrationSystem = new DynamoGame.VoltageCalibrationSystem({
        totalVoltage: this.cfg.TOTAL_VOLTAGE,
        toleranceVolts: this.cfg.TOLERANCE_VOLTS,
      });
      this.fogSystem = new DynamoGame.FogSystem(this.cfg.FOG);

      this.reset();
    }

    reset() {
      this.totalVoltage = this.cfg.TOTAL_VOLTAGE;
      this.sliderRatio = 1 - this.cfg.DEFAULT_VOLTAGE_A / this.totalVoltage;
      this.visualSliderRatio = this.sliderRatio;
      this.sliderVelocity = 0;

      this.targetA = this.cfg.TARGET_A;
      this.targetB = this.cfg.TARGET_B;

      this.introOpen = true;
      this.tutorialVisible = true;
      this.status = 'intro'; // 'intro' | 'playing'

      this.turbineAngle = 0;
      this.generatorAngle = 0;
      this.flywheelAngle = 0;
      this.beaconAngle = 0;

      this.bannerText = '';
      this.bannerTimer = 0;
      this._warnAudioCooldown = 0;

      this.fogSystem.reset();
      this.fogState = this.fogSystem.getSnapshot();
      this._syncVoltages();
    }

    beginChallenge() {
      if (this.status !== 'intro') return;
      this.introOpen = false;
      this.status = 'playing';
      this.fogState = this.fogSystem.getSnapshot();
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
    }

    setSliderRatio(ratio) {
      if (this.status !== 'playing') return;
      const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
      const nextA = Math.round(clamped * this.totalVoltage);
      const snappedRatio = nextA / this.totalVoltage;
      if (Math.abs(snappedRatio - this.sliderRatio) < 0.0001) return;
      this.sliderVelocity = Math.min(
        1,
        this.sliderVelocity + Math.abs(snappedRatio - this.sliderRatio) * 14
      );
      this.sliderRatio = snappedRatio;
      this._syncVoltages();
    }

    nudgeSlider(deltaVolts) {
      const targetRatio = (this.sliderRatio * this.totalVoltage + deltaVolts) / this.totalVoltage;
      this.setSliderRatio(targetRatio);
    }

    triggerFogClear() {
      if (this.status !== 'playing') return false;
      const triggered = this.fogSystem.triggerClear();
      if (!triggered) return false;
      this.audio.playFogClearSound();
      this.fogState = this.fogSystem.getSnapshot();
      this.bannerText = 'EMERGENCY FOG CLEARING ACTIVATED — VISIBILITY RESTORING!';
      this.bannerTimer = 2.2;
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    toggleTutorial() {
      this.tutorialVisible = !this.tutorialVisible;
    }

    _syncVoltages() {
      const dist = this.calibrationSystem.distributeVoltage(this.sliderRatio);
      this.voltageA = dist.voltageA;
      this.voltageB = dist.voltageB;
      this.calibration = this.calibrationSystem.evaluate(
        this.voltageA,
        this.voltageB,
        this.targetA,
        this.targetB
      );
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
    }

    getTelemetrySnapshot() {
      const fog = this.fogState || this.fogSystem.getSnapshot();
      return {
        levelId: 3,
        voltageA: this.voltageA,
        voltageB: this.voltageB,
        targetA: this.targetA,
        targetB: this.targetB,
        tolerance: this.cfg.TOLERANCE_VOLTS,
        calibration: this.calibration,
        fog,
        status: this.status,
      };
    }

    isBalanced() {
      return Boolean(this.calibration?.isCorrect);
    }

    getDirectionHint() {
      if (this.fogState.isCritical && this.fogState.clearReady) {
        return `DENSE FOG (${this.fogState.fogPct}%) OBSCURING VOLTAGES! Press SPACE or click CLEAR FOG!`;
      }
      if (this.isBalanced()) {
        return 'TURBINE VOLTAGE BALANCED! Monitor Fog Density and clear mist whenever visibility drops.';
      }
      return this.voltageA < this.targetA
        ? `Slide Left (A / ←) to raise Motor A toward ${this.targetA}V`
        : `Slide Right (D / →) to balance Motor B toward ${this.targetB}V`;
    }

    update(dt, options = {}) {
      const smooth = 1 - Math.exp(-22 * dt);
      this.visualSliderRatio = Math.max(
        0,
        Math.min(1, this.visualSliderRatio + (this.sliderRatio - this.visualSliderRatio) * smooth)
      );
      this.sliderVelocity = Math.max(0, this.sliderVelocity - dt * 6);

      const spinFactor = 1.1 + (this.voltageA / this.totalVoltage) * 3.8;
      this.turbineAngle = (this.turbineAngle + spinFactor * dt) % (Math.PI * 2);
      this.generatorAngle = (this.generatorAngle + (spinFactor * 1.35) * dt) % (Math.PI * 2);
      this.flywheelAngle = (this.flywheelAngle + (1.5 + this.sliderVelocity * 2.2) * dt) % (Math.PI * 2);
      this.beaconAngle = (this.beaconAngle + (this.fogState?.isDense ? 4.8 : 2.2) * dt) % (Math.PI * 2);

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      }

      if (options.paused || this.status !== 'playing') {
        this.fogState = this.fogSystem.getSnapshot();
        return;
      }

      this._warnAudioCooldown = Math.max(0, this._warnAudioCooldown - dt);

      const prevFog = this.fogState || this.fogSystem.getSnapshot();
      const fogEvents = this.fogSystem.update(dt);
      this.fogState = this.fogSystem.getSnapshot();

      if (fogEvents.enteredCritical && this._warnAudioCooldown === 0) {
        this.audio.playFogWarningBeep();
        this._warnAudioCooldown = 4.0;
        this.bannerText = `CRITICAL FOG SURGE (${this.fogState.fogPct}%) — TRIGGER CLEAR FOG [SPACE]!`;
        this.bannerTimer = 2.4;
      } else if (fogEvents.clearingEnded) {
        this.bannerText = 'FOG CLEARING BLAST COMPLETE — MIST REFORMING GRADUALLY';
        this.bannerTimer = 1.9;
      }

      if (
        prevFog.fogPct !== this.fogState.fogPct ||
        prevFog.status !== this.fogState.status ||
        prevFog.clearingActive !== this.fogState.clearingActive ||
        Math.ceil(prevFog.cooldownTimer) !== Math.ceil(this.fogState.cooldownTimer)
      ) {
        this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      }
    }
  }

  DynamoGame.FoggyTurbineLevel = FoggyTurbineLevel;
})(window);
