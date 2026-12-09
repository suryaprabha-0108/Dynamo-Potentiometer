/**
 * Power Stability & Generator Energy Monitoring System.
 * Computes power stability percentage, safe-limit warnings (overload / under-voltage),
 * generator energy status, and stability score bonuses.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class PowerStabilitySystem {
    /**
     * @param {{
     *   totalVoltage?: number,
     *   toleranceVolts?: number,
     *   safeVoltageMin?: number,
     *   safeVoltageMax?: number
     * }} [options]
     */
    constructor(options = {}) {
      this.totalVoltage = options.totalVoltage ?? 100;
      this.toleranceVolts = options.toleranceVolts ?? 2;
      this.safeVoltageMin = options.safeVoltageMin ?? 15;
      this.safeVoltageMax = options.safeVoltageMax ?? 85;
    }

    /**
     * Evaluate power stability, motor safe-limit warnings, and generator energy status.
     * @param {number} voltageA
     * @param {number} voltageB
     * @param {{
     *   errorA: number,
     *   errorB: number,
     *   maxError: number,
     *   isCorrect: boolean
     * }} calibration
     * @returns {{
     *   stabilityPct: number,
     *   powerStatus: 'stable'|'unstable',
     *   hasOverload: boolean,
     *   hasUndervoltage: boolean,
     *   motorAWarning: 'none'|'overload'|'undervoltage',
     *   motorBWarning: 'none'|'overload'|'undervoltage',
     *   generatorStatus: string,
     *   generatorEfficiencyPct: number,
     *   warningMessage: string
     * }}
     */
    evaluate(voltageA, voltageB, calibration) {
      const motorAWarning = this._getMotorLimitWarning(voltageA);
      const motorBWarning = this._getMotorLimitWarning(voltageB);

      const hasOverload = motorAWarning === 'overload' || motorBWarning === 'overload';
      const hasUndervoltage = motorAWarning === 'undervoltage' || motorBWarning === 'undervoltage';

      // Calculate stability percentage [0..100] from target match closeness
      const maxErr = Math.max(0, Number(calibration?.maxError ?? 0));
      let stabilityPct;
      if (calibration?.isCorrect) {
        // 94%..100% when both motors are within tolerance
        const tolSpan = Math.max(1, this.toleranceVolts);
        stabilityPct = Math.round(100 - (maxErr / tolSpan) * 6);
      } else {
        // Drops smoothly outside tolerance, with extra penalty when breaching safe limits
        const raw = 90 - (maxErr - this.toleranceVolts) * 2.1 - (hasOverload || hasUndervoltage ? 12 : 0);
        stabilityPct = Math.max(0, Math.min(92, Math.round(raw)));
      }

      const powerStatus = calibration?.isCorrect ? 'stable' : 'unstable';

      // Generator energy status & efficiency
      let generatorStatus = 'OPTIMAL OUTPUT';
      if (hasOverload && hasUndervoltage) {
        generatorStatus = 'SURGE & BROWNOUT';
      } else if (hasOverload) {
        generatorStatus = 'OVERLOAD SURGE';
      } else if (hasUndervoltage) {
        generatorStatus = 'UNDER-VOLTAGE DROP';
      } else if (powerStatus === 'unstable') {
        generatorStatus = 'LOAD FLUCTUATING';
      }

      const generatorEfficiencyPct = Math.max(
        25,
        Math.min(100, Math.round(stabilityPct * 0.88 + (powerStatus === 'stable' ? 12 : 4)))
      );

      // Build clear, non-blocking warning message
      const warningParts = [];
      if (motorAWarning === 'overload') warningParts.push(`Motor A OVERLOAD (>${this.safeVoltageMax}V)`);
      if (motorAWarning === 'undervoltage') warningParts.push(`Motor A UNDER-VOLTAGE (<${this.safeVoltageMin}V)`);
      if (motorBWarning === 'overload') warningParts.push(`Motor B OVERLOAD (>${this.safeVoltageMax}V)`);
      if (motorBWarning === 'undervoltage') warningParts.push(`Motor B UNDER-VOLTAGE (<${this.safeVoltageMin}V)`);

      let warningMessage = 'Power grid stable — generator operating within optimal target band.';
      if (warningParts.length > 0) {
        warningMessage = `ALERT: ${warningParts.join(' & ')}`;
      } else if (powerStatus === 'unstable') {
        warningMessage = `INSTABILITY WARNING: Adjust slider within ±${this.toleranceVolts}V of targets.`;
      }

      return {
        stabilityPct,
        powerStatus,
        hasOverload,
        hasUndervoltage,
        motorAWarning,
        motorBWarning,
        generatorStatus,
        generatorEfficiencyPct,
        warningMessage,
      };
    }

    _getMotorLimitWarning(voltage) {
      if (voltage > this.safeVoltageMax) return 'overload';
      if (voltage < this.safeVoltageMin) return 'undervoltage';
      return 'none';
    }
  }

  DynamoGame.PowerStabilitySystem = PowerStabilitySystem;
})(window);
