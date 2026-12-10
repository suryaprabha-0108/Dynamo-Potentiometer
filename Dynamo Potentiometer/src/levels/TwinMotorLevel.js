/**
 * Gameplay model for Level 2: Twin Motor Challenge.
 * Manages two independently controlled motors (Motor A and Motor B),
 * separate target voltages, real-time motor synchronization percentage,
 * and foundational synchronization calibration stages.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class TwinMotorLevel {
    /**
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.StorageManager} [storage]
     * @param {DynamoGame.AudioManager} [audio]
     */
    constructor(eventBus, storage, audio) {
      this.eventBus = eventBus;
      this.storage = storage || new DynamoGame.StorageManager();
      this.audio = audio || new DynamoGame.AudioManager();
      this.cfg = DynamoGame.CONFIG.TWIN_MOTOR_LEVEL;
      this.finalCfg = this.cfg.FINAL_CHALLENGE;

      this.calibrationSystem = new DynamoGame.VoltageCalibrationSystem({
        totalVoltage: this.cfg.MAX_VOLTAGE,
        toleranceVolts: this.cfg.TOLERANCE_VOLTS,
      });
      this.thermalSystem = new DynamoGame.MotorThermalSystem(this.cfg);
      this.syncFailureSystem = new DynamoGame.MotorSyncFailureSystem(this.cfg);

      this.reset();
    }

    reset() {
      this.maxVoltage = this.cfg.MAX_VOLTAGE;
      this.maxCombinedVoltage = this.cfg.MAX_COMBINED_VOLTAGE || 140;
      this.voltageA = this.cfg.DEFAULT_VOLTAGE_A;
      this.voltageB = this.cfg.DEFAULT_VOLTAGE_B;
      this.visualVoltageA = this.voltageA;
      this.visualVoltageB = this.voltageB;

      this.stages = this.cfg.STAGES;
      this.stageIndex = 0;
      this.finalStages = this.finalCfg.STAGES;
      this.finalStageIndex = 0;
      this.isFinalChallenge = false;
      this.finalTimeRemaining = this.finalCfg.TIME_LIMIT_SEC;
      this._lastReportedFinalSec = Math.ceil(this.finalTimeRemaining);
      this.timeBonus = 0;

      this.score = 0;
      this.bestScore = this.storage.getBestScore(2);
      this.elapsedTime = 0;
      this.holdElapsed = 0;
      this.visualSyncPct = 50;
      this.introOpen = true;
      this.tutorialVisible = true;
      this.status = 'intro'; // 'intro' | 'playing' | 'completed' | 'timedOut'

      this.stageBannerTimer = 0;
      this.stageBannerText = '';
      this.limitClamped = null;
      this.limitClampedTimer = 0;

      this.rotorAAngle = 0;
      this.rotorBAngle = 0;
      this.syncRingAngle = 0;
      this.phaseSamples = [];
      this.accuracySamples = [];
      this.accuracyBonusTotal = 0;

      this.thermalSystem.reset();
      this.thermalState = this.thermalSystem.getSnapshot();
      this.overloadCount = 0;
      this.totalPenaltyPoints = 0;
      this.noOverloadStages = 0;
      this.overloadBonusTotal = 0;
      this.recoveriesCount = 0;
      this.recoveryBonusTotal = 0;
      this._overloadAlarmCooldown = 0;

      this.syncFailureSystem.reset(this.getCurrentStage());
      this.syncFailureState = this.syncFailureSystem.getSnapshot();
      this.syncRecoveriesCount = 0;
      this.syncFailuresCount = 0;
      this.syncRecoveryBonusTotal = 0;
      this._syncAlarmCooldown = 0;

      this._evaluateSync();
    }

    beginChallenge() {
      if (this.status !== 'intro') return;
      this.introOpen = false;
      this.status = 'playing';
      this._evaluateSync();
    }

    getCurrentStage() {
      if (this.isFinalChallenge) {
        return this.finalStages[Math.min(this.finalStageIndex, this.finalStages.length - 1)];
      }
      return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
    }

    getCompletedCount() {
      return this.isFinalChallenge || this.status === 'completed'
        ? this.stages.length
        : this.stageIndex;
    }

    getFinalCompletedCount() {
      if (!this.isFinalChallenge) return 0;
      return this.status === 'completed' ? this.finalStages.length : this.finalStageIndex;
    }

    getHoldProgress() {
      const dur = this.isFinalChallenge ? this.finalCfg.HOLD_DURATION_SEC : this.cfg.HOLD_DURATION_SEC;
      return Math.min(1, this.holdElapsed / dur);
    }

    isLowTimeWarning() {
      return (
        this.isFinalChallenge &&
        this.finalTimeRemaining <= this.finalCfg.LOW_TIME_WARNING_SEC
      );
    }

    getCurrentTolerance() {
      const stage = this.getCurrentStage();
      return stage.tolerance ?? this.cfg.TOLERANCE_VOLTS;
    }

    getCombinedVoltage() {
      return this.voltageA + this.voltageB;
    }

    setVoltageA(volts) {
      this._setMotorVoltage('A', volts);
    }

    setVoltageB(volts) {
      this._setMotorVoltage('B', volts);
    }

    /** Adjust Motor A or B while enforcing per-motor (0–100V) and combined bus limits. */
    _setMotorVoltage(which, volts) {
      if (this.status !== 'playing') return;
      const isA = which === 'A';
      const otherVoltage = isA ? this.voltageB : this.voltageA;
      const currentVoltage = isA ? this.voltageA : this.voltageB;

      const rounded = Math.round(Number(volts) || 0);
      const maxAllowed = Math.min(this.maxVoltage, this.maxCombinedVoltage - otherVoltage);
      const clamped = Math.max(0, Math.min(maxAllowed, rounded));

      if (rounded > maxAllowed && rounded <= this.maxVoltage) {
        const wasClamped = this.limitClampedTimer > 0.8 && this.limitClamped === which;
        this.limitClamped = which;
        this.limitClampedTimer = 1.5;
        if (!wasClamped) {
          this.audio.playSurgeWarningBeep(true);
        }
      } else if (clamped < maxAllowed) {
        this.limitClamped = null;
        this.limitClampedTimer = 0;
      }

      if (clamped !== currentVoltage) {
        if (isA) {
          this.voltageA = clamped;
        } else {
          this.voltageB = clamped;
        }
      }
      this._evaluateSync();
    }

    nudgeVoltageA(deltaVolts) {
      this.setVoltageA(this.voltageA + deltaVolts);
    }

    nudgeVoltageB(deltaVolts) {
      this.setVoltageB(this.voltageB + deltaVolts);
    }

    coolMotorA() {
      return this.toggleCooling('A');
    }

    coolMotorB() {
      return this.toggleCooling('B');
    }

    toggleCooling(which) {
      if (this.status !== 'playing') return false;
      const res = this.thermalSystem.toggleCooling(which);
      if (res.lowEnergyBlocked) {
        this.audio.playSurgeFailTone();
        this.stageBannerText = 'LOW COOLING ENERGY! WAIT FOR RECHARGE OR USE EMERGENCY COOL [SPACE]!';
        this.stageBannerTimer = 1.8;
        this.thermalState = this.thermalSystem.getSnapshot();
        this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
        return false;
      }
      if (!res.changed) return false;
      if (res.active) {
        this.audio.playCoolantVentSound();
      } else {
        this.audio.playCoolingDeactivateSound();
      }
      this.thermalState = this.thermalSystem.getSnapshot();
      this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    triggerEmergencyCooling() {
      if (this.status !== 'playing') return false;
      const triggered = this.thermalSystem.triggerEmergencyCooling();
      if (!triggered) return false;
      this.audio.playEmergencyCoolingSound();
      this.stageBannerText = 'EMERGENCY CRYO COOLING ACTIVATED ACROSS BOTH MOTORS!';
      this.stageBannerTimer = 1.9;
      this.thermalState = this.thermalSystem.getSnapshot();
      this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    triggerEmergencySync() {
      if (this.status !== 'playing') return false;
      const res = this.syncFailureSystem.triggerEmergencySync();
      if (!res.activated) return false;
      if (res.bonusPoints > 0) {
        this.score += res.bonusPoints;
        this.syncRecoveryBonusTotal += res.bonusPoints;
      }
      this.audio.playEmergencySyncSound();
      this.stageBannerText =
        res.bonusPoints > 0
          ? `EMERGENCY SYNC LOCKED! SPEED PHASE RESTORED (+${res.bonusPoints} PTS)`
          : 'EMERGENCY SYNC ENGAGED — ROTOR SPEEDS STABILIZED!';
      this.stageBannerTimer = 1.9;
      this.syncFailureState = this.syncFailureSystem.getSnapshot();
      this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    triggerSyncFailureWarning(preferredMotor) {
      if (this.status !== 'playing') return false;
      const started = this.syncFailureSystem.triggerWarning(this.getCurrentStage(), preferredMotor);
      if (!started) return false;
      this.audio.playSyncWarningAlarm();
      this.syncFailureState = this.syncFailureSystem.getSnapshot();
      this.stageBannerText = this.syncFailureState.eventBannerText;
      this.stageBannerTimer = 2.2;
      this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    toggleTutorial() {
      this.tutorialVisible = !this.tutorialVisible;
    }

    _evaluateSync() {
      const stage = this.getCurrentStage();
      const tolerance = this.getCurrentTolerance();
      const errorA = Math.abs(this.voltageA - stage.targetA);
      const errorB = Math.abs(this.voltageB - stage.targetB);
      const motorABalanced = errorA <= tolerance;
      const motorBBalanced = errorB <= tolerance;
      const bothBalanced = motorABalanced && motorBBalanced;

      // Synchronization combines individual target closeness and relative phase alignment
      const avgError = (errorA + errorB) / 2;
      const phaseDrift = Math.abs((this.voltageA - stage.targetA) - (this.voltageB - stage.targetB));
      const penalty = avgError * 1.45 + phaseDrift * 0.45;
      const syncPct = Math.max(0, Math.min(100, Math.round(100 - penalty)));
      const accuracyPct = Math.max(0, Math.min(100, Math.round(100 - avgError * 1.6)));
      const combinedVoltage = this.getCombinedVoltage();

      let syncStatus = 'unsynced'; // 'synchronized' | 'drifting' | 'unsynced'
      if (bothBalanced) {
        syncStatus = 'synchronized';
      } else if (motorABalanced || motorBBalanced || syncPct >= 76) {
        syncStatus = 'drifting';
      }

      this.syncState = {
        errorA,
        errorB,
        tolerance,
        phaseDrift,
        motorABalanced,
        motorBBalanced,
        bothBalanced,
        syncPct,
        accuracyPct,
        combinedVoltage,
        maxCombinedVoltage: this.maxCombinedVoltage,
        atCombinedLimit: combinedVoltage >= this.maxCombinedVoltage,
        syncStatus,
      };

      this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
    }

    getTelemetrySnapshot() {
      const stage = this.getCurrentStage();
      return {
        levelId: 2,
        voltageA: this.voltageA,
        voltageB: this.voltageB,
        combinedVoltage: this.getCombinedVoltage(),
        maxCombinedVoltage: this.maxCombinedVoltage,
        limitClamped: this.limitClamped,
        targetA: stage.targetA,
        targetB: stage.targetB,
        tolerance: this.getCurrentTolerance(),
        sync: this.syncState,
        thermal: this.thermalState || this.thermalSystem.getSnapshot(),
        syncFailure: this.syncFailureState || this.syncFailureSystem.getSnapshot(),
        overloadCount: this.overloadCount,
        noOverloadStages: this.noOverloadStages,
        recoveriesCount: this.recoveriesCount,
        recoveryBonusTotal: this.recoveryBonusTotal,
        syncRecoveriesCount: this.syncRecoveriesCount,
        syncFailuresCount: this.syncFailuresCount,
        isFinalChallenge: this.isFinalChallenge,
        finalStageNumber: Math.min(this.finalStages.length, this.finalStageIndex + 1),
        finalCompletedCount: this.getFinalCompletedCount(),
        finalTotalStages: this.finalStages.length,
        finalTimeRemaining: Math.ceil(this.finalTimeRemaining),
        lowTimeWarning: this.isLowTimeWarning(),
        score: this.score,
        bestScore: this.bestScore,
        stageNumber: Math.min(this.stages.length, this.stageIndex + 1),
        totalStages: this.stages.length,
        status: this.status,
      };
    }

    getDirectionHint() {
      const st = this.getCurrentStage();
      const { motorABalanced, motorBBalanced, bothBalanced } = this.syncState;
      const thermal = this.thermalState || this.thermalSystem.getSnapshot();
      const syncFail = this.syncFailureState || this.syncFailureSystem.getSnapshot();

      if (syncFail.isCriticallyUnstable) {
        const emergNote = syncFail.emergencyReady ? ' or press F (EMERG SYNC)' : '';
        return `CRITICAL SYNC INSTABILITY (${syncFail.criticalCountdown.toFixed(1)}s)! Balance RPM (Δ${syncFail.speedDiffRpm})${emergNote}!`;
      }
      if (thermal.anyCritical) {
        const hotWhich = thermal.A.isCritical ? 'A' : 'B';
        const hotTemp = thermal[hotWhich].tempRounded;
        const coolKey = hotWhich === 'A' ? 'Q' : 'E';
        const emergTip = thermal.emergencyReady ? ' or SPACE (Emergency)' : '';
        return `OVERLOAD CRITICAL ON MOTOR ${hotWhich} (${hotTemp}°C)! Lower voltage & press ${coolKey}${emergTip}!`;
      }
      if (syncFail.phase === 'active') {
        const m = syncFail.affectedMotor || 'A';
        const slip = m === 'A' ? syncFail.slipVoltsA : syncFail.slipVoltsB;
        const dirWord = slip > 0 ? 'Lower' : 'Raise';
        return `SYNC FAILURE ON MOTOR ${m} (Δ${syncFail.speedDiffRpm} RPM)! ${dirWord} Motor ${m} or press F [EMERG SYNC]!`;
      }
      if (syncFail.phase === 'warning') {
        return `${syncFail.eventBannerText} Prepare voltage counter-trim!`;
      }
      if (thermal.lowCoolingEnergy && (thermal.A.isOverheating || thermal.B.isOverheating)) {
        return `LOW COOLING ENERGY (${thermal.coolingEnergy}%)! Restore safe voltage or use Emergency Cooling [SPACE]!`;
      }
      if (this.limitClamped) {
        const other = this.limitClamped === 'A' ? 'B' : 'A';
        return `COMBINED BUS LIMIT (${this.maxCombinedVoltage}V MAX) REACHED! Lower Motor ${other} before raising Motor ${this.limitClamped}.`;
      }
      if (thermal.anyWarning) {
        const warnWhich = thermal.A.isOverheating ? 'A' : 'B';
        const warnTemp = thermal[warnWhich].tempRounded;
        const coolKey = warnWhich === 'A' ? 'Q' : 'E';
        return `OVERHEAT WARNING: Motor ${warnWhich} at ${warnTemp}°C — restore safe voltage or toggle FAN [${coolKey}]!`;
      }
      if (bothBalanced) return 'SYNCHRONIZED! Hold steady to lock in Twin-Motor phase.';

      const hints = [];
      if (!motorABalanced) {
        hints.push(
          this.voltageA < st.targetA
            ? `Motor A needs +${st.targetA - this.voltageA}V (Press D / Slide Right)`
            : `Motor A needs -${this.voltageA - st.targetA}V (Press A / Slide Left)`
        );
      }
      if (!motorBBalanced) {
        hints.push(
          this.voltageB < st.targetB
            ? `Motor B needs +${st.targetB - this.voltageB}V (Press → / Slide Right)`
            : `Motor B needs -${this.voltageB - st.targetB}V (Press ← / Slide Left)`
        );
      }
      return hints.join('  •  ');
    }

    update(dt, options = {}) {
      const smooth = 1 - Math.exp(-20 * dt);
      this.visualVoltageA += (this.voltageA - this.visualVoltageA) * smooth;
      this.visualVoltageB += (this.voltageB - this.visualVoltageB) * smooth;
      this.visualSyncPct += (this.syncState.syncPct - this.visualSyncPct) * (1 - Math.exp(-12 * dt));

      const sf = this.syncFailureState || this.syncFailureSystem.getSnapshot();
      const nominalRpm = this.cfg.SYNC_FAILURE?.NOMINAL_RPM || 1500;
      const speedA = 3.2 * (sf.visualRpmA / nominalRpm);
      const speedB = 3.2 * (sf.visualRpmB / nominalRpm);
      this.rotorAAngle = (this.rotorAAngle + speedA * dt) % (Math.PI * 2);
      this.rotorBAngle = (this.rotorBAngle + speedB * dt) % (Math.PI * 2);
      this.syncRingAngle =
        (this.syncRingAngle + (this.syncState.bothBalanced ? 2.4 : 0.8) * dt) % (Math.PI * 2);
      this.thermalSystem.updateVisuals(dt);
      this.syncFailureSystem.updateVisuals(dt);

      if (this.stageBannerTimer > 0) {
        this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
      }
      if (this.limitClampedTimer > 0) {
        this.limitClampedTimer = Math.max(0, this.limitClampedTimer - dt);
        if (this.limitClampedTimer === 0) {
          this.limitClamped = null;
        }
      }

      if (options.paused || this.status !== 'playing') {
        this.thermalState = this.thermalSystem.getSnapshot();
        this.syncFailureState = this.syncFailureSystem.getSnapshot();
        return;
      }

      this.elapsedTime += dt;
      this._overloadAlarmCooldown = Math.max(0, this._overloadAlarmCooldown - dt);
      this._syncAlarmCooldown = Math.max(0, this._syncAlarmCooldown - dt);

      let finalTimeTick = false;
      if (this.isFinalChallenge) {
        this.finalTimeRemaining = Math.max(0, this.finalTimeRemaining - dt);
        const ceilSec = Math.ceil(this.finalTimeRemaining);
        if (ceilSec !== this._lastReportedFinalSec) {
          this._lastReportedFinalSec = ceilSec;
          finalTimeTick = true;
        }
        if (this.finalTimeRemaining <= 0) {
          this._handleFinalTimeout();
          return;
        }
      }

      const prevSnap = this.thermalState || this.thermalSystem.getSnapshot();
      const prevSyncSnap = this.syncFailureState || this.syncFailureSystem.getSnapshot();

      const thermalRes = this.thermalSystem.update(dt, {
        voltageA: this.voltageA,
        voltageB: this.voltageB,
        stage: this.getCurrentStage(),
        tolerance: this.getCurrentTolerance(),
      });
      this.thermalState = this.thermalSystem.getSnapshot();

      const syncEv = this.syncFailureSystem.update(dt, {
        voltageA: this.voltageA,
        voltageB: this.voltageB,
        stage: this.getCurrentStage(),
      });
      this.syncFailureState = this.syncFailureSystem.getSnapshot();

      if (syncEv.warningStarted) {
        this.audio.playSyncWarningAlarm();
        this.stageBannerText = this.syncFailureState.eventBannerText;
        this.stageBannerTimer = 2.2;
      } else if (syncEv.failureActivated) {
        this.audio.playOverheatWarningBeep();
        this.stageBannerText = `SYNC DRIFT ACTIVE ON MOTOR ${this.syncFailureState.affectedMotor}! MATCH RPM!`;
        this.stageBannerTimer = 2.0;
      }

      if (syncEv.criticalStarted) {
        this.audio.playSyncWarningAlarm();
        this._syncAlarmCooldown = 1.6;
      } else if (this.syncFailureState.isCriticallyUnstable && this._syncAlarmCooldown === 0) {
        this.audio.playSyncWarningAlarm();
        this._syncAlarmCooldown = 1.6;
      }

      if (syncEv.recovered) {
        this.score += syncEv.recoveryBonus;
        this.syncRecoveryBonusTotal += syncEv.recoveryBonus;
        this.syncRecoveriesCount += 1;
        this.audio.playRecoveryChime();
        this.stageBannerText = `SYNC SPEED RECOVERED! +${syncEv.recoveryBonus} RECOVERY BONUS`;
        this.stageBannerTimer = 2.0;
      }

      if (syncEv.failureOccurred) {
        this.score = Math.max(0, this.score - syncEv.penaltyPoints);
        this.totalPenaltyPoints += syncEv.penaltyPoints;
        this.syncFailuresCount += 1;
        this.audio.playSyncFailAlarm();
        this.stageBannerText = `SYNCHRONIZATION FAILURE! -${syncEv.penaltyPoints} PTS`;
        this.stageBannerTimer = 2.2;
      }

      if (thermalRes.newlyCritical) {
        this.overloadCount += 1;
        this.audio.playOverloadAlarm();
        this._overloadAlarmCooldown = 2.0;
      } else if (this.thermalState.anyCritical && this._overloadAlarmCooldown === 0) {
        this.audio.playOverloadAlarm();
        this._overloadAlarmCooldown = 2.0;
      } else if (thermalRes.newlyWarning) {
        this.audio.playOverheatWarningBeep();
      }

      if (thermalRes.deactivatedSound) {
        this.audio.playCoolingDeactivateSound();
      }

      if (thermalRes.penaltyPoints > 0) {
        this.score = Math.max(0, this.score - thermalRes.penaltyPoints);
        this.totalPenaltyPoints += thermalRes.penaltyPoints;
      }

      if (thermalRes.recoveryBonus > 0) {
        this.score += thermalRes.recoveryBonus;
        this.recoveryBonusTotal += thermalRes.recoveryBonus;
        this.recoveriesCount += thermalRes.recoveredMotors.length;
        const motorsLabel = thermalRes.recoveredMotors.join(' & ');
        this.stageBannerText = `MOTOR ${motorsLabel} RECOVERED! +${thermalRes.recoveryBonus} RECOVERY BONUS`;
        this.stageBannerTimer = 2.0;
        this.audio.playRecoveryChime();
      }

      if (
        prevSnap.A.tempRounded !== this.thermalState.A.tempRounded ||
        prevSnap.B.tempRounded !== this.thermalState.B.tempRounded ||
        prevSnap.A.status !== this.thermalState.A.status ||
        prevSnap.B.status !== this.thermalState.B.status ||
        prevSnap.A.coolingActive !== this.thermalState.A.coolingActive ||
        prevSnap.B.coolingActive !== this.thermalState.B.coolingActive ||
        prevSnap.coolingEnergy !== this.thermalState.coolingEnergy ||
        prevSnap.emergencyActive !== this.thermalState.emergencyActive ||
        prevSyncSnap.speedDiffRpm !== this.syncFailureState.speedDiffRpm ||
        prevSyncSnap.syncStabilityPct !== this.syncFailureState.syncStabilityPct ||
        prevSyncSnap.phase !== this.syncFailureState.phase ||
        prevSyncSnap.isCriticallyUnstable !== this.syncFailureState.isCriticallyUnstable ||
        thermalRes.penaltyPoints > 0 ||
        thermalRes.recoveryBonus > 0 ||
        syncEv.penaltyPoints > 0 ||
        syncEv.recoveryBonus > 0 ||
        finalTimeTick
      ) {
        this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
      }

      const speedOkToLock =
        this.syncFailureState.phase !== 'active' &&
        this.syncFailureState.isSpeedBalanced &&
        !this.syncFailureState.isCriticallyUnstable;

      const holdDur = this.isFinalChallenge
        ? this.finalCfg.HOLD_DURATION_SEC
        : this.cfg.HOLD_DURATION_SEC;

      if (this.syncState.bothBalanced && !this.thermalState.anyCritical && speedOkToLock) {
        this.holdElapsed += dt;
        if (this.holdElapsed >= holdDur) {
          this._completeStage();
        }
      } else {
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.4);
      }
    }

    _handleFinalTimeout() {
      this.status = 'timedOut';
      this.audio.playSurgeFailTone();
      const avgSync = Math.round(
        this.phaseSamples.reduce((a, b) => a + b, 0) / Math.max(1, this.phaseSamples.length)
      );
      const avgAccuracy = Math.round(
        this.accuracySamples.reduce((a, b) => a + b, 0) / Math.max(1, this.accuracySamples.length)
      );
      this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
      this.eventBus.emit('twinMotor:timedOut', {
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: false,
        averageAccuracyPct: avgAccuracy,
        averageSyncPct: avgSync,
        completionTimeSec: Math.round(this.elapsedTime),
        isFinalChallenge: true,
        finalCompletedCount: this.finalStageIndex,
        finalTotalStages: this.finalStages.length,
        completedStages: this.stages.length,
        totalStages: this.stages.length,
      });
    }

    _enterFinalChallenge() {
      this.isFinalChallenge = true;
      this.finalStageIndex = 0;
      this.finalTimeRemaining = this.finalCfg.TIME_LIMIT_SEC;
      this._lastReportedFinalSec = Math.ceil(this.finalTimeRemaining);
      this.holdElapsed = 0;

      const firstFinal = this.getCurrentStage();
      this.thermalSystem.beginNextStage();
      this.thermalState = this.thermalSystem.getSnapshot();
      this.syncFailureSystem.beginNextStage(firstFinal);
      this.syncFailureState = this.syncFailureSystem.getSnapshot();

      this.stageBannerText = `FINAL TWIN MOTOR CHALLENGE! ${this.finalStages.length} STAGES IN ${this.finalCfg.TIME_LIMIT_SEC}s`;
      this.stageBannerTimer = 2.8;
      this.audio.playMasterUnlockCue();
      this._evaluateSync();
    }

    _completeStage() {
      const tol = this.getCurrentTolerance();
      const avgErr = (this.syncState.errorA + this.syncState.errorB) / 2;
      const accuracyRatio = Math.max(0, 1 - avgErr / (tol + 1));

      const basePts = this.isFinalChallenge ? this.finalCfg.BASE_SCORE : (this.cfg.STAGE_BASE_SCORE ?? 200);
      const accWeight = this.isFinalChallenge ? this.finalCfg.ACCURACY_BONUS : (this.cfg.STAGE_ACCURACY_BONUS ?? 120);
      const syncWeight = this.isFinalChallenge ? this.finalCfg.STABILITY_BONUS : (this.cfg.STAGE_SYNC_BONUS ?? 80);
      const safeWeight = this.isFinalChallenge ? this.finalCfg.SAFE_TEMP_BONUS : (this.cfg.STAGE_NO_OVERLOAD_BONUS ?? 100);

      const accuracyBonus = Math.round(accuracyRatio * accWeight);
      const syncBonus = Math.round((this.syncState.syncPct / 100) * syncWeight);
      const preventedOverload = !(this.thermalState && this.thermalState.stageHadCritical);
      const overloadBonus = preventedOverload ? safeWeight : 0;
      const awarded = basePts + accuracyBonus + syncBonus + overloadBonus;

      this.score += awarded;
      this.accuracyBonusTotal += accuracyBonus;
      if (preventedOverload) {
        this.noOverloadStages += 1;
        this.overloadBonusTotal += overloadBonus;
      }
      this.phaseSamples.push(this.syncState.syncPct);
      this.accuracySamples.push(this.syncState.accuracyPct);
      this.holdElapsed = 0;

      if (!this.isFinalChallenge) {
        const clearedNum = this.stageIndex + 1;
        if (this.stageIndex + 1 >= this.stages.length) {
          this._enterFinalChallenge();
          return;
        }
        this.stageBannerText = preventedOverload
          ? `TASK ${clearedNum}/${this.stages.length} CLEAR (+${overloadBonus} SAFE TEMP)! +${awarded} PTS`
          : `TASK ${clearedNum}/${this.stages.length} BALANCED (${this.syncState.accuracyPct}% ACC)! +${awarded} PTS`;
        this.stageBannerTimer = 2.2;
        this.audio.playRecoveryChime();
        this.stageIndex += 1;
        this.thermalSystem.beginNextStage();
        this.thermalState = this.thermalSystem.getSnapshot();
        this.syncFailureSystem.beginNextStage(this.getCurrentStage());
        this.syncFailureState = this.syncFailureSystem.getSnapshot();
        this._evaluateSync();
        return;
      }

      // Final Challenge stage progression
      const clearedFinalNum = this.finalStageIndex + 1;
      if (this.finalStageIndex + 1 >= this.finalStages.length) {
        const remainingBonus = Math.round(this.finalTimeRemaining) * this.finalCfg.TIME_BONUS_PER_SEC;
        this.timeBonus += remainingBonus;
        this.score += remainingBonus;
        this.status = 'completed';

        const bestRes = this.storage.saveBestScore(2, this.score);
        this.bestScore = bestRes.bestScore;

        const unlockResult = this.storage.unlockLevel(3);
        if (unlockResult.newlyUnlocked) {
          this.eventBus.emit('progress:levelUnlocked', { levelId: 3 });
        }

        const avgSync = Math.round(
          this.phaseSamples.reduce((a, b) => a + b, 0) / Math.max(1, this.phaseSamples.length)
        );
        const avgAccuracy = Math.round(
          this.accuracySamples.reduce((a, b) => a + b, 0) / Math.max(1, this.accuracySamples.length)
        );

        this.audio.playVictoryFanfare();
        this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('twinMotor:completed', {
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestRes.isNewBest,
          level3Unlocked: true,
          level3NewlyUnlocked: unlockResult.newlyUnlocked,
          timeBonus: this.timeBonus,
          averageAccuracyPct: avgAccuracy,
          averageSyncPct: avgSync,
          accuracyBonusTotal: this.accuracyBonusTotal,
          overloadCount: this.overloadCount,
          noOverloadStages: this.noOverloadStages,
          overloadBonusTotal: this.overloadBonusTotal,
          recoveriesCount: this.recoveriesCount,
          recoveryBonusTotal: this.recoveryBonusTotal,
          syncRecoveriesCount: this.syncRecoveriesCount,
          syncFailuresCount: this.syncFailuresCount,
          syncRecoveryBonusTotal: this.syncRecoveryBonusTotal,
          totalPenaltyPoints: this.totalPenaltyPoints,
          completionTimeSec: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
          finalCompletedCount: this.finalStages.length,
          finalTotalStages: this.finalStages.length,
        });
      } else {
        this.stageBannerText = `FINAL STAGE ${clearedFinalNum}/${this.finalStages.length} LOCKED! +${awarded} PTS`;
        this.stageBannerTimer = 2.0;
        this.audio.playRecoveryChime();
        this.finalStageIndex += 1;
        this.thermalSystem.beginNextStage();
        this.thermalState = this.thermalSystem.getSnapshot();
        this.syncFailureSystem.beginNextStage(this.getCurrentStage());
        this.syncFailureState = this.syncFailureSystem.getSnapshot();
        this._evaluateSync();
      }
    }
  }

  DynamoGame.TwinMotorLevel = TwinMotorLevel;
})(window);
