/**
 * Gameplay & Telemetry Model for Level 4: Backspin Crisis — Torque Control Challenge (Phase 22/30).
 * Combines the reverse-spinning flywheel & Backspin Torque meter from Phase 21 with
 * 5 progressive torque-control tasks, real-time safe torque range indicator, continuous
 * safe-range maintenance points, timer countdown, beginner hints, and score/progress saving.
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

      const stage = this.getCurrentStage();
      this.sliderRatio = stage.initialSliderRatio ?? this.cfg.DEFAULT_SLIDER_RATIO ?? 0.62;
      this.visualSliderRatio = this.sliderRatio;
      this.sliderVelocity = 0;

      const tCfg = this.cfg.TORQUE || {};
      this.waveClock = 0.6;
      this.rawBackflowTorque = stage.baseWaveMid ?? tCfg.INITIAL_RAW_TORQUE ?? 68;
      this.surgePulseBonus = 0;
      this.reverseTorquePct = 62;
      this.rotationDirection = 'REVERSE'; // 'REVERSE' | 'FORWARD'
      this.rotorRpm = -440;
      this.torqueStatus = 'warning'; // 'safe' | 'warning' | 'danger'

      this.turbineAngle = 0;
      this.generatorAngle = 0;
      this.flywheelAngle = 0;
      this.beaconAngle = 0;

      this.score = 0;
      this.bestScore = this.storage.getBestScore(4);
      this.elapsedTime = 0;
      this.timeRemaining = this.cfg.TIME_LIMIT_SEC ?? 110;
      this._lastReportedSec = Math.ceil(this.timeRemaining);
      this.holdElapsed = 0;
      this.safeMaintenanceBonusTotal = 0;
      this.precisionSamples = [];
      this.failedAttempts = 0;
      this.overLimitWarnings = 0;
      this._safeScoreAccum = 0;

      this.introOpen = true;
      this.tutorialVisible = true;
      this.status = 'intro'; // 'intro' | 'playing' | 'completed' | 'timedOut'

      this.bannerText = '';
      this.bannerTone = 'info';
      this.bannerTimer = 0;
      this._warnAudioCooldown = 0;

      this._recomputePhysics();
    }

    getCurrentStage() {
      if (this.stages.length > 0) {
        return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
      }
      return {
        id: 1,
        label: 'Tailrace Backflow Check',
        safeMinTorque: 0,
        safeMaxTorque: 35,
        baseWaveMid: 62,
        waveAmp: 16,
        waveSpeed: 0.8,
        initialSliderRatio: 0.62,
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

    getHoldProgress() {
      const dur = this.cfg.HOLD_DURATION_SEC ?? 1.2;
      return Math.min(1, this.holdElapsed / dur);
    }

    getCompletedCount() {
      return this.status === 'completed' ? this.stages.length : this.stageIndex;
    }

    isLowTimeWarning() {
      return this.timeRemaining <= (this.cfg.LOW_TIME_WARNING_SEC ?? 15);
    }

    beginMission() {
      if (this.status !== 'intro') return;
      this.introOpen = false;
      this.status = 'playing';

      this.storage.saveLevelProgress(4, {
        visited: true,
        stagesCleared: 0,
        phase: '22/30',
        lastScore: this.score,
      });

      this._recomputePhysics();
      const range = this.getSafeRange();
      this.bannerText = `TASK 1/${this.stages.length}: SLIDE LEFT (A / ←) TO HOLD TORQUE <= ${range.max}%!`;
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

    triggerSurgePulse() {
      if (this.status !== 'playing') return false;
      const tCfg = this.cfg.TORQUE || {};
      this.surgePulseBonus = tCfg.SURGE_PULSE_BOOST ?? 26;
      this._recomputePhysics();
      this.audio.playFogWarningBeep();
      this.bannerText = `PENSTOCK BACKFLOW SURGE! TORQUE ${this.reverseTorquePct}% — SLIDE LEFT TO BRAKE!`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.4;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    /**
     * Explicit player lock attempt ([ENTER] or Lock button).
     */
    submitControl() {
      if (this.status !== 'playing') return false;

      if (this.isTorqueSafe()) {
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
      this.voltageA = Math.round((1 - this.sliderRatio) * this.totalVoltage);
      this.voltageB = this.totalVoltage - this.voltageA;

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
      } else {
        const fwdStrength = (revThresh - this.reverseTorquePct) / Math.max(1, revThresh);
        this.rotorRpm = Math.round(180 + fwdStrength * (maxRpm - 180));
      }

      const range = this.getSafeRange();
      const dangerThresh = Math.max(range.max + 22, tCfg.DANGER_THRESHOLD ?? 78);
      this.torqueStatus =
        this.reverseTorquePct >= dangerThresh
          ? 'danger'
          : this.reverseTorquePct > range.max
            ? 'warning'
            : 'safe';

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
        torqueStatus: this.torqueStatus,
        isTorqueDangerous: this.torqueStatus === 'danger',
        stageNumber: Math.min(this.stages.length || 5, this.stageIndex + 1),
        completedCount: this.getCompletedCount(),
        totalStages: this.stages.length || 5,
        timeRemaining: Math.ceil(this.timeRemaining),
        lowTimeWarning: this.isLowTimeWarning(),
        holdProgress: this.getHoldProgress(),
        score: this.score,
        bestScore: this.bestScore,
        safeMaintenanceBonusTotal: this.safeMaintenanceBonusTotal,
        failedAttempts: this.failedAttempts,
        status: this.status,
      };
    }

    getDirectionHint() {
      const range = this.getSafeRange();
      if (this.isTorqueSafe()) {
        return `GREEN SAFE ZONE (${this.reverseTorquePct}% <= ${range.max}%)! Hold steady or press ENTER to lock task!`;
      }
      if (this.torqueStatus === 'danger') {
        return `DANGER (${this.reverseTorquePct}%)! Drag slider LEFT or hold A / ← to reduce torque under ${range.max}%!`;
      }
      const needed = Math.max(1, this.reverseTorquePct - range.max);
      return `Need -${needed}% torque: Move slider LEFT (A / ←) until Backspin Torque <= ${range.max}%!`;
    }

    update(dt, options = {}) {
      const smooth = 1 - Math.exp(-22 * dt);
      this.visualSliderRatio = Math.max(
        0,
        Math.min(1, this.visualSliderRatio + (this.sliderRatio - this.visualSliderRatio) * smooth)
      );
      this.sliderVelocity = Math.max(0, this.sliderVelocity - dt * 6);

      // Flywheel speed changes dynamically with torque magnitude and spin direction
      const dirSign = this.rotationDirection === 'REVERSE' ? -1 : 1;
      const torqueSpeedFactor = 1.2 + (this.reverseTorquePct / 100) * 6.5;
      const spinSpeed = this.rotationDirection === 'REVERSE' ? torqueSpeedFactor : 2.1;
      this.turbineAngle = (this.turbineAngle + dirSign * spinSpeed * dt) % (Math.PI * 2);
      this.generatorAngle = (this.generatorAngle + dirSign * spinSpeed * 1.25 * dt) % (Math.PI * 2);
      this.flywheelAngle =
        (this.flywheelAngle + dirSign * (spinSpeed * 0.95 + this.sliderVelocity * 1.6) * dt) %
        (Math.PI * 2);
      this.beaconAngle =
        (this.beaconAngle + (this.torqueStatus === 'danger' ? 6.2 : 2.6) * dt) % (Math.PI * 2);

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

      const tCfg = this.cfg.TORQUE || {};
      const stage = this.getCurrentStage();
      this.waveClock += dt * (stage.waveSpeed ?? tCfg.WAVE_SPEED ?? 0.85);
      const mid = stage.baseWaveMid ?? tCfg.BASE_WAVE_MID ?? 64;
      const amp = stage.waveAmp ?? tCfg.WAVE_AMPLITUDE ?? 20;
      this.rawBackflowTorque =
        mid + amp * Math.sin(this.waveClock) + Math.sin(this.waveClock * 1.85 + 0.7) * 6;

      if (this.surgePulseBonus > 0) {
        this.surgePulseBonus = Math.max(
          0,
          this.surgePulseBonus - (tCfg.SURGE_PULSE_DECAY_PER_SEC ?? 9.5) * dt
        );
      }

      const prevTorque = this.reverseTorquePct;
      const prevStatus = this.torqueStatus;
      const prevDir = this.rotationDirection;

      this._recomputePhysics();

      const range = this.getSafeRange();
      if (this.isTorqueSafe()) {
        // Award points smoothly for maintaining torque inside the safe range
        const ptsPerSec = this.cfg.SAFE_MAINTENANCE_POINTS_PER_SEC ?? 45;
        this._safeScoreAccum += ptsPerSec * dt;
        const wholePts = Math.floor(this._safeScoreAccum);
        if (wholePts >= 1) {
          this._safeScoreAccum -= wholePts;
          this.score += wholePts;
          this.safeMaintenanceBonusTotal += wholePts;
        }

        this.holdElapsed += dt;
        if (this.holdElapsed >= (this.cfg.HOLD_DURATION_SEC ?? 1.2)) {
          this._completeStage();
          return;
        }
      } else {
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.3);
      }

      if (prevStatus !== 'danger' && this.torqueStatus === 'danger') {
        this.overLimitWarnings += 1;
        if (this._warnAudioCooldown === 0) {
          this.audio.playFogWarningBeep();
          this._warnAudioCooldown = 2.8;
        }
        this.bannerText = `DANGER: TORQUE ${this.reverseTorquePct}% EXCEEDS LIMIT (${range.max}%) — SLIDE LEFT (A / ←)!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.5;
      } else if (prevStatus === 'safe' && this.torqueStatus === 'warning') {
        if (this._warnAudioCooldown === 0) {
          this.audio.playFogWarningBeep();
          this._warnAudioCooldown = 3.0;
        }
        this.bannerText = `WARNING: TORQUE EXCEEDED SAFE LIMIT (${range.max}%) — APPLY COUNTER-BRAKE!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.0;
      }

      if (
        secChanged ||
        prevTorque !== this.reverseTorquePct ||
        prevStatus !== this.torqueStatus ||
        prevDir !== this.rotationDirection
      ) {
        this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      }
    }

    _handleTimeout() {
      this.status = 'timedOut';
      this.audio.playSurgeFailTone();
      const bestRes = this.storage.saveBestScore(4, this.score);
      this.bestScore = bestRes.bestScore;
      this.storage.saveLevelProgress(4, {
        visited: true,
        stagesCleared: this.stageIndex,
        phase: '22/30',
        lastScore: this.score,
      });
      const avgPrecision = this.precisionSamples.length
        ? Math.round(this.precisionSamples.reduce((a, b) => a + b, 0) / this.precisionSamples.length)
        : 0;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      this.eventBus.emit('backspin:timedOut', {
        score: this.score,
        bestScore: this.bestScore,
        isNewBest: bestRes.isNewBest,
        averageAccuracyPct: avgPrecision,
        completionTimeSec: Math.round(this.elapsedTime),
        completedStages: this.stageIndex,
        totalStages: this.stages.length,
      });
    }

    _completeStage() {
      const range = this.getSafeRange();
      const marginRatio = Math.max(
        0,
        Math.min(1, 1 - this.reverseTorquePct / Math.max(1, range.max))
      );
      const basePts = this.cfg.STAGE_BASE_SCORE ?? 250;
      const precBonus = Math.round(marginRatio * (this.cfg.STAGE_PRECISION_BONUS ?? 150));
      const awarded = basePts + precBonus;
      const precisionPct = Math.round(70 + marginRatio * 30);

      this.score += awarded;
      this.precisionSamples.push(precisionPct);
      this.holdElapsed = 0;

      const clearedNum = this.stageIndex + 1;
      const bestResProgress = this.storage.saveBestScore(4, this.score);
      this.bestScore = bestResProgress.bestScore;
      this.storage.saveLevelProgress(4, {
        visited: true,
        stagesCleared: clearedNum,
        torqueControlCleared: clearedNum >= this.stages.length,
        phase: '22/30',
        lastScore: this.score,
      });

      if (this.stageIndex + 1 >= this.stages.length) {
        const timeBonus = Math.round(this.timeRemaining) * (this.cfg.TIME_BONUS_PER_SEC ?? 6);
        this.score += timeBonus;
        this.status = 'completed';

        const bestRes = this.storage.saveBestScore(4, this.score);
        this.bestScore = bestRes.bestScore;
        const avgPrecision = Math.round(
          this.precisionSamples.reduce((a, b) => a + b, 0) / Math.max(1, this.precisionSamples.length)
        );
        this.storage.saveLevelProgress(4, {
          visited: true,
          stagesCleared: this.stages.length,
          torqueControlCleared: true,
          phase: '22/30',
          lastScore: this.score,
        });

        this.bannerText = `ALL ${this.stages.length} TORQUE CONTROL TASKS CLEARED! (+${timeBonus} TIME BONUS)`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.6;
        this.audio.playVictoryFanfare();
        this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('backspin:completed', {
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestRes.isNewBest,
          averageAccuracyPct: avgPrecision,
          timeBonus,
          safeMaintenanceBonusTotal: this.safeMaintenanceBonusTotal,
          failedAttempts: this.failedAttempts,
          completionTimeSec: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
        });
      } else {
        this.bannerText = `TASK ${clearedNum}/${this.stages.length} LOCKED! +${awarded} PTS`;
        this.bannerTone = 'success';
        this.bannerTimer = 2.2;
        this.audio.playRecoveryChime();
        this.stageIndex += 1;
        const nextStage = this.getCurrentStage();
        this.sliderRatio = nextStage.initialSliderRatio ?? this.cfg.DEFAULT_SLIDER_RATIO ?? 0.65;
        this.surgePulseBonus = 0;
        this._recomputePhysics();
      }
    }
  }

  DynamoGame.BackspinLevel = BackspinLevel;
})(window);
