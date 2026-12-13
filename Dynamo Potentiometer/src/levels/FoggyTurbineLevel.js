/**
 * Gameplay model for Level 3: Foggy Turbine & Fog Navigation Challenge (Phase 16/30).
 * Combines dynamic variable fog waves, concealed voltage targets, limited fog-clearing
 * energy, 5 progressive navigation tasks, success/failure feedback, and persistent saving.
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

      this.stages = this.cfg.STAGES;
      this.stageIndex = 0;

      this.finalCfg = this.cfg.FINAL_CHALLENGE || {};
      this.finalStages = this.finalCfg.STAGES || [];
      this.isFinalMission = false;
      this.finalStageIndex = 0;

      this.score = 0;
      this.bestScore = this.storage.getBestScore(3);
      this.elapsedTime = 0;
      this.timeRemaining = this.cfg.TIME_LIMIT_SEC ?? 105;
      this.finalTimeRemaining = this.finalCfg.TIME_LIMIT_SEC ?? 80;
      this._lastReportedSec = Math.ceil(this.timeRemaining);
      this.holdElapsed = 0;
      this.accuracySamples = [];
      this.accuracyBonusTotal = 0;
      this.energyBonusTotal = 0;
      this.timeBonus = 0;
      this.recoveryBonusTotal = 0;
      this.quickRecoveriesCount = 0;
      this.stabilityBonusTotal = 0;
      this.failedAttempts = 0;
      this.fogOverruns = 0;
      this.fluctuationVolts = 0;
      this.randomFluctVolts = 0;
      this.randomFluctTimer = 3.6;
      this.randomFluctHold = 0;
      this.baseVoltageA = this.cfg.DEFAULT_VOLTAGE_A;
      this._fluctuationClock = 0;

      const stabCfg = this.cfg.STABILITY || {};
      this.turbineStability = stabCfg.INITIAL ?? 100;
      this.stabilityStatus = 'stable'; // 'stable' | 'warning' | 'critical' | 'collapsed'
      this.vibrationIntensity = 0;
      this._stageStabAccum = this.turbineStability;
      this._stageStabTime = 0;
      this.failureReason = null;

      this.introOpen = true;
      this.tutorialVisible = true;
      this.status = 'intro'; // 'intro' | 'playing' | 'completed' | 'timedOut'

      this.turbineAngle = 0;
      this.generatorAngle = 0;
      this.flywheelAngle = 0;
      this.beaconAngle = 0;

      this.bannerText = '';
      this.bannerTone = 'info'; // 'info' | 'success' | 'danger'
      this.bannerTimer = 0;
      this._warnAudioCooldown = 0;

      this.fogSystem.reset();
      this.fogState = this.fogSystem.getSnapshot();
      this._applyStageTargets();
      this._syncVoltages();
    }

    _applyStageTargets() {
      const stage = this.getCurrentStage();
      this.targetA = stage.targetA;
      this.targetB = stage.targetB;
      this.calibrationSystem.toleranceVolts = stage.tolerance ?? this.cfg.TOLERANCE_VOLTS;
    }

    getCurrentStage() {
      if (this.isFinalMission && this.finalStages.length > 0) {
        return this.finalStages[Math.min(this.finalStageIndex, this.finalStages.length - 1)];
      }
      return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
    }

    getCurrentTolerance() {
      return this.getCurrentStage().tolerance ?? this.cfg.TOLERANCE_VOLTS;
    }

    getCompletedCount() {
      if (this.isFinalMission) {
        return this.status === 'completed' ? this.finalStages.length : this.finalStageIndex;
      }
      return this.status === 'completed' ? this.stages.length : this.stageIndex;
    }

    getActiveTimeRemaining() {
      return this.isFinalMission ? this.finalTimeRemaining : this.timeRemaining;
    }

    getHoldProgress() {
      const dur = this.isFinalMission
        ? (this.finalCfg.HOLD_DURATION_SEC ?? 1.0)
        : (this.cfg.HOLD_DURATION_SEC ?? 1.0);
      return Math.min(1, this.holdElapsed / dur);
    }

    isLowTimeWarning() {
      const warn = this.isFinalMission
        ? (this.finalCfg.LOW_TIME_WARNING_SEC ?? 15)
        : (this.cfg.LOW_TIME_WARNING_SEC ?? 15);
      return this.getActiveTimeRemaining() <= warn;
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

    triggerHeavyFogWarning() {
      if (this.status !== 'playing') return false;
      this.fogSystem.triggerHeavyFogWarning();
      this.fogState = this.fogSystem.getSnapshot();
      this.audio.playFogWarningBeep();
      this.bannerText = 'WARNING: SUDDEN HEAVY FOG SURGE INCOMING — PREPARE RECOVERY!';
      this.bannerTone = 'danger';
      this.bannerTimer = 2.4;
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    triggerFogClear() {
      if (this.status !== 'playing') return false;
      const stage = this.getCurrentStage();
      const result = this.fogSystem.triggerClearWithResult(stage);
      this.fogState = this.fogSystem.getSnapshot();

      if (!result.activated) {
        if (result.reason === 'lowEnergy') {
          this.audio.playSurgeFailTone();
          this.bannerText = `LOW PURGE ENERGY (${this.fogState.energyPct}%) — MANAGE POWER OR ADJUST SLIDER!`;
          this.bannerTone = 'danger';
          this.bannerTimer = 2.1;
          this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
        }
        return false;
      }

      this.fluctuationVolts = 0;
      this.randomFluctVolts = 0;
      this.randomFluctHold = 0;
      this._syncVoltages();

      if (result.clearedHeavySurge || result.clearedWarning) {
        const surgeDur = this.cfg.FOG.SURGE_DURATION_SEC ?? 7.5;
        const speedRatio = Math.max(0, Math.min(1, 1 - (result.elapsedAtClear ?? 0) / surgeDur));
        const quickBonus =
          (this.cfg.QUICK_RECOVERY_BASE ?? 80) +
          Math.round((this.cfg.QUICK_RECOVERY_SPEED_BONUS ?? 70) * speedRatio);
        this.score += quickBonus;
        this.recoveryBonusTotal += quickBonus;
        this.quickRecoveriesCount += 1;
        const bestRes = this.storage.saveBestScore(3, this.score);
        this.bestScore = bestRes.bestScore;
        this.audio.playRecoveryChime();
        this.bannerText = `QUICK RECOVERY! HEAVY FOG SURGE CLEARED (+${quickBonus} PTS)!`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.4;
      } else {
        this.audio.playFogClearSound();
        this.bannerText = `FOG PURGE ACTIVE (-${this.fogState.clearCost}% ENERGY) — TARGETS REVEALED!`;
        this.bannerTone = 'info';
        this.bannerTimer = 2.1;
      }

      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    /**
     * Explicit player submission of current voltage alignment (keyboard Enter / Lock button).
     * Awards task completion on correct match or displays failure feedback on mismatch.
     */
    submitBalance() {
      if (this.status !== 'playing') return false;

      if (this.isBalanced()) {
        this._completeStage();
        return true;
      }

      const penalty = this.cfg.WRONG_SUBMIT_PENALTY ?? 25;
      this.score = Math.max(0, this.score - penalty);
      this.failedAttempts += 1;
      this.holdElapsed = 0;
      this.audio.playSurgeFailTone();

      const err = this.calibration?.maxError ?? 0;
      const stage = this.getCurrentStage();
      const hiddenSide = stage?.hiddenSide || 'none';
      const tipText =
        this.fogState?.readoutsHidden && hiddenSide !== 'none'
          ? 'TIP: Press [SPACE] / CLEAR FOG first to reveal targets!'
          : this.voltageA < this.targetA
            ? `TIP: Slide LEFT (A / ←) to raise Motor A toward ${this.targetA}V!`
            : `TIP: Slide RIGHT (D / →) to raise Motor B toward ${this.targetB}V!`;
      this.bannerText = `OFF BY ±${err}V! ${tipText} (-${penalty} PTS)`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.8;
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      return false;
    }

    toggleTutorial() {
      this.tutorialVisible = !this.tutorialVisible;
    }

    /**
     * Trigger a random intake voltage fluctuation spike during gameplay.
     * @param {number} [forcedDeltaVolts]
     */
    triggerRandomFluctuation(forcedDeltaVolts) {
      if (this.status !== 'playing') return false;
      const stage = this.getCurrentStage();
      const amp = stage?.fluctuationAmp ?? 6;
      const sign = forcedDeltaVolts
        ? Math.sign(forcedDeltaVolts)
        : Math.random() < 0.5
          ? -1
          : 1;
      const mag = forcedDeltaVolts
        ? Math.abs(Math.round(forcedDeltaVolts))
        : Math.max(3, Math.round(amp * (0.6 + Math.random() * 0.4)));
      this.randomFluctVolts = sign * mag;
      this.randomFluctHold = this.cfg.FLUCTUATION_RANDOM_HOLD_SEC ?? 2.8;
      this.fluctuationVolts = this._computeFluctuationVolts(stage);
      this._syncVoltages();
      this.audio.playFogWarningBeep();
      const s = this.fluctuationVolts >= 0 ? '+' : '';
      this.bannerText = `VOLTAGE FLUCTUATION (${s}${this.fluctuationVolts}V) — ADJUST POTENTIOMETER!`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.1;
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    _computeFluctuationVolts(stage) {
      const trig = this.cfg.FOG.FLUCTUATION_TRIGGER_DENSITY ?? 0.74;
      const heavyFluct =
        Boolean(this.fogState?.heavySurgeActive) ||
        (!this.fogState?.clearingActive && (this.fogState?.fogDensity ?? 0) >= trig);
      if (heavyFluct) {
        const amp = stage?.fluctuationAmp ?? 6;
        const wave = Math.sin(this._fluctuationClock * 1.65 + 0.85);
        let shift = Math.round(wave * amp);
        const minShift = Math.min(amp, Math.max(4, Math.round(amp * 0.6)));
        if (Math.abs(shift) < minShift) {
          shift = (wave >= 0 ? 1 : -1) * minShift;
        }
        return shift;
      }
      return this.randomFluctHold > 0 ? this.randomFluctVolts : 0;
    }

    _syncVoltages() {
      const dist = this.calibrationSystem.distributeVoltage(this.sliderRatio);
      this.baseVoltageA = dist.voltageA;
      const effectiveA = Math.max(0, Math.min(this.totalVoltage, dist.voltageA + this.fluctuationVolts));
      this.voltageA = effectiveA;
      this.voltageB = this.totalVoltage - effectiveA;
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
      const stage = this.getCurrentStage();
      return {
        levelId: 3,
        voltageA: this.voltageA,
        voltageB: this.voltageB,
        targetA: this.targetA,
        targetB: this.targetB,
        tolerance: this.getCurrentTolerance(),
        hiddenSide: stage.hiddenSide || 'none',
        calibration: this.calibration,
        fog,
        score: this.score,
        bestScore: this.bestScore,
        isFinalMission: this.isFinalMission,
        stageNumber: this.isFinalMission
          ? Math.min(this.finalStages.length, this.finalStageIndex + 1)
          : Math.min(this.stages.length, this.stageIndex + 1),
        completedCount: this.getCompletedCount(),
        totalStages: this.isFinalMission ? this.finalStages.length : this.stages.length,
        finalStageNumber: Math.min(this.finalStages.length, this.finalStageIndex + 1),
        finalCompletedCount: this.status === 'completed' ? this.finalStages.length : this.finalStageIndex,
        finalTotalStages: this.finalStages.length,
        timeRemaining: Math.ceil(this.getActiveTimeRemaining()),
        finalTimeRemaining: Math.ceil(this.finalTimeRemaining),
        lowTimeWarning: this.isLowTimeWarning(),
        failedAttempts: this.failedAttempts,
        fogOverruns: this.fogOverruns,
        fluctuationVolts: this.fluctuationVolts,
        quickRecoveriesCount: this.quickRecoveriesCount,
        recoveryBonusTotal: this.recoveryBonusTotal,
        stabilityBonusTotal: this.stabilityBonusTotal,
        turbineStability: this.turbineStability,
        turbineStabilityPct: Math.round(this.turbineStability),
        stabilityStatus: this.stabilityStatus,
        vibrationIntensity: this.vibrationIntensity,
        failureReason: this.failureReason,
        status: this.status,
      };
    }

    isBalanced() {
      return Boolean(this.calibration?.isCorrect);
    }

    getDirectionHint() {
      const stage = this.getCurrentStage();
      if (this.stabilityStatus === 'critical') {
        return `CRITICAL TURBINE VIBRATION (${Math.round(this.turbineStability)}%)! Adjust potentiometer immediately or turbine will trip!`;
      }
      if (this.stabilityStatus === 'warning') {
        return `LOW TURBINE STABILITY (${Math.round(this.turbineStability)}%)! Align voltage within ±${this.getCurrentTolerance()}V to stabilize!`;
      }
      if (this.fogState.heavySurgeActive) {
        const sign = this.fluctuationVolts >= 0 ? '+' : '';
        return `HEAVY FOG SURGE (${sign}${this.fluctuationVolts}V FLUCTUATION)! Counter with slider or CLEAR FOG [SPACE]!`;
      }
      if (this.fogState.surgeWarningActive) {
        return `HEAVY FOG WARNING (${Math.ceil(this.fogState.surgeWarningTimer)}s)! Prepare potentiometer or purge mist!`;
      }
      if (this.fogState.isCritical) {
        return `DANGEROUS FOG (${this.fogState.fogPct}%)! Trigger CLEAR FOG [SPACE] before overrun penalty!`;
      }
      if (this.fogState.readoutsHidden && stage.hiddenSide !== 'none') {
        return `TARGETS CONCEALED BY MIST! Press SPACE to purge fog (${this.fogState.energyPct}% power) and reveal voltages.`;
      }
      if (this.isBalanced()) {
        return 'ALIGNED! Hold steady or press ENTER [LOCK] to confirm correct calibration!';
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
      this.generatorAngle = (this.generatorAngle + spinFactor * 1.35 * dt) % (Math.PI * 2);
      this.flywheelAngle = (this.flywheelAngle + (1.5 + this.sliderVelocity * 2.2) * dt) % (Math.PI * 2);
      this.beaconAngle = (this.beaconAngle + (this.fogState?.isDense ? 4.8 : 2.2) * dt) % (Math.PI * 2);

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      }

      if (options.paused || this.status !== 'playing') {
        this.fogState = this.fogSystem.getSnapshot();
        return;
      }

      this.elapsedTime += dt;
      if (this.isFinalMission) {
        this.finalTimeRemaining = Math.max(0, this.finalTimeRemaining - dt);
      } else {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      }
      const activeTimer = this.getActiveTimeRemaining();
      const ceilSec = Math.ceil(activeTimer);
      const secChanged = ceilSec !== this._lastReportedSec;
      if (secChanged) {
        this._lastReportedSec = ceilSec;
      }
      if (activeTimer <= 0) {
        this._handleTimeout();
        return;
      }

      this._warnAudioCooldown = Math.max(0, this._warnAudioCooldown - dt);

      const prevFog = this.fogState || this.fogSystem.getSnapshot();
      const stage = this.getCurrentStage();
      const fogEvents = this.fogSystem.update(dt, stage);
      this.fogState = this.fogSystem.getSnapshot();

      // Update random & heavy-fog voltage fluctuations dynamically
      if (this.randomFluctHold > 0) {
        this.randomFluctHold = Math.max(0, this.randomFluctHold - dt);
        if (this.randomFluctHold === 0) {
          this.randomFluctVolts = 0;
        }
      } else if (!this.fogState.clearingActive && !this.fogState.heavySurgeActive) {
        this.randomFluctTimer = Math.max(0, this.randomFluctTimer - dt);
        if (this.randomFluctTimer === 0) {
          const minInt = this.cfg.FLUCTUATION_RANDOM_INTERVAL_MIN ?? 3.4;
          const maxInt = this.cfg.FLUCTUATION_RANDOM_INTERVAL_MAX ?? 5.4;
          this.randomFluctTimer = minInt + Math.random() * (maxInt - minInt);
          this.triggerRandomFluctuation();
        }
      }

      if (this.fogState.heavySurgeActive || (!this.fogState.clearingActive && this.fogState.fogDensity >= (this.cfg.FOG.FLUCTUATION_TRIGGER_DENSITY ?? 0.74))) {
        this._fluctuationClock += dt;
      }
      const nextFluct = this._computeFluctuationVolts(stage);
      const fluctChanged = nextFluct !== this.fluctuationVolts;
      if (fluctChanged) {
        this.fluctuationVolts = nextFluct;
        this._syncVoltages();
      }

      // Update Turbine Stability according to voltage accuracy & heavy fog difficulty
      const prevStabPct = Math.round(this.turbineStability);
      const prevStabStatus = this.stabilityStatus;
      const stabCfg = this.cfg.STABILITY || {};
      const err = this.calibration?.maxError ?? 0;
      const tol = this.getCurrentTolerance();
      const isHeavyFog = Boolean(this.fogState.heavySurgeActive || this.fogState.isCritical);
      const isDenseFog = Boolean(this.fogState.isDense);
      const stageDrag = stage?.fogDragMult ?? 1.0;

      if (this.isBalanced()) {
        const accFactor = Math.max(0.55, 1 - err / Math.max(1, tol * 3));
        const fogRecMult = isHeavyFog
          ? (stabCfg.HEAVY_FOG_RECOVERY_MULT ?? 0.42)
          : isDenseFog
            ? (stabCfg.DENSE_FOG_RECOVERY_MULT ?? 0.68)
            : 1.0;
        const deltaStab = (stabCfg.RECOVERY_RATE ?? 11.5) * accFactor * fogRecMult * dt;
        this.turbineStability = Math.min(stabCfg.MAX ?? 100, this.turbineStability + deltaStab);
      } else {
        const baseDrain = stabCfg.BASE_DRAIN_RATE ?? 4.2;
        const errDrain = Math.max(0, err - tol) * (stabCfg.ERROR_DRAIN_SCALE ?? 0.34);
        const fogDrainMult = isHeavyFog
          ? (stabCfg.HEAVY_FOG_DRAIN_MULT ?? 1.75) * stageDrag
          : isDenseFog
            ? (stabCfg.DENSE_FOG_DRAIN_MULT ?? 1.35) * stageDrag
            : stageDrag;
        const ambientDrag = isHeavyFog ? (stabCfg.HEAVY_FOG_AMBIENT_DRAG ?? 3.5) * stageDrag : 0;
        const totalDrain = ((baseDrain + errDrain) * fogDrainMult + ambientDrag) * dt;
        this.turbineStability = Math.max(0, this.turbineStability - totalDrain);
      }

      this._stageStabAccum += this.turbineStability * dt;
      this._stageStabTime += dt;

      const lowThresh = stabCfg.LOW_THRESHOLD ?? 45;
      const critThresh = stabCfg.CRITICAL_THRESHOLD ?? 22;
      const vibThresh = stabCfg.VIBRATION_START_THRESHOLD ?? 55;
      this.stabilityStatus =
        this.turbineStability <= 0
          ? 'collapsed'
          : this.turbineStability <= critThresh
            ? 'critical'
            : this.turbineStability <= lowThresh
              ? 'warning'
              : 'stable';
      this.vibrationIntensity =
        this.turbineStability < vibThresh
          ? Math.min(1, (vibThresh - this.turbineStability) / vibThresh)
          : 0;

      if (this.turbineStability <= 0) {
        this._handleStabilityFailure();
        return;
      }

      if (
        prevStabStatus !== this.stabilityStatus &&
        (this.stabilityStatus === 'warning' || this.stabilityStatus === 'critical')
      ) {
        if (this._warnAudioCooldown === 0) {
          this.audio.playFogWarningBeep();
          this._warnAudioCooldown = 2.4;
        }
        this.bannerText =
          this.stabilityStatus === 'critical'
            ? `CRITICAL TURBINE VIBRATION (${Math.round(this.turbineStability)}%) — BALANCE IMMEDIATELY!`
            : `WARNING: LOW TURBINE STABILITY (${Math.round(this.turbineStability)}%) — RESTORE VOLTAGE!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.3;
      }

      if (fogEvents.surgeWarningStarted) {
        this.audio.playFogWarningBeep();
        this._warnAudioCooldown = 2.5;
        this.bannerText = `WARNING: HEAVY FOG SURGE IN ${Math.ceil(this.fogState.surgeWarningTimer)}s — CHECK ENERGY & SLIDER!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.1;
      } else if (fogEvents.heavySurgeStarted) {
        this.audio.playFogWarningBeep();
        this._warnAudioCooldown = 3.2;
        const sign = this.fluctuationVolts >= 0 ? '+' : '';
        this.bannerText = `HEAVY FOG SURGE! VOLTAGE FLUCTUATING (${sign}${this.fluctuationVolts}V) — RESTORE BALANCE!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.5;
      } else if (fogEvents.enteredCritical && this._warnAudioCooldown === 0) {
        this.audio.playFogWarningBeep();
        this._warnAudioCooldown = 3.5;
        this.bannerText = `DANGER: CRITICAL FOG (${this.fogState.fogPct}%) — CLEAR IMMEDIATELY [SPACE]!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.4;
      } else if (fogEvents.heavySurgeEnded) {
        this.bannerText = 'HEAVY FOG SURGE SUBSIDED — REMAIN STEADY';
        this.bannerTone = 'info';
        this.bannerTimer = 1.9;
      } else if (fogEvents.clearingEnded) {
        this.bannerText = 'FOG PURGE COMPLETE — MIST REFORMING GRADUALLY';
        this.bannerTone = 'info';
        this.bannerTimer = 1.8;
      }

      // Apply dangerous fog overrun failure penalty if critical fog persists unchecked
      const dangerWindow = this.cfg.DANGER_FAIL_WINDOW_SEC ?? 7.0;
      if (this.fogSystem.dangerTimer >= dangerWindow) {
        this.fogSystem.dangerTimer = 0;
        const pen = this.cfg.DANGER_FAIL_PENALTY ?? 25;
        this.score = Math.max(0, this.score - pen);
        this.fogOverruns += 1;
        this.holdElapsed = 0;
        this.audio.playSurgeFailTone();
        this.bannerText = `CRITICAL FOG OVERRUN (-${pen} PTS) — TIP: PRESS [SPACE] OR COUNTER VOLTAGE!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.6;
        this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      }

      // Hold-to-lock progression when balanced cleanly
      if (this.isBalanced()) {
        this.holdElapsed += dt;
        if (this.holdElapsed >= (this.cfg.HOLD_DURATION_SEC ?? 1.0)) {
          this._completeStage();
          return;
        }
      } else {
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.4);
      }

      if (
        prevFog.fogPct !== this.fogState.fogPct ||
        prevFog.status !== this.fogState.status ||
        prevFog.energyPct !== this.fogState.energyPct ||
        prevFog.clearingActive !== this.fogState.clearingActive ||
        prevFog.surgePhase !== this.fogState.surgePhase ||
        prevStabPct !== Math.round(this.turbineStability) ||
        prevStabStatus !== this.stabilityStatus ||
        fluctChanged ||
        Math.ceil(prevFog.cooldownTimer) !== Math.ceil(this.fogState.cooldownTimer) ||
        secChanged
      ) {
        this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      }
    }

    _handleStabilityFailure() {
      this.status = 'failed';
      this.failureReason = 'stability';
      this.vibrationIntensity = 1;
      this.audio.playSurgeFailTone();
      const bestRes = this.storage.saveBestScore(3, this.score);
      this.bestScore = bestRes.bestScore;
      this.storage.saveLevelProgress(3, {
        stagesCleared: this.isFinalMission ? this.stages.length : this.stageIndex,
        finalStagesCleared: this.isFinalMission ? this.finalStageIndex : 0,
        completed: false,
        lastScore: this.score,
      });
      const avgAccuracy = this.accuracySamples.length
        ? Math.round(this.accuracySamples.reduce((a, b) => a + b, 0) / this.accuracySamples.length)
        : (this.calibration?.accuracyPct ?? 0);
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      this.eventBus.emit('foggy:failed', {
        failureReason: 'stability',
        isFinalMission: this.isFinalMission,
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestRes.isNewBest,
        averageAccuracyPct: avgAccuracy,
        stabilityPct: 0,
        completionTimeSec: Math.round(this.elapsedTime),
        completedStages: this.isFinalMission ? this.stages.length : this.stageIndex,
        totalStages: this.stages.length,
        finalCompletedCount: this.isFinalMission ? this.finalStageIndex : 0,
        finalTotalStages: this.finalStages.length,
      });
    }

    _handleTimeout() {
      this.status = 'timedOut';
      this.failureReason = 'timeout';
      this.audio.playSurgeFailTone();
      const bestRes = this.storage.saveBestScore(3, this.score);
      this.bestScore = bestRes.bestScore;
      this.storage.saveLevelProgress(3, {
        stagesCleared: this.isFinalMission ? this.stages.length : this.stageIndex,
        finalStagesCleared: this.isFinalMission ? this.finalStageIndex : 0,
        completed: false,
        lastScore: this.score,
      });
      const avgAccuracy = this.accuracySamples.length
        ? Math.round(this.accuracySamples.reduce((a, b) => a + b, 0) / this.accuracySamples.length)
        : (this.calibration?.accuracyPct ?? 0);
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      this.eventBus.emit('foggy:timedOut', {
        isFinalMission: this.isFinalMission,
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestRes.isNewBest,
        averageAccuracyPct: avgAccuracy,
        completionTimeSec: Math.round(this.elapsedTime),
        completedStages: this.isFinalMission ? this.stages.length : this.stageIndex,
        totalStages: this.stages.length,
        finalCompletedCount: this.isFinalMission ? this.finalStageIndex : 0,
        finalTotalStages: this.finalStages.length,
      });
    }

    _enterFinalMission() {
      this.isFinalMission = true;
      this.finalStageIndex = 0;
      this.finalTimeRemaining = this.finalCfg.TIME_LIMIT_SEC ?? 80;
      this._lastReportedSec = Math.ceil(this.finalTimeRemaining);
      this.holdElapsed = 0;
      this._applyStageTargets();

      const stabMax = this.cfg.STABILITY?.MAX ?? 100;
      const stabBoost = this.finalCfg.STAGE_START_STABILITY_BOOST ?? 25;
      this.turbineStability = Math.min(stabMax, this.turbineStability + stabBoost);
      this._stageStabAccum = this.turbineStability;
      this._stageStabTime = 0;

      const engMax = this.cfg.FOG?.ENERGY_MAX ?? 100;
      const engBoost = this.finalCfg.STAGE_START_ENERGY_BOOST ?? 35;
      this.fogSystem.energy = Math.min(engMax, this.fogSystem.energy + engBoost);

      this.fluctuationVolts = 0;
      this.randomFluctVolts = 0;
      this.randomFluctHold = 0;
      this.fogSystem.resetStageSurge(this.getCurrentStage());
      this.fogState = this.fogSystem.getSnapshot();

      this.bannerText = `FINAL FOGGY MISSION! ${this.finalStages.length} STAGES IN ${this.finalCfg.TIME_LIMIT_SEC ?? 80}s — UNLOCK LEVEL 4!`;
      this.bannerTone = 'info';
      this.bannerTimer = 2.8;
      this.audio.playMasterUnlockCue();
      this._syncVoltages();
    }

    _completeStage() {
      const basePts = this.isFinalMission
        ? (this.finalCfg.BASE_SCORE ?? 320)
        : (this.cfg.STAGE_BASE_SCORE ?? 250);
      const accWeight = this.isFinalMission
        ? (this.finalCfg.ACCURACY_BONUS ?? 180)
        : (this.cfg.STAGE_ACCURACY_BONUS ?? 150);
      const stabWeight = this.isFinalMission
        ? (this.finalCfg.STABILITY_BONUS ?? 140)
        : (this.cfg.STAGE_STABILITY_BONUS ?? 120);

      const scoreRes = this.calibrationSystem.computeAccuracyScore(
        basePts,
        accWeight,
        this.calibration?.maxError ?? 0
      );
      const avgStageStab =
        this._stageStabTime > 0
          ? this._stageStabAccum / this._stageStabTime
          : this.turbineStability;
      const stageStabBonus = Math.round(
        (Math.max(0, Math.min(100, avgStageStab)) / 100) * stabWeight
      );
      this.stabilityBonusTotal += stageStabBonus;

      const clearedUnderSurge = Boolean(this.fogState?.heavySurgeActive || this.fluctuationVolts !== 0);
      const manualRecoveryBonus = clearedUnderSurge ? (this.cfg.MANUAL_RECOVERY_BONUS ?? 70) : 0;
      if (manualRecoveryBonus > 0) {
        this.recoveryBonusTotal += manualRecoveryBonus;
        this.quickRecoveriesCount += 1;
      }
      const awarded = scoreRes.totalStageScore + stageStabBonus + manualRecoveryBonus;
      this.score += awarded;
      this.accuracyBonusTotal += scoreRes.accuracyBonus;
      this.accuracySamples.push(scoreRes.precisionPct);
      this.holdElapsed = 0;

      const bestResProgress = this.storage.saveBestScore(3, this.score);
      this.bestScore = bestResProgress.bestScore;

      if (!this.isFinalMission) {
        const clearedNum = this.stageIndex + 1;
        this.storage.saveLevelProgress(3, {
          stagesCleared: clearedNum,
          finalStagesCleared: 0,
          completed: false,
          lastScore: this.score,
        });

        if (this.stageIndex + 1 >= this.stages.length) {
          if (this.finalStages.length > 0) {
            this._enterFinalMission();
            return;
          }
        } else {
          this.bannerText = clearedUnderSurge
            ? `SURGE RECOVERY LOCKED! TASK ${clearedNum}/${this.stages.length} (+${awarded} PTS)`
            : `STABLE LOCK! TASK ${clearedNum}/${this.stages.length} (+${awarded} PTS, +${stageStabBonus} STAB)`;
          this.bannerTone = 'success';
          this.bannerTimer = 2.2;
          this.audio.playRecoveryChime();
          this.stageIndex += 1;
          this._applyStageTargets();
          const restore = this.cfg.STABILITY?.STAGE_CLEAR_RESTORE ?? 12;
          this.turbineStability = Math.min(this.cfg.STABILITY?.MAX ?? 100, this.turbineStability + restore);
          this._stageStabAccum = this.turbineStability;
          this._stageStabTime = 0;
          this.fluctuationVolts = 0;
          this.randomFluctVolts = 0;
          this.randomFluctHold = 0;
          this.fogSystem.resetStageSurge(this.getCurrentStage());
          this.fogState = this.fogSystem.getSnapshot();
          this._syncVoltages();
          return;
        }
      }

      // Final Mission progression
      const clearedFinalNum = this.finalStageIndex + 1;
      if (this.finalStageIndex + 1 >= this.finalStages.length) {
        const energyWeight = this.finalCfg.ENERGY_BONUS_PER_PCT ?? this.cfg.ENERGY_BONUS_PER_PCT ?? 4;
        const timeWeight = this.finalCfg.TIME_BONUS_PER_SEC ?? this.cfg.TIME_BONUS_PER_SEC ?? 8;
        const energyBonus = Math.round(this.fogState.energyPct * energyWeight);
        const remTimeBonus = Math.round(this.finalTimeRemaining) * timeWeight;
        this.energyBonusTotal += energyBonus;
        this.timeBonus += remTimeBonus;
        this.score += energyBonus + remTimeBonus;
        this.status = 'completed';

        const bestRes = this.storage.saveBestScore(3, this.score);
        this.bestScore = bestRes.bestScore;
        const unlockResult = this.storage.unlockLevel(4);
        if (unlockResult.newlyUnlocked) {
          this.eventBus.emit('progress:levelUnlocked', { levelId: 4 });
        }

        const avgAccuracy = Math.round(
          this.accuracySamples.reduce((a, b) => a + b, 0) / Math.max(1, this.accuracySamples.length)
        );
        this.storage.saveLevelProgress(3, {
          stagesCleared: this.stages.length,
          finalStagesCleared: this.finalStages.length,
          completed: true,
          bestAccuracyPct: avgAccuracy,
          lastScore: this.score,
        });

        this.bannerText = `LEVEL 3 MASTERED! LEVEL 4 UNLOCKED!`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.6;
        this.audio.playVictoryFanfare();
        this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('foggy:completed', {
          isFinalMission: true,
          level4Unlocked: true,
          level4NewlyUnlocked: unlockResult.newlyUnlocked,
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestRes.isNewBest,
          averageAccuracyPct: avgAccuracy,
          energyBonus,
          timeBonus: remTimeBonus,
          stabilityBonusTotal: this.stabilityBonusTotal,
          recoveryBonusTotal: this.recoveryBonusTotal,
          quickRecoveriesCount: this.quickRecoveriesCount,
          failedAttempts: this.failedAttempts,
          fogOverruns: this.fogOverruns,
          completionTimeSec: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
          finalCompletedCount: this.finalStages.length,
          finalTotalStages: this.finalStages.length,
        });
      } else {
        this.bannerText = `FINAL STAGE ${clearedFinalNum}/${this.finalStages.length} LOCKED! +${awarded} PTS`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.1;
        this.audio.playRecoveryChime();
        this.finalStageIndex += 1;
        this._applyStageTargets();
        const restore = this.cfg.STABILITY?.STAGE_CLEAR_RESTORE ?? 12;
        this.turbineStability = Math.min(this.cfg.STABILITY?.MAX ?? 100, this.turbineStability + restore);
        this._stageStabAccum = this.turbineStability;
        this._stageStabTime = 0;
        this.fluctuationVolts = 0;
        this.randomFluctVolts = 0;
        this.randomFluctHold = 0;
        this.fogSystem.resetStageSurge(this.getCurrentStage());
        this.fogState = this.fogSystem.getSnapshot();
        this._syncVoltages();
      }
    }
  }

  DynamoGame.FoggyTurbineLevel = FoggyTurbineLevel;
})(window);
