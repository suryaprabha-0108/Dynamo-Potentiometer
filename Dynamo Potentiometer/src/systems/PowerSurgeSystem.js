/**
 * Power Surge Event System for Level 1: Training Station.
 * Schedules fair, non-continuous random surge warnings and voltage spikes,
 * tracks recovery speed bonuses, and reports stability penalties on failed recovery.
 * Driven purely by update(dt) to avoid duplicate timers on restart.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class PowerSurgeSystem {
    /**
     * @param {Object} [options]
     */
    constructor(options = {}) {
      this.initialGraceSec = options.initialGraceSec ?? 8.0;
      this.cooldownMinSec = options.cooldownMinSec ?? 11.0;
      this.cooldownMaxSec = options.cooldownMaxSec ?? 16.0;
      this.warningDurationSec = options.warningDurationSec ?? 3.0;
      this.activeDurationSec = options.activeDurationSec ?? 6.0;
      this.recoveryHoldSec = options.recoveryHoldSec ?? 0.35;
      this.surgeMinVolts = options.surgeMinVolts ?? 15;
      this.surgeMaxVolts = options.surgeMaxVolts ?? 22;
      this.recoveryBaseBonus = options.recoveryBaseBonus ?? 80;
      this.recoverySpeedBonus = options.recoverySpeedBonus ?? 90;
      this.failStabilityPenalty = options.failStabilityPenalty ?? 50;
      this.failStabilityPctDrop = options.failStabilityPctDrop ?? 15;
      this.totalVoltage = options.totalVoltage ?? 100;

      this.reset();
    }

    reset() {
      this.phase = 'cooldown'; // 'cooldown' | 'warning' | 'active' | 'damping'
      this.cooldownTimer = this.initialGraceSec + Math.random() * 3.0;
      this.warningTimer = 0;
      this.activeTimer = 0;
      this.activeElapsed = 0;
      this.recoveryHoldElapsed = 0;
      this.dampingTimer = 0;
      this.dampingStartOffset = 0;

      this.pendingOffsetVolts = 0;
      this.currentOffsetVolts = 0;
      this.directionLabel = ''; // 'MOTOR A SPIKE' | 'MOTOR B SPIKE'
      this.lastBeepSecond = -1;

      this.penaltyTimer = 0;
      this.activePenaltyPct = 0;
      this.surgeCount = 0;
      this.recoveredCount = 0;
      this.failedCount = 0;
    }

    /**
     * Pick a surge voltage offset that keeps the target counter-position reachable within [8V..92V].
     * @param {number} targetA
     * @param {number} [preferredDirection] +1 for Motor A spike, -1 for Motor B spike
     */
    _prepareSurgeOffset(targetA, preferredDirection) {
      const mag = Math.round(
        this.surgeMinVolts + Math.random() * (this.surgeMaxVolts - this.surgeMinVolts)
      );

      // Ensure targetA - offset remains comfortably inside [8, 92] so player can always recover
      const canSpikeA = targetA - mag >= 8;
      const canSpikeB = targetA + mag <= 92;

      let dir;
      if (preferredDirection === 1 && canSpikeA) dir = 1;
      else if (preferredDirection === -1 && canSpikeB) dir = -1;
      else if (canSpikeA && canSpikeB) dir = Math.random() < 0.5 ? 1 : -1;
      else if (canSpikeA) dir = 1;
      else dir = -1;

      this.pendingOffsetVolts = dir * mag;
      this.directionLabel = dir > 0 ? `MOTOR A +${mag}V SURGE` : `MOTOR B +${mag}V SURGE`;
    }

    /**
     * Trigger a surge warning immediately (used both by automatic scheduler and testing).
     * @param {number} targetA
     * @param {number} [preferredDirection]
     */
    triggerWarning(targetA, preferredDirection) {
      if (this.phase === 'warning' || this.phase === 'active') return false;
      this._prepareSurgeOffset(targetA, preferredDirection);
      this.phase = 'warning';
      this.warningTimer = this.warningDurationSec;
      this.lastBeepSecond = Math.ceil(this.warningTimer);
      return true;
    }

    /**
     * Advance the surge state machine by dt seconds.
     * @param {number} dt
     * @param {{
     *   targetA: number,
     *   timeRemaining: number,
     *   isBalanced: boolean,
     *   canTriggerNew: boolean
     * }} ctx
     * @returns {{
     *   events: Array<{ type: string, [key: string]: * }>
     * }}
     */
    update(dt, ctx) {
      const events = [];

      if (this.penaltyTimer > 0) {
        this.penaltyTimer = Math.max(0, this.penaltyTimer - dt);
        if (this.penaltyTimer === 0) {
          this.activePenaltyPct = 0;
        }
      }

      if (this.phase === 'cooldown') {
        this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
        if (this.cooldownTimer <= 0 && ctx.canTriggerNew && ctx.timeRemaining > 10) {
          this.triggerWarning(ctx.targetA);
          events.push({
            type: 'warningStarted',
            countdown: Math.ceil(this.warningTimer),
            directionLabel: this.directionLabel,
            pendingOffsetVolts: this.pendingOffsetVolts,
          });
        }
      } else if (this.phase === 'warning') {
        this.warningTimer = Math.max(0, this.warningTimer - dt);
        const sec = Math.ceil(this.warningTimer);
        if (sec > 0 && sec !== this.lastBeepSecond) {
          this.lastBeepSecond = sec;
          events.push({ type: 'warningBeep', secondsLeft: sec });
        }

        if (this.warningTimer <= 0) {
          this.phase = 'active';
          this.activeTimer = this.activeDurationSec;
          this.activeElapsed = 0;
          this.recoveryHoldElapsed = 0;
          this.currentOffsetVolts = this.pendingOffsetVolts;
          this.surgeCount += 1;
          events.push({
            type: 'surgeStarted',
            offsetVolts: this.currentOffsetVolts,
            directionLabel: this.directionLabel,
          });
        }
      } else if (this.phase === 'active') {
        this.activeTimer = Math.max(0, this.activeTimer - dt);
        this.activeElapsed += dt;

        if (ctx.isBalanced) {
          this.recoveryHoldElapsed += dt;
          if (this.recoveryHoldElapsed >= this.recoveryHoldSec) {
            // Player quickly restored target voltage distribution!
            const speedRatio = Math.max(0, Math.min(1, this.activeTimer / this.activeDurationSec));
            const bonusPoints = Math.round(
              this.recoveryBaseBonus + this.recoverySpeedBonus * speedRatio
            );
            this.recoveredCount += 1;
            this._enterDamping();
            events.push({
              type: 'surgeRecovered',
              bonusPoints,
              recoveryTimeSec: Number(this.activeElapsed.toFixed(1)),
            });
            return { events };
          }
        } else {
          this.recoveryHoldElapsed = Math.max(0, this.recoveryHoldElapsed - dt * 1.2);
        }

        if (this.activeTimer <= 0) {
          // Player failed to recover in time
          this.failedCount += 1;
          this.penaltyTimer = 5.5;
          this.activePenaltyPct = this.failStabilityPctDrop;
          this._enterDamping();
          events.push({
            type: 'surgeFailed',
            penaltyPoints: this.failStabilityPenalty,
            stabilityPctDrop: this.failStabilityPctDrop,
          });
        }
      } else if (this.phase === 'damping') {
        this.dampingTimer = Math.max(0, this.dampingTimer - dt);
        const t = this.dampingTimer / 1.0;
        this.currentOffsetVolts = Math.round(this.dampingStartOffset * Math.max(0, t));
        if (this.dampingTimer <= 0) {
          this.currentOffsetVolts = 0;
          this.phase = 'cooldown';
          this.cooldownTimer =
            this.cooldownMinSec + Math.random() * (this.cooldownMaxSec - this.cooldownMinSec);
          events.push({ type: 'surgeEnded' });
        }
      }

      return { events };
    }

    _enterDamping() {
      this.phase = 'damping';
      this.dampingTimer = 1.0;
      this.dampingStartOffset = this.currentOffsetVolts;
      this.recoveryHoldElapsed = 0;
    }

    getSnapshot() {
      return {
        phase: this.phase,
        warningTimeLeft: Number(this.warningTimer.toFixed(1)),
        warningSeconds: Math.ceil(this.warningTimer),
        activeTimeLeft: Number(this.activeTimer.toFixed(1)),
        offsetVolts: this.currentOffsetVolts,
        pendingOffsetVolts: this.pendingOffsetVolts,
        directionLabel: this.directionLabel,
        activePenaltyPct: this.activePenaltyPct,
        surgeCount: this.surgeCount,
        recoveredCount: this.recoveredCount,
        failedCount: this.failedCount,
      };
    }
  }

  DynamoGame.PowerSurgeSystem = PowerSurgeSystem;
})(window);
