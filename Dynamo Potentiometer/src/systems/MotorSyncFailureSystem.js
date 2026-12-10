/**
 * Motor Synchronization Failure & Speed Comparison System for Level 2 (Phase 13/30).
 * Tracks real-time Motor A & Motor B rotation speeds (RPM), synchronization stability %,
 * fair periodic synchronization slip/failure events, critical instability countdowns,
 * emergency synchronization, and quick-recovery bonuses vs failure deductions.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class MotorSyncFailureSystem {
    /**
     * @param {Object} levelConfig DynamoGame.CONFIG.TWIN_MOTOR_LEVEL
     */
    constructor(levelConfig) {
      this.levelCfg = levelConfig;
      this.cfg = levelConfig.SYNC_FAILURE;
      this.reset();
    }

    reset(initialStage) {
      const firstStage = initialStage || this.levelCfg.STAGES[0];
      this.phase = 'cooldown'; // 'cooldown' | 'warning' | 'active' | 'damping'
      this.cooldownTimer = firstStage?.syncGraceSec ?? 7.5;
      this.warningTimer = 0;
      this.activeTimer = 0;
      this.activeElapsed = 0;
      this.recoveryHoldElapsed = 0;
      this.dampingTimer = 0;

      this.pendingMotor = 'A';
      this.pendingSlipVolts = 0;
      this.slipVoltsA = 0;
      this.slipVoltsB = 0;
      this.affectedMotor = null; // 'A' | 'B' | null

      this.rpmA = this.cfg.NOMINAL_RPM;
      this.rpmB = this.cfg.NOMINAL_RPM;
      this.visualRpmA = this.cfg.NOMINAL_RPM;
      this.visualRpmB = this.cfg.NOMINAL_RPM;
      this.speedDiffRpm = 0;
      this.acceptableDiffRpm = firstStage?.acceptableDiffRpm ?? 120;
      this.isSpeedBalanced = true;

      this.syncStabilityPct = 100;
      this.criticalCountdown = 0;
      this.criticalMaxSec = firstStage?.failureCountdownSec ?? 6.0;
      this.isCriticallyUnstable = false;

      this.emergencyCooldown = 0;
      this.syncRecoveriesCount = 0;
      this.syncFailuresCount = 0;
      this.eventBannerText = '';
    }

    beginNextStage(stage) {
      this.phase = 'cooldown';
      this.cooldownTimer = stage?.syncGraceSec ?? 6.0;
      this.warningTimer = 0;
      this.activeTimer = 0;
      this.activeElapsed = 0;
      this.recoveryHoldElapsed = 0;
      this.dampingTimer = 0;
      this.slipVoltsA = 0;
      this.slipVoltsB = 0;
      this.affectedMotor = null;
      this.criticalCountdown = 0;
      this.isCriticallyUnstable = false;
      this.acceptableDiffRpm = stage?.acceptableDiffRpm ?? 100;
      this.criticalMaxSec = stage?.failureCountdownSec ?? 5.0;
      this.syncStabilityPct = Math.max(this.syncStabilityPct, 82);
    }

    /**
     * Prepare a fair synchronization slip event targeting either Motor A or Motor B.
     * Ensures the compensated target voltage stays within [5V..95V] and combined <= maxCombined.
     */
    _prepareSlipEvent(stage, preferredMotor) {
      const which = preferredMotor || (Math.random() < 0.5 ? 'A' : 'B');
      const mag = Math.max(6, Math.round((stage.slipVoltsMax ?? 10) * (0.75 + Math.random() * 0.25)));
      const target = which === 'A' ? stage.targetA : stage.targetB;

      // Positive slipVolts raises RPM, compensated by lowering voltage; negative lowers RPM
      const canCompensateDown = target - mag >= 5;
      const canCompensateUp = target + mag <= 95 && stage.targetA + stage.targetB + mag <= (this.levelCfg.MAX_COMBINED_VOLTAGE ?? 140);
      const sign = canCompensateUp && !canCompensateDown ? -1 : 1;

      this.pendingMotor = which;
      this.pendingSlipVolts = sign * mag;
      const rpmShift = Math.abs(this.pendingSlipVolts * this.cfg.RPM_PER_VOLT);
      this.eventBannerText =
        sign > 0
          ? `SYNC DRIFT WARNING: MOTOR ${which} +${rpmShift} RPM SPIKE IMMINENT!`
          : `SYNC DRIFT WARNING: MOTOR ${which} -${rpmShift} RPM DROP IMMINENT!`;
    }

    /**
     * Trigger a synchronization drift warning immediately (scheduler & automated tests).
     * @param {Object} stage
     * @param {'A'|'B'} [preferredMotor]
     */
    triggerWarning(stage, preferredMotor) {
      if (this.phase === 'warning' || this.phase === 'active') return false;
      this._prepareSlipEvent(stage, preferredMotor);
      this.phase = 'warning';
      this.warningTimer = this.cfg.WARNING_DURATION_SEC ?? 2.2;
      return true;
    }

    /**
     * Engage Emergency Synchronization to instantly clear active slip & stabilize phase.
     * @returns {{ activated: boolean, bonusPoints: number }}
     */
    triggerEmergencySync() {
      if (this.emergencyCooldown > 0) {
        return { activated: false, bonusPoints: 0 };
      }
      const hadActiveIssue =
        this.phase === 'active' ||
        this.phase === 'warning' ||
        this.isCriticallyUnstable ||
        this.slipVoltsA !== 0 ||
        this.slipVoltsB !== 0;

      this.slipVoltsA = 0;
      this.slipVoltsB = 0;
      this.affectedMotor = null;
      this.warningTimer = 0;
      this.activeTimer = 0;
      this.recoveryHoldElapsed = 0;
      if (this.phase === 'active' || this.phase === 'warning') {
        this.phase = 'cooldown';
        this.cooldownTimer = 7.0;
      }

      this.syncStabilityPct = Math.min(
        100,
        this.syncStabilityPct + (this.cfg.EMERGENCY_SYNC_STABILITY_BOOST ?? 45)
      );
      this.criticalCountdown = 0;
      this.isCriticallyUnstable = false;
      this.emergencyCooldown = this.cfg.EMERGENCY_SYNC_COOLDOWN_SEC ?? 10.0;

      return {
        activated: true,
        bonusPoints: hadActiveIssue ? 40 : 0,
      };
    }

    updateVisuals(dt) {
      const smooth = 1 - Math.exp(-10 * dt);
      this.visualRpmA += (this.rpmA - this.visualRpmA) * smooth;
      this.visualRpmB += (this.rpmB - this.visualRpmB) * smooth;
    }

    /**
     * Step speed calculations, sync failure scheduler, stability meter, and critical countdown.
     * @param {number} dt
     * @param {{ voltageA: number, voltageB: number, stage: Object }} params
     */
    update(dt, { voltageA, voltageB, stage }) {
      const events = {
        warningStarted: false,
        failureActivated: false,
        recovered: false,
        recoveryBonus: 0,
        failureOccurred: false,
        penaltyPoints: 0,
        criticalStarted: false,
      };

      this.acceptableDiffRpm = stage.acceptableDiffRpm ?? 100;
      this.criticalMaxSec = stage.failureCountdownSec ?? 5.0;

      if (this.emergencyCooldown > 0) {
        this.emergencyCooldown = Math.max(0, this.emergencyCooldown - dt);
      }

      // 1. Progress synchronization failure state machine
      if (this.phase === 'cooldown') {
        this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
        if (this.cooldownTimer === 0) {
          this.triggerWarning(stage);
          events.warningStarted = true;
        }
      } else if (this.phase === 'warning') {
        this.warningTimer = Math.max(0, this.warningTimer - dt);
        if (this.warningTimer === 0) {
          this.phase = 'active';
          this.activeTimer = this.cfg.ACTIVE_MAX_DURATION_SEC ?? 8.5;
          this.activeElapsed = 0;
          this.recoveryHoldElapsed = 0;
          this.affectedMotor = this.pendingMotor;
          if (this.pendingMotor === 'A') {
            this.slipVoltsA = this.pendingSlipVolts;
          } else {
            this.slipVoltsB = this.pendingSlipVolts;
          }
          events.failureActivated = true;
        }
      } else if (this.phase === 'active') {
        this.activeElapsed += dt;
        this.activeTimer = Math.max(0, this.activeTimer - dt);
      } else if (this.phase === 'damping') {
        this.dampingTimer = Math.max(0, this.dampingTimer - dt);
        const ratio = this.dampingTimer / 0.5;
        this.slipVoltsA *= Math.max(0, ratio);
        this.slipVoltsB *= Math.max(0, ratio);
        if (this.dampingTimer === 0) {
          this.slipVoltsA = 0;
          this.slipVoltsB = 0;
          this.affectedMotor = null;
          this.phase = 'cooldown';
          this.cooldownTimer = stage.syncIntervalSec ?? 10.0;
        }
      }

      // 2. Compute live Motor A & Motor B speeds (RPM) and compare them
      const nominal = this.cfg.NOMINAL_RPM ?? 1500;
      const perVolt = this.cfg.RPM_PER_VOLT ?? 24;
      this.rpmA = Math.max(200, Math.round(nominal + (voltageA - stage.targetA + this.slipVoltsA) * perVolt));
      this.rpmB = Math.max(200, Math.round(nominal + (voltageB - stage.targetB + this.slipVoltsB) * perVolt));
      this.speedDiffRpm = Math.abs(this.rpmA - this.rpmB);

      const devA = Math.abs(this.rpmA - nominal);
      const devB = Math.abs(this.rpmB - nominal);
      const maxDev = Math.max(devA, devB);
      this.isSpeedBalanced = this.speedDiffRpm <= this.acceptableDiffRpm && maxDev <= this.acceptableDiffRpm * 1.15;

      // 3. Check quick recovery during active sync failure event
      if (this.phase === 'active') {
        if (this.isSpeedBalanced) {
          this.recoveryHoldElapsed += dt;
          if (this.recoveryHoldElapsed >= (this.cfg.RECOVERY_HOLD_SEC ?? 0.4)) {
            const speedFactor = Math.max(0, 1 - this.activeElapsed / (this.cfg.ACTIVE_MAX_DURATION_SEC ?? 8.5));
            const bonus =
              (this.cfg.RECOVERY_BASE_BONUS ?? 70) +
              Math.round(speedFactor * (this.cfg.RECOVERY_SPEED_BONUS ?? 80));
            events.recovered = true;
            events.recoveryBonus = bonus;
            this.syncRecoveriesCount += 1;
            this.syncStabilityPct = Math.min(100, this.syncStabilityPct + 28);
            this.criticalCountdown = 0;
            this.isCriticallyUnstable = false;
            this.phase = 'damping';
            this.dampingTimer = 0.45;
          }
        } else {
          this.recoveryHoldElapsed = Math.max(0, this.recoveryHoldElapsed - dt * 1.2);
          if (this.activeTimer === 0) {
            // Timed out without restoring speed -> force slip collapse + penalty
            this.phase = 'damping';
            this.dampingTimer = 0.45;
            this.syncStabilityPct = Math.max(15, this.syncStabilityPct - 18);
          }
        }
      }

      // 4. Update Synchronization Stability % based on real-time speed imbalance
      if (this.isSpeedBalanced && this.phase !== 'warning') {
        this.syncStabilityPct = Math.min(
          100,
          this.syncStabilityPct + (this.cfg.STABILITY_RECOVER_RATE ?? 18) * dt
        );
      } else if (!this.isSpeedBalanced) {
        const excessRatio = Math.min(2.4, Math.max(0.4, this.speedDiffRpm / Math.max(60, this.acceptableDiffRpm)));
        const drainRate = (stage.stabilityDrainRate ?? 12) * excessRatio;
        this.syncStabilityPct = Math.max(0, this.syncStabilityPct - drainRate * dt);
      }

      // 5. Critical Synchronization Instability Countdown
      const critThreshold = this.cfg.CRITICAL_STABILITY_PCT ?? 30;
      if (this.syncStabilityPct <= critThreshold && !this.isSpeedBalanced) {
        if (!this.isCriticallyUnstable) {
          this.isCriticallyUnstable = true;
          this.criticalCountdown = this.criticalMaxSec;
          events.criticalStarted = true;
        } else {
          this.criticalCountdown = Math.max(0, this.criticalCountdown - dt);
          if (this.criticalCountdown === 0) {
            events.failureOccurred = true;
            events.penaltyPoints = this.cfg.FAILURE_PENALTY_POINTS ?? 60;
            this.syncFailuresCount += 1;

            // Reset after failure deduction so player can recover cleanly
            this.isCriticallyUnstable = false;
            this.syncStabilityPct = 55;
            this.slipVoltsA = 0;
            this.slipVoltsB = 0;
            this.affectedMotor = null;
            this.phase = 'cooldown';
            this.cooldownTimer = stage.syncIntervalSec ?? 10.0;
          }
        }
      } else if (this.isCriticallyUnstable && this.syncStabilityPct > critThreshold + 8) {
        this.isCriticallyUnstable = false;
        this.criticalCountdown = 0;
      }

      return events;
    }

    getSnapshot() {
      return {
        phase: this.phase,
        warningTimer: this.warningTimer,
        activeTimer: this.activeTimer,
        affectedMotor: this.affectedMotor,
        pendingMotor: this.pendingMotor,
        slipVoltsA: this.slipVoltsA,
        slipVoltsB: this.slipVoltsB,
        rpmA: this.rpmA,
        rpmB: this.rpmB,
        visualRpmA: Math.round(this.visualRpmA),
        visualRpmB: Math.round(this.visualRpmB),
        speedDiffRpm: this.speedDiffRpm,
        acceptableDiffRpm: this.acceptableDiffRpm,
        isSpeedBalanced: this.isSpeedBalanced,
        syncStabilityPct: Math.round(this.syncStabilityPct),
        isCriticallyUnstable: this.isCriticallyUnstable,
        criticalCountdown: this.criticalCountdown,
        emergencyCooldown: this.emergencyCooldown,
        emergencyReady: this.emergencyCooldown <= 0,
        syncRecoveriesCount: this.syncRecoveriesCount,
        syncFailuresCount: this.syncFailuresCount,
        eventBannerText: this.eventBannerText,
      };
    }
  }

  DynamoGame.MotorSyncFailureSystem = MotorSyncFailureSystem;
})(window);
