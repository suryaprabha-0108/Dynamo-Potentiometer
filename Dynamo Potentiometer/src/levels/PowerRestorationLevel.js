/**
 * Gameplay & Telemetry Model for Level 5: Final Power Restoration (Phase 25/30).
 * Combines Twin Motor voltage control (Motor A & Motor B), atmospheric spillway fog pulses,
 * Grid Stability & Backspin Torque surge recovery across 5 progressive regional black-start
 * stages to restore 100% regional grid power and complete Dynamo Potentiometer.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class PowerRestorationLevel {
    /**
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.StorageManager} [storage]
     * @param {DynamoGame.AudioManager} [audio]
     */
    constructor(eventBus, storage, audio) {
      this.eventBus = eventBus;
      this.storage = storage || new DynamoGame.StorageManager();
      this.audio = audio || new DynamoGame.AudioManager();
      this.cfg = DynamoGame.CONFIG.POWER_RESTORATION_LEVEL;

      this.reset();
    }

    reset() {
      this.stages = this.cfg.STAGES || [];
      this.stageIndex = 0;

      this.voltageA = this.cfg.INITIAL_VOLTAGE_A ?? 50;
      this.voltageB = this.cfg.INITIAL_VOLTAGE_B ?? 50;
      this.visualVoltageA = this.voltageA;
      this.visualVoltageB = this.voltageB;

      this.gridStabilityPct = 100;
      this.fogDensity = 0.22;
      this.reverseTorqueOffset = 0;
      this.surgePhase = 'normal'; // 'normal' | 'warning' | 'active'
      this.surgeCooldown = this.getCurrentStage().surgeDelay ?? 5.5;
      this.surgeWarningTimer = 0;
      this.surgeActiveTimer = 0;
      this.surgeRecoveriesCount = 0;
      this.surgeBonusTotal = 0;
      this.stabilizeCooldown = 0;

      this.turbineAngle = 0;
      this.generatorAngle = 0;
      this.gridPulse = 0;

      this.score = 0;
      this.bestScore = this.storage.getBestScore(5);
      this.elapsedTime = 0;
      this.timeRemaining = this.cfg.TIME_LIMIT_SEC ?? 135;
      this._lastReportedSec = Math.ceil(this.timeRemaining);
      this.holdElapsed = 0;
      this.accuracySamples = [];
      this.stabilityBonusTotal = 0;
      this.failedAttempts = 0;
      this.failureReason = null;

      this.introOpen = true;
      this.tutorialVisible = true;
      this.status = 'intro'; // 'intro' | 'playing' | 'completed' | 'timedOut' | 'failed'

      this.bannerText = '';
      this.bannerTone = 'info';
      this.bannerTimer = 0;
      this._warnAudioCooldown = 0;
      this._applyStage();
    }

    _applyStage() {
      const st = this.getCurrentStage();
      this.targetA = st.targetA;
      this.targetB = st.targetB;
      this.tolerance = st.tolerance ?? 4;
    }

    getCurrentStage() {
      return this.stages[Math.min(this.stageIndex, this.stages.length - 1)] || {
        id: 1,
        label: 'Dam Core Black-Start',
        sectorName: 'Substation Alpha (20%)',
        targetA: 64,
        targetB: 52,
        tolerance: 4,
        fogPeak: 0.45,
        surgeDelay: 6.0,
        surgeAmp: 12,
      };
    }

    getCompletedCount() {
      return this.status === 'completed' ? this.stages.length : this.stageIndex;
    }

    getGridRestoredPct() {
      return Math.round((this.getCompletedCount() / Math.max(1, this.stages.length)) * 100);
    }

    getHoldProgress() {
      return Math.min(1, this.holdElapsed / (this.cfg.HOLD_DURATION_SEC ?? 1.15));
    }

    isLowTimeWarning() {
      return this.timeRemaining <= (this.cfg.LOW_TIME_WARNING_SEC ?? 15);
    }

    beginMission() {
      if (this.status !== 'intro') return;
      this.introOpen = false;
      this.status = 'playing';
      this.audio.startMusic();
      this.storage.saveLevelProgress(5, {
        visited: true,
        stagesCleared: 0,
        phase: '25/30',
        lastScore: this.score,
      });
      this.bannerText = 'STAGE 1/5: BALANCE MOTOR A & B TO RESTORE GRID POWER!';
      this.bannerTone = 'info';
      this.bannerTimer = 2.6;
      this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
    }

    setVoltageA(val) {
      if (this.status !== 'playing') return;
      const maxCombined = this.cfg.COMBINED_LIMIT ?? 150;
      const raw = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
      const clamped = Math.min(raw, Math.max(0, maxCombined - this.voltageB));
      if (clamped === this.voltageA) return;
      this.voltageA = clamped;
      this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
    }

    setVoltageB(val) {
      if (this.status !== 'playing') return;
      const maxCombined = this.cfg.COMBINED_LIMIT ?? 150;
      const raw = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
      const clamped = Math.min(raw, Math.max(0, maxCombined - this.voltageA));
      if (clamped === this.voltageB) return;
      this.voltageB = clamped;
      this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
    }

    nudgeVoltageA(delta) {
      this.setVoltageA(this.voltageA + delta);
    }

    nudgeVoltageB(delta) {
      this.setVoltageB(this.voltageB + delta);
    }

    getEffectiveVoltages() {
      const effA = Math.max(0, Math.min(100, Math.round(this.voltageA - this.reverseTorqueOffset)));
      const effB = Math.max(0, Math.min(100, Math.round(this.voltageB + Math.round(this.reverseTorqueOffset * 0.5))));
      return { effA, effB };
    }

    isBalanced() {
      const { effA, effB } = this.getEffectiveVoltages();
      return (
        Math.abs(effA - this.targetA) <= this.tolerance &&
        Math.abs(effB - this.targetB) <= this.tolerance
      );
    }

    triggerGridStabilizer() {
      if (this.status !== 'playing') return false;
      if (this.stabilizeCooldown > 0) {
        this.bannerText = `STABILIZER RECHARGING (${this.stabilizeCooldown.toFixed(1)}s) — BALANCE SLIDERS!`;
        this.bannerTone = 'info';
        this.bannerTimer = 1.6;
        return false;
      }

      const clearedSurge = this.surgePhase !== 'normal' || this.fogDensity >= 0.45;
      this.fogDensity = 0.14;
      this.reverseTorqueOffset = 0;
      this.gridStabilityPct = Math.min(100, this.gridStabilityPct + 20);
      this.stabilizeCooldown = 4.2;

      if (this.surgePhase !== 'normal') {
        const bonus = this.cfg.SURGE_RECOVERY_BONUS ?? 120;
        this.score += bonus;
        this.surgeBonusTotal += bonus;
        this.surgeRecoveriesCount += 1;
        this.surgePhase = 'normal';
        this.surgeWarningTimer = 0;
        this.surgeActiveTimer = 0;
        this.surgeCooldown = (this.getCurrentStage().surgeDelay ?? 5.0) + 4.0;
        this.audio.playEmergencySyncSound();
        this.bannerText = `GRID SURGE CLEARED! +${bonus} PTS — MIST PURGED & STABILITY RESTORED!`;
        this.bannerTone = 'success';
      } else if (clearedSurge) {
        this.audio.playFogClearSound();
        this.bannerText = 'MIST PURGED & BUS STABILIZED (+20% STABILITY)';
        this.bannerTone = 'info';
      } else {
        this.audio.playCoolantVentSound();
        this.bannerText = 'BUS STABILIZER BOOST (+20% STABILITY)';
        this.bannerTone = 'info';
      }
      this.bannerTimer = 2.2;
      this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    triggerSurgeEvent() {
      if (this.status !== 'playing') return false;
      const st = this.getCurrentStage();
      this.surgePhase = 'active';
      this.surgeActiveTimer = 7.0;
      this.fogDensity = st.fogPeak ?? 0.68;
      this.reverseTorqueOffset = Math.round((st.surgeAmp ?? 16) * 0.55);
      this.audio.playOverloadAlarm();
      this.bannerText = `GRID SURGE! FOG & BACKSPIN TORQUE ACTIVE — PRESS [SPACE] TO STABILIZE OR ADJUST MOTORS!`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.5;
      this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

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

      const { effA, effB } = this.getEffectiveVoltages();
      const tip =
        Math.abs(effA - this.targetA) > this.tolerance
          ? `Adjust Motor A (${effA}V -> ${this.targetA}V with A/D)`
          : `Adjust Motor B (${effB}V -> ${this.targetB}V with ←/→)`;
      this.bannerText = `NOT ALIGNED YET! TIP: ${tip} (-${penalty} PTS)`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.5;
      this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
      return false;
    }

    toggleTutorial() {
      this.tutorialVisible = !this.tutorialVisible;
    }

    getDirectionHint() {
      if (this.surgePhase === 'warning') {
        return `⚠ INCOMING GRID SURGE (${Math.ceil(this.surgeWarningTimer)}s)! Prepare [SPACE] Stabilizer!`;
      }
      if (this.surgePhase === 'active') {
        return 'SURGE ACTIVE: Press [SPACE] or STABILIZE to clear mist & reset backspin drift!';
      }
      if (this.isBalanced()) {
        return `GRID ALIGNED! Hold steady or press [ENTER] to energize ${this.getCurrentStage().sectorName}!`;
      }
      const { effA, effB } = this.getEffectiveVoltages();
      const needA = Math.abs(effA - this.targetA) > this.tolerance;
      const needB = Math.abs(effB - this.targetB) > this.tolerance;
      const parts = [];
      if (needA) parts.push(`Motor A ${effA < this.targetA ? 'raise (D)' : 'lower (A)'} -> ${this.targetA}V`);
      if (needB) parts.push(`Motor B ${effB < this.targetB ? 'raise (→)' : 'lower (←)'} -> ${this.targetB}V`);
      return parts.join('  •  ');
    }

    getTelemetrySnapshot() {
      const { effA, effB } = this.getEffectiveVoltages();
      const stage = this.getCurrentStage();
      const errA = Math.abs(effA - this.targetA);
      const errB = Math.abs(effB - this.targetB);
      const accuracyPct = Math.max(0, Math.round(100 - ((errA + errB) / 2) * 1.4));
      return {
        levelId: 5,
        voltageA: effA,
        voltageB: effB,
        rawVoltageA: this.voltageA,
        rawVoltageB: this.voltageB,
        targetA: this.targetA,
        targetB: this.targetB,
        tolerance: this.tolerance,
        isMotorABalanced: errA <= this.tolerance,
        isMotorBBalanced: errB <= this.tolerance,
        isBalanced: this.isBalanced(),
        accuracyPct,
        gridStabilityPct: Math.round(this.gridStabilityPct),
        fogDensity: this.fogDensity,
        fogPct: Math.round(this.fogDensity * 100),
        reverseTorqueOffset: this.reverseTorqueOffset,
        surgePhase: this.surgePhase,
        surgeWarningTimer: this.surgeWarningTimer,
        stabilizeCooldown: this.stabilizeCooldown,
        gridRestoredPct: this.getGridRestoredPct(),
        sectorName: stage.sectorName,
        stageNumber: Math.min(this.stages.length, this.stageIndex + 1),
        completedCount: this.getCompletedCount(),
        totalStages: this.stages.length,
        timeRemaining: Math.ceil(this.timeRemaining),
        lowTimeWarning: this.isLowTimeWarning(),
        holdProgress: this.getHoldProgress(),
        score: this.score,
        bestScore: this.bestScore,
        surgeRecoveriesCount: this.surgeRecoveriesCount,
        status: this.status,
      };
    }

    update(dt, options = {}) {
      const smooth = 1 - Math.exp(-18 * dt);
      const { effA, effB } = this.getEffectiveVoltages();
      this.visualVoltageA += (effA - this.visualVoltageA) * smooth;
      this.visualVoltageB += (effB - this.visualVoltageB) * smooth;

      const spinSign = this.reverseTorqueOffset > 6 ? -1 : 1;
      this.turbineAngle = (this.turbineAngle + spinSign * (1.8 + (effA / 100) * 3.2) * dt) % (Math.PI * 2);
      this.generatorAngle = (this.generatorAngle + spinSign * 2.4 * dt) % (Math.PI * 2);
      this.gridPulse = (this.gridPulse + dt * 2.6) % (Math.PI * 2);

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      }

      if (options.paused || this.status !== 'playing') {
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
      if (this.stabilizeCooldown > 0) {
        this.stabilizeCooldown = Math.max(0, this.stabilizeCooldown - dt);
      }

      const stage = this.getCurrentStage();
      const prevPhase = this.surgePhase;
      if (this.surgePhase === 'normal') {
        this.fogDensity += ((0.22 + (stage.id - 1) * 0.04) - this.fogDensity) * (1 - Math.exp(-1.2 * dt));
        this.reverseTorqueOffset = Math.max(0, this.reverseTorqueOffset - 3.5 * dt);
        this.surgeCooldown = Math.max(0, this.surgeCooldown - dt);
        if (this.surgeCooldown === 0) {
          this.surgePhase = 'warning';
          this.surgeWarningTimer = 2.2;
          this.audio.playSyncWarningAlarm();
          this.bannerText = 'WARNING: GRID SURGE INCOMING — PREPARE [SPACE] STABILIZER!';
          this.bannerTone = 'danger';
          this.bannerTimer = 2.1;
        }
      } else if (this.surgePhase === 'warning') {
        this.surgeWarningTimer = Math.max(0, this.surgeWarningTimer - dt);
        if (this.surgeWarningTimer === 0) {
          this.triggerSurgeEvent();
        }
      } else if (this.surgePhase === 'active') {
        this.surgeActiveTimer = Math.max(0, this.surgeActiveTimer - dt);
        if (this.surgeActiveTimer === 0) {
          this.surgePhase = 'normal';
          this.surgeCooldown = (stage.surgeDelay ?? 5.0) + 3.0;
          this.bannerText = 'SURGE SUBSIDED — LOCK GRID TARGETS!';
          this.bannerTone = 'info';
          this.bannerTimer = 1.8;
        }
      }

      const balanced = this.isBalanced();
      if (balanced) {
        this.gridStabilityPct = Math.min(
          100,
          this.gridStabilityPct + (this.cfg.STABILITY_RECOVERY_PER_SEC ?? 13.0) * dt
        );
        this.holdElapsed += dt;
        if (this.holdElapsed >= (this.cfg.HOLD_DURATION_SEC ?? 1.15)) {
          this._completeStage();
          return;
        }
      } else {
        const drain =
          (this.cfg.STABILITY_DRAIN_PER_SEC ?? 3.2) * (this.surgePhase === 'active' ? 1.55 : 1.0) * dt;
        this.gridStabilityPct = Math.max(0, this.gridStabilityPct - drain);
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.4);
      }

      if (this.gridStabilityPct <= 0) {
        this._handleFailure();
        return;
      }

      if (secChanged || prevPhase !== this.surgePhase) {
        this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
      }
    }

    _handleFailure() {
      this.status = 'failed';
      this.failureReason = 'stability';
      this.audio.playOverloadAlarm();
      const bestRes = this.storage.saveBestScore(5, this.score);
      this.bestScore = bestRes.bestScore;
      this.storage.saveLevelProgress(5, {
        visited: true,
        stagesCleared: this.stageIndex,
        phase: '25/30',
        lastScore: this.score,
      });
      const avgAcc = this.accuracySamples.length
        ? Math.round(this.accuracySamples.reduce((a, b) => a + b, 0) / this.accuracySamples.length)
        : 0;
      this.eventBus.emit('restoration:failed', {
        failureReason: 'stability',
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestRes.isNewBest,
        averageAccuracyPct: avgAcc,
        completionTimeSec: Math.round(this.elapsedTime),
        completedStages: this.stageIndex,
        totalStages: this.stages.length,
      });
    }

    _handleTimeout() {
      this.status = 'timedOut';
      this.failureReason = 'timeout';
      this.audio.playSurgeFailTone();
      const bestRes = this.storage.saveBestScore(5, this.score);
      this.bestScore = bestRes.bestScore;
      this.storage.saveLevelProgress(5, {
        visited: true,
        stagesCleared: this.stageIndex,
        phase: '25/30',
        lastScore: this.score,
      });
      const avgAcc = this.accuracySamples.length
        ? Math.round(this.accuracySamples.reduce((a, b) => a + b, 0) / this.accuracySamples.length)
        : 0;
      this.eventBus.emit('restoration:timedOut', {
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestRes.isNewBest,
        averageAccuracyPct: avgAcc,
        completionTimeSec: Math.round(this.elapsedTime),
        completedStages: this.stageIndex,
        totalStages: this.stages.length,
      });
    }

    _completeStage() {
      const { effA, effB } = this.getEffectiveVoltages();
      const avgErr = (Math.abs(effA - this.targetA) + Math.abs(effB - this.targetB)) / 2;
      const accRatio = Math.max(0, 1 - avgErr / (this.tolerance + 1));
      const basePts = this.cfg.STAGE_BASE_SCORE ?? 350;
      const accBonus = Math.round(accRatio * (this.cfg.STAGE_ACCURACY_BONUS ?? 200));
      const stabBonus = Math.round((this.gridStabilityPct / 100) * (this.cfg.STAGE_STABILITY_BONUS ?? 150));
      const awarded = basePts + accBonus + stabBonus;

      this.score += awarded;
      this.stabilityBonusTotal += stabBonus;
      this.accuracySamples.push(Math.round(72 + accRatio * 28));
      this.holdElapsed = 0;

      const clearedNum = this.stageIndex + 1;
      const bestResProgress = this.storage.saveBestScore(5, this.score);
      this.bestScore = bestResProgress.bestScore;

      if (this.stageIndex + 1 >= this.stages.length) {
        const timeBonus = Math.round(this.timeRemaining) * (this.cfg.TIME_BONUS_PER_SEC ?? 8);
        this.score += timeBonus;
        this.status = 'completed';

        const bestRes = this.storage.saveBestScore(5, this.score);
        this.bestScore = bestRes.bestScore;
        const avgAcc = Math.round(
          this.accuracySamples.reduce((a, b) => a + b, 0) / Math.max(1, this.accuracySamples.length)
        );
        this.storage.saveLevelProgress(5, {
          visited: true,
          stagesCleared: this.stages.length,
          completed: true,
          gameCompleted: true,
          bestAccuracyPct: avgAcc,
          phase: '25/30',
          lastScore: this.score,
        });

        const totalCampaignScore = [1, 2, 3, 4, 5].reduce(
          (sum, id) => sum + this.storage.getBestScore(id),
          0
        );

        this.bannerText = '100% REGIONAL GRID POWER RESTORED! ALL 5 SECTORS ONLINE!';
        this.bannerTone = 'success';
        this.bannerTimer = 3.0;
        this.audio.playVictoryFanfare();
        this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('restoration:completed', {
          gameCompleted: true,
          score: this.score,
          bestScore: this.bestScore,
          totalCampaignScore,
          isNewBest: bestRes.isNewBest,
          averageAccuracyPct: avgAcc,
          timeBonus,
          stabilityBonusTotal: this.stabilityBonusTotal,
          surgeRecoveriesCount: this.surgeRecoveriesCount,
          surgeBonusTotal: this.surgeBonusTotal,
          completionTimeSec: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
        });
      } else {
        const st = this.getCurrentStage();
        this.storage.saveLevelProgress(5, {
          visited: true,
          stagesCleared: clearedNum,
          completed: false,
          phase: '25/30',
          lastScore: this.score,
        });
        this.bannerText = `${st.sectorName.toUpperCase()} ENERGIZED! +${awarded} PTS`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.2;
        this.audio.playRecoveryChime();
        this.stageIndex += 1;
        this._applyStage();
        this.fogDensity = 0.2;
        this.reverseTorqueOffset = 0;
        this.surgePhase = 'normal';
        this.surgeCooldown = this.getCurrentStage().surgeDelay ?? 5.0;
        this.gridStabilityPct = Math.min(100, this.gridStabilityPct + 16);
        this.eventBus.emit('restoration:telemetryUpdated', this.getTelemetrySnapshot());
      }
    }
  }

  DynamoGame.PowerRestorationLevel = PowerRestorationLevel;
})(window);
