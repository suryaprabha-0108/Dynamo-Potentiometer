/**
 * Gameplay model for Level 1: Training Station.
 * Integrates VoltageCalibrationSystem (100V constant bus), PowerStabilitySystem,
 * PowerSurgeSystem (random warnings, voltage spikes, recovery bonus & penalties),
 * 5 timed challenges, and persistent best score storage.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class TrainingStationLevel {
    /**
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.StorageManager} [storage]
     * @param {DynamoGame.AudioManager} [audio]
     */
    constructor(eventBus, storage, audio) {
      this.eventBus = eventBus;
      this.storage = storage || new DynamoGame.StorageManager();
      this.audio = audio || new DynamoGame.AudioManager();
      this.cfg = DynamoGame.CONFIG.TRAINING_LEVEL;
      const surgeCfg = this.cfg.SURGE;

      this.calibrationSystem = new DynamoGame.VoltageCalibrationSystem({
        totalVoltage: this.cfg.TOTAL_VOLTAGE,
        toleranceVolts: this.cfg.TOLERANCE_VOLTS,
      });
      this.stabilitySystem = new DynamoGame.PowerStabilitySystem({
        totalVoltage: this.cfg.TOTAL_VOLTAGE,
        toleranceVolts: this.cfg.TOLERANCE_VOLTS,
        safeVoltageMin: this.cfg.SAFE_VOLTAGE_MIN,
        safeVoltageMax: this.cfg.SAFE_VOLTAGE_MAX,
      });
      this.surgeSystem = new DynamoGame.PowerSurgeSystem({
        initialGraceSec: surgeCfg.INITIAL_GRACE_SEC,
        cooldownMinSec: surgeCfg.COOLDOWN_MIN_SEC,
        cooldownMaxSec: surgeCfg.COOLDOWN_MAX_SEC,
        warningDurationSec: surgeCfg.WARNING_DURATION_SEC,
        activeDurationSec: surgeCfg.ACTIVE_DURATION_SEC,
        recoveryHoldSec: surgeCfg.RECOVERY_HOLD_SEC,
        surgeMinVolts: surgeCfg.MIN_VOLTS,
        surgeMaxVolts: surgeCfg.MAX_VOLTS,
        recoveryBaseBonus: surgeCfg.RECOVERY_BASE_BONUS,
        recoverySpeedBonus: surgeCfg.RECOVERY_SPEED_BONUS,
        failStabilityPenalty: surgeCfg.FAIL_STABILITY_PENALTY,
        failStabilityPctDrop: surgeCfg.FAIL_STABILITY_PCT_DROP,
        totalVoltage: this.cfg.TOTAL_VOLTAGE,
      });

      this.reset();
    }

    reset() {
      this.totalVoltage = this.cfg.TOTAL_VOLTAGE;
      this.sliderRatio = this.cfg.DEFAULT_SLIDER_RATIO;
      this.visualSliderRatio = this.cfg.DEFAULT_SLIDER_RATIO;
      this.sliderVelocity = 0;

      this.stages = this.cfg.STAGES;
      this.stageIndex = 0;

      this.score = 0;
      this.bestScore = this.storage.getBestScore(1);
      this.accuracyBonusTotal = 0;
      this.stabilityBonusTotal = 0;
      this.surgeBonusTotal = 0;
      this.surgePenaltyTotal = 0;
      this.stagePrecisionSamples = [];
      this.timeBonus = 0;
      this.elapsedTime = 0;
      this.timeRemaining = this.cfg.TIME_LIMIT_SEC;
      this._lastReportedSecond = Math.ceil(this.timeRemaining);
      this._lastSurgeDisplayTick = -1;
      this.holdElapsed = 0;
      this.stageStabilityHoldTime = 0;
      this.stageGraceTimer = 0;
      this.visualStabilityPct = 50;
      this.status = 'playing'; // 'playing' | 'completed' | 'timedOut'

      this.tutorialVisible = true;
      this.stageBannerTimer = 0;
      this.stageBannerText = '';
      this.stageBannerTone = 'success'; // 'success' | 'warning' | 'danger'

      this.flywheelAngle = 0;
      this.motorAAngle = 0;
      this.motorBAngle = 0;

      this.surgeSystem.reset();
      this._syncVoltages();
    }

    getCurrentStage() {
      return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
    }

    getCompletedCount() {
      return this.status === 'completed' ? this.stages.length : this.stageIndex;
    }

    getProgressRatio() {
      return this.getCompletedCount() / this.stages.length;
    }

    getHoldProgress() {
      return Math.min(1, this.holdElapsed / this.cfg.HOLD_DURATION_SEC);
    }

    isLowTimeWarning() {
      return (
        this.status === 'playing' &&
        this.timeRemaining > 0 &&
        this.timeRemaining <= this.cfg.LOW_TIME_WARNING_SEC
      );
    }

    /**
     * Trigger a surge warning manually/programmatically (useful for deterministic testing).
     * @param {number} [preferredDirection] +1 for Motor A spike, -1 for Motor B spike
     */
    triggerSurgeWarning(preferredDirection) {
      if (this.status !== 'playing') return false;
      const stage = this.getCurrentStage();
      const started = this.surgeSystem.triggerWarning(stage.targetA, preferredDirection);
      if (started) {
        this.audio.playSurgeWarningBeep(false);
        this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
      }
      return started;
    }

    /**
     * Set target slider position strictly clamped within [0, 1].
     * @param {number} ratio
     */
    setSliderRatio(ratio) {
      if (this.status !== 'playing') return;
      const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
      const delta = clamped - this.sliderRatio;
      if (Math.abs(delta) < 1e-6) return;

      this.sliderVelocity = Math.min(4, Math.abs(delta) * 28);
      this.sliderRatio = clamped;
      this._syncVoltages();
    }

    nudgeSlider(deltaRatio) {
      this.setSliderRatio(this.sliderRatio + deltaRatio);
    }

    _syncVoltages() {
      const dist = this.calibrationSystem.distributeVoltage(this.sliderRatio);
      const surgeOffset = this.surgeSystem.currentOffsetVolts;
      this.voltageA = Math.max(0, Math.min(this.totalVoltage, dist.voltageA + surgeOffset));
      this.voltageB = this.totalVoltage - this.voltageA;

      const stage = this.getCurrentStage();
      this.calibration = this.calibrationSystem.evaluate(
        this.voltageA,
        this.voltageB,
        stage.targetA,
        stage.targetB
      );
      this.stability = this.stabilitySystem.evaluate(
        this.voltageA,
        this.voltageB,
        this.calibration
      );

      if (this.surgeSystem.activePenaltyPct > 0) {
        this.stability.stabilityPct = Math.max(
          0,
          this.stability.stabilityPct - this.surgeSystem.activePenaltyPct
        );
      }

      this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
    }

    getTelemetrySnapshot() {
      const stage = this.getCurrentStage();
      return {
        voltageA: this.voltageA,
        voltageB: this.voltageB,
        totalVoltage: this.totalVoltage,
        targetA: stage.targetA,
        targetB: stage.targetB,
        sliderRatio: this.sliderRatio,
        calibration: this.calibration,
        stability: this.stability,
        surge: this.surgeSystem.getSnapshot(),
        score: this.score,
        bestScore: this.bestScore,
        stabilityBonusTotal: this.stabilityBonusTotal,
        surgeBonusTotal: this.surgeBonusTotal,
        surgePenaltyTotal: this.surgePenaltyTotal,
        stageNumber: Math.min(this.stages.length, this.stageIndex + 1),
        completedCount: this.getCompletedCount(),
        totalStages: this.stages.length,
        timeRemaining: Math.ceil(this.timeRemaining),
        lowTimeWarning: this.isLowTimeWarning(),
        status: this.status,
      };
    }

    isBalanced() {
      return this.status === 'playing' && Boolean(this.calibration?.isCorrect);
    }

    /**
     * Returns helpful beginner direction hint.
     * @returns {'balanced'|'left'|'right'}
     */
    getDirectionHint() {
      if (this.isBalanced()) return 'balanced';
      const stage = this.getCurrentStage();
      return this.voltageA < stage.targetA ? 'left' : 'right';
    }

    toggleTutorial() {
      this.tutorialVisible = !this.tutorialVisible;
    }

    /**
     * Advance level simulation and smooth visual animations by dt seconds.
     * @param {number} dt
     * @param {{ paused?: boolean }} [options]
     */
    update(dt, options = {}) {
      // Smoothly interpolate visual slider ratio within [0, 1]
      const smoothFactor = 1 - Math.exp(-24 * dt);
      this.visualSliderRatio = Math.max(
        0,
        Math.min(1, this.visualSliderRatio + (this.sliderRatio - this.visualSliderRatio) * smoothFactor)
      );
      this.visualStabilityPct +=
        ((this.stability?.stabilityPct ?? 0) - this.visualStabilityPct) * (1 - Math.exp(-14 * dt));
      this.sliderVelocity = Math.max(0, this.sliderVelocity - dt * 6);

      // Flywheel & Motor rotation respond smoothly to voltage split, slider movement, and surge energy
      const ratioA = this.voltageA / this.totalVoltage;
      const ratioB = this.voltageB / this.totalVoltage;
      const surgeSpinBoost = this.surgeSystem.phase === 'active' ? 2.6 : 0;
      this.flywheelAngle =
        (this.flywheelAngle + (1.6 + this.sliderVelocity * 2.4 + surgeSpinBoost) * dt) % (Math.PI * 2);
      this.motorAAngle = (this.motorAAngle + (0.8 + ratioA * 5.4) * dt) % (Math.PI * 2);
      this.motorBAngle = (this.motorBAngle + (0.8 + ratioB * 5.4) * dt) % (Math.PI * 2);

      if (this.stageBannerTimer > 0) {
        this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
      }

      // Timer & surge events pause automatically when paused, completed, or timedOut
      if (options.paused || this.status !== 'playing') return;

      this.elapsedTime += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      this.stageGraceTimer = Math.max(0, this.stageGraceTimer - dt);

      // Advance Power Surge state machine
      const prevOffset = this.surgeSystem.currentOffsetVolts;
      const stage = this.getCurrentStage();
      const { events: surgeEvents } = this.surgeSystem.update(dt, {
        targetA: stage.targetA,
        timeRemaining: this.timeRemaining,
        isBalanced: this.isBalanced(),
        canTriggerNew: this.stageGraceTimer <= 0,
      });

      this._handleSurgeEvents(surgeEvents);

      if (this.surgeSystem.currentOffsetVolts !== prevOffset) {
        this._syncVoltages();
      } else if (this.surgeSystem.phase === 'warning' || this.surgeSystem.phase === 'active') {
        const displayTick = Math.ceil((this.surgeSystem.warningTimer || this.surgeSystem.activeTimer) * 2);
        if (displayTick !== this._lastSurgeDisplayTick) {
          this._lastSurgeDisplayTick = displayTick;
          this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        }
      }

      const currentSec = Math.ceil(this.timeRemaining);
      if (currentSec !== this._lastReportedSecond) {
        this._lastReportedSecond = currentSec;
        this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
      }

      if (this.timeRemaining <= 0) {
        this.status = 'timedOut';
        const bestResult = this.storage.saveBestScore(1, this.score);
        this.bestScore = bestResult.bestScore;

        this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('training:timedOut', {
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestResult.isNewBest,
          completedStages: this.stageIndex,
          totalStages: this.stages.length,
          averageAccuracyPct: this._computeAverageAccuracy(),
          surgeRecoveredCount: this.surgeSystem.recoveredCount,
          surgeFailedCount: this.surgeSystem.failedCount,
        });
        return;
      }

      // Only advance stage completion hold when not mid-active surge (recovery resolves first)
      if (this.isBalanced() && this.surgeSystem.phase !== 'active') {
        this.holdElapsed += dt;
        this.stageStabilityHoldTime += dt;
        if (this.holdElapsed >= this.cfg.HOLD_DURATION_SEC) {
          this._completeCurrentStage();
        }
      } else {
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.5);
      }
    }

    _handleSurgeEvents(events) {
      for (const evt of events) {
        if (evt.type === 'warningStarted') {
          this.audio.playSurgeWarningBeep(false);
          this.eventBus.emit('surge:warningStarted', evt);
          this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        } else if (evt.type === 'warningBeep') {
          this.audio.playSurgeWarningBeep(evt.secondsLeft <= 1);
          this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        } else if (evt.type === 'surgeStarted') {
          this.audio.playPowerSurgeHit();
          this.eventBus.emit('surge:started', evt);
          this._syncVoltages();
        } else if (evt.type === 'surgeRecovered') {
          this.audio.playRecoveryChime();
          this.score += evt.bonusPoints;
          this.surgeBonusTotal += evt.bonusPoints;
          this.stageBannerText = `SURGE STABILIZED IN ${evt.recoveryTimeSec}s! +${evt.bonusPoints} PTS`;
          this.stageBannerTone = 'success';
          this.stageBannerTimer = 2.4;
          this.eventBus.emit('surge:recovered', evt);
          this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        } else if (evt.type === 'surgeFailed') {
          this.audio.playSurgeFailTone();
          this.score = Math.max(0, this.score - evt.penaltyPoints);
          this.stabilityBonusTotal = Math.max(0, this.stabilityBonusTotal - evt.penaltyPoints);
          this.surgePenaltyTotal += evt.penaltyPoints;
          this.stageBannerText = `SURGE UNRECOVERED! -${evt.penaltyPoints} STAB PTS`;
          this.stageBannerTone = 'danger';
          this.stageBannerTimer = 2.4;
          this.eventBus.emit('surge:failed', evt);
          this._syncVoltages();
        } else if (evt.type === 'surgeEnded') {
          this._syncVoltages();
        }
      }
    }

    _computeAverageAccuracy() {
      if (this.stagePrecisionSamples.length === 0) {
        return this.calibration?.accuracyPct ?? 0;
      }
      const sum = this.stagePrecisionSamples.reduce((acc, v) => acc + v, 0);
      return Math.round(sum / this.stagePrecisionSamples.length);
    }

    _completeCurrentStage() {
      const scoreResult = this.calibrationSystem.computeAccuracyScore(
        this.cfg.STAGE_BASE_SCORE,
        this.cfg.STAGE_ACCURACY_BONUS,
        this.calibration.maxError
      );
      const stabilityBonus = Math.round(
        ((this.stability?.stabilityPct ?? 0) / 100) * this.cfg.STAGE_STABILITY_BONUS
      );
      const totalAwarded = scoreResult.totalStageScore + stabilityBonus;

      this.score += totalAwarded;
      this.accuracyBonusTotal += scoreResult.accuracyBonus;
      this.stabilityBonusTotal += stabilityBonus;
      this.stagePrecisionSamples.push(scoreResult.precisionPct);
      this.holdElapsed = 0;
      this.stageStabilityHoldTime = 0;
      this.stageGraceTimer = 1.8;

      const completedNum = this.stageIndex + 1;
      this.stageBannerText = `CHALLENGE ${completedNum}/${this.stages.length} CLEARED! +${totalAwarded} PTS (+${stabilityBonus} STAB)`;
      this.stageBannerTone = 'success';
      this.stageBannerTimer = 2.2;
      this.audio.playRecoveryChime();

      this.eventBus.emit('training:stageCompleted', {
        stageNumber: completedNum,
        totalStages: this.stages.length,
        score: this.score,
        stageScore: totalAwarded,
        accuracyBonus: scoreResult.accuracyBonus,
        stabilityBonus,
        stabilityBonusTotal: this.stabilityBonusTotal,
        precisionPct: scoreResult.precisionPct,
      });

      if (this.stageIndex + 1 >= this.stages.length) {
        // Stop timer immediately upon completing all 5 challenges and award time bonus
        this.timeBonus = Math.round(this.timeRemaining) * this.cfg.TIME_BONUS_PER_SEC;
        this.score += this.timeBonus;
        this.status = 'completed';

        const bestResult = this.storage.saveBestScore(1, this.score);
        this.bestScore = bestResult.bestScore;

        this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('training:completed', {
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestResult.isNewBest,
          timeBonus: this.timeBonus,
          accuracyBonusTotal: this.accuracyBonusTotal,
          stabilityBonusTotal: this.stabilityBonusTotal,
          surgeBonusTotal: this.surgeBonusTotal,
          surgeRecoveredCount: this.surgeSystem.recoveredCount,
          surgeFailedCount: this.surgeSystem.failedCount,
          averageAccuracyPct: this._computeAverageAccuracy(),
          timeRemaining: Math.ceil(this.timeRemaining),
          elapsedTime: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
        });
      } else {
        this.stageIndex += 1;
        this._syncVoltages();
      }
    }
  }

  DynamoGame.TrainingStationLevel = TrainingStationLevel;
})(window);
