/**
 * Gameplay model for Level 1: Training Station.
 * Integrates VoltageCalibrationSystem (constant 100V bus), smooth slider motion,
 * tolerance checking, accuracy-based scoring, timer, and HUD telemetry events.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class TrainingStationLevel {
    /**
     * @param {DynamoGame.EventBus} eventBus
     */
    constructor(eventBus) {
      this.eventBus = eventBus;
      this.cfg = DynamoGame.CONFIG.TRAINING_LEVEL;
      this.calibrationSystem = new DynamoGame.VoltageCalibrationSystem({
        totalVoltage: this.cfg.TOTAL_VOLTAGE,
        toleranceVolts: this.cfg.TOLERANCE_VOLTS,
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
      this.accuracyBonusTotal = 0;
      this.stagePrecisionSamples = [];
      this.timeBonus = 0;
      this.elapsedTime = 0;
      this.timeRemaining = this.cfg.TIME_LIMIT_SEC;
      this.holdElapsed = 0;
      this.status = 'playing'; // 'playing' | 'completed' | 'timedOut'

      this.tutorialVisible = true;
      this.stageBannerTimer = 0;
      this.stageBannerText = '';

      this.flywheelAngle = 0;
      this.motorAAngle = 0;
      this.motorBAngle = 0;

      this._syncVoltages();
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
      this.voltageA = dist.voltageA;
      this.voltageB = dist.voltageB;

      const stage = this.getCurrentStage();
      this.calibration = this.calibrationSystem.evaluate(
        this.voltageA,
        this.voltageB,
        stage.targetA,
        stage.targetB
      );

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
        score: this.score,
        stageNumber: Math.min(this.stages.length, this.stageIndex + 1),
        totalStages: this.stages.length,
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
      this.sliderVelocity = Math.max(0, this.sliderVelocity - dt * 6);

      // Flywheel & Motor rotation respond smoothly to voltage split and slider movement
      const ratioA = this.voltageA / this.totalVoltage;
      const ratioB = this.voltageB / this.totalVoltage;
      this.flywheelAngle = (this.flywheelAngle + (1.6 + this.sliderVelocity * 2.4) * dt) % (Math.PI * 2);
      this.motorAAngle = (this.motorAAngle + (0.8 + ratioA * 5.4) * dt) % (Math.PI * 2);
      this.motorBAngle = (this.motorBAngle + (0.8 + ratioB * 5.4) * dt) % (Math.PI * 2);

      if (this.stageBannerTimer > 0) {
        this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
      }

      if (options.paused || this.status !== 'playing') return;

      this.elapsedTime += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);

      if (this.timeRemaining <= 0) {
        this.status = 'timedOut';
        this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('training:timedOut', {
          score: this.score,
          completedStages: this.stageIndex,
          totalStages: this.stages.length,
          averageAccuracyPct: this._computeAverageAccuracy(),
        });
        return;
      }

      if (this.isBalanced()) {
        this.holdElapsed += dt;
        if (this.holdElapsed >= this.cfg.HOLD_DURATION_SEC) {
          this._completeCurrentStage();
        }
      } else {
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.5);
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

      this.score += scoreResult.totalStageScore;
      this.accuracyBonusTotal += scoreResult.accuracyBonus;
      this.stagePrecisionSamples.push(scoreResult.precisionPct);
      this.holdElapsed = 0;

      const completedNum = this.stageIndex + 1;
      this.stageBannerText = `STAGE ${completedNum} BALANCED! +${scoreResult.totalStageScore} PTS (${scoreResult.precisionPct}% ACC)`;
      this.stageBannerTimer = 2.2;

      this.eventBus.emit('training:stageCompleted', {
        stageNumber: completedNum,
        score: this.score,
        stageScore: scoreResult.totalStageScore,
        accuracyBonus: scoreResult.accuracyBonus,
        precisionPct: scoreResult.precisionPct,
      });

      if (this.stageIndex + 1 >= this.stages.length) {
        this.timeBonus = Math.round(this.timeRemaining) * this.cfg.TIME_BONUS_PER_SEC;
        this.score += this.timeBonus;
        this.status = 'completed';

        this.eventBus.emit('training:telemetryUpdated', this.getTelemetrySnapshot());
        this.eventBus.emit('training:completed', {
          score: this.score,
          timeBonus: this.timeBonus,
          accuracyBonusTotal: this.accuracyBonusTotal,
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
