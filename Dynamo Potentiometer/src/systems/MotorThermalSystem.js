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
      this.coolingEnergy = this.cfg.COOLING_ENERGY_MAX ?? 100;
      this.emergencyActive = false;
      this.emergencyTimer = 0;
      this.emergencyCooldown = 0;
      this.stageHadOverheat = false;
      this.stageHadCritical = false;
    }

    _createMotorState() {
      return {
        tempC: this.cfg.AMBIENT_TEMP_C,
        status: 'normal', // 'normal' | 'warning' | 'critical'
        heatDeltaPerSec: 0,
        coolingActive: false,
        fanActive: false,
        fanAngle: 0,
        coolingTimer: 0,
        cooldownTimer: 0,
        isOverVoltage: false,
        isOverheating: false,
        isCritical: false,
        needsRecoveryFrom: null, // 'warning' | 'critical' | null
        safeMaxVoltage: 100,
        penaltyCarry: 0,
      };
    }

    reset() {
      this.motors.A = this._createMotorState();
      this.motors.B = this._createMotorState();
      this.coolingEnergy = this.cfg.COOLING_ENERGY_MAX ?? 100;
      this.emergencyActive = false;
      this.emergencyTimer = 0;
      this.emergencyCooldown = 0;
      this.stageHadOverheat = false;
      this.stageHadCritical = false;
    }

    beginNextStage() {
      this.stageHadOverheat = false;
      this.stageHadCritical = false;
    }

    /**
     * Toggle individual motor cooling fan ON/OFF (consumes cooling energy while ON).
     * @param {'A'|'B'} which
     * @returns {{ changed: boolean, active: boolean, lowEnergyBlocked: boolean }}
     */
    toggleCooling(which) {
      const m = this.motors[which];
      if (!m) return { changed: false, active: false, lowEnergyBlocked: false };

      if (m.fanActive) {
        m.fanActive = false;
        m.coolingActive = this.emergencyActive;
        return { changed: true, active: false, lowEnergyBlocked: false };
      }

      const minEnergy = this.cfg.MIN_ENERGY_TO_ACTIVATE ?? 5;
      if (this.coolingEnergy < minEnergy) {
        return { changed: false, active: false, lowEnergyBlocked: true };
      }

      m.fanActive = true;
      m.coolingActive = true;
      return { changed: true, active: true, lowEnergyBlocked: false };
    }

    /**
     * Activate individual cooling on Motor A or B if currently off.
     * @param {'A'|'B'} which
     * @returns {boolean} True if fan turned on
     */
    triggerCooling(which) {
      const m = this.motors[which];
      if (!m || m.fanActive) return false;
      return this.toggleCooling(which).changed;
    }

    /**
     * Trigger Emergency Cryo Cooling across both motors (guarded by cooldown timer).
     * @returns {boolean} True if emergency cooling activated
     */
    triggerEmergencyCooling() {
      if (this.emergencyActive || this.emergencyCooldown > 0) return false;
      this.emergencyActive = true;
      this.emergencyTimer = this.cfg.EMERGENCY_DURATION_SEC ?? 2.2;
      this.emergencyCooldown = this.cfg.EMERGENCY_COOLDOWN_SEC ?? 7.0;
      this.motors.A.coolingActive = true;
      this.motors.B.coolingActive = true;
      return true;
    }

    /** Advance cooling fan visual rotation smoothly even while paused or idle. */
    updateVisuals(dt) {
      ['A', 'B'].forEach((which) => {
        const m = this.motors[which];
        const isSpinningFast = m.fanActive || this.emergencyActive;
        const speed = this.emergencyActive ? 22 : m.fanActive ? 15 : 1.2;
        m.fanAngle = (m.fanAngle + speed * dt) % (Math.PI * 2);
        if (!isSpinningFast && !m.fanActive && !this.emergencyActive) {
          m.coolingActive = false;
        }
      });
    }

    /**
     * Update both motors' temperatures, cooling energy, emergency timers, and recovery events.
     * @param {number} dt
     * @param {{ voltageA: number, voltageB: number, stage: Object, tolerance: number }} params
     */
    update(dt, { voltageA, voltageB, stage, tolerance }) {
      const maxEnergy = this.cfg.COOLING_ENERGY_MAX ?? 100;
      const drainRate = this.cfg.COOLING_ENERGY_DRAIN_PER_SEC ?? 14;
      const rechargeRate = this.cfg.COOLING_ENERGY_RECHARGE_PER_SEC ?? 11;

      let emergencyFinished = false;
      if (this.emergencyActive) {
        this.emergencyTimer = Math.max(0, this.emergencyTimer - dt);
        if (this.emergencyTimer === 0) {
          this.emergencyActive = false;
          emergencyFinished = true;
        }
      }
      if (this.emergencyCooldown > 0) {
        this.emergencyCooldown = Math.max(0, this.emergencyCooldown - dt);
      }

      // Cooling Energy drain/recharge for individual motor fans
      const activeFans = (this.motors.A.fanActive ? 1 : 0) + (this.motors.B.fanActive ? 1 : 0);
      let deactivatedByEnergy = false;
      if (activeFans > 0) {
        this.coolingEnergy = Math.max(0, this.coolingEnergy - activeFans * drainRate * dt);
        if (this.coolingEnergy <= 0) {
          this.motors.A.fanActive = false;
          this.motors.B.fanActive = false;
          deactivatedByEnergy = true;
        }
      } else {
        this.coolingEnergy = Math.min(maxEnergy, this.coolingEnergy + rechargeRate * dt);
      }

      this.motors.A.coolingActive = this.motors.A.fanActive || this.emergencyActive;
      this.motors.B.coolingActive = this.motors.B.fanActive || this.emergencyActive;

      const resA = this._updateMotor('A', voltageA, stage.targetA, tolerance, stage, dt);
      const resB = this._updateMotor('B', voltageB, stage.targetB, tolerance, stage, dt);

      const penaltyPoints = resA.penaltyPoints + resB.penaltyPoints;
      const recoveryBonus = resA.recoveryBonus + resB.recoveryBonus;
      const recoveredMotors = [];
      if (resA.recovered) recoveredMotors.push('A');
      if (resB.recovered) recoveredMotors.push('B');

      return {
        newlyWarning: resA.newlyWarning || resB.newlyWarning,
        newlyCritical: resA.newlyCritical || resB.newlyCritical,
        newlyCriticalMotor: resA.newlyCritical ? 'A' : resB.newlyCritical ? 'B' : null,
        deactivatedSound: deactivatedByEnergy || emergencyFinished,
        deactivatedByEnergy,
        emergencyFinished,
        penaltyPoints,
        recoveryBonus,
        recoveredMotors,
      };
    }

    _updateMotor(which, voltage, target, tolerance, stage, dt) {
      const m = this.motors[which];
      const prevStatus = m.status;
      const safeMax = Math.min(100, target + tolerance);
      m.safeMaxVoltage = safeMax;

      const excessVolts = Math.max(0, voltage - safeMax);
      const heatRate = stage.heatRate ?? 1.0;
      const coolRate = stage.coolRate ?? 6.0;
      const ambientHeat = stage.ambientHeat ?? 0;

      m.isOverVoltage = excessVolts > 0;

      let ratePerSec = 0;
      if (excessVolts > 0) {
        ratePerSec = excessVolts * heatRate * 0.55 + ambientHeat;
      } else {
        const equilibrium = this.cfg.AMBIENT_TEMP_C + ambientHeat * 5;
        if (m.tempC > equilibrium) {
          ratePerSec = -Math.max(1.8, coolRate - ambientHeat * 0.5);
        } else if (m.tempC < equilibrium) {
          ratePerSec = Math.min(1.5, equilibrium - m.tempC);
        }
      }

      if (m.fanActive) {
        ratePerSec -= this.cfg.INDIVIDUAL_COOL_POWER_PER_SEC ?? 18;
      }
      if (this.emergencyActive) {
        ratePerSec -= this.cfg.EMERGENCY_COOL_POWER_PER_SEC ?? 30;
      }

      m.heatDeltaPerSec = ratePerSec;
      m.tempC = Math.max(
        this.cfg.MIN_TEMP_C,
        Math.min(this.cfg.MAX_TEMP_C, m.tempC + ratePerSec * dt)
      );

      if (m.tempC >= this.cfg.CRITICAL_TEMP_C) {
        m.status = 'critical';
        m.isOverheating = true;
        m.isCritical = true;
        m.needsRecoveryFrom = 'critical';
        this.stageHadOverheat = true;
        this.stageHadCritical = true;
      } else if (m.tempC >= this.cfg.WARNING_TEMP_C) {
        m.status = 'warning';
        m.isOverheating = true;
        m.isCritical = false;
        if (m.needsRecoveryFrom !== 'critical') {
          m.needsRecoveryFrom = 'warning';
        }
        this.stageHadOverheat = true;
      } else {
        m.status = 'normal';
        m.isOverheating = false;
        m.isCritical = false;
      }

      let recovered = false;
      let recoveryBonus = 0;
      const safeThreshold = this.cfg.RECOVERY_SAFE_THRESHOLD_C ?? 65;
      if (m.needsRecoveryFrom && m.tempC <= safeThreshold) {
        recovered = true;
        recoveryBonus =
          m.needsRecoveryFrom === 'critical'
            ? (this.cfg.CRITICAL_RECOVERY_BONUS ?? 90)
            : (this.cfg.TEMP_RECOVERY_BONUS ?? 60);
        m.needsRecoveryFrom = null;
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

      return { newlyWarning, newlyCritical, penaltyPoints, recovered, recoveryBonus };
    }

    getSnapshot() {
      const a = this.motors.A;
      const b = this.motors.B;
      const maxEnergy = this.cfg.COOLING_ENERGY_MAX ?? 100;
      const lowThreshold = this.cfg.COOLING_ENERGY_LOW_THRESHOLD ?? 25;
      const minActivate = this.cfg.MIN_ENERGY_TO_ACTIVATE ?? 5;
      const energyPct = Math.round((this.coolingEnergy / maxEnergy) * 100);
      const lowCoolingEnergy = energyPct < lowThreshold;

      return {
        A: {
          ...a,
          tempRounded: Math.round(a.tempC),
          ratio: Math.max(0, Math.min(1, (a.tempC - this.cfg.MIN_TEMP_C) / (this.cfg.MAX_TEMP_C - this.cfg.MIN_TEMP_C))),
          coolReady: a.fanActive || energyPct >= minActivate,
        },
        B: {
          ...b,
          tempRounded: Math.round(b.tempC),
          ratio: Math.max(0, Math.min(1, (b.tempC - this.cfg.MIN_TEMP_C) / (this.cfg.MAX_TEMP_C - this.cfg.MIN_TEMP_C))),
          coolReady: b.fanActive || energyPct >= minActivate,
        },
        coolingEnergy: energyPct,
        lowCoolingEnergy,
        emergencyActive: this.emergencyActive,
        emergencyTimer: this.emergencyTimer,
        emergencyCooldown: this.emergencyCooldown,
        emergencyReady: !this.emergencyActive && this.emergencyCooldown <= 0,
        anyWarning: a.isOverheating || b.isOverheating,
        anyCritical: a.isCritical || b.isCritical,
        stageHadOverheat: this.stageHadOverheat,
        stageHadCritical: this.stageHadCritical,
      };
    }
  }

  DynamoGame.MotorThermalSystem = MotorThermalSystem;
})(window);
