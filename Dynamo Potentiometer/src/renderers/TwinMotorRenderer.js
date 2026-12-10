/**
 * 2D Canvas renderer and dual-slider interaction handler for Level 2: Twin Motor Challenge.
 * Draws independent Motor A & Motor B consoles with separate voltage meters and sliders,
 * a central Motor Synchronization Meter with live dual-phase oscilloscope,
 * balanced/unbalanced indicators, and a toggleable Level 2 tutorial guide.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  const COLORS = Object.freeze({
    green: '#22c55e',
    greenLight: '#86efac',
    greenSoft: 'rgba(34, 197, 94, 0.2)',
    red: '#ef4444',
    redLight: '#fca5a5',
    redSoft: 'rgba(239, 68, 68, 0.18)',
    amber: '#f59e0b',
    amberLight: '#fde68a',
    amberSoft: 'rgba(245, 158, 11, 0.2)',
    cyan: '#22d3ee',
  });

  class TwinMotorRenderer {
    /**
     * @param {DynamoGame.TwinMotorLevel} level
     */
    constructor(level) {
      this.level = level;
      this.time = 0;

      // Independent slider tracks and fine buttons for Motor A (left) and Motor B (right)
      this.trackA = { x: 80, y: 462, w: 304, h: 16 };
      this.minusABtn = { x: 80, y: 504, w: 66, h: 34 };
      this.plusABtn = { x: 318, y: 504, w: 66, h: 34 };
      this.coolABtn = { x: 278, y: 374, w: 114, h: 36 };

      this.trackB = { x: 896, y: 462, w: 304, h: 16 };
      this.minusBBtn = { x: 896, y: 504, w: 66, h: 34 };
      this.plusBBtn = { x: 1134, y: 504, w: 66, h: 34 };
      this.coolBBtn = { x: 1094, y: 374, w: 114, h: 36 };

      this.emergencyCoolBtn = { x: 470, y: 404, w: 166, h: 34 };
      this.emergencySyncBtn = { x: 644, y: 404, w: 166, h: 34 };
      this.tutorialBtn = { x: 1052, y: 16, w: 196, h: 58 };

      this.draggingTarget = null; // 'A' | 'B' | null
      this.hoveringSlider = null; // 'A' | 'B' | null
      this.hoveredButton = null; // 'minusA' | 'plusA' | 'coolA' | 'minusB' | 'plusB' | 'coolB' | 'emergencyCool' | 'emergencySync' | 'tutorial' | null
      this.coolingParticles = [];
      this._particleAccum = 0;
    }

    update(dt) {
      this.time += dt;
      this._updateCoolingParticles(dt);
    }

    _updateCoolingParticles(dt) {
      for (let i = this.coolingParticles.length - 1; i >= 0; i--) {
        const p = this.coolingParticles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) {
          this.coolingParticles.splice(i, 1);
        }
      }

      if (this.level.status !== 'playing') return;
      const thermal = this.level.thermalState || this.level.thermalSystem.getSnapshot();
      this._particleAccum += dt;
      if (this._particleAccum < 0.045) return;
      this._particleAccum = 0;

      ['A', 'B'].forEach((which) => {
        const m = thermal[which];
        if (!m || !m.coolingActive || this.coolingParticles.length >= 90) return;
        const count = thermal.emergencyActive ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const fanX = which === 'A' ? 116 : 1164;
          const dir = which === 'A' ? 1 : -1;
          const speed = (thermal.emergencyActive ? 165 : 115) + ((this.coolingParticles.length * 13) % 45);
          const jitterY = (((this.time * 97 + k * 29 + this.coolingParticles.length * 17) % 36) - 18);
          this.coolingParticles.push({
            which,
            x: fanX + dir * 24,
            y: 206 + jitterY,
            vx: dir * speed,
            vy: jitterY * 0.35,
            r: thermal.emergencyActive ? 3.2 : 2.3,
            life: 0.95,
            maxLife: 0.95,
          });
        }
      });
    }

    getThumbCenter(which) {
      const track = which === 'A' ? this.trackA : this.trackB;
      const volts = which === 'A' ? this.level.visualVoltageA : this.level.visualVoltageB;
      const ratio = Math.max(0, Math.min(1, volts / this.level.maxVoltage));
      return {
        x: track.x + ratio * track.w,
        y: track.y + track.h / 2,
      };
    }

    handlePointerDown(pt) {
      if (this._pointInRect(pt, this.tutorialBtn)) {
        this.level.toggleTutorial();
        return true;
      }

      if (this.level.status !== 'playing') return false;

      if (this._pointInRect(pt, this.minusABtn)) {
        this.level.nudgeVoltageA(-this.level.cfg.SLIDER_STEP_VOLTS);
        return true;
      }
      if (this._pointInRect(pt, this.plusABtn)) {
        this.level.nudgeVoltageA(this.level.cfg.SLIDER_STEP_VOLTS);
        return true;
      }
      if (this._pointInRect(pt, this.minusBBtn)) {
        this.level.nudgeVoltageB(-this.level.cfg.SLIDER_STEP_VOLTS);
        return true;
      }
      if (this._pointInRect(pt, this.plusBBtn)) {
        this.level.nudgeVoltageB(this.level.cfg.SLIDER_STEP_VOLTS);
        return true;
      }
      if (this._pointInRect(pt, this.coolABtn)) {
        this.level.coolMotorA();
        return true;
      }
      if (this._pointInRect(pt, this.coolBBtn)) {
        this.level.coolMotorB();
        return true;
      }
      if (this._pointInRect(pt, this.emergencyCoolBtn)) {
        this.level.triggerEmergencyCooling();
        return true;
      }
      if (this._pointInRect(pt, this.emergencySyncBtn)) {
        this.level.triggerEmergencySync();
        return true;
      }

      if (this._inSliderHitArea(pt, this.trackA)) {
        this.draggingTarget = 'A';
        this._updateSliderFromX('A', pt.x);
        return true;
      }
      if (this._inSliderHitArea(pt, this.trackB)) {
        this.draggingTarget = 'B';
        this._updateSliderFromX('B', pt.x);
        return true;
      }

      return false;
    }

    handlePointerMove(pt) {
      const hitA = this._inSliderHitArea(pt, this.trackA);
      const hitB = this._inSliderHitArea(pt, this.trackB);
      this.hoveringSlider = this.level.status === 'playing' ? (hitA ? 'A' : hitB ? 'B' : null) : null;

      if (this._pointInRect(pt, this.tutorialBtn)) {
        this.hoveredButton = 'tutorial';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.minusABtn)) {
        this.hoveredButton = 'minusA';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.plusABtn)) {
        this.hoveredButton = 'plusA';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.minusBBtn)) {
        this.hoveredButton = 'minusB';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.plusBBtn)) {
        this.hoveredButton = 'plusB';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.coolABtn)) {
        this.hoveredButton = 'coolA';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.coolBBtn)) {
        this.hoveredButton = 'coolB';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.emergencyCoolBtn)) {
        this.hoveredButton = 'emergencyCool';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.emergencySyncBtn)) {
        this.hoveredButton = 'emergencySync';
      } else {
        this.hoveredButton = null;
      }

      if (this.draggingTarget) {
        this._updateSliderFromX(this.draggingTarget, pt.x);
      }
    }

    handlePointerUp() {
      this.draggingTarget = null;
    }

    handleWheel(evt) {
      if (this.level.status !== 'playing') return false;
      const boxA = { x: 48, y: 94, w: 368, h: 468 };
      const boxB = { x: 864, y: 94, w: 368, h: 468 };
      const step = evt.deltaY < 0 ? 2 : -2;

      if (this._pointInRect(evt, boxA)) {
        this.level.nudgeVoltageA(step);
        return true;
      }
      if (this._pointInRect(evt, boxB)) {
        this.level.nudgeVoltageB(step);
        return true;
      }
      return false;
    }

    _inSliderHitArea(pt, track) {
      return this._pointInRect(pt, {
        x: track.x - 18,
        y: track.y - 24,
        w: track.w + 36,
        h: 64,
      });
    }

    _updateSliderFromX(which, px) {
      const track = which === 'A' ? this.trackA : this.trackB;
      const clampedX = Math.max(track.x, Math.min(track.x + track.w, px));
      const volts = Math.round(((clampedX - track.x) / track.w) * this.level.maxVoltage);
      if (which === 'A') {
        this.level.setVoltageA(volts);
      } else {
        this.level.setVoltageB(volts);
      }
    }

    _pointInRect(pt, r) {
      return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
    }

    render(ctx) {
      const P = DynamoGame.CONFIG.PALETTE;
      const stage = this.level.getCurrentStage();
      const sync = this.level.syncState;
      const thermal = this.level.thermalState || this.level.thermalSystem.getSnapshot();
      const syncFail = this.level.syncFailureState || this.level.syncFailureSystem.getSnapshot();

      // Subtle atmospheric dim for crisp instrumentation contrast
      ctx.save();
      ctx.fillStyle = 'rgba(12, 10, 9, 0.28)';
      ctx.fillRect(0, 0, DynamoGame.CONFIG.LOGICAL_WIDTH, DynamoGame.CONFIG.LOGICAL_HEIGHT);
      ctx.restore();

      this._drawTopCards(ctx, P, sync);
      this._drawSyncConduits(ctx, sync);

      // Left: Independent Motor A Console
      this._drawMotorConsole(ctx, {
        which: 'A',
        x: 48,
        y: 94,
        w: 368,
        h: 468,
        title: 'MOTOR A (INDEPENDENT)',
        subtitle: 'NORTH BAY PELTON DRIVE',
        keyHint: 'KEYS: A / D',
        voltage: this.level.voltageA,
        target: stage.targetA,
        error: sync.errorA,
        isBalanced: sync.motorABalanced,
        motorThermal: thermal.A,
        motorRpm: syncFail.visualRpmA,
        slipActive: syncFail.phase === 'active' && syncFail.affectedMotor === 'A',
        speedBalanced: syncFail.isSpeedBalanced,
        coolKey: 'Q',
        rotorAngle: this.level.rotorAAngle,
        track: this.trackA,
        minusBtn: this.minusABtn,
        plusBtn: this.plusABtn,
        coolBtn: this.coolABtn,
        minusHover: this.hoveredButton === 'minusA',
        plusHover: this.hoveredButton === 'plusA',
        coolHover: this.hoveredButton === 'coolA',
        accent: COLORS.cyan,
        P,
      });

      // Center: Twin-Motor Synchronization Console
      this._drawSynchronizationConsole(ctx, P, stage, sync, thermal, syncFail);

      // Right: Independent Motor B Console
      this._drawMotorConsole(ctx, {
        which: 'B',
        x: 864,
        y: 94,
        w: 368,
        h: 468,
        title: 'MOTOR B (INDEPENDENT)',
        subtitle: 'SOUTH BAY PELTON DRIVE',
        keyHint: 'KEYS: ← / →',
        voltage: this.level.voltageB,
        target: stage.targetB,
        error: sync.errorB,
        isBalanced: sync.motorBBalanced,
        motorThermal: thermal.B,
        motorRpm: syncFail.visualRpmB,
        slipActive: syncFail.phase === 'active' && syncFail.affectedMotor === 'B',
        speedBalanced: syncFail.isSpeedBalanced,
        coolKey: 'E',
        rotorAngle: this.level.rotorBAngle,
        track: this.trackB,
        minusBtn: this.minusBBtn,
        plusBtn: this.plusBBtn,
        coolBtn: this.coolBBtn,
        minusHover: this.hoveredButton === 'minusB',
        plusHover: this.hoveredButton === 'plusB',
        coolHover: this.hoveredButton === 'coolB',
        accent: COLORS.amber,
        P,
      });

      if (this.level.stageBannerTimer > 0) {
        this._drawStageBanner(ctx);
      }

      if (this.level.tutorialVisible) {
        this._drawTutorialBanner(ctx, P);
      }
    }

    _drawTopCards(ctx, P, sync) {
      // 1. Score & Best Card
      this._drawCardShell(ctx, 32, 16, 224, 58, COLORS.amber);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 2 SCORE', 46, 35);

      ctx.fillStyle = COLORS.amberLight;
      ctx.textAlign = 'right';
      ctx.fillText(`BEST ${String(this.level.bestScore).padStart(4, '0')}`, 242, 35);

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 23px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(this.level.score).padStart(4, '0'), 46, 62);

      // 2. Twin-Motor Challenge Progress Card
      const syncColor =
        sync.syncStatus === 'synchronized'
          ? COLORS.green
          : sync.syncStatus === 'drifting'
            ? COLORS.amber
            : COLORS.red;
      // 2. Twin-Motor Challenge Progress Card (Standard 1-5 or Final Challenge 1-5 + Timer)
      const isFinal = Boolean(this.level.isFinalChallenge);
      const cardBorder = isFinal
        ? this.level.isLowTimeWarning()
          ? COLORS.red
          : COLORS.cyan
        : syncColor;
      this._drawCardShell(ctx, 272, 16, 528, 58, cardBorder);

      const completed = isFinal ? this.level.getFinalCompletedCount() : this.level.getCompletedCount();
      const activeStages = isFinal ? this.level.finalStages : this.level.stages;
      const total = activeStages.length;
      const currentIdx = isFinal ? this.level.finalStageIndex : this.level.stageIndex;
      const activeNum = Math.min(total, currentIdx + 1);

      ctx.fillStyle = isFinal ? COLORS.cyan : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        isFinal
          ? `FINAL CHALLENGE ${activeNum}/${total} (${completed}/${total} DONE)`
          : `BALANCING TASK ${activeNum}/${total} (${completed}/${total} DONE)`,
        288,
        34
      );

      const busWarning = Boolean(this.level.limitClamped) || sync.atCombinedLimit;
      const rightLabel = isFinal
        ? `TIME: ${Math.ceil(this.level.finalTimeRemaining)}s  •  BUS: ${sync.combinedVoltage}/${sync.maxCombinedVoltage}V`
        : `COMBINED BUS: ${sync.combinedVoltage}/${sync.maxCombinedVoltage} V MAX`;
      ctx.fillStyle = isFinal && this.level.isLowTimeWarning()
        ? COLORS.redLight
        : busWarning
          ? COLORS.redLight
          : sync.combinedVoltage >= sync.maxCombinedVoltage - 10
            ? COLORS.amberLight
            : COLORS.cyan;
      ctx.textAlign = 'right';
      ctx.fillText(rightLabel, 784, 34);

      const segGap = 10;
      const segW = Math.floor((496 - (total - 1) * segGap) / total);
      for (let i = 0; i < total; i++) {
        const sx = 288 + i * (segW + segGap);
        const sy = 45;
        const isDone = i < completed;
        const isCurrent = i === currentIdx && this.level.status !== 'completed';
        ctx.fillStyle = isDone
          ? isFinal
            ? COLORS.cyan
            : COLORS.green
          : isCurrent
            ? sync.bothBalanced
              ? COLORS.greenSoft
              : COLORS.amberSoft
            : '#221c18';
        this._roundRect(ctx, sx, sy, segW, 14, 4);
        ctx.fill();
        if (isCurrent) {
          ctx.strokeStyle = cardBorder;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // 3. Real-Time Voltage / Temp / Sync Warning Card
      const thermal = this.level.thermalState || this.level.thermalSystem.getSnapshot();
      const syncFail = this.level.syncFailureState || this.level.syncFailureSystem.getSnapshot();
      const voltWarn = !sync.bothBalanced || busWarning;
      const tempWarn = Boolean(thermal.anyWarning || thermal.anyCritical);
      const syncWarn = Boolean(syncFail.isCriticallyUnstable || syncFail.phase === 'active' || syncFail.phase === 'warning');
      const statusBorderCol = thermal.anyCritical || syncFail.isCriticallyUnstable
        ? COLORS.red
        : tempWarn || syncWarn
          ? COLORS.amber
          : syncColor;
      this._drawCardShell(ctx, 816, 16, 220, 58, statusBorderCol);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(isFinal ? 'FINAL MONITOR' : 'STATION STATUS', 832, 35);

      // Dedicated V (Voltage), T (Temp), S (Sync) compact warning chips
      const chips = [
        { k: 'V', x: 966, bad: busWarning, warn: voltWarn },
        { k: 'T', x: 988, bad: Boolean(thermal.anyCritical), warn: tempWarn },
        { k: 'S', x: 1010, bad: Boolean(syncFail.isCriticallyUnstable), warn: syncWarn },
      ];
      chips.forEach((chip) => {
        ctx.fillStyle = chip.bad ? COLORS.redSoft : chip.warn ? COLORS.amberSoft : COLORS.greenSoft;
        this._roundRect(ctx, chip.x - 8, 22, 18, 16, 4);
        ctx.fill();
        ctx.strokeStyle = chip.bad ? COLORS.red : chip.warn ? COLORS.amber : COLORS.green;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = chip.bad ? COLORS.redLight : chip.warn ? COLORS.amberLight : COLORS.greenLight;
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(chip.k, chip.x + 1, 33);
      });
      ctx.textAlign = 'left';

      ctx.fillStyle = thermal.anyCritical || syncFail.isCriticallyUnstable
        ? COLORS.redLight
        : thermal.anyWarning || syncFail.phase === 'active' || syncFail.phase === 'warning'
          ? COLORS.amberLight
          : sync.syncStatus === 'synchronized'
            ? COLORS.greenLight
            : sync.syncStatus === 'drifting'
              ? COLORS.amberLight
              : COLORS.redLight;
      ctx.font = 'bold 17px Consolas, monospace';
      const label = syncFail.isCriticallyUnstable
        ? `SYNC FAIL ${syncFail.criticalCountdown.toFixed(1)}s`
        : thermal.anyCritical
          ? 'MOTOR OVERLOAD!'
          : syncFail.phase === 'active'
            ? `SPEED SLIP (${syncFail.affectedMotor})`
            : syncFail.phase === 'warning'
              ? 'DRIFT WARNING'
              : thermal.anyWarning
                ? 'OVERHEAT WARN'
                : sync.syncStatus === 'synchronized'
                  ? 'SYNCHRONIZED'
                  : sync.syncStatus === 'drifting'
                    ? 'PHASE DRIFT'
                    : 'DESYNCHRONIZED';
      ctx.fillText(label, 832, 60);

      // 4. Tutorial Toggle Button
      const tb = this.tutorialBtn;
      const tbHover = this.hoveredButton === 'tutorial';
      this._drawCardShell(ctx, tb.x, tb.y, tb.w, tb.h, tbHover ? COLORS.cyan : '#594637');
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LEVEL 2 GUIDE', tb.x + tb.w / 2, tb.y + 21);
      ctx.fillStyle = this.level.tutorialVisible ? COLORS.amberLight : P.textLight;
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(this.level.tutorialVisible ? 'HIDE TIP ▲' : 'SHOW TIP ▼', tb.x + tb.w / 2, tb.y + 44);
    }

    _drawSyncConduits(ctx, sync) {
      const leftCol = sync.motorABalanced ? COLORS.green : COLORS.cyan;
      const rightCol = sync.motorBBalanced ? COLORS.green : COLORS.amber;

      ctx.save();
      ctx.strokeStyle = '#332820';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(416, 232);
      ctx.lineTo(442, 232);
      ctx.moveTo(838, 232);
      ctx.lineTo(864, 232);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.setLineDash([8, 10]);
      ctx.strokeStyle = leftCol;
      ctx.lineDashOffset = -this.time * 48;
      ctx.beginPath();
      ctx.moveTo(412, 232);
      ctx.lineTo(446, 232);
      ctx.stroke();

      ctx.strokeStyle = rightCol;
      ctx.lineDashOffset = this.time * 48;
      ctx.beginPath();
      ctx.moveTo(834, 232);
      ctx.lineTo(868, 232);
      ctx.stroke();
      ctx.restore();
    }

    _drawMotorConsole(ctx, cfg) {
      const {
        which,
        x,
        y,
        w,
        h,
        title,
        subtitle,
        keyHint,
        voltage,
        target,
        error,
        isBalanced,
        motorThermal,
        motorRpm,
        slipActive,
        speedBalanced,
        coolKey,
        rotorAngle,
        track,
        minusBtn,
        plusBtn,
        coolBtn,
        minusHover,
        plusHover,
        coolHover,
        accent,
        P,
      } = cfg;

      const isCrit = Boolean(motorThermal?.isCritical);
      const isWarn = Boolean(motorThermal?.isOverheating && !isCrit);
      const isCooling = Boolean(motorThermal?.coolingActive);
      const borderCol = isCrit ? COLORS.red : isWarn ? COLORS.amber : isBalanced ? COLORS.green : COLORS.red;
      const stateTextCol = isCrit ? COLORS.redLight : isBalanced ? COLORS.greenLight : COLORS.redLight;
      const pulse = 0.6 + 0.4 * Math.sin(this.time * (isCrit ? 11 : 5));

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      // Top accent strip
      ctx.fillStyle = isCrit ? COLORS.red : isWarn ? COLORS.amber : isBalanced ? COLORS.green : accent;
      ctx.fillRect(x + 22, y + 2, w - 44, 3);

      // Title & Balanced/Thermal Indicator Pill
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, x + 20, y + 32);

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(subtitle, x + 20, y + 49);

      const pillW = 114;
      const pillX = x + w - pillW - 18;
      ctx.fillStyle = isCrit
        ? `rgba(239, 68, 68, ${0.22 + 0.14 * pulse})`
        : isWarn
          ? COLORS.amberSoft
          : isBalanced
            ? COLORS.greenSoft
            : COLORS.redSoft;
      this._roundRect(ctx, pillX, y + 18, pillW, 24, 5);
      ctx.fill();
      ctx.strokeStyle = isCrit ? COLORS.red : isWarn ? COLORS.amber : borderCol;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = isCrit ? COLORS.redLight : isWarn ? COLORS.amberLight : stateTextCol;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      const pillLabel = isCrit
        ? 'OVERLOAD!'
        : isWarn
          ? 'OVERHEAT'
          : isBalanced
            ? 'BALANCED'
            : `UNBALANCED ±${error}V`;
      ctx.fillText(pillLabel, pillX + pillW / 2, y + 34);

      // Rotating Pelton Electric Motor Assembly + Animated Cooling Fan
      const isEmerg = Boolean(this.level.thermalState?.emergencyActive);
      const fanX = which === 'A' ? x + 68 : x + w - 68;
      const fanY = y + 112;
      const fanR = 26;
      const rcx = which === 'A' ? x + w / 2 + 28 : x + w / 2 - 28;
      const rcy = y + 114;
      const radius = 44;

      // Cooling Fan Shroud & Spinning Blades
      ctx.save();
      ctx.beginPath();
      ctx.arc(fanX, fanY, fanR + 5, 0, Math.PI * 2);
      ctx.fillStyle = isCooling ? 'rgba(34, 211, 238, 0.16)' : '#120f0d';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = isCooling ? COLORS.cyan : '#3f3127';
      ctx.stroke();

      ctx.save();
      ctx.translate(fanX, fanY);
      ctx.rotate(motorThermal ? motorThermal.fanAngle : this.time);
      for (let b = 0; b < 5; b++) {
        ctx.save();
        ctx.rotate((b * Math.PI * 2) / 5);
        ctx.fillStyle = isCooling ? '#38bdf8' : '#574639';
        this._roundRect(ctx, -3, -fanR + 3, 6, fanR - 6, 3);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = isCooling ? '#cffafe' : '#2e241d';
      ctx.fill();
      ctx.restore();

      // Cooling status badge under fan
      const fanStatusLabel = isEmerg
        ? 'EMERG COOL'
        : motorThermal?.fanActive
          ? 'FAN: ACTIVE'
          : !motorThermal?.coolReady
            ? 'LOW ENERGY'
            : 'FAN: STANDBY';
      ctx.fillStyle = isCooling
        ? COLORS.cyan
        : !motorThermal?.coolReady
          ? COLORS.amberLight
          : P.textMuted;
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(fanStatusLabel, fanX, fanY + 41);

      // Animated blue airflow streamlines when cooling is active
      if (isCooling) {
        const flowDir = which === 'A' ? 1 : -1;
        const startX = fanX + flowDir * (fanR + 6);
        const endX = rcx - flowDir * (radius + 6);
        ctx.strokeStyle = isEmerg ? 'rgba(103, 232, 249, 0.85)' : 'rgba(56, 189, 248, 0.68)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 7]);
        ctx.lineDashOffset = -flowDir * this.time * (isEmerg ? 75 : 50);
        [-12, 0, 12].forEach((dy) => {
          ctx.beginPath();
          ctx.moveTo(startX, fanY + dy);
          ctx.lineTo(endX, rcy + dy * 0.7);
          ctx.stroke();
        });
        ctx.setLineDash([]);
      }
      ctx.restore();

      // Blue Cooling Mist Particles
      this.coolingParticles.forEach((p) => {
        if (p.which !== which) return;
        const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(103, 232, 249, ${(0.75 * alpha).toFixed(2)})`;
        ctx.fill();
      });

      ctx.beginPath();
      ctx.arc(rcx, rcy, radius + 15, 0, Math.PI * 2);
      ctx.fillStyle = isCrit
        ? `rgba(239, 68, 68, ${0.28 * pulse})`
        : isCooling
          ? `rgba(34, 211, 238, ${0.26 * pulse})`
          : isWarn
            ? `rgba(245, 158, 11, ${0.2 * pulse})`
            : isBalanced
              ? `rgba(34, 197, 94, ${0.12 * pulse})`
              : `rgba(239, 68, 68, ${0.1 * pulse})`;
      ctx.fill();

      // Animated heat sparks when overheating/critical, or cryo mist ring when cooling
      if (isCrit || isWarn) {
        const sparkCount = isCrit ? 6 : 3;
        for (let s = 0; s < sparkCount; s++) {
          const ang = this.time * (isCrit ? 4.2 : 2.1) + (s * Math.PI * 2) / sparkCount;
          const dist = radius + 8 + ((this.time * 18 + s * 7) % 10);
          ctx.beginPath();
          ctx.arc(rcx + Math.cos(ang) * dist, rcy + Math.sin(ang) * dist, isCrit ? 3 : 2, 0, Math.PI * 2);
          ctx.fillStyle = isCrit ? '#fb7185' : '#fbbf24';
          ctx.fill();
        }
      } else if (isCooling) {
        ctx.beginPath();
        ctx.arc(rcx, rcy, radius + 12, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.beginPath();
      ctx.arc(rcx, rcy, radius + 8, 0, Math.PI * 2);
      ctx.fillStyle = '#120f0d';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = isCrit ? COLORS.red : isCooling ? COLORS.cyan : isWarn ? COLORS.amber : borderCol;
      ctx.stroke();

      // Copper poles
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.translate(rcx, rcy);
        ctx.rotate((i * Math.PI) / 4);
        ctx.fillStyle = isCrit ? '#f87171' : '#c26b38';
        ctx.fillRect(-4, -radius - 4, 8, 10);
        ctx.restore();
      }

      // Spinning Rotor
      ctx.save();
      ctx.translate(rcx, rcy);
      ctx.rotate(rotorAngle);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = i % 2 === 0 ? '#5c4b3e' : '#3d3129';
        this._roundRect(ctx, -5, -radius + 8, 10, radius - 12, 3);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fillStyle = isCrit ? '#7f1d1d' : isBalanced ? '#14532d' : '#261a14';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isCrit ? COLORS.red : isBalanced ? COLORS.green : accent;
      ctx.stroke();
      ctx.restore();

      // Separate Voltage Meter Readout Box
      const boxY = y + 178;
      ctx.fillStyle = '#0d0b0a';
      this._roundRect(ctx, x + 20, boxY, w - 40, 58, 8);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`MOTOR ${which}`, x + 32, boxY + 18);
      ctx.fillStyle = isBalanced ? COLORS.greenLight : COLORS.redLight;
      ctx.font = 'bold 23px Consolas, monospace';
      ctx.fillText(`${voltage} V`, x + 32, boxY + 46);

      // Independent Rotation Speed (RPM) Indicator in Center of Readout Box
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(slipActive ? 'SLIP RPM!' : 'ROTOR RPM', x + w / 2, boxY + 18);
      ctx.fillStyle = slipActive
        ? COLORS.redLight
        : speedBalanced
          ? COLORS.cyan
          : COLORS.amberLight;
      ctx.font = 'bold 20px Consolas, monospace';
      ctx.fillText(`${motorRpm ?? 1500}`, x + w / 2, boxY + 45);

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('TARGET', x + w - 32, boxY + 18);
      ctx.fillStyle = COLORS.amberLight;
      ctx.font = 'bold 21px Consolas, monospace';
      ctx.fillText(`${target} V`, x + w - 32, boxY + 45);

      // Voltage Meter Bar (0..100V)
      const barX = x + 24;
      const barY = y + 244;
      const barW = w - 48;
      const barH = 14;
      ctx.fillStyle = '#0f0c0b';
      this._roundRect(ctx, barX, barY, barW, barH, 5);
      ctx.fill();
      ctx.strokeStyle = '#3b2e25';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const fillW = Math.max(0, Math.min(barW, (voltage / this.level.maxVoltage) * barW));
      ctx.fillStyle = isBalanced ? COLORS.green : accent;
      this._roundRect(ctx, barX + 2, barY + 2, Math.max(0, fillW - 4), barH - 4, 3);
      ctx.fill();

      const targetX = barX + (target / this.level.maxVoltage) * barW;
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(targetX - 2, barY - 3, 4, barH + 6);

      // Individual Temperature Gauge + Cooling Vent Control
      const tempY = y + 270;
      const tempX = x + 22;
      const tempW = 200;
      const tempC = motorThermal ? motorThermal.tempRounded : 32;
      const tempCol = isCrit ? COLORS.red : isWarn ? COLORS.amber : isCooling ? COLORS.cyan : COLORS.green;

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`MOTOR ${which} TEMP`, tempX, tempY + 11);

      ctx.fillStyle = isCrit ? COLORS.redLight : isWarn ? COLORS.amberLight : COLORS.greenLight;
      ctx.textAlign = 'right';
      ctx.fillText(
        isCrit ? `${tempC}°C OVERLOAD` : isWarn ? `${tempC}°C HOT` : `${tempC}°C SAFE`,
        tempX + tempW,
        tempY + 11
      );

      // Thermometer bar
      const thBarY = tempY + 18;
      const thBarH = 14;
      ctx.fillStyle = '#0f0c0b';
      this._roundRect(ctx, tempX, thBarY, tempW, thBarH, 4);
      ctx.fill();
      ctx.strokeStyle = isCrit ? COLORS.red : isWarn ? COLORS.amber : '#3b2e25';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const tempRatio = motorThermal ? motorThermal.ratio : 0.1;
      const tempFillW = Math.max(4, Math.min(tempW - 4, (tempW - 4) * tempRatio));
      ctx.fillStyle = tempCol;
      this._roundRect(ctx, tempX + 2, thBarY + 2, tempFillW, thBarH - 4, 3);
      ctx.fill();

      // Warning & Critical temperature tick markers on bar
      const thermalCfg = this.level.cfg.THERMAL;
      const span = thermalCfg.MAX_TEMP_C - thermalCfg.MIN_TEMP_C;
      const warnX = tempX + ((thermalCfg.WARNING_TEMP_C - thermalCfg.MIN_TEMP_C) / span) * tempW;
      const critX = tempX + ((thermalCfg.CRITICAL_TEMP_C - thermalCfg.MIN_TEMP_C) / span) * tempW;
      ctx.fillStyle = COLORS.amberLight;
      ctx.fillRect(warnX, thBarY - 2, 2, thBarH + 4);
      ctx.fillStyle = COLORS.redLight;
      ctx.fillRect(critX, thBarY - 2, 2, thBarH + 4);

      ctx.fillStyle = motorThermal?.isOverVoltage ? COLORS.redLight : P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        motorThermal?.isOverVoltage
          ? `OVER SAFE RANGE (>${motorThermal.safeMaxVoltage}V) ▲`
          : `SAFE RANGE ≤ ${motorThermal?.safeMaxVoltage ?? target}V`,
        tempX,
        tempY + 45
      );

      // Individual Cooling Fan Toggle Button
      const fanOn = Boolean(motorThermal?.fanActive);
      const coolReady = Boolean(motorThermal?.coolReady);
      const coolLabel = isEmerg
        ? 'EMERG COOL'
        : fanOn
          ? `❄ FAN ON [${coolKey}]`
          : !coolReady
            ? 'LOW ENERGY'
            : `❄ FAN [${coolKey}]`;
      ctx.fillStyle = isEmerg || fanOn
        ? 'rgba(34, 211, 238, 0.28)'
        : coolReady
          ? coolHover
            ? '#164e63'
            : '#0c2d3a'
          : '#291a14';
      this._roundRect(ctx, coolBtn.x, coolBtn.y, coolBtn.w, coolBtn.h, 7);
      ctx.fill();
      ctx.strokeStyle = isEmerg || fanOn || coolReady ? COLORS.cyan : COLORS.amber;
      ctx.lineWidth = fanOn || isEmerg || coolHover ? 2 : 1.3;
      ctx.stroke();

      ctx.fillStyle = isEmerg || fanOn || coolReady ? '#cffafe' : COLORS.amberLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(coolLabel, coolBtn.x + coolBtn.w / 2, coolBtn.y + coolBtn.h / 2);
      ctx.textBaseline = 'alphabetic';

      // Independent Potentiometer Slider
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('0V', track.x, track.y - 16);
      ctx.textAlign = 'center';
      ctx.fillStyle = accent;
      ctx.fillText(`POTENTIOMETER ${which}`, track.x + track.w / 2, track.y - 16);
      ctx.fillStyle = P.textMuted;
      ctx.textAlign = 'right';
      ctx.fillText('100V', track.x + track.w, track.y - 16);

      ctx.fillStyle = '#0d0b0a';
      this._roundRect(ctx, track.x, track.y, track.w, track.h, 8);
      ctx.fill();
      ctx.strokeStyle = '#47382d';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Target zone on independent slider (per-stage tolerance)
      const tRatio = target / this.level.maxVoltage;
      const tolRatio = this.level.getCurrentTolerance() / this.level.maxVoltage;
      const zoneX = track.x + Math.max(0, tRatio - tolRatio) * track.w;
      const zoneW = Math.max(10, tolRatio * 2 * track.w);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      this._roundRect(ctx, zoneX, track.y + 2, zoneW, track.h - 4, 4);
      ctx.fill();

      // Slider Thumb
      const thumb = this.getThumbCenter(which);
      const isDrag = this.draggingTarget === which;
      const isHover = this.hoveringSlider === which;
      ctx.fillStyle = isDrag || isHover ? '#4a3a2d' : '#2e241d';
      this._roundRect(ctx, thumb.x - 14, thumb.y - 20, 28, 40, 7);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isBalanced ? COLORS.green : isDrag || isHover ? COLORS.cyan : accent;
      ctx.stroke();

      ctx.fillStyle = isBalanced ? COLORS.greenLight : accent;
      this._roundRect(ctx, thumb.x - 2, thumb.y - 12, 4, 24, 2);
      ctx.fill();

      // Fine adjustment buttons & key hint
      this._drawSmallButton(ctx, minusBtn, '◀ -1V', minusHover, accent, P);
      this._drawSmallButton(ctx, plusBtn, '+1V ▶', plusHover, accent, P);

      ctx.fillStyle = P.textSecondary;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(keyHint, x + w / 2, minusBtn.y + 21);

      ctx.restore();
    }

    _drawSynchronizationConsole(ctx, P, stage, sync, thermal, syncFail) {
      const x = 442;
      const y = 94;
      const w = 396;
      const h = 468;
      const isCritSync = Boolean(syncFail?.isCriticallyUnstable);
      const isSlipActive = syncFail?.phase === 'active' || syncFail?.phase === 'warning';
      const isSync = sync.syncStatus === 'synchronized' && !isCritSync && !isSlipActive;
      const isDrift = sync.syncStatus === 'drifting' || isSlipActive;
      const borderCol = isCritSync ? COLORS.red : isSync ? COLORS.green : isDrift ? COLORS.amber : COLORS.red;
      const statusTextCol = isCritSync
        ? COLORS.redLight
        : isSync
          ? COLORS.greenLight
          : isDrift
            ? COLORS.amberLight
            : COLORS.redLight;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      ctx.fillStyle = borderCol;
      ctx.fillRect(x + 24, y + 2, w - 48, 3);

      ctx.fillStyle = this.level.isFinalChallenge ? COLORS.cyan : P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        this.level.isFinalChallenge ? 'FINAL TWIN CHALLENGE' : 'MOTOR SYNCHRONIZATION',
        x + w / 2,
        y + 26
      );

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      const curNum = this.level.isFinalChallenge ? this.level.finalStageIndex + 1 : this.level.stageIndex + 1;
      const curTot = this.level.isFinalChallenge ? this.level.finalStages.length : this.level.stages.length;
      const phasePrefix = this.level.isFinalChallenge ? 'FINAL' : 'TASK';
      ctx.fillText(
        `${phasePrefix} ${curNum}/${curTot}: ${stage.label.toUpperCase()} (±${sync.tolerance}V)`,
        x + w / 2,
        y + 43
      );

      // Circular Synchronization Meter Gauge
      const gcx = x + w / 2;
      const gcy = y + 104;
      const gR = 46;
      const visualRatio = Math.max(0, Math.min(1, this.level.visualSyncPct / 100));
      const startA = Math.PI * 0.75;
      const fullSpan = Math.PI * 1.5;

      // Track Arc
      ctx.beginPath();
      ctx.arc(gcx, gcy, gR, startA, startA + fullSpan);
      ctx.strokeStyle = '#261e19';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Active Sync Arc
      ctx.beginPath();
      ctx.arc(gcx, gcy, gR, startA, startA + fullSpan * visualRatio);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Rotating inner phase indicator ring
      ctx.save();
      ctx.translate(gcx, gcy);
      ctx.rotate(this.level.syncRingAngle);
      ctx.strokeStyle = isSync ? 'rgba(34, 197, 94, 0.5)' : 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, gR - 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Center Percentage & Status Text
      ctx.fillStyle = statusTextCol;
      ctx.font = 'bold 25px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${sync.syncPct}%`, gcx, gcy + 5);

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.fillText('SYNC INDEX', gcx, gcy + 21);

      // Real-Time Motor Speed Comparison Bar (A RPM vs B RPM)
      const spdX = x + 28;
      const spdY = y + 160;
      const spdW = w - 56;
      const spdH = 24;
      const rpmA = syncFail?.visualRpmA ?? 1500;
      const rpmB = syncFail?.visualRpmB ?? 1500;
      const diffRpm = syncFail?.speedDiffRpm ?? 0;
      const speedBalanced = syncFail ? syncFail.isSpeedBalanced : true;

      ctx.fillStyle = '#0d0b0a';
      this._roundRect(ctx, spdX, spdY, spdW, spdH, 6);
      ctx.fill();
      ctx.strokeStyle = isCritSync ? COLORS.red : speedBalanced ? '#2e4452' : COLORS.amber;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = COLORS.cyan;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`A: ${rpmA} RPM`, spdX + 10, spdY + 16);

      ctx.textAlign = 'center';
      ctx.fillStyle = isCritSync
        ? COLORS.redLight
        : speedBalanced
          ? COLORS.greenLight
          : COLORS.amberLight;
      ctx.fillText(`Δ ${diffRpm} RPM`, x + w / 2, spdY + 16);

      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.amberLight;
      ctx.fillText(`B: ${rpmB} RPM`, spdX + spdW - 10, spdY + 16);

      // Accuracy & Combined Bus Voltage Strip
      const busX = x + 28;
      const busY = y + 190;
      const busW = w - 56;
      const busH = 22;
      const busRatio = Math.min(1, sync.combinedVoltage / sync.maxCombinedVoltage);
      const busCapped = Boolean(this.level.limitClamped) || sync.atCombinedLimit;
      ctx.fillStyle = '#0d0b0a';
      this._roundRect(ctx, busX, busY, busW, busH, 6);
      ctx.fill();
      ctx.strokeStyle = busCapped ? COLORS.red : '#3b2f26';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = busCapped
        ? 'rgba(239, 68, 68, 0.3)'
        : isSync
          ? 'rgba(34, 197, 94, 0.22)'
          : 'rgba(56, 189, 248, 0.22)';
      this._roundRect(ctx, busX + 2, busY + 2, Math.max(0, (busW - 4) * busRatio), busH - 4, 4);
      ctx.fill();

      ctx.fillStyle = sync.bothBalanced ? COLORS.greenLight : P.textLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`ACC: ${sync.accuracyPct}%`, busX + 10, busY + 15);
      ctx.textAlign = 'right';
      ctx.fillStyle = busCapped ? COLORS.redLight : COLORS.cyan;
      ctx.fillText(`BUS: ${sync.combinedVoltage}/${sync.maxCombinedVoltage} V`, busX + busW - 10, busY + 15);

      // Dual-Phase Oscilloscope (Motor A cyan wave vs Motor B amber wave converging when synced)
      const oscX = x + 28;
      const oscY = y + 218;
      const oscW = w - 56;
      const oscH = 54;

      ctx.fillStyle = '#0d0b0a';
      this._roundRect(ctx, oscX, oscY, oscW, oscH, 8);
      ctx.fill();
      ctx.strokeStyle = '#3b2f26';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = '10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('DUAL PHASE MONITOR (A: CYAN / B: AMBER)', oscX + 10, oscY + 13);

      const waveMidY = oscY + 34;
      const phaseShift = ((rpmA - rpmB) / 24) * 0.08;

      // Motor A sine wave
      ctx.beginPath();
      for (let i = 0; i <= oscW - 20; i += 4) {
        const t = (i / (oscW - 20)) * Math.PI * 4;
        const wy = waveMidY + Math.sin(t - this.time * 5) * 12;
        if (i === 0) ctx.moveTo(oscX + 10 + i, wy);
        else ctx.lineTo(oscX + 10 + i, wy);
      }
      ctx.strokeStyle = isSync ? COLORS.green : COLORS.cyan;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Motor B sine wave (converges with A when balanced)
      ctx.beginPath();
      for (let i = 0; i <= oscW - 20; i += 4) {
        const t = (i / (oscW - 20)) * Math.PI * 4;
        const wy = waveMidY + Math.sin(t - this.time * 5 + phaseShift) * 12;
        if (i === 0) ctx.moveTo(oscX + 10 + i, wy);
        else ctx.lineTo(oscX + 10 + i, wy);
      }
      ctx.strokeStyle = isSync ? COLORS.greenLight : COLORS.amber;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Cooling Energy Meter
      const energyPct = thermal?.coolingEnergy ?? 100;
      const lowEnergy = Boolean(thermal?.lowCoolingEnergy);
      const ceX = x + 28;
      const ceY = y + 278;
      const ceW = w - 56;
      const ceH = 26;
      ctx.fillStyle = '#0d0b0a';
      this._roundRect(ctx, ceX, ceY, ceW, ceH, 6);
      ctx.fill();
      ctx.strokeStyle = lowEnergy ? COLORS.amber : '#2e4452';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const ceFillW = Math.max(0, ((ceW - 4) * energyPct) / 100);
      ctx.fillStyle = lowEnergy ? 'rgba(245, 158, 11, 0.34)' : 'rgba(34, 211, 238, 0.28)';
      this._roundRect(ctx, ceX + 2, ceY + 2, ceFillW, ceH - 4, 4);
      ctx.fill();

      ctx.fillStyle = lowEnergy ? COLORS.amberLight : '#cffafe';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`COOLING ENERGY: ${energyPct}%`, ceX + 10, ceY + 17);
      ctx.textAlign = 'right';
      ctx.fillStyle = lowEnergy ? COLORS.redLight : COLORS.cyan;
      ctx.fillText(lowEnergy ? '⚠ LOW ENERGY!' : 'CRYO RESERVE OK', ceX + ceW - 10, ceY + 17);

      // Dual Emergency Controls Row: Emergency Cooling [SPACE] + Emergency Sync [F]
      const eb = this.emergencyCoolBtn;
      const ebHover = this.hoveredButton === 'emergencyCool';
      const ebActive = Boolean(thermal?.emergencyActive);
      const ebReady = Boolean(thermal?.emergencyReady);
      const ebLabel = ebActive
        ? `⚡ COOLING (${thermal.emergencyTimer.toFixed(1)}s)`
        : !ebReady
          ? `COOL CD (${thermal.emergencyCooldown.toFixed(1)}s)`
          : '⚡ COOL [SPACE]';

      ctx.fillStyle = ebActive
        ? 'rgba(34, 211, 238, 0.34)'
        : ebReady
          ? ebHover
            ? '#0e7490'
            : '#083344'
          : '#1c1816';
      this._roundRect(ctx, eb.x, eb.y, eb.w, eb.h, 7);
      ctx.fill();
      ctx.strokeStyle = ebActive || ebReady ? COLORS.cyan : '#47382d';
      ctx.lineWidth = ebActive || ebHover ? 2 : 1.4;
      ctx.stroke();

      ctx.fillStyle = ebActive || ebReady ? '#ecfeff' : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ebLabel, eb.x + eb.w / 2, eb.y + eb.h / 2);
      ctx.textBaseline = 'alphabetic';

      const sb = this.emergencySyncBtn;
      const sbHover = this.hoveredButton === 'emergencySync';
      const sbReady = Boolean(syncFail?.emergencyReady);
      const sbLabel = !sbReady
        ? `SYNC CD (${syncFail.emergencyCooldown.toFixed(1)}s)`
        : '⚡ EMERG SYNC [F]';

      ctx.fillStyle = sbReady
        ? sbHover
          ? '#166534'
          : '#0c3b23'
        : '#1c1816';
      this._roundRect(ctx, sb.x, sb.y, sb.w, sb.h, 7);
      ctx.fill();
      ctx.strokeStyle = sbReady ? COLORS.green : '#47382d';
      ctx.lineWidth = sbHover ? 2 : 1.4;
      ctx.stroke();

      ctx.fillStyle = sbReady ? '#dcfce7' : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sbLabel, sb.x + sb.w / 2, sb.y + sb.h / 2);
      ctx.textBaseline = 'alphabetic';

      // Synchronization Stability Meter & Critical Instability Countdown Bar
      const stX = x + 28;
      const stY = y + 350;
      const stW = w - 56;
      const stH = 26;
      const stabPct = syncFail?.syncStabilityPct ?? 100;
      const stabPulse = 0.6 + 0.4 * Math.sin(this.time * 10);

      ctx.fillStyle = '#0d0b0a';
      this._roundRect(ctx, stX, stY, stW, stH, 6);
      ctx.fill();
      ctx.strokeStyle = isCritSync ? COLORS.red : stabPct < 60 ? COLORS.amber : COLORS.green;
      ctx.lineWidth = isCritSync ? 2 : 1.3;
      ctx.stroke();

      const stFillW = Math.max(0, ((stW - 4) * stabPct) / 100);
      ctx.fillStyle = isCritSync
        ? `rgba(239, 68, 68, ${0.35 * stabPulse})`
        : stabPct < 60
          ? 'rgba(245, 158, 11, 0.3)'
          : 'rgba(34, 197, 94, 0.25)';
      this._roundRect(ctx, stX + 2, stY + 2, stFillW, stH - 4, 4);
      ctx.fill();

      ctx.font = 'bold 11px Consolas, monospace';
      if (isCritSync) {
        ctx.fillStyle = COLORS.redLight;
        ctx.textAlign = 'center';
        ctx.fillText(
          `⚠ SYNC FAILURE COUNTDOWN: ${syncFail.criticalCountdown.toFixed(1)}s!`,
          x + w / 2,
          stY + 17
        );
      } else {
        ctx.fillStyle = stabPct < 60 ? COLORS.amberLight : COLORS.greenLight;
        ctx.textAlign = 'left';
        ctx.fillText(`SYNC STABILITY: ${stabPct}%`, stX + 10, stY + 17);
        ctx.textAlign = 'right';
        ctx.fillStyle = isSlipActive ? COLORS.amberLight : P.textMuted;
        ctx.fillText(
          isSlipActive ? `DRIFT MOTOR ${syncFail.affectedMotor || syncFail.pendingMotor}` : `LIMIT ≤ Δ${syncFail?.acceptableDiffRpm ?? 120} RPM`,
          stX + stW - 10,
          stY + 17
        );
      }

      // Synchronization Lock-In Progress Bar
      const lockX = x + 28;
      const lockY = y + 382;
      const lockW = w - 56;
      const lockH = 38;

      ctx.fillStyle = isSync ? '#071c12' : '#1b1410';
      this._roundRect(ctx, lockX, lockY, lockW, lockH, 8);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const holdPct = this.level.getHoldProgress();
      if (holdPct > 0) {
        ctx.fillStyle = COLORS.greenSoft;
        this._roundRect(ctx, lockX + 2, lockY + 2, (lockW - 4) * holdPct, lockH - 4, 6);
        ctx.fill();
      }

      ctx.fillStyle = thermal?.anyCritical || isCritSync ? COLORS.redLight : statusTextCol;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      const lockLabel = thermal?.anyCritical
        ? 'OVERLOAD CRITICAL — COOL MOTOR TO LOCK!'
        : isCritSync
          ? `CRITICAL INSTABILITY (${syncFail.criticalCountdown.toFixed(1)}s) — SYNC NOW!`
          : syncFail?.phase === 'active'
            ? `SPEED SLIP ON MOTOR ${syncFail.affectedMotor} — RECOVER RPM!`
            : isSync
              ? `MOTORS SYNCHRONIZED — LOCKING IN ${Math.round(holdPct * 100)}%`
              : isDrift
                ? `PHASE DRIFT (${sync.syncPct}%) — BALANCE BOTH MOTORS`
                : `DESYNCHRONIZED — ALIGN A & B TARGETS`;
      ctx.fillText(lockLabel, x + w / 2, lockY + 23);

      // Recovery & Failure Footer Summary
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `TEMP REC: ${this.level.recoveriesCount}  •  SYNC REC: ${this.level.syncRecoveriesCount}  •  FAILS: ${this.level.syncFailuresCount}`,
        x + w / 2,
        y + 440
      );

      ctx.restore();
    }

    _drawStageBanner(ctx) {
      const alpha = Math.min(1, this.level.stageBannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 14px Consolas, monospace';
      const measured = ctx.measureText(this.level.stageBannerText || '').width;
      const bw = Math.max(440, Math.min(740, Math.ceil(measured) + 44));
      const bh = 40;
      const bx = (DynamoGame.CONFIG.LOGICAL_WIDTH - bw) / 2;
      const by = 82;

      ctx.fillStyle = '#064e3b';
      this._roundRect(ctx, bx, by, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ecfdf5';
      ctx.textAlign = 'center';
      ctx.fillText(this.level.stageBannerText, bx + bw / 2, by + 25, bw - 28);
      ctx.restore();
    }

    _drawTutorialBanner(ctx, P) {
      const bx = 48;
      const by = 576;
      const bw = 1184;
      const bh = 116;

      ctx.save();
      this._drawCardShell(ctx, bx, by, bw, bh, COLORS.amber, 10);

      ctx.fillStyle = COLORS.amberLight;
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 2 GUIDE // MOTOR SYNCHRONIZATION & FAILURE CHALLENGE (5 TASKS)', bx + 20, by + 26);

      ctx.fillStyle = P.textLight;
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        `1. Balance voltages & RPM speeds (Δ ≤${this.level.syncFailureState?.acceptableDiffRpm ?? 120} RPM) across 5 tasks; toggle fans (Q / E) to cool hot motors.`,
        bx + 20,
        by + 52
      );
      ctx.fillText(
        '2. Counter synchronization slip events quickly using sliders for Speed Recovery Bonuses, or press F (EMERG SYNC) before countdown expires!',
        bx + 20,
        by + 74
      );

      const thermal = this.level.thermalState || this.level.thermalSystem.getSnapshot();
      const sf = this.level.syncFailureState || this.level.syncFailureSystem.getSnapshot();
      ctx.fillStyle = thermal.anyCritical || sf.isCriticallyUnstable || this.level.limitClamped
        ? COLORS.redLight
        : thermal.anyWarning || sf.phase === 'active' || sf.phase === 'warning'
          ? COLORS.amberLight
          : this.level.syncState.bothBalanced
            ? COLORS.greenLight
            : COLORS.amberLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(`LIVE HINT: ${this.level.getDirectionHint()}`, bx + 20, by + 100);
      ctx.restore();
    }

    _drawSmallButton(ctx, rect, label, isHovered, accent, P) {
      ctx.fillStyle = isHovered ? '#3d2f25' : '#1f1814';
      this._roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fill();
      ctx.strokeStyle = isHovered ? accent : '#4a3a2f';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
      ctx.textBaseline = 'alphabetic';
    }

    _drawCardShell(ctx, x, y, w, h, borderColor, radius = 10) {
      ctx.fillStyle = 'rgba(20, 16, 13, 0.94)';
      this._roundRect(ctx, x, y, w, h, radius);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = borderColor;
      ctx.stroke();
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  }

  DynamoGame.TwinMotorRenderer = TwinMotorRenderer;
})(window);
