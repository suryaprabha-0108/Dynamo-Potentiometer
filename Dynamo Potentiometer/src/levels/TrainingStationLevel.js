/**
 * Gameplay model for Level 1: Training Station.
 * Implements constant-total voltage splitting across Motor A and Motor B
 * via a central flywheel potentiometer slider, stage progression, timer, and score.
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
      this.reset();
    }

    reset() {
      this.totalVoltage = this.cfg.TOTAL_VOLTAGE;
      this.sliderRatio = this.cfg.DEFAULT_SLIDER_RATIO;
      this.stages = this.cfg.STAGES;
      this.stageIndex = 0;

      this.score = 0;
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

    setSliderRatio(ratio) {
      if (this.status !== 'playing') return;
      const clamped = Math.max(0, Math.min(1, ratio));
      this.sliderRatio = clamped;
      this._syncVoltages();
    }

    nudgeSlider(deltaRatio) {
      this.setSliderRatio(this.sliderRatio + deltaRatio);
    }

    _syncVoltages() {
      // Moving slider LEFT (ratio -> 0) routes more voltage to Motor A;
      // moving slider RIGHT (ratio -> 1) routes more voltage to Motor B.
      this.voltageA = Math.round(this.totalVoltage * (1 - this.sliderRatio));
      this.voltageB = this.totalVoltage - this.voltageA;
    }

    isBalanced() {
      if (this.status !== 'playing') return false;
      const stage = this.getCurrentStage();
      return Math.abs(this.voltageA - stage.targetA) <= this.cfg.TOLERANCE_VOLTS;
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
     * Advance level simulation by dt seconds.
     * @param {number} dt
     * @param {{ paused?: boolean }} [options]
     */
    update(dt, options = {}) {
      // Visual motor & flywheel rotation
      const ratioA = this.voltageA / this.totalVoltage;
      const ratioB = this.voltageB / this.totalVoltage;
      this.flywheelAngle = (this.flywheelAngle + 1.8 * dt) % (Math.PI * 2);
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
        this.eventBus.emit('training:timedOut', {
          score: this.score,
          completedStages: this.stageIndex,
          totalStages: this.stages.length,
        });
        return;
      }

      if (this.isBalanced()) {
        this.holdElapsed += dt;
        if (this.holdElapsed >= this.cfg.HOLD_DURATION_SEC) {
          this._completeCurrentStage();
        }
      } else {
        // Gentle decay so minor micro-jitter doesn't harshly wipe progress
        this.holdElapsed = Math.max(0, this.holdElapsed - dt * 1.4);
      }
    }

    _completeCurrentStage() {
      this.score += this.cfg.STAGE_BASE_SCORE;
      this.holdElapsed = 0;

      const completedNum = this.stageIndex + 1;
      this.stageBannerText = `STAGE ${completedNum} BALANCED! +${this.cfg.STAGE_BASE_SCORE} PTS`;
      this.stageBannerTimer = 2.0;

      this.eventBus.emit('training:stageCompleted', {
        stageNumber: completedNum,
        score: this.score,
      });

      if (this.stageIndex + 1 >= this.stages.length) {
        this.timeBonus = Math.round(this.timeRemaining) * this.cfg.TIME_BONUS_PER_SEC;
        this.score += this.timeBonus;
        this.status = 'completed';

        this.eventBus.emit('training:completed', {
          score: this.score,
          timeBonus: this.timeBonus,
          timeRemaining: Math.ceil(this.timeRemaining),
          elapsedTime: Math.round(this.elapsedTime),
          completedStages: this.stages.length,
          totalStages: this.stages.length,
        });
      } else {
        this.stageIndex += 1;
      }
    }
  }

  DynamoGame.TrainingStationLevel = TrainingStationLevel;
})(window);
