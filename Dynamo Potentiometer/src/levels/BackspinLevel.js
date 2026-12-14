/**
 * Gameplay & Telemetry Model for Level 4: Backspin Crisis Final Challenge (Phase 24/30).
 * Combines Backspin Torque Control, Flywheel Reverse Recovery, Turbine Temperature & Torque Safety,
 * Emergency Shutdown & Post-Shutdown Recovery, and the 5-stage Final Backspin Mission unlocking Level 5.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class BackspinLevel {
    /**
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.StorageManager} [storage]
     * @param {DynamoGame.AudioManager} [audio]
     */
    constructor(eventBus, storage, audio) {
      this.eventBus = eventBus;
      this.storage = storage || new DynamoGame.StorageManager();
      this.audio = audio || new DynamoGame.AudioManager();
      this.cfg = DynamoGame.CONFIG.BACKSPIN_LEVEL;

      this.reset();
    }

    reset() {
      this.totalVoltage = this.cfg.TOTAL_VOLTAGE ?? 100;
      this.stages = this.cfg.STAGES || [];
      this.stageIndex = 0;

      this.finalCfg = this.cfg.FINAL_CHALLENGE || {};
      this.finalStages = this.finalCfg.STAGES || [];
      this.isFinalMission = false;
      this.finalStageIndex = 0;

      const stage = this.getCurrentStage();
      this.sliderRatio = stage.initialSliderRatio ?? this.cfg.DEFAULT_SLIDER_RATIO ?? 0.62;
      this.visualSliderRatio = this.sliderRatio;
      this.sliderVelocity = 0;

      const tCfg = this.cfg.TORQUE || {};
      const ovCfg = this.cfg.OVERLOAD || {};
      this.waveClock = 0.6;
      this.rawBackflowTorque = stage.baseWaveMid ?? tCfg.INITIAL_RAW_TORQUE ?? 68;
      this.surgePulseBonus = 0;
      this.reverseTorquePct = 62;
      this.rotationDirection = 'REVERSE'; // 'REVERSE' | 'FORWARD'
      this.rotorRpm = -440;
      this.flywheelRpm = -420;
      this.torqueStatus = 'warning'; // 'safe' | 'warning' | 'danger'

      // Reverse Rotation Event & Recovery state
      this.reverseEventPhase = 'normal'; // 'normal' | 'warning' | 'active'
      this.eventCooldownTimer = stage.eventDelay ?? 5.0;
      this.eventWarningTimer = 0;
      this.eventActiveTimer = 0;
      this.eventElapsed = 0;
      this.recoveryProgress = 0;
      this.recoveriesCount = 0;
      this.recoveryFailures = 0;
      this.recoveryBonusTotal = 0;

      // Turbine Overload, Temperature, Safety & Emergency Shutdown state (Phase 24)
      this.turbineTempC = ovCfg.AMBIENT_TEMP_C ?? 44;
      this.torqueSafetyPct = ovCfg.SAFETY_INITIAL_PCT ?? 100;
      this.thermalStatus = 'cool'; // 'cool' | 'warm' | 'overload' | 'tripped'
      this.shutdownActive = false;
      this.shutdownTimer = 0;
      this.shutdownCooldown = 0;
      this.shutdownsCount = 0;
      this.shutdownBonusTotal = 0;
      this.overloadEventsCount = 0;
      this.overloadBonusTotal = 0;
      this._stageHadOverload = false;
      this.failureReason = null; // null | 'timeout' | 'overload' | 'safety'

      this.turbineAngle = 0;
      this.generatorAngle = 0;
      this.flywheelAngle = 0;
      this.beaconAngle = 0;

      this.score = 0;
      this.bestScore = this.storage.getBestScore(4);
      this.elapsedTime = 0;
      this.timeRemaining = this.cfg.TIME_LIMIT_SEC ?? 120;
      this.finalTimeRemaining = this.finalCfg.TIME_LIMIT_SEC ?? 105;
      this._lastReportedSec = Math.ceil(this.timeRemaining);
      this.holdElapsed = 0;
      this.safeMaintenanceBonusTotal = 0;
      this.precisionSamples = [];
      this.failedAttempts = 0;
      this.overLimitWarnings = 0;
      this._safeScoreAccum = 0;

      this.introOpen = true;
      this.tutorialVisible = true;
      this.status = 'intro'; // 'intro' | 'playing' | 'completed' | 'timedOut' | 'failed'

      this.bannerText = '';
      this.bannerTone = 'info';
      this.bannerTimer = 0;
      this._warnAudioCooldown = 0;

      this._recomputePhysics();
    }

    getCurrentStage() {
      if (this.isFinalMission && this.finalStages.length > 0) {
        return this.finalStages[Math.min(this.finalStageIndex, this.finalStages.length - 1)];
      }
      if (this.stages.length > 0) {
        return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
      }
      return {
        id: 1,
        label: 'Tailrace Backflow Check',
        safeMinTorque: 0,
        safeMaxTorque: 40,
        baseWaveMid: 56,
        waveAmp: 13,
        waveSpeed: 0.7,
        initialSliderRatio: 0.62,
        eventDelay: 5.0,
        eventInterval: 11.0,
        eventBoost: 22,
        recoveryHoldSec: 0.95,
        heatMult: 0.85,
      };
    }

    getSafeRange() {
      const stage = this.getCurrentStage();
      return {
        min: stage.safeMinTorque ?? 0,
        max: stage.safeMaxTorque ?? (this.cfg.TORQUE?.SAFE_THRESHOLD ?? 35),
      };
    }

    isTorqueSafe() {
      const range = this.getSafeRange();
      return this.reverseTorquePct >= range.min && this.reverseTorquePct <= range.max;
    }

    getActiveTimeRemaining() {
      return this.isFinalMission ? this.finalTimeRemaining : this.timeRemaining;
    }

    getHoldProgress() {
      const dur = this.isFinalMission
        ? (this.finalCfg.HOLD_DURATION_SEC ?? 1.1)
        : (this.cfg.HOLD_DURATION_SEC ?? 1.15);
      return Math.min(1, this.holdElapsed / dur);
    }

    getRecoveryProgressPct() {
      if (this.shutdownActive) {
        const dur = this.cfg.OVERLOAD?.SHUTDOWN_DURATION_SEC ?? 2.6;
        return Math.round(Math.min(1, Math.max(0, 1 - this.shutdownTimer / Math.max(0.1, dur))) * 100);
      }
      return Math.round(
        (this.reverseEventPhase === 'active' ? this.recoveryProgress : this.getHoldProgress()) * 100
      );
    }

    getCompletedCount() {
      if (this.isFinalMission) {
        return this.status === 'completed' ? this.finalStages.length : this.finalStageIndex;
      }
      return this.status === 'completed' ? this.stages.length : this.stageIndex;
    }

    isLowTimeWarning() {
      const warn = this.isFinalMission
        ? (this.finalCfg.LOW_TIME_WARNING_SEC ?? 15)
        : (this.cfg.LOW_TIME_WARNING_SEC ?? 15);
      return this.getActiveTimeRemaining() <= warn;
    }

    beginMission() {
      if (this.status !== 'intro') return;
      this.introOpen = false;
      this.status = 'playing';

      this.storage.saveLevelProgress(4, {
        visited: true,
        stagesCleared: 0,
        phase: '24/30',
        lastScore: this.score,
      });

      this._recomputePhysics();
      const range = this.getSafeRange();
      this.bannerText = `TASK 1/${this.stages.length}: LOWER TORQUE <= ${range.max}% & WATCH TEMPERATURE!`;
      this.bannerTone = 'info';
      this.bannerTimer = 2.8;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
    }

    setSliderRatio(ratio) {
      if (this.status !== 'playing') return;
      const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
      const snappedVoltageA = Math.round(clamped * this.totalVoltage);
      const snappedRatio = snappedVoltageA / this.totalVoltage;
      if (Math.abs(snappedRatio - this.sliderRatio) < 0.0001) return;

      this.sliderVelocity = Math.min(
        1,
        this.sliderVelocity + Math.abs(snappedRatio - this.sliderRatio) * 14
      );
      this.sliderRatio = snappedRatio;
      this._recomputePhysics();
    }

    nudgeSlider(deltaVolts) {
      const nextRatio = (this.sliderRatio * this.totalVoltage + deltaVolts) / this.totalVoltage;
      this.setSliderRatio(nextRatio);
    }

    triggerReverseRotationWarning() {
      if (this.status !== 'playing' || this.shutdownActive) return false;
      const evCfg = this.cfg.REVERSE_EVENT || {};
      this.reverseEventPhase = 'warning';
      this.eventWarningTimer = evCfg.WARNING_SEC ?? 2.2;
      this.eventActiveTimer = 0;
      this.eventElapsed = 0;
      this.recoveryProgress = 0;
      this.audio.playSyncWarningAlarm();
      this.bannerText = `WARNING: REVERSE SURGE EVENT IN ${this.eventWarningTimer.toFixed(1)}s — PREPARE COUNTER-BRAKE!`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.2;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    /**
     * Trigger a sudden turbine overload + reverse torque spike event.
     */
    triggerOverloadEvent() {
      if (this.status !== 'playing' || this.shutdownActive) return false;
      const stage = this.getCurrentStage();
      const evCfg = this.cfg.REVERSE_EVENT || {};
      const ovCfg = this.cfg.OVERLOAD || {};
      this.surgePulseBonus = stage.eventBoost ?? this.cfg.TORQUE?.SURGE_PULSE_BOOST ?? 26;
      this.turbineTempC = Math.min(
        (ovCfg.TRIP_TEMP_C ?? 112) - 8,
        Math.max(this.turbineTempC + (ovCfg.OVERLOAD_EVENT_HEAT_BOOST ?? 14), (ovCfg.WARNING_TEMP_C ?? 78) + 8)
      );
      this.overloadEventsCount += 1;
      if (this.reverseEventPhase !== 'active') {
        this.reverseEventPhase = 'active';
        this.eventWarningTimer = 0;
        this.eventActiveTimer = evCfg.DURATION_SEC ?? 7.5;
        this.eventElapsed = 0;
        this.recoveryProgress = 0;
      }
      this._recomputePhysics();
      this.audio.playOverloadAlarm();
      this.bannerText = `TURBINE OVERLOAD (${Math.round(this.turbineTempC)}°C)! SLIDE LEFT OR PRESS [E] SHUTDOWN!`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.6;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    triggerSurgePulse() {
      return this.triggerOverloadEvent();
    }

    /**
     * Activate Emergency Shutdown & Post-Shutdown Thermal Recovery ([E] / Shutdown button).
     */
    triggerEmergencyShutdown() {
      if (this.status !== 'playing') return false;
      if (this.shutdownActive) return false;
      if (this.shutdownCooldown > 0) {
        this.bannerText = `SHUTDOWN RECHARGING (${this.shutdownCooldown.toFixed(1)}s) — USE SLIDER LEFT (A / ←)!`;
        this.bannerTone = 'info';
        this.bannerTimer = 1.8;
        this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
        return false;
      }

      const ovCfg = this.cfg.OVERLOAD || {};
      const wasHighRisk =
        this.turbineTempC >= (ovCfg.WARNING_TEMP_C ?? 78) ||
        this.reverseEventPhase === 'active' ||
        this.torqueStatus === 'danger' ||
        this.torqueSafetyPct < 60;

      this.shutdownActive = true;
      this.shutdownTimer = ovCfg.SHUTDOWN_DURATION_SEC ?? 2.6;
      this.shutdownCooldown = ovCfg.SHUTDOWN_COOLDOWN_SEC ?? 4.5;
      this.shutdownsCount += 1;

      // Clear dangerous spike immediately during controlled shutdown
      this.surgePulseBonus = 0;
      this.reverseEventPhase = 'normal';
      this.eventWarningTimer = 0;
      this.eventActiveTimer = 0;
      this.recoveryProgress = 0;

      if (wasHighRisk) {
        const bonus = ovCfg.SAFE_SHUTDOWN_BONUS ?? 110;
        this.score += bonus;
        this.shutdownBonusTotal += bonus;
        const bestRes = this.storage.saveBestScore(4, this.score);
        this.bestScore = bestRes.bestScore;
        this.audio.playCoolantVentSound();
        this.bannerText = `EMERGENCY SHUTDOWN! OVERLOAD PREVENTED (+${bonus} PTS) — COOLING TURBINE...`;
        this.bannerTone = 'success';
      } else {
        this.audio.playCoolingDeactivateSound();
        this.bannerText = 'EMERGENCY SHUTDOWN ENGAGED — COOLING & RESETTING SAFETY...';
        this.bannerTone = 'info';
      }

      this.bannerTimer = 2.5;
      this._recomputePhysics();
      return true;
    }

    submitControl() {
      if (this.status !== 'playing') return false;
      if (this.shutdownActive) {
        this.bannerText = `SHUTDOWN COOLING IN PROGRESS (${this.shutdownTimer.toFixed(1)}s) — STAND BY!`;
        this.bannerTone = 'info';
        this.bannerTimer = 1.8;
        return false;
      }

      if (this.isTorqueSafe()) {
        if (this.reverseEventPhase === 'active') {
          this._completeReverseRecovery();
        }
        this._completeStage();
        return true;
      }

      const penalty = this.cfg.WRONG_SUBMIT_PENALTY ?? 25;
      this.score = Math.max(0, this.score - penalty);
      this.failedAttempts += 1;
      this.holdElapsed = 0;
      this.audio.playSurgeFailTone();

      const range = this.getSafeRange();
      const excess = Math.max(1, this.reverseTorquePct - range.max);
      this.bannerText = `TORQUE ${this.reverseTorquePct}% IS +${excess}% ABOVE SAFE LIMIT (${range.max}%)! TIP: SLIDE LEFT (A / ←) (-${penalty} PTS)`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.8;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      return false;
    }

    toggleTutorial() {
      this.tutorialVisible = !this.tutorialVisible;
    }

    _recomputePhysics() {
      const tCfg = this.cfg.TORQUE || {};
      const ovCfg = this.cfg.OVERLOAD || {};

      this.voltageA = Math.round((1 - this.sliderRatio) * this.totalVoltage);
      this.voltageB = this.totalVoltage - this.voltageA;

      if (this.shutdownActive) {
        this.reverseTorquePct = 0;
        this.rotationDirection = 'FORWARD';
        this.rotorRpm = 0;
        this.flywheelRpm = 0;
        this.torqueStatus = 'safe';
      } else {
        const counterEffect = (this.voltageA / this.totalVoltage) * (tCfg.POTENTIOMETER_COUNTER_MAX ?? 78);
        const netTorque = Math.max(
          0,
          Math.min(100, this.rawBackflowTorque + this.surgePulseBonus - counterEffect)
        );
        this.reverseTorquePct = Math.round(netTorque);

        const revThresh = tCfg.REVERSE_DIRECTION_THRESHOLD ?? 22;
        this.rotationDirection = this.reverseTorquePct >= revThresh ? 'REVERSE' : 'FORWARD';

        const maxRpm = this.cfg.NOMINAL_RPM ?? 720;
        if (this.rotationDirection === 'REVERSE') {
          const revStrength = (this.reverseTorquePct - revThresh) / Math.max(1, 100 - revThresh);
          this.rotorRpm = -Math.round(140 + revStrength * (maxRpm - 140));
          this.flywheelRpm = Math.round(this.rotorRpm * 0.95);
        } else {
          const fwdStrength = (revThresh - this.reverseTorquePct) / Math.max(1, revThresh);
          this.rotorRpm = Math.round(180 + fwdStrength * (maxRpm - 180));
          this.flywheelRpm = Math.round(this.rotorRpm * 0.95);
        }

        const range = this.getSafeRange();
        const dangerThresh = Math.max(range.max + 22, tCfg.DANGER_THRESHOLD ?? 78);
        this.torqueStatus =
          this.reverseTorquePct >= dangerThresh
            ? 'danger'
            : this.reverseTorquePct > range.max
              ? 'warning'
              : 'safe';
      }

      const critTemp = ovCfg.CRITICAL_TEMP_C ?? 94;
      const warnTemp = ovCfg.WARNING_TEMP_C ?? 78;
      const tripTemp = ovCfg.TRIP_TEMP_C ?? 112;
      this.thermalStatus =
        this.turbineTempC >= tripTemp
          ? 'tripped'
          : this.turbineTempC >= critTemp
            ? 'overload'
            : this.turbineTempC >= warnTemp
              ? 'warm'
              : 'cool';

      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
    }

    getTelemetrySnapshot() {
      const range = this.getSafeRange();
      return {
        levelId: 4,
        voltageA: this.voltageA,
        voltageB: this.voltageB,
        reverseTorquePct: this.reverseTorquePct,
        rawBackflowTorque: Math.round(this.rawBackflowTorque + this.surgePulseBonus),
        safeMinTorque: range.min,
        safeMaxTorque: range.max,
        isTorqueSafe: this.isTorqueSafe(),
        rotationDirection: this.rotationDirection,
        isReverseSpin: this.rotationDirection === 'REVERSE',
        rotorRpm: this.rotorRpm,
        flywheelRpm: this.flywheelRpm,
        torqueStatus: this.torqueStatus,
        isTorqueDangerous: this.torqueStatus === 'danger',
        turbineTempC: Math.round(this.turbineTempC),
        thermalStatus: this.thermalStatus,
        isOverload: this.thermalStatus === 'overload' || this.thermalStatus === 'tripped',
        torqueSafetyPct: Math.round(this.torqueSafetyPct),
        shutdownActive: this.shutdownActive,
        shutdownTimer: this.shutdownTimer,
        shutdownCooldown: this.shutdownCooldown,
        shutdownsCount: this.shutdownsCount,
        shutdownBonusTotal: this.shutdownBonusTotal,
        overloadEventsCount: this.overloadEventsCount,
        overloadBonusTotal: this.overloadBonusTotal,
        reverseEventPhase: this.reverseEventPhase,
        isEventWarning: this.reverseEventPhase === 'warning',
        isEventActive: this.reverseEventPhase === 'active',
        eventWarningTimer: this.eventWarningTimer,
        eventActiveTimer: this.eventActiveTimer,
        recoveryProgress:
          this.shutdownActive
            ? (this.cfg.OVERLOAD?.SHUTDOWN_DURATION_SEC ?? 2.6) > 0
              ? Math.max(0, 1 - this.shutdownTimer / (this.cfg.OVERLOAD?.SHUTDOWN_DURATION_SEC ?? 2.6))
              : 1
            : this.reverseEventPhase === 'active'
              ? this.recoveryProgress
              : this.getHoldProgress(),
        recoveryProgressPct: this.getRecoveryProgressPct(),
        recoveriesCount: this.recoveriesCount,
        recoveryFailures: this.recoveryFailures,
        recoveryBonusTotal: this.recoveryBonusTotal,
        isFinalMission: this.isFinalMission,
        stageNumber: this.isFinalMission
          ? Math.min(this.finalStages.length || 5, this.finalStageIndex + 1)
          : Math.min(this.stages.length || 5, this.stageIndex + 1),
        completedCount: this.getCompletedCount(),
        totalStages: this.isFinalMission ? (this.finalStages.length || 5) : (this.stages.length || 5),
        finalCompletedCount: this.status === 'completed' ? this.finalStages.length : this.finalStageIndex,
        finalTotalStages: this.finalStages.length || 5,
        timeRemaining: Math.ceil(this.getActiveTimeRemaining()),
        lowTimeWarning: this.isLowTimeWarning(),
        holdProgress: this.getHoldProgress(),
        score: this.score,
        bestScore: this.bestScore,
        safeMaintenanceBonusTotal: this.safeMaintenanceBonusTotal,
        failedAttempts: this.failedAttempts,
        failureReason: this.failureReason,
        status: this.status,
      };
    }

    getDirectionHint() {
      const range = this.getSafeRange();
      if (this.shutdownActive) {
        return `🛑 EMERGENCY SHUTDOWN ACTIVE (${this.shutdownTimer.toFixed(1)}s) — Cooling turbine safely to nominal band!`;
      }
      if (this.thermalStatus === 'overload') {
        return `🔥 TURBINE OVERLOAD (${Math.round(this.turbineTempC)}°C)! Slide LEFT (A / ←) or press [E] SHUTDOWN immediately!`;
      }
      if (this.torqueSafetyPct < 40) {
        return `⚠ LOW TORQUE SAFETY (${Math.round(this.torqueSafetyPct)}%)! Lower torque <= ${range.max}% or press [E] SHUTDOWN!`;
      }
      if (this.reverseEventPhase === 'warning') {
        return `⚠ INCOMING REVERSE SURGE IN ${Math.ceil(this.eventWarningTimer)}s! Slide LEFT (A / ←) early!`;
      }
      if (this.reverseEventPhase === 'active') {
        return this.isTorqueSafe()
          ? `RECOVERING FLYWHEEL (${this.getRecoveryProgressPct()}%)! Hold inside Green Safe Zone!`
          : `SUDDEN REVERSE SPIN! Slide LEFT (A / ←) below ${range.max}% to recover & cool down!`;
      }
      if (this.isTorqueSafe()) {
        return `GREEN SAFE ZONE (${this.reverseTorquePct}% <= ${range.max}%)! Hold steady or press ENTER to lock stage!`;
      }
      const needed = Math.max(1, this.reverseTorquePct - range.max);
      return `Need -${needed}% torque: Slide LEFT (A / ←) until Backspin Torque <= ${range.max}%!`;
    }

    _completeReverseRecovery() {
      const evCfg = this.cfg.REVERSE_EVENT || {};
      const stage = this.getCurrentStage();
      const dur = evCfg.DURATION_SEC ?? 7.5;
      const speedRatio = Math.max(0, Math.min(1, 1 - this.eventElapsed / dur));
      const bonus =
        (evCfg.RECOVERY_BASE_BONUS ?? 90) +
        Math.round((evCfg.RECOVERY_SPEED_BONUS ?? 80) * speedRatio);

      this.score += bonus;
      this.recoveryBonusTotal += bonus;
      this.recoveriesCount += 1;
      this.reverseEventPhase = 'normal';
      this.eventWarningTimer = 0;
      this.eventActiveTimer = 0;
      this.eventElapsed = 0;
      this.recoveryProgress = 0;
      this.surgePulseBonus = 0;
      this.eventCooldownTimer = stage.eventInterval ?? 10.0;
      this.holdElapsed = Math.max(this.holdElapsed, (this.cfg.HOLD_DURATION_SEC ?? 1.15) * 0.45);

      const bestRes = this.storage.saveBestScore(4, this.score);
      this.bestScore = bestRes.bestScore;
      this.audio.playRecoveryChime();
      this.bannerText = `SUCCESS: FLYWHEEL RECOVERED! (+${bonus} PTS)`;
      this.bannerTone = 'success';
      this.bannerTimer = 2.4;
      this._recomputePhysics();
    }

    _failReverseRecovery() {
      const evCfg = this.cfg.REVERSE_EVENT || {};
      const stage = this.getCurrentStage();
      const pen = evCfg.FAIL_PENALTY ?? 30;
      this.score = Math.max(0, this.score - pen);
      this.recoveryFailures += 1;
      this.reverseEventPhase = 'normal';
      this.eventWarningTimer = 0;
      this.eventActiveTimer = 0;
      this.eventElapsed = 0;
      this.recoveryProgress = 0;
      this.surgePulseBonus = 0;
      this.holdElapsed = 0;
      this.eventCooldownTimer = stage.eventInterval ?? 10.0;

      this.audio.playSurgeFailTone();
      this.bannerText = `RECOVERY MISSED (-${pen} PTS) — TIP: HOLD A / ← OR PRESS [E] SHUTDOWN!`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.6;
      this._recomputePhysics();
    }

    update(dt, options = {}) {
      const smooth = 1 - Math.exp(-22 * dt);
      this.visualSliderRatio = Math.max(
        0,
        Math.min(1, this.visualSliderRatio + (this.sliderRatio - this.visualSliderRatio) * smooth)
      );
      this.sliderVelocity = Math.max(0, this.sliderVelocity - dt * 6);

      if (!this.shutdownActive) {
        const dirSign = this.rotationDirection === 'REVERSE' ? -1 : 1;
        const torqueSpeedFactor = 1.2 + (this.reverseTorquePct / 100) * 6.5;
        const spinSpeed = this.rotationDirection === 'REVERSE' ? torqueSpeedFactor : 2.1;
        this.turbineAngle = (this.turbineAngle + dirSign * spinSpeed * dt) % (Math.PI * 2);
        this.generatorAngle = (this.generatorAngle + dirSign * spinSpeed * 1.25 * dt) % (Math.PI * 2);
        this.flywheelAngle =
          (this.flywheelAngle + dirSign * (spinSpeed * 0.95 + this.sliderVelocity * 1.6) * dt) %
          (Math.PI * 2);
      }
      this.beaconAngle =
        (this.beaconAngle +
          (this.thermalStatus === 'overload' || this.torqueStatus === 'danger' ? 6.5 : 2.6) * dt) %
        (Math.PI * 2);

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      }

      if (options.paused || this.status !== 'playing') {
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
      if (this.shutdownCooldown > 0) {
        this.shutdownCooldown = Math.max(0, this.shutdownCooldown - dt);
      }

      const ovCfg = this.cfg.OVERLOAD || {};
      const tCfg = this.cfg.TORQUE || {};
      const evCfg = this.cfg.REVERSE_EVENT || {};
      const stage = this.getCurrentStage();

      // Emergency Shutdown Cooling & Recovery Phase
      if (this.shutdownActive) {
        this.shutdownTimer = Math.max(0, this.shutdownTimer - dt);
        const coolRate = ovCfg.SHUTDOWN_COOL_RATE_PER_SEC ?? 19.0;
        const ambTemp = ovCfg.AMBIENT_TEMP_C ?? 44;
        this.turbineTempC = Math.max(ambTemp, this.turbineTempC - coolRate * dt);
        const safGain =
          ((ovCfg.SHUTDOWN_SAFETY_RESTORE_PCT ?? 24) / Math.max(0.1, ovCfg.SHUTDOWN_DURATION_SEC ?? 2.6)) *
          dt;
        this.torqueSafetyPct = Math.min(100, this.torqueSafetyPct + safGain);

        if (this.shutdownTimer === 0) {
          this.shutdownActive = false;
          this.eventCooldownTimer = stage.eventDelay ?? 5.0;
          this.audio.playRecoveryChime();
          this.bannerText = 'SHUTDOWN RECOVERY COMPLETE — TURBINE BACK ONLINE!';
          this.bannerTone = 'success';
          this.bannerTimer = 2.3;
        }
        this._recomputePhysics();
        return;
      }

      this.waveClock += dt * (stage.waveSpeed ?? tCfg.WAVE_SPEED ?? 0.85);
      const mid = stage.baseWaveMid ?? tCfg.BASE_WAVE_MID ?? 64;
      const amp = stage.waveAmp ?? tCfg.WAVE_AMPLITUDE ?? 20;
      this.rawBackflowTorque =
        mid + amp * Math.sin(this.waveClock) + Math.sin(this.waveClock * 1.85 + 0.7) * 6;

      // Reverse Rotation & Overload Event Scheduler
      const prevPhase = this.reverseEventPhase;
      if (this.reverseEventPhase === 'normal') {
        if (this.surgePulseBonus > 0) {
          this.surgePulseBonus = Math.max(
            0,
            this.surgePulseBonus - (tCfg.SURGE_PULSE_DECAY_PER_SEC ?? 9.5) * dt
          );
        }
        this.eventCooldownTimer = Math.max(0, this.eventCooldownTimer - dt);
        if (this.eventCooldownTimer === 0) {
          this.triggerReverseRotationWarning();
        }
      } else if (this.reverseEventPhase === 'warning') {
        this.eventWarningTimer = Math.max(0, this.eventWarningTimer - dt);
        if (this.eventWarningTimer === 0) {
          this.triggerOverloadEvent();
        }
      } else if (this.reverseEventPhase === 'active') {
        this.eventElapsed += dt;
        this.eventActiveTimer = Math.max(0, this.eventActiveTimer - dt);
        this.surgePulseBonus = Math.max(
          (stage.eventBoost ?? 24) * 0.45,
          this.surgePulseBonus - 2.2 * dt
        );
      }

      const prevTorque = this.reverseTorquePct;
      const prevStatus = this.torqueStatus;
      const prevThermal = this.thermalStatus;
      const prevDir = this.rotationDirection;

      this._recomputePhysics();

      // Update Turbine Temperature & Torque Safety Margin
      const range = this.getSafeRange();
      const heatMult = stage.heatMult ?? 1.0;
      const ambTemp = ovCfg.AMBIENT_TEMP_C ?? 44;
      const warnTemp = ovCfg.WARNING_TEMP_C ?? 78;
      const safeTorqueNow = this.isTorqueSafe();

      if (safeTorqueNow && this.reverseEventPhase !== 'active') {
        const cool = (ovCfg.COOL_RATE_PER_SEC ?? 5.5) * dt;
        this.turbineTempC = Math.max(ambTemp, this.turbineTempC - cool);
      } else {
        const excess = Math.max(0, this.reverseTorquePct - range.max);
        const eventBoostHeat = this.reverseEventPhase === 'active' ? 2.2 : 0;
        const heatRise =
          ((ovCfg.HEAT_RISE_PER_SEC ?? 2.2) +
            excess * (ovCfg.EXCESS_TORQUE_HEAT_SCALE ?? 0.14) +
            eventBoostHeat) *
          heatMult *
          dt;
        this.turbineTempC = Math.min(125, this.turbineTempC + heatRise);
      }

      if (safeTorqueNow && this.turbineTempC < warnTemp) {
        this.torqueSafetyPct = Math.min(
          100,
          this.torqueSafetyPct + (ovCfg.SAFETY_RECOVERY_PER_SEC ?? 11.5) * dt
        );
      } else if (!safeTorqueNow || this.turbineTempC >= warnTemp) {
        const drain =
          ((ovCfg.SAFETY_DRAIN_PER_SEC ?? 3.8) +
            (this.thermalStatus === 'overload' ? (ovCfg.OVERLOAD_SAFETY_DRAIN_EXTRA ?? 3.5) : 0)) *
          heatMult *
          dt;
        this.torqueSafetyPct = Math.max(0, this.torqueSafetyPct - drain);
      }

      if (this.turbineTempC >= (ovCfg.CRITICAL_TEMP_C ?? 94)) {
        this._stageHadOverload = true;
      }

      // Check Overload & Safety Failure Conditions
      if (this.turbineTempC >= (ovCfg.TRIP_TEMP_C ?? 112)) {
        this._handleFailure('overload');
        return;
      }
      if (this.torqueSafetyPct <= 0) {
        this._handleFailure('safety');
        return;
      }

      // Recompute status labels after thermal integration
      const critTemp = ovCfg.CRITICAL_TEMP_C ?? 94;
      this.thermalStatus =
        this.turbineTempC >= critTemp ? 'overload' : this.turbineTempC >= warnTemp ? 'warm' : 'cool';

      if (prevThermal !== 'overload' && this.thermalStatus === 'overload') {
        if (this._warnAudioCooldown === 0) {
          this.audio.playOverloadAlarm();
          this._warnAudioCooldown = 2.6;
        }
        this.bannerText = `🔥 TURBINE OVERLOAD (${Math.round(this.turbineTempC)}°C)! SLIDE LEFT OR PRESS [E] SHUTDOWN!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.6;
      }

      if (this.reverseEventPhase === 'active') {
        const recHold = stage.recoveryHoldSec ?? 1.05;
        if (safeTorqueNow) {
          this.recoveryProgress = Math.min(1, this.recoveryProgress + dt / recHold);
          if (this.recoveryProgress >= 1) {
            this._completeReverseRecovery();
          }
        } else {
          this.recoveryProgress = Math.max(0, this.recoveryProgress - dt * 0.45);
        }

        if (this.reverseEventPhase === 'active' && this.eventActiveTimer === 0) {
          this._failReverseRecovery();
        }
      }

      if (safeTorqueNow) {
        const ptsPerSec = this.cfg.SAFE_MAINTENANCE_POINTS_PER_SEC ?? 45;
        this._safeScoreAccum += ptsPerSec * dt;
        const wholePts = Math.floor(this._safeScoreAccum);
        if (wholePts >= 1) {
          this._safeScoreAccum -= wholePts;
          this.score += wholePts;
          this.safeMaintenanceBonusTotal += wholePts;
        }

        this.holdElapsed += dt;
        if (
          this.reverseEventPhase !== 'active' &&
          this.holdElapsed >= (this.isFinalMission ? (this.finalCfg.HOLD_DURATION_SEC ?? 1.1) : (this.cfg.HOLD_DURATION_SEC ?? 1.15))
        ) {
          this._completeStage();
          return;
        }
      } else {
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.3);
      }

      if (
        secChanged ||
        prevPhase !== this.reverseEventPhase ||
        prevThermal !== this.thermalStatus ||
        prevTorque !== this.reverseTorquePct ||
        prevStatus !== this.torqueStatus ||
        prevDir !== this.rotationDirection
      ) {
        this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      }
    }

    _handleFailure(reason) {
      this.status = 'failed';
      this.failureReason = reason;
      this.audio.playOverloadAlarm();
      const bestRes = this.storage.saveBestScore(4, this.score);
      this.bestScore = bestRes.bestScore;
      this.storage.saveLevelProgress(4, {
        visited: true,
        stagesCleared: this.isFinalMission ? this.stages.length : this.stageIndex,
        finalStagesCleared: this.isFinalMission ? this.finalStageIndex : 0,
        completed: false,
        phase: '24/30',
        lastScore: this.score,
      });
      const avgPrecision = this.precisionSamples.length
        ? Math.round(this.precisionSamples.reduce((a, b) => a + b, 0) / this.precisionSamples.length)
        : 0;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      this.eventBus.emit('backspin:failed', {
        failureReason: reason,
        isFinalMission: this.isFinalMission,
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestRes.isNewBest,
        averageAccuracyPct: avgPrecision,
        recoveriesCount: this.recoveriesCount,
        shutdownsCount: this.shutdownsCount,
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
      const bestRes = this.storage.saveBestScore(4, this.score);
      this.bestScore = bestRes.bestScore;
      this.storage.saveLevelProgress(4, {
        visited: true,
        stagesCleared: this.isFinalMission ? this.stages.length : this.stageIndex,
        finalStagesCleared: this.isFinalMission ? this.finalStageIndex : 0,
        completed: false,
        phase: '24/30',
        lastScore: this.score,
      });
      const avgPrecision = this.precisionSamples.length
        ? Math.round(this.precisionSamples.reduce((a, b) => a + b, 0) / this.precisionSamples.length)
        : 0;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      this.eventBus.emit('backspin:timedOut', {
        isFinalMission: this.isFinalMission,
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestRes.isNewBest,
        averageAccuracyPct: avgPrecision,
        recoveriesCount: this.recoveriesCount,
        shutdownsCount: this.shutdownsCount,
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
      this.finalTimeRemaining = this.finalCfg.TIME_LIMIT_SEC ?? 105;
      this._lastReportedSec = Math.ceil(this.finalTimeRemaining);
      this.holdElapsed = 0;

      const nextStage = this.getCurrentStage();
      this.sliderRatio = nextStage.initialSliderRatio ?? this.cfg.DEFAULT_SLIDER_RATIO ?? 0.62;
      this.surgePulseBonus = 0;
      this.reverseEventPhase = 'normal';
      this.eventCooldownTimer = nextStage.eventDelay ?? 4.8;
      this.recoveryProgress = 0;
      this._stageHadOverload = false;

      const dropC = this.finalCfg.STAGE_START_COOL_DROP_C ?? 16;
      const amb = this.cfg.OVERLOAD?.AMBIENT_TEMP_C ?? 44;
      this.turbineTempC = Math.max(amb, this.turbineTempC - dropC);
      this.torqueSafetyPct = Math.min(
        100,
        this.torqueSafetyPct + (this.finalCfg.STAGE_START_SAFETY_BOOST ?? 25)
      );

      this.bannerText = `FINAL BACKSPIN MISSION! ${this.finalStages.length} STAGES IN ${this.finalCfg.TIME_LIMIT_SEC ?? 105}s — UNLOCK LEVEL 5!`;
      this.bannerTone = 'info';
      this.bannerTimer = 2.8;
      this.audio.playMasterUnlockCue();
      this._recomputePhysics();
    }

    _completeStage() {
      const range = this.getSafeRange();
      const marginRatio = Math.max(
        0,
        Math.min(1, 1 - this.reverseTorquePct / Math.max(1, range.max))
      );
      const basePts = this.isFinalMission
        ? (this.finalCfg.BASE_SCORE ?? 320)
        : (this.cfg.STAGE_BASE_SCORE ?? 250);
      const precWeight = this.isFinalMission
        ? (this.finalCfg.PRECISION_BONUS ?? 180)
        : (this.cfg.STAGE_PRECISION_BONUS ?? 150);
      const safeBonusWeight = this.isFinalMission
        ? (this.finalCfg.OVERLOAD_SAFE_BONUS ?? 120)
        : (this.cfg.OVERLOAD?.OVERLOAD_PREVENTED_STAGE_BONUS ?? 90);

      const precBonus = Math.round(marginRatio * precWeight);
      const overloadSafeBonus = this._stageHadOverload ? 0 : safeBonusWeight;
      this.overloadBonusTotal += overloadSafeBonus;

      const awarded = basePts + precBonus + overloadSafeBonus;
      const precisionPct = Math.round(70 + marginRatio * 30);

      this.score += awarded;
      this.precisionSamples.push(precisionPct);
      this.holdElapsed = 0;

      const bestResProgress = this.storage.saveBestScore(4, this.score);
      this.bestScore = bestResProgress.bestScore;

      if (!this.isFinalMission) {
        const clearedNum = this.stageIndex + 1;
        this.storage.saveLevelProgress(4, {
          visited: true,
          stagesCleared: clearedNum,
          finalStagesCleared: 0,
          completed: false,
          phase: '24/30',
          lastScore: this.score,
        });

        if (this.stageIndex + 1 >= this.stages.length) {
          if (this.finalStages.length > 0) {
            this._enterFinalMission();
            return;
          }
        } else {
          this.bannerText = overloadSafeBonus > 0
            ? `TASK ${clearedNum}/${this.stages.length} SAFE (+${overloadSafeBonus} NO-OVERLOAD)! +${awarded} PTS`
            : `TASK ${clearedNum}/${this.stages.length} LOCKED! +${awarded} PTS`;
          this.bannerTone = 'success';
          this.bannerTimer = 2.2;
          this.audio.playRecoveryChime();
          this.stageIndex += 1;
          const nextStage = this.getCurrentStage();
          this.sliderRatio = nextStage.initialSliderRatio ?? this.cfg.DEFAULT_SLIDER_RATIO ?? 0.65;
          this.surgePulseBonus = 0;
          this.reverseEventPhase = 'normal';
          this.eventCooldownTimer = nextStage.eventDelay ?? 4.5;
          this.recoveryProgress = 0;
          this._stageHadOverload = false;
          this.torqueSafetyPct = Math.min(100, this.torqueSafetyPct + 14);
          this._recomputePhysics();
          return;
        }
      }

      // Final Backspin Mission stage progression
      const clearedFinalNum = this.finalStageIndex + 1;
      if (this.finalStageIndex + 1 >= this.finalStages.length) {
        const timeWeight = this.finalCfg.TIME_BONUS_PER_SEC ?? 8;
        const timeBonus = Math.round(this.finalTimeRemaining) * timeWeight;
        this.score += timeBonus;
        this.status = 'completed';

        const bestRes = this.storage.saveBestScore(4, this.score);
        this.bestScore = bestRes.bestScore;

        const unlockResult = this.storage.unlockLevel(5);
        if (unlockResult.newlyUnlocked) {
          this.eventBus.emit('progress:levelUnlocked', { levelId: 5 });
        }

        const avgPrecision = Math.round(
          this.precisionSamples.reduce((a, b) => a + b, 0) / Math.max(1, this.precisionSamples.length)
        );
        this.storage.saveLevelProgress(4, {
          visited: true,
          stagesCleared: this.stages.length,
          finalStagesCleared: this.finalStages.length,
          torqueControlCleared: true,
          recoveryChallengeCleared: true,
          overloadChallengeCleared: true,
          completed: true,
          bestAccuracyPct: avgPrecision,
          phase: '24/30',
          lastScore: this.score,
        });

        this.bannerText = `LEVEL 4 MASTERED! LEVEL 5 UNLOCKED!`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.6;
        this.audio.playVictoryFanfare();
        this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('backspin:completed', {
          isFinalMission: true,
          level5Unlocked: true,
          level5NewlyUnlocked: unlockResult.newlyUnlocked,
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestRes.isNewBest,
          averageAccuracyPct: avgPrecision,
          timeBonus,
          recoveriesCount: this.recoveriesCount,
          recoveryBonusTotal: this.recoveryBonusTotal,
          shutdownsCount: this.shutdownsCount,
          shutdownBonusTotal: this.shutdownBonusTotal,
          overloadBonusTotal: this.overloadBonusTotal,
          safeMaintenanceBonusTotal: this.safeMaintenanceBonusTotal,
          failedAttempts: this.failedAttempts,
          completionTimeSec: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
          finalCompletedCount: this.finalStages.length,
          finalTotalStages: this.finalStages.length,
        });
      } else {
        this.bannerText = `FINAL STAGE ${clearedFinalNum}/${this.finalStages.length} CLEARED! +${awarded} PTS`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.1;
        this.audio.playRecoveryChime();
        this.finalStageIndex += 1;
        const nextStage = this.getCurrentStage();
        this.sliderRatio = nextStage.initialSliderRatio ?? this.cfg.DEFAULT_SLIDER_RATIO ?? 0.65;
        this.surgePulseBonus = 0;
        this.reverseEventPhase = 'normal';
        this.eventCooldownTimer = nextStage.eventDelay ?? 4.2;
        this.recoveryProgress = 0;
        this._stageHadOverload = false;
        this.torqueSafetyPct = Math.min(100, this.torqueSafetyPct + 16);
        this._recomputePhysics();
      }
    }
  }

  DynamoGame.BackspinLevel = BackspinLevel;
})(window);
