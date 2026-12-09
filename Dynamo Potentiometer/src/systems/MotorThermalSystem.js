/**
 * Independent Thermal & Overload System for Level 2 Twin Motors (Phase 11/30).
 * Tracks Motor A and Motor B temperatures separately: temperatures rise when voltage
 * exceeds the safe target range, cool gradually when restored to safe voltage, and can
 * be actively vented by the player to prevent critical overload penalties.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class MotorThermalSystem {
    /**
     * @param {Object} levelConfig DynamoGame.CONFIG.TWIN_MOTOR_LEVEL
     */
    constructor(levelConfig) {
      this.cfg = levelConfig.THERMAL;
      this.motors = {
        A: this._createMotorState(),
        B: this._createMotorState(),
      };
      this.stageHadOverheat = false;
      this.stageHadCritical = false;
    }

    _createMotorState() {
      return {
        tempC: this.cfg.AMBIENT_TEMP_C,
        status: 'normal', // 'normal' | 'warning' | 'critical'
        heatDeltaPerSec: 0,
        coolingActive: false,
        coolingTimer: 0,
        cooldownTimer: 0,
        isOverVoltage: false,
        isOverheating: false,
        isCritical: false,
        safeMaxVoltage: 100,
        penaltyCarry: 0,
      };
    }

    reset() {
      this.motors.A = this._createMotorState();
      this.motors.B = this._createMotorState();
      this.stageHadOverheat = false;
      this.stageHadCritical = false;
    }

    beginNextStage() {
      this.stageHadOverheat = false;
      this.stageHadCritical = false;
    }

    /**
     * Activate independent cryo cooling vent on Motor A or Motor B.
     * @param {'A'|'B'} which
     * @returns {boolean} True if vent triggered
     */
    triggerCooling(which) {
      const m = this.motors[which];
      if (!m || m.cooldownTimer > 0 || m.coolingActive) return false;
      m.coolingActive = true;
      m.coolingTimer = this.cfg.COOLING_DURATION_SEC;
      m.cooldownTimer = this.cfg.COOLING_COOLDOWN_SEC;
      return true;
    }

    /**
     * Update both motors' temperatures for frame `dt`.
     * @param {number} dt
     * @param {{ voltageA: number, voltageB: number, stage: Object, tolerance: number }} params
     */
    update(dt, { voltageA, voltageB, stage, tolerance }) {
      const resA = this._updateMotor('A', voltageA, stage.targetA, tolerance, stage, dt);
      const resB = this._updateMotor('B', voltageB, stage.targetB, tolerance, stage, dt);

      const penaltyPoints = resA.penaltyPoints + resB.penaltyPoints;
      return {
        newlyWarning: resA.newlyWarning || resB.newlyWarning,
        newlyCritical: resA.newlyCritical || resB.newlyCritical,
        newlyCriticalMotor: resA.newlyCritical ? 'A' : resB.newlyCritical ? 'B' : null,
        penaltyPoints,
      };
    }

    _updateMotor(which, voltage, target, tolerance, stage, dt) {
      const m = this.motors[which];
      const prevStatus = m.status;
      const safeMax = Math.min(100, target + tolerance);
      m.safeMaxVoltage = safeMax;

      // Cooling vent & cooldown timers
      if (m.coolingActive) {
        m.coolingTimer = Math.max(0, m.coolingTimer - dt);
        if (m.coolingTimer === 0) {
          m.coolingActive = false;
        }
      }
      if (m.cooldownTimer > 0) {
        m.cooldownTimer = Math.max(0, m.cooldownTimer - dt);
      }

      const excessVolts = Math.max(0, voltage - safeMax);
      const heatRate = stage.heatRate ?? 1.0;
      const coolRate = stage.coolRate ?? 6.0;
      const ambientHeat = stage.ambientHeat ?? 0;

      m.isOverVoltage = excessVolts > 0;

      let ratePerSec = 0;
      if (excessVolts > 0) {
        // Above safe target range: heat accumulates proportional to over-voltage and task intensity
        ratePerSec = excessVolts * heatRate * 0.55 + ambientHeat;
      } else {
        // Inside safe voltage range: gradually cools toward baseline equilibrium
        const equilibrium = this.cfg.AMBIENT_TEMP_C + ambientHeat * 5;
        if (m.tempC > equilibrium) {
          ratePerSec = -Math.max(1.8, coolRate - ambientHeat * 0.5);
        } else if (m.tempC < equilibrium) {
          ratePerSec = Math.min(1.5, equilibrium - m.tempC);
        }
      }

      if (m.coolingActive) {
        ratePerSec -= this.cfg.COOLING_POWER_PER_SEC;
      }

      m.heatDeltaPerSec = ratePerSec;
      m.tempC = Math.max(
        this.cfg.MIN_TEMP_C,
        Math.min(this.cfg.MAX_TEMP_C, m.tempC + ratePerSec * dt)
      );

      // Evaluate warning & critical states
      if (m.tempC >= this.cfg.CRITICAL_TEMP_C) {
        m.status = 'critical';
        m.isOverheating = true;
        m.isCritical = true;
        this.stageHadOverheat = true;
        this.stageHadCritical = true;
      } else if (m.tempC >= this.cfg.WARNING_TEMP_C) {
        m.status = 'warning';
        m.isOverheating = true;
        m.isCritical = false;
        this.stageHadOverheat = true;
      } else {
        m.status = 'normal';
        m.isOverheating = false;
        m.isCritical = false;
      }

      const newlyWarning = prevStatus === 'normal' && m.status === 'warning';
      const newlyCritical = prevStatus !== 'critical' && m.status === 'critical';

      let penaltyPoints = 0;
      if (newlyCritical) {
        penaltyPoints += this.cfg.OVERLOAD_ENTRY_PENALTY;
      }
      if (m.isCritical) {
        m.penaltyCarry += this.cfg.OVERLOAD_TICK_PENALTY * dt;
        if (m.penaltyCarry >= 1) {
          const whole = Math.floor(m.penaltyCarry);
          penaltyPoints += whole;
          m.penaltyCarry -= whole;
        }
      } else {
        m.penaltyCarry = 0;
      }

      return { newlyWarning, newlyCritical, penaltyPoints };
    }

    getSnapshot() {
      const a = this.motors.A;
      const b = this.motors.B;
      return {
        A: {
          ...a,
          tempRounded: Math.round(a.tempC),
          ratio: Math.max(0, Math.min(1, (a.tempC - this.cfg.MIN_TEMP_C) / (this.cfg.MAX_TEMP_C - this.cfg.MIN_TEMP_C))),
          coolReady: a.cooldownTimer <= 0 && !a.coolingActive,
        },
        B: {
          ...b,
          tempRounded: Math.round(b.tempC),
          ratio: Math.max(0, Math.min(1, (b.tempC - this.cfg.MIN_TEMP_C) / (this.cfg.MAX_TEMP_C - this.cfg.MIN_TEMP_C))),
          coolReady: b.cooldownTimer <= 0 && !b.coolingActive,
        },
        anyWarning: a.isOverheating || b.isOverheating,
        anyCritical: a.isCritical || b.isCritical,
        stageHadOverheat: this.stageHadOverheat,
        stageHadCritical: this.stageHadCritical,
      };
    }
  }

  DynamoGame.MotorThermalSystem = MotorThermalSystem;
})(window);
