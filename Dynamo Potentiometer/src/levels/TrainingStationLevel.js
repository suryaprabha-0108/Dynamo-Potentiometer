/**
 * Gameplay model for Level 1: Training Station.
 * Progresses through 5 standard voltage calibration challenges followed by the
 * Final Master Challenge (combining extreme targets, stability, and controlled surges),
 * then unlocks Level 2 and persists best scores to local storage.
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
      this.masterCfg = this.cfg.MASTER_CHALLENGE;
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

      // Final Master Challenge state
      this.isMasterChallenge = false;
      this.masterStages = this.masterCfg.STAGES;
      this.masterStageIndex = 0;
      this.masterTimeRemaining = this.masterCfg.TIME_LIMIT_SEC;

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
      this.stageBannerTone = 'success'; // 'success' | 'warning' | 'danger' | 'master'

      this.flywheelAngle = 0;
      this.motorAAngle = 0;
      this.motorBAngle = 0;

      this.surgeSystem.reset();
      this._syncVoltages();
    }

    getCurrentStage() {
      if (this.isMasterChallenge) {
        return this.masterStages[Math.min(this.masterStageIndex, this.masterStages.length - 1)];
      }
      return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
    }

    getCompletedCount() {
      if (this.isMasterChallenge || this.status === 'completed') {
        return this.stages.length;
      }
      return this.stageIndex;
    }

    getMasterCompletedCount() {
      if (!this.isMasterChallenge) return 0;
      return this.status === 'completed' ? this.masterStages.length : this.masterStageIndex;
    }

    getHoldDuration() {
      return this.isMasterChallenge ? this.masterCfg.HOLD_DURATION_SEC : this.cfg.HOLD_DURATION_SEC;
    }

    getHoldProgress() {
      return Math.min(1, this.holdElapsed / this.getHoldDuration());
    }

    getActiveTimeRemaining() {
      return this.isMasterChallenge ? this.masterTimeRemaining : this.timeRemaining;
    }

    isLowTimeWarning() {
      if (this.status !== 'playing') return false;
      const activeTime = this.getActiveTimeRemaining();
      const threshold = this.isMasterChallenge
        ? this.masterCfg.LOW_TIME_WARNING_SEC
        : this.cfg.LOW_TIME_WARNING_SEC;
      return activeTime > 0 && activeTime <= threshold;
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
        isMasterChallenge: this.isMasterChallenge,
        stageNumber: Math.min(this.stages.length, this.stageIndex + 1),
        completedCount: this.getCompletedCount(),
        totalStages: this.stages.length,
        masterStageNumber: Math.min(this.masterStages.length, this.masterStageIndex + 1),
        masterCompletedCount: this.getMasterCompletedCount(),
        masterTotalStages: this.masterStages.length,
        timeRemaining: Math.ceil(this.getActiveTimeRemaining()),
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
      const smoothFactor = 1 - Math.exp(-24 * dt);
      this.visualSliderRatio = Math.max(
        0,
        Math.min(1, this.visualSliderRatio + (this.sliderRatio - this.visualSliderRatio) * smoothFactor)
      );
      this.visualStabilityPct +=
        ((this.stability?.stabilityPct ?? 0) - this.visualStabilityPct) * (1 - Math.exp(-14 * dt));
      this.sliderVelocity = Math.max(0, this.sliderVelocity - dt * 6);

      const ratioA = this.voltageA / this.totalVoltage;
      const ratioB = this.voltageB / this.totalVoltage;
      const masterSpinBoost = this.isMasterChallenge ? 1.2 : 0;
      const surgeSpinBoost = this.surgeSystem.phase === 'active' ? 2.6 : 0;
      this.flywheelAngle =
        (this.flywheelAngle + (1.6 + this.sliderVelocity * 2.4 + masterSpinBoost + surgeSpinBoost) * dt) %
        (Math.PI * 2);
      this.motorAAngle = (this.motorAAngle + (0.8 + ratioA * 5.4) * dt) % (Math.PI * 2);
      this.motorBAngle = (this.motorBAngle + (0.8 + ratioB * 5.4) * dt) % (Math.PI * 2);

      if (this.stageBannerTimer > 0) {
        this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
      }

      if (options.paused || this.status !== 'playing') return;

      this.elapsedTime += dt;
      this.stageGraceTimer = Math.max(0, this.stageGraceTimer - dt);

      if (this.isMasterChallenge) {
        this.masterTimeRemaining = Math.max(0, this.masterTimeRemaining - dt);
      } else {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      }

      const activeTime = this.getActiveTimeRemaining();

      // Advance Power Surge state machine
      const prevOffset = this.surgeSystem.currentOffsetVolts;
      const stage = this.getCurrentStage();
      const { events: surgeEvents } = this.surgeSystem.update(dt, {
        targetA: stage.targetA,
        timeRemaining: activeTime,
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

      const currentSec = Math.ceil(activeTime);
      if (currentSec !== this._lastReportedSecond) {
        this._lastReportedSecond = currentSec;
        this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
      }

      if (activeTime <= 0) {
        this._handleTimeout();
        return;
      }

      // Only advance calibration hold when not mid-active surge (recovery resolves first)
      if (this.isBalanced() && this.surgeSystem.phase !== 'active') {
        this.holdElapsed += dt;
        this.stageStabilityHoldTime += dt;
        if (this.holdElapsed >= this.getHoldDuration()) {
          if (this.isMasterChallenge) {
            this._completeMasterStage();
          } else {
            this._completeStandardStage();
          }
        }
      } else {
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.5);
      }
    }

    _handleTimeout() {
      this.status = 'timedOut';
      const bestResult = this.storage.saveBestScore(1, this.score);
      this.bestScore = bestResult.bestScore;

      this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
      this.eventBus.emit('training:timedOut', {
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestResult.isNewBest,
        isMasterChallenge: this.isMasterChallenge,
        completedStages: this.getCompletedCount(),
        totalStages: this.stages.length,
        masterCompletedCount: this.getMasterCompletedCount(),
        masterTotalStages: this.masterStages.length,
        averageAccuracyPct: this._computeAverageAccuracy(),
        completionTimeSec: Math.round(this.elapsedTime),
        surgeRecoveredCount: this.surgeSystem.recoveredCount,
        surgeFailedCount: this.surgeSystem.failedCount,
      });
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

    _completeStandardStage() {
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
        // Transition from Challenge 5/5 into the Final Master Challenge
        this._enterMasterChallenge();
      } else {
        this.stageBannerText = `CHALLENGE ${completedNum}/${this.stages.length} CLEARED! +${totalAwarded} PTS`;
        this.stageBannerTone = 'success';
        this.stageBannerTimer = 2.2;
        this.audio.playRecoveryChime();
        this.stageIndex += 1;
        this._syncVoltages();
      }
    }

    _enterMasterChallenge() {
      // Carry over standard phase remaining time bonus upon reaching Master Challenge
        const phaseTimeBonus = Math.round(this.timeRemaining) * this.cfg.TIME_BONUS_PER_SEC;
      this.score += phaseTimeBonus;
      this.timeBonus += phaseTimeBonus;

      this.isMasterChallenge = true;
      this.masterStageIndex = 0;
      this.masterTimeRemaining = this.masterCfg.TIME_LIMIT_SEC;
      this._lastReportedSecond = Math.ceil(this.masterTimeRemaining);
      this.holdElapsed = 0;
      this.stageGraceTimer = 0.8;

      // Reset surge system with a controlled Master Challenge surge delay
      this.surgeSystem.reset();
      this.surgeSystem.cooldownTimer = this.masterCfg.SURGE_DELAY_SEC;

      this.stageBannerText = 'FINAL MASTER CHALLENGE! 3 TARGETS IN 30s';
      this.stageBannerTone = 'master';
      this.stageBannerTimer = 2.8;
      this.audio.playMasterUnlockCue();

      this.eventBus.emit('training:masterStarted', {
        masterTotalStages: this.masterStages.length,
        masterTimeLimit: this.masterCfg.TIME_LIMIT_SEC,
      });
      this._syncVoltages();
    }

    _completeMasterStage() {
      const scoreResult = this.calibrationSystem.computeAccuracyScore(
        this.masterCfg.BASE_SCORE,
        this.masterCfg.ACCURACY_BONUS,
        this.calibration.maxError
      );
      const stabilityBonus = Math.round(
        ((this.stability?.stabilityPct ?? 0) / 100) * this.masterCfg.STABILITY_BONUS
      );
      const totalAwarded = scoreResult.totalStageScore + stabilityBonus;

      this.score += totalAwarded;
      this.accuracyBonusTotal += scoreResult.accuracyBonus;
      this.stabilityBonusTotal += stabilityBonus;
      this.stagePrecisionSamples.push(scoreResult.precisionPct);
      this.holdElapsed = 0;
      this.stageStabilityHoldTime = 0;

      const completedMasterNum = this.masterStageIndex + 1;

      if (this.masterStageIndex + 1 >= this.masterStages.length) {
        // Level 1 Victory! Stop timer, award Master Time Bonus, save score, unlock Level 2
        const masterTimeBonus = Math.round(this.masterTimeRemaining) * this.masterCfg.TIME_BONUS_PER_SEC;
        this.timeBonus += masterTimeBonus;
        this.score += masterTimeBonus;
        this.status = 'completed';

        const bestResult = this.storage.saveBestScore(1, this.score);
        this.bestScore = bestResult.bestScore;

        const unlockResult = this.storage.unlockLevel(2);
        if (unlockResult.newlyUnlocked) {
          this.eventBus.emit('progress:levelUnlocked', { levelId: 2 });
        }

        this.audio.playVictoryFanfare();
        this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('training:completed', {
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestResult.isNewBest,
          level2Unlocked: true,
          level2NewlyUnlocked: unlockResult.newlyUnlocked,
          timeBonus: this.timeBonus,
          accuracyBonusTotal: this.accuracyBonusTotal,
          stabilityBonusTotal: this.stabilityBonusTotal,
          surgeBonusTotal: this.surgeBonusTotal,
          surgeRecoveredCount: this.surgeSystem.recoveredCount,
          surgeFailedCount: this.surgeSystem.failedCount,
          averageAccuracyPct: this._computeAverageAccuracy(),
          completionTimeSec: Math.round(this.elapsedTime),
          timeRemaining: Math.ceil(this.masterTimeRemaining),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
          masterCompletedCount: this.masterStages.length,
          masterTotalStages: this.masterStages.length,
        });
      } else {
        this.masterStageIndex += 1;
        this.stageBannerText = `MASTER TARGET ${completedMasterNum}/${this.masterStages.length} LOCKED! +${totalAwarded} PTS`;
        this.stageBannerTone = 'master';
        this.stageBannerTimer = 2.0;
        this.audio.playRecoveryChime();
        this._syncVoltages();
      }
    }
  }

  DynamoGame.TrainingStationLevel = TrainingStationLevel;
})(window);
