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

      this.score = 0;
      this.bestScore = this.storage.getBestScore(3);
      this.elapsedTime = 0;
      this.timeRemaining = this.cfg.TIME_LIMIT_SEC ?? 95;
      this._lastReportedSec = Math.ceil(this.timeRemaining);
      this.holdElapsed = 0;
      this.accuracySamples = [];
      this.accuracyBonusTotal = 0;
      this.energyBonusTotal = 0;
      this.timeBonus = 0;
      this.failedAttempts = 0;
      this.fogOverruns = 0;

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
      return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
    }

    getCurrentTolerance() {
      return this.getCurrentStage().tolerance ?? this.cfg.TOLERANCE_VOLTS;
    }

    getCompletedCount() {
      return this.status === 'completed' ? this.stages.length : this.stageIndex;
    }

    getHoldProgress() {
      const dur = this.cfg.HOLD_DURATION_SEC ?? 1.0;
      return Math.min(1, this.holdElapsed / dur);
    }

    isLowTimeWarning() {
      return this.timeRemaining <= (this.cfg.LOW_TIME_WARNING_SEC ?? 15);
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
      const result = this.fogSystem.triggerClearWithResult();
      this.fogState = this.fogSystem.getSnapshot();

      if (!result.activated) {
        if (result.reason === 'lowEnergy') {
          this.audio.playSurgeFailTone();
          this.bannerText = `LOW PURGE ENERGY (${this.fogState.energyPct}%) — WAIT FOR RECHARGE!`;
          this.bannerTone = 'danger';
          this.bannerTimer = 1.9;
          this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
        }
        return false;
      }

      this.audio.playFogClearSound();
      this.bannerText = `FOG PURGE ACTIVE (-${this.fogState.clearCost}% ENERGY) — TARGETS REVEALED!`;
      this.bannerTone = 'info';
      this.bannerTimer = 2.1;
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

      const penalty = this.cfg.WRONG_SUBMIT_PENALTY ?? 40;
      this.score = Math.max(0, this.score - penalty);
      this.failedAttempts += 1;
      this.holdElapsed = 0;
      this.audio.playSurgeFailTone();

      const err = this.calibration?.maxError ?? 0;
      this.bannerText = `FAILURE: VOLTAGE MISMATCH (OFF BY ±${err}V)! -${penalty} PTS`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.4;
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      return false;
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
        stageNumber: Math.min(this.stages.length, this.stageIndex + 1),
        completedCount: this.getCompletedCount(),
        totalStages: this.stages.length,
        timeRemaining: Math.ceil(this.timeRemaining),
        lowTimeWarning: this.isLowTimeWarning(),
        failedAttempts: this.failedAttempts,
        fogOverruns: this.fogOverruns,
        status: this.status,
      };
    }

    isBalanced() {
      return Boolean(this.calibration?.isCorrect);
    }

    getDirectionHint() {
      const stage = this.getCurrentStage();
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
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      const ceilSec = Math.ceil(this.timeRemaining);
      const secChanged = ceilSec !== this._lastReportedSec;
      if (secChanged) {
        this._lastReportedSec = ceilSec;
      }
      if (this.timeRemaining <= 0) {
        this._handleTimeout();
        return;
      }

      this._warnAudioCooldown = Math.max(0, this._warnAudioCooldown - dt);

      const prevFog = this.fogState || this.fogSystem.getSnapshot();
      const stage = this.getCurrentStage();
      const fogEvents = this.fogSystem.update(dt, stage);
      this.fogState = this.fogSystem.getSnapshot();

      if (fogEvents.enteredCritical && this._warnAudioCooldown === 0) {
        this.audio.playFogWarningBeep();
        this._warnAudioCooldown = 3.5;
        this.bannerText = `DANGER: CRITICAL FOG (${this.fogState.fogPct}%) — CLEAR IMMEDIATELY [SPACE]!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.4;
      } else if (fogEvents.clearingEnded) {
        this.bannerText = 'FOG PURGE COMPLETE — MIST REFORMING GRADUALLY';
        this.bannerTone = 'info';
        this.bannerTimer = 1.8;
      }

      // Apply dangerous fog overrun failure penalty if critical fog persists unchecked
      const dangerWindow = this.cfg.DANGER_FAIL_WINDOW_SEC ?? 5.0;
      if (this.fogSystem.dangerTimer >= dangerWindow) {
        this.fogSystem.dangerTimer = 0;
        const pen = this.cfg.DANGER_FAIL_PENALTY ?? 35;
        this.score = Math.max(0, this.score - pen);
        this.fogOverruns += 1;
        this.holdElapsed = 0;
        this.audio.playSurgeFailTone();
        this.bannerText = `FOG OVERRUN FAILURE! VISIBILITY LOST (-${pen} PTS)`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.4;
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
        Math.ceil(prevFog.cooldownTimer) !== Math.ceil(this.fogState.cooldownTimer) ||
        secChanged
      ) {
        this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      }
    }

    _handleTimeout() {
      this.status = 'timedOut';
      this.audio.playSurgeFailTone();
      const bestRes = this.storage.saveBestScore(3, this.score);
      this.bestScore = bestRes.bestScore;
      this.storage.saveLevelProgress(3, {
        stagesCleared: this.stageIndex,
        completed: false,
        lastScore: this.score,
      });
      const avgAccuracy = this.accuracySamples.length
        ? Math.round(this.accuracySamples.reduce((a, b) => a + b, 0) / this.accuracySamples.length)
        : (this.calibration?.accuracyPct ?? 0);
      this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
      this.eventBus.emit('foggy:timedOut', {
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestRes.isNewBest,
        averageAccuracyPct: avgAccuracy,
        completionTimeSec: Math.round(this.elapsedTime),
        completedStages: this.stageIndex,
        totalStages: this.stages.length,
      });
    }

    _completeStage() {
      const scoreRes = this.calibrationSystem.computeAccuracyScore(
        this.cfg.STAGE_BASE_SCORE ?? 250,
        this.cfg.STAGE_ACCURACY_BONUS ?? 150,
        this.calibration?.maxError ?? 0
      );
      const awarded = scoreRes.totalStageScore;
      this.score += awarded;
      this.accuracyBonusTotal += scoreRes.accuracyBonus;
      this.accuracySamples.push(scoreRes.precisionPct);
      this.holdElapsed = 0;

      const clearedNum = this.stageIndex + 1;
      const bestResProgress = this.storage.saveBestScore(3, this.score);
      this.bestScore = bestResProgress.bestScore;
      this.storage.saveLevelProgress(3, {
        stagesCleared: clearedNum,
        completed: clearedNum >= this.stages.length,
        lastScore: this.score,
      });

      if (this.stageIndex + 1 >= this.stages.length) {
        const energyBonus = Math.round(this.fogState.energyPct * (this.cfg.ENERGY_BONUS_PER_PCT ?? 3));
        const remTimeBonus = Math.round(this.timeRemaining) * (this.cfg.TIME_BONUS_PER_SEC ?? 6);
        this.energyBonusTotal += energyBonus;
        this.timeBonus += remTimeBonus;
        this.score += energyBonus + remTimeBonus;
        this.status = 'completed';

        const bestRes = this.storage.saveBestScore(3, this.score);
        this.bestScore = bestRes.bestScore;
        const avgAccuracy = Math.round(
          this.accuracySamples.reduce((a, b) => a + b, 0) / Math.max(1, this.accuracySamples.length)
        );
        this.storage.saveLevelProgress(3, {
          stagesCleared: this.stages.length,
          completed: true,
          bestAccuracyPct: avgAccuracy,
          lastScore: this.score,
        });

        this.bannerText = `SUCCESS! ALL ${this.stages.length} CALIBRATION TASKS COMPLETE!`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.4;
        this.audio.playVictoryFanfare();
        this.eventBus.emit('foggy:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('foggy:completed', {
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestRes.isNewBest,
          averageAccuracyPct: avgAccuracy,
          energyBonus,
          timeBonus: remTimeBonus,
          failedAttempts: this.failedAttempts,
          fogOverruns: this.fogOverruns,
          completionTimeSec: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
        });
      } else {
        this.bannerText = `SUCCESS: TASK ${clearedNum}/${this.stages.length} BALANCED! +${awarded} PTS`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.2;
        this.audio.playRecoveryChime();
        this.stageIndex += 1;
        this._applyStageTargets();
        this._syncVoltages();
      }
    }
  }

  DynamoGame.FoggyTurbineLevel = FoggyTurbineLevel;
})(window);
