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

      this.calibrationSystem = new DynamoGame.VoltageCalibrationSystem({
        totalVoltage: this.cfg.MAX_VOLTAGE,
        toleranceVolts: this.cfg.TOLERANCE_VOLTS,
      });

      this.reset();
    }

    reset() {
      this.maxVoltage = this.cfg.MAX_VOLTAGE;
      this.voltageA = this.cfg.DEFAULT_VOLTAGE_A;
      this.voltageB = this.cfg.DEFAULT_VOLTAGE_B;
      this.visualVoltageA = this.voltageA;
      this.visualVoltageB = this.voltageB;

      this.stages = this.cfg.STAGES;
      this.stageIndex = 0;

      this.score = 0;
      this.bestScore = this.storage.getBestScore(2);
      this.elapsedTime = 0;
      this.holdElapsed = 0;
      this.visualSyncPct = 50;
      this.introOpen = true;
      this.tutorialVisible = true;
      this.status = 'intro'; // 'intro' | 'playing' | 'completed'

      this.stageBannerTimer = 0;
      this.stageBannerText = '';

      this.rotorAAngle = 0;
      this.rotorBAngle = 0;
      this.syncRingAngle = 0;
      this.phaseSamples = [];

      this._evaluateSync();
    }

    beginChallenge() {
      if (this.status !== 'intro') return;
      this.introOpen = false;
      this.status = 'playing';
      this._evaluateSync();
    }

    getCurrentStage() {
      return this.stages[Math.min(this.stageIndex, this.stages.length - 1)];
    }

    getCompletedCount() {
      return this.status === 'completed' ? this.stages.length : this.stageIndex;
    }

    getHoldProgress() {
      return Math.min(1, this.holdElapsed / this.cfg.HOLD_DURATION_SEC);
    }

    setVoltageA(volts) {
      if (this.status !== 'playing') return;
      const clamped = Math.max(0, Math.min(this.maxVoltage, Math.round(Number(volts) || 0)));
      if (clamped === this.voltageA) return;
      this.voltageA = clamped;
      this._evaluateSync();
    }

    setVoltageB(volts) {
      if (this.status !== 'playing') return;
      const clamped = Math.max(0, Math.min(this.maxVoltage, Math.round(Number(volts) || 0)));
      if (clamped === this.voltageB) return;
      this.voltageB = clamped;
      this._evaluateSync();
    }

    nudgeVoltageA(deltaVolts) {
      this.setVoltageA(this.voltageA + deltaVolts);
    }

    nudgeVoltageB(deltaVolts) {
      this.setVoltageB(this.voltageB + deltaVolts);
    }

    toggleTutorial() {
      this.tutorialVisible = !this.tutorialVisible;
    }

    _evaluateSync() {
      const stage = this.getCurrentStage();
      const errorA = Math.abs(this.voltageA - stage.targetA);
      const errorB = Math.abs(this.voltageB - stage.targetB);
      const motorABalanced = errorA <= this.cfg.TOLERANCE_VOLTS;
      const motorBBalanced = errorB <= this.cfg.TOLERANCE_VOLTS;
      const bothBalanced = motorABalanced && motorBBalanced;

      // Synchronization combines individual target closeness and relative phase alignment
      const avgError = (errorA + errorB) / 2;
      const phaseDrift = Math.abs((this.voltageA - stage.targetA) - (this.voltageB - stage.targetB));
      const penalty = avgError * 1.45 + phaseDrift * 0.45;
      const syncPct = Math.max(0, Math.min(100, Math.round(100 - penalty)));

      let syncStatus = 'unsynced'; // 'synchronized' | 'drifting' | 'unsynced'
      if (bothBalanced) {
        syncStatus = 'synchronized';
      } else if (motorABalanced || motorBBalanced || syncPct >= 76) {
        syncStatus = 'drifting';
      }

      this.syncState = {
        errorA,
        errorB,
        phaseDrift,
        motorABalanced,
        motorBBalanced,
        bothBalanced,
        syncPct,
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
        targetA: stage.targetA,
        targetB: stage.targetB,
        sync: this.syncState,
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

      const speedA = 1.2 + (this.voltageA / this.maxVoltage) * 5.2;
      const speedB = 1.2 + (this.voltageB / this.maxVoltage) * 5.2;
      this.rotorAAngle = (this.rotorAAngle + speedA * dt) % (Math.PI * 2);
      this.rotorBAngle = (this.rotorBAngle + speedB * dt) % (Math.PI * 2);
      this.syncRingAngle =
        (this.syncRingAngle + (this.syncState.bothBalanced ? 2.4 : 0.8) * dt) % (Math.PI * 2);

      if (this.stageBannerTimer > 0) {
        this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
      }

      if (options.paused || this.status !== 'playing') return;

      this.elapsedTime += dt;

      if (this.syncState.bothBalanced) {
        this.holdElapsed += dt;
        if (this.holdElapsed >= this.cfg.HOLD_DURATION_SEC) {
          this._completeStage();
        }
      } else {
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.4);
      }
    }

    _completeStage() {
      const avgErr = (this.syncState.errorA + this.syncState.errorB) / 2;
      const precisionBonus = Math.round(
        Math.max(0, 1 - avgErr / (this.cfg.TOLERANCE_VOLTS + 1)) * 100
      );
      const awarded = this.cfg.STAGE_BASE_SCORE + precisionBonus;

      this.score += awarded;
      this.phaseSamples.push(this.syncState.syncPct);
      this.holdElapsed = 0;

      const clearedNum = this.stageIndex + 1;
      this.stageBannerText = `SYNC STAGE ${clearedNum}/${this.stages.length} LOCKED! +${awarded} PTS`;
      this.stageBannerTimer = 2.2;
      this.audio.playRecoveryChime();

      if (this.stageIndex + 1 >= this.stages.length) {
        this.status = 'completed';
        const bestRes = this.storage.saveBestScore(2, this.score);
        this.bestScore = bestRes.bestScore;
        const avgSync = Math.round(
          this.phaseSamples.reduce((a, b) => a + b, 0) / Math.max(1, this.phaseSamples.length)
        );

        this.audio.playVictoryFanfare();
        this.eventBus.emit('twinMotor:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('twinMotor:completed', {
          score: this.score,
          bestScore: this.bestScore,
          isNewBest: bestRes.isNewBest,
          averageSyncPct: avgSync,
          completionTimeSec: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
        });
      } else {
        this.stageIndex += 1;
        this._evaluateSync();
      }
    }
  }

  DynamoGame.TwinMotorLevel = TwinMotorLevel;
})(window);
