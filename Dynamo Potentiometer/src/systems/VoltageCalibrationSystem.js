/**
 * Voltage Calibration & Accuracy Evaluation System.
 * Computes dynamic Motor A / Motor B voltage distribution for a constant bus
 * and evaluates calibration accuracy, tolerance compliance, and score bonuses.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class VoltageCalibrationSystem {
    /**
     * @param {{ totalVoltage?: number, toleranceVolts?: number }} [options]
     */
    constructor(options = {}) {
      this.totalVoltage = options.totalVoltage ?? 100;
      this.toleranceVolts = options.toleranceVolts ?? 2;
    }

    /**
     * Compute constant-sum Motor A and Motor B voltages from normalized slider ratio [0..1].
     * Moving slider LEFT (0) feeds Motor A; moving RIGHT (1) feeds Motor B.
     * @param {number} sliderRatio
     * @returns {{ sliderRatio: number, voltageA: number, voltageB: number, totalVoltage: number }}
     */
    distributeVoltage(sliderRatio) {
      const clampedRatio = Math.max(0, Math.min(1, Number(sliderRatio) || 0));
      const voltageA = Math.round(this.totalVoltage * (1 - clampedRatio));
      const voltageB = this.totalVoltage - voltageA;
      return {
        sliderRatio: clampedRatio,
        voltageA,
        voltageB,
        totalVoltage: voltageA + voltageB,
      };
    }

    /**
     * Evaluate voltage accuracy against target distribution for both motors.
     * Both motors must be within toleranceVolts to be considered calibrated.
     * @param {number} voltageA
     * @param {number} voltageB
     * @param {number} targetA
     * @param {number} targetB
     * @returns {{
     *   errorA: number,
     *   errorB: number,
     *   maxError: number,
     *   accuracyPct: number,
     *   motorACorrect: boolean,
     *   motorBCorrect: boolean,
     *   isCorrect: boolean,
     *   status: 'balanced'|'warning'
     * }}
     */
    evaluate(voltageA, voltageB, targetA, targetB) {
      const errorA = Math.abs(voltageA - targetA);
      const errorB = Math.abs(voltageB - targetB);
      const maxError = Math.max(errorA, errorB);

      const motorACorrect = errorA <= this.toleranceVolts;
      const motorBCorrect = errorB <= this.toleranceVolts;
      const isCorrect = motorACorrect && motorBCorrect;

      // Accuracy percentage scales linearly from 100% at 0V error down to 0% at full bus error
      const accuracyPct = Math.max(
        0,
        Math.min(100, Math.round((1 - maxError / this.totalVoltage) * 100))
      );

      return {
        errorA,
        errorB,
        maxError,
        accuracyPct,
        motorACorrect,
        motorBCorrect,
        isCorrect,
        status: isCorrect ? 'balanced' : 'warning',
      };
    }

    /**
     * Calculate stage score based on base points and calibration accuracy.
     * @param {number} baseScore
     * @param {number} maxAccuracyBonus
     * @param {number} maxError
     * @returns {{ totalStageScore: number, accuracyBonus: number, precisionPct: number }}
     */
    computeAccuracyScore(baseScore, maxAccuracyBonus, maxError) {
      const clampedErr = Math.min(this.toleranceVolts, Math.max(0, maxError));
      const precisionRatio =
        this.toleranceVolts > 0 ? 1 - clampedErr / (this.toleranceVolts + 1) : 1;
      const accuracyBonus = Math.round(maxAccuracyBonus * precisionRatio);
      const precisionPct = Math.round((1 - clampedErr / this.totalVoltage) * 100);

      return {
        totalStageScore: baseScore + accuracyBonus,
        accuracyBonus,
        precisionPct,
      };
    }
  }

  DynamoGame.VoltageCalibrationSystem = VoltageCalibrationSystem;
})(window);
