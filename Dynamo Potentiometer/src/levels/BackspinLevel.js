/**
 * Environment & Telemetry Model for Level 4: Backspin Crisis (Phase 21/30).
 * Establishes the dramatic penstock reverse-flow chamber, reverse-spinning flywheel & turbine rotor,
 * Backspin Torque meter, rotation direction telemetry, and dangerous reverse-torque warning state.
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
      this.sliderRatio = this.cfg.DEFAULT_SLIDER_RATIO ?? 0.62;
      this.visualSliderRatio = this.sliderRatio;
      this.sliderVelocity = 0;

      const tCfg = this.cfg.TORQUE || {};
      this.waveClock = 0.6;
      this.rawBackflowTorque = tCfg.INITIAL_RAW_TORQUE ?? 68;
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

      this.introOpen = true;
      this.tutorialVisible = true;
      this.status = 'intro'; // 'intro' | 'playing'

      this.bannerText = '';
      this.bannerTone = 'info';
      this.bannerTimer = 0;
      this._warnAudioCooldown = 0;
      this._lastReportedSec = 0;

      this._recomputePhysics();
    }

    beginMission() {
      if (this.status !== 'intro') return;
      this.introOpen = false;
      this.status = 'playing';

      this.storage.saveLevelProgress(4, {
        visited: true,
        phase: '21/30',
        lastScore: this.score,
      });

      this._recomputePhysics();
      this.bannerText = 'BACKSPIN CRISIS MONITORING ACTIVE — MONITOR REVERSE TORQUE & DIRECTION!';
      this.bannerTone = this.torqueStatus === 'danger' ? 'danger' : 'info';
      this.bannerTimer = 2.6;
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

    /**
     * Trigger a backflow surge pulse so players/testers can inspect dangerous reverse torque warnings cleanly.
     */
    triggerSurgePulse() {
      if (this.status !== 'playing') return false;
      const tCfg = this.cfg.TORQUE || {};
      this.surgePulseBonus = tCfg.SURGE_PULSE_BOOST ?? 28;
      this._recomputePhysics();
      this.audio.playFogWarningBeep();
      this.bannerText = `DANGER: PENSTOCK BACKFLOW SURGE! REVERSE TORQUE AT ${Math.round(this.reverseTorquePct)}%`;
      this.bannerTone = 'danger';
      this.bannerTimer = 2.4;
      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      return true;
    }

    toggleTutorial() {
      this.tutorialVisible = !this.tutorialVisible;
    }

    _recomputePhysics() {
      const tCfg = this.cfg.TORQUE || {};
      // Counter-torque grows as potentiometer moves left (toward higher Voltage A braking excitation)
      this.voltageA = Math.round((1 - this.sliderRatio) * this.totalVoltage);
      this.voltageB = this.totalVoltage - this.voltageA;

      const counterEffect = (this.voltageA / this.totalVoltage) * (tCfg.POTENTIOMETER_COUNTER_MAX ?? 76);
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

      const dangerThresh = tCfg.DANGER_THRESHOLD ?? 78;
      const warnThresh = tCfg.WARNING_THRESHOLD ?? 60;
      this.torqueStatus =
        this.reverseTorquePct >= dangerThresh
          ? 'danger'
          : this.reverseTorquePct >= warnThresh
            ? 'warning'
            : 'safe';

      this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
    }

    getTelemetrySnapshot() {
      return {
        levelId: 4,
        voltageA: this.voltageA,
        voltageB: this.voltageB,
        reverseTorquePct: this.reverseTorquePct,
        rawBackflowTorque: Math.round(this.rawBackflowTorque + this.surgePulseBonus),
        rotationDirection: this.rotationDirection,
        isReverseSpin: this.rotationDirection === 'REVERSE',
        rotorRpm: this.rotorRpm,
        torqueStatus: this.torqueStatus,
        isTorqueDangerous: this.torqueStatus === 'danger',
        score: this.score,
        bestScore: this.bestScore,
        status: this.status,
      };
    }

    getDirectionHint() {
      if (this.torqueStatus === 'danger') {
        return `DANGER: REVERSE TORQUE ${this.reverseTorquePct}%! Slide Left (A / ←) to counter backspin!`;
      }
      if (this.rotationDirection === 'REVERSE') {
        return `TURBINE SPINNING REVERSE (⟲ ${this.rotorRpm} RPM) — Increase Counter-Torque (A / ←) or test surge [SPACE].`;
      }
      return `FORWARD ROTATION RESTORED (⟳ +${this.rotorRpm} RPM) — Backspin torque under safe control!`;
    }

    update(dt, options = {}) {
      const smooth = 1 - Math.exp(-22 * dt);
      this.visualSliderRatio = Math.max(
        0,
        Math.min(1, this.visualSliderRatio + (this.sliderRatio - this.visualSliderRatio) * smooth)
      );
      this.sliderVelocity = Math.max(0, this.sliderVelocity - dt * 6);

      // Animate turbine & central flywheel in REVERSE (negative angle delta = counter-clockwise!) or FORWARD (positive!)
      const dirSign = this.rotationDirection === 'REVERSE' ? -1 : 1;
      const spinSpeed = 1.6 + (Math.abs(this.rotorRpm) / (this.cfg.NOMINAL_RPM ?? 720)) * 4.4;
      this.turbineAngle = (this.turbineAngle + dirSign * spinSpeed * dt) % (Math.PI * 2);
      this.generatorAngle = (this.generatorAngle + dirSign * spinSpeed * 1.25 * dt) % (Math.PI * 2);
      this.flywheelAngle =
        (this.flywheelAngle + dirSign * (spinSpeed * 0.92 + this.sliderVelocity * 1.8) * dt) %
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
      this._warnAudioCooldown = Math.max(0, this._warnAudioCooldown - dt);

      const tCfg = this.cfg.TORQUE || {};
      this.waveClock += dt * (tCfg.WAVE_SPEED ?? 0.85);
      const mid = tCfg.BASE_WAVE_MID ?? 64;
      const amp = tCfg.WAVE_AMPLITUDE ?? 22;
      this.rawBackflowTorque =
        mid + amp * Math.sin(this.waveClock) + Math.sin(this.waveClock * 1.9 + 0.7) * 8;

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

      if (prevStatus !== 'danger' && this.torqueStatus === 'danger' && this._warnAudioCooldown === 0) {
        this.audio.playFogWarningBeep();
        this._warnAudioCooldown = 3.2;
        this.bannerText = `DANGER: CRITICAL BACKSPIN TORQUE (${this.reverseTorquePct}%) — REVERSE OVERSPEED!`;
        this.bannerTone = 'danger';
        this.bannerTimer = 2.4;
      } else if (prevDir !== this.rotationDirection) {
        this.bannerText =
          this.rotationDirection === 'FORWARD'
            ? 'FORWARD ROTATION (⟳) ENGAGED — REVERSE TORQUE SUPPRESSED'
            : 'TURBINE REVERSED (⟲) — PENSTOCK BACKSPIN ACTIVE!';
        this.bannerTone = this.rotationDirection === 'FORWARD' ? 'success' : 'danger';
        this.bannerTimer = 2.0;
      }

      const ceilSec = Math.floor(this.elapsedTime);
      if (
        ceilSec !== this._lastReportedSec ||
        prevTorque !== this.reverseTorquePct ||
        prevStatus !== this.torqueStatus ||
        prevDir !== this.rotationDirection
      ) {
        this._lastReportedSec = ceilSec;
        this.eventBus.emit('backspin:telemetryUpdated', this.getTelemetrySnapshot());
      }
    }
  }

  DynamoGame.BackspinLevel = BackspinLevel;
})(window);
