/**
 * 2D Canvas renderer and pointer hit-testing for Level 1: Training Station.
 * Renders Motor A, Motor B, Central Flywheel Potentiometer with smooth clamped slider,
 * real-time 100V distribution, accuracy telemetry, green balanced / red warning feedback,
 * score/progress/timer cards, and beginner tutorial guide.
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
  });

  class TrainingStationRenderer {
    /**
     * @param {DynamoGame.TrainingStationLevel} level
     */
    constructor(level) {
      this.level = level;
      this.time = 0;

      // Interactive regions in 1280x720 logical coordinates
      this.sliderTrack = {
        x: 454,
        y: 432,
        w: 372,
        h: 16,
      };
      this.minusBtn = { x: 454, y: 472, w: 68, h: 34 };
      this.plusBtn = { x: 758, y: 472, w: 68, h: 34 };
      this.tutorialBtn = { x: 1054, y: 16, w: 194, h: 58 };

      this.isDraggingSlider = false;
      this.isHoveringSlider = false;
      this.hoveredButton = null; // 'minus' | 'plus' | 'tutorial' | null
    }

    update(dt) {
      this.time += dt;
    }

    getSliderThumbCenter() {
      const clampedVisual = Math.max(0, Math.min(1, this.level.visualSliderRatio));
      const x = this.sliderTrack.x + clampedVisual * this.sliderTrack.w;
      const y = this.sliderTrack.y + this.sliderTrack.h / 2;
      return { x, y };
    }

    handlePointerDown(pt) {
      if (this._pointInRect(pt, this.tutorialBtn)) {
        this.level.toggleTutorial();
        return true;
      }

      if (this.level.status !== 'playing') return false;

      if (this._pointInRect(pt, this.minusBtn)) {
        // Shift 1V left toward Motor A
        this.level.nudgeSlider(-this.level.cfg.SLIDER_STEP);
        return true;
      }

      if (this._pointInRect(pt, this.plusBtn)) {
        // Shift 1V right toward Motor B
        this.level.nudgeSlider(this.level.cfg.SLIDER_STEP);
        return true;
      }

      const sliderHitArea = {
        x: this.sliderTrack.x - 24,
        y: this.sliderTrack.y - 26,
        w: this.sliderTrack.w + 48,
        h: 68,
      };

      if (this._pointInRect(pt, sliderHitArea)) {
        this.isDraggingSlider = true;
        this._updateSliderFromX(pt.x);
        return true;
      }

      return false;
    }

    handlePointerMove(pt) {
      const thumb = this.getSliderThumbCenter();
      const nearThumb = Math.hypot(pt.x - thumb.x, pt.y - thumb.y) <= 30;
      const onTrack = this._pointInRect(pt, {
        x: this.sliderTrack.x - 16,
        y: this.sliderTrack.y - 20,
        w: this.sliderTrack.w + 32,
        h: 56,
      });

      this.isHoveringSlider = this.level.status === 'playing' && (nearThumb || onTrack);

      if (this._pointInRect(pt, this.tutorialBtn)) {
        this.hoveredButton = 'tutorial';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.minusBtn)) {
        this.hoveredButton = 'minus';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.plusBtn)) {
        this.hoveredButton = 'plus';
      } else {
        this.hoveredButton = null;
      }

      if (this.isDraggingSlider) {
        this._updateSliderFromX(pt.x);
      }
    }

    handlePointerUp() {
      this.isDraggingSlider = false;
    }

    handleWheel(evt) {
      if (this.level.status !== 'playing') return false;
      const consoleBox = { x: 406, y: 112, w: 468, h: 446 };
      if (!this._pointInRect(evt, consoleBox)) return false;

      const delta = evt.deltaY < 0 ? -this.level.cfg.SLIDER_STEP : this.level.cfg.SLIDER_STEP;
      this.level.nudgeSlider(delta);
      return true;
    }

    _updateSliderFromX(px) {
      const clampedX = Math.max(this.sliderTrack.x, Math.min(this.sliderTrack.x + this.sliderTrack.w, px));
      const ratio = (clampedX - this.sliderTrack.x) / this.sliderTrack.w;
      this.level.setSliderRatio(ratio);
    }

    _pointInRect(pt, r) {
      return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
    }

    /**
     * Render all Level 1 gameplay visuals in 1280x720 logical space.
     * @param {CanvasRenderingContext2D} ctx
     */
    render(ctx) {
      const P = DynamoGame.CONFIG.PALETTE;
      const stage = this.level.getCurrentStage();
      const cal = this.level.calibration;
      const stab = this.level.stability;
      const balanced = cal.isCorrect;

      // Subtle atmospheric dim over the turbine hall so gameplay instrumentation pops cleanly
      ctx.save();
      ctx.fillStyle = 'rgba(8, 14, 20, 0.34)';
      ctx.fillRect(0, 0, DynamoGame.CONFIG.LOGICAL_WIDTH, DynamoGame.CONFIG.LOGICAL_HEIGHT);
      ctx.restore();

      this._drawTopStatusCards(ctx, P, cal);
      this._drawStabilityTelemetryStrip(ctx, P, stab);
      this._drawPowerBusbars(ctx, P, balanced, stab);

      // Motor A (Left) and Motor B (Right)
      this._drawMotorUnit(ctx, {
        x: 56,
        y: 132,
        w: 310,
        h: 410,
        title: 'MOTOR UNIT A',
        subtitle: 'WEST TURBINE LINE',
        voltage: this.level.voltageA,
        target: stage.targetA,
        error: cal.errorA,
        isMatched: cal.motorACorrect,
        limitWarning: stab.motorAWarning,
        angle: this.level.motorAAngle,
        P,
      });

      this._drawMotorUnit(ctx, {
        x: 914,
        y: 132,
        w: 310,
        h: 410,
        title: 'MOTOR UNIT B',
        subtitle: 'EAST TURBINE LINE',
        voltage: this.level.voltageB,
        target: stage.targetB,
        error: cal.errorB,
        isMatched: cal.motorBCorrect,
        limitWarning: stab.motorBWarning,
        angle: this.level.motorBAngle,
        P,
      });

      // Central Flywheel Potentiometer Console
      this._drawCentralFlywheelConsole(ctx, P, stage, cal, stab);

      // Power Surge Warning Countdown / Active Surge Alert Banner
      this._drawSurgeAlertBanner(ctx, P);

      // Stage Calibrated Banner
      if (this.level.stageBannerTimer > 0) {
        this._drawStageBanner(ctx);
      }

      // 15-Second Low Time Industrial Warning Lights & Border Pulse
      if (this.level.isLowTimeWarning()) {
        this._drawLowTimeWarningOverlay(ctx);
      }

      // Beginner-friendly Tutorial Strip
      if (this.level.tutorialVisible) {
        this._drawTutorialBanner(ctx, P, cal);
      }
    }

    _drawTopStatusCards(ctx, P, cal) {
      // 1. Score, Best Score & Live Accuracy Card
      this._drawCardShell(ctx, 32, 16, 218, 58, P.cyan);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('SCORE', 46, 35);

      ctx.fillStyle = cal.isCorrect ? COLORS.greenLight : COLORS.redLight;
      ctx.textAlign = 'right';
      ctx.fillText(`ACC ${cal.accuracyPct}%`, 236, 35);

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 22px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(this.level.score).padStart(4, '0'), 46, 62);

      ctx.fillStyle = P.copperGlow;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`BEST ${String(this.level.bestScore).padStart(4, '0')}`, 236, 60);

      // 2. Standard 5-Challenge OR Final Master Challenge Progress Card
      const isMaster = this.level.isMasterChallenge;
      const masterViolet = '#a78bfa';
      const cardBorder = isMaster ? masterViolet : cal.isCorrect ? COLORS.green : COLORS.red;
      this._drawCardShell(ctx, 266, 16, 534, 58, cardBorder);

      if (isMaster) {
        const mCompleted = this.level.getMasterCompletedCount();
        const mTotal = this.level.masterStages.length;
        const mActive = Math.min(mTotal, this.level.masterStageIndex + 1);

        ctx.fillStyle = '#ddd6fe';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`⚡ FINAL MASTER CHALLENGE: ${mActive}/${mTotal} (${mCompleted}/${mTotal} DONE)`, 282, 34);

        ctx.fillStyle = P.copperGlow;
        ctx.textAlign = 'right';
        ctx.fillText('CALIBRATE ALL 3 + SURGE', 784, 34);

        const segW = 160;
        const segGap = 10;
        for (let i = 0; i < mTotal; i++) {
          const sx = 282 + i * (segW + segGap);
          const sy = 43;
          const isDone = i < mCompleted;
          const isCurrent = i === this.level.masterStageIndex && this.level.status === 'playing';
          ctx.fillStyle = isDone
            ? COLORS.green
            : isCurrent
              ? 'rgba(167, 139, 250, 0.35)'
              : '#1a2836';
          this._roundRect(ctx, sx, sy, segW, 13, 4);
          ctx.fill();
          if (isCurrent) {
            ctx.strokeStyle = cal.isCorrect ? COLORS.green : masterViolet;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }

        const progW = 500;
        ctx.fillStyle = '#13202d';
        this._roundRect(ctx, 282, 62, progW, 5, 2.5);
        ctx.fill();
        if (mCompleted > 0) {
          ctx.fillStyle = masterViolet;
          this._roundRect(ctx, 282, 62, progW * (mCompleted / mTotal), 5, 2.5);
          ctx.fill();
        }
      } else {
        const completed = this.level.getCompletedCount();
        const totalStages = this.level.stages.length;
        const activeStageNum = Math.min(totalStages, this.level.stageIndex + 1);

        ctx.fillStyle = P.textMuted;
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`CHALLENGE ${activeStageNum}/${totalStages} (${completed}/${totalStages} DONE)`, 282, 34);

        ctx.fillStyle = P.copperGlow;
        ctx.textAlign = 'right';
        ctx.fillText(`TOTAL BUS: ${this.level.totalVoltage} V (CONSTANT)`, 784, 34);

        // 5 segmented challenge bars + continuous progress track underneath
        const segW = 92;
        const segGap = 10;
        for (let i = 0; i < totalStages; i++) {
          const sx = 282 + i * (segW + segGap);
          const sy = 43;
          const isDone = i < completed;
          const isCurrent = i === this.level.stageIndex && this.level.status === 'playing';
          ctx.fillStyle = isDone
            ? COLORS.green
            : isCurrent
              ? cal.isCorrect
                ? COLORS.greenSoft
                : COLORS.redSoft
              : '#1a2836';
          this._roundRect(ctx, sx, sy, segW, 13, 4);
          ctx.fill();
          if (isCurrent) {
            ctx.strokeStyle = cal.isCorrect ? COLORS.green : COLORS.red;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }

        // Smooth overall progress bar along bottom of card
        const progW = 500;
        const progX = 282;
        const progY = 62;
        ctx.fillStyle = '#13202d';
        this._roundRect(ctx, progX, progY, progW, 5, 2.5);
        ctx.fill();
        if (completed > 0) {
          ctx.fillStyle = COLORS.green;
          this._roundRect(ctx, progX, progY, progW * (completed / totalStages), 5, 2.5);
          ctx.fill();
        }
      }

      // 3. Challenge / Master Countdown Timer Card
      const secs = Math.ceil(this.level.getActiveTimeRemaining());
      const mins = Math.floor(secs / 60);
      const rem = secs % 60;
      const timeStr = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
      const lowTime = this.level.isLowTimeWarning();
      const flash = lowTime ? 0.5 + 0.5 * Math.sin(this.time * 10) : 0;
      const timerColor = lowTime
        ? flash > 0.5
          ? COLORS.red
          : P.copperGlow
        : isMaster
          ? masterViolet
          : P.cyan;

      this._drawCardShell(ctx, 816, 16, 220, 58, timerColor);
      if (lowTime) {
        ctx.save();
        ctx.fillStyle = `rgba(239, 68, 68, ${0.18 * flash})`;
        this._roundRect(ctx, 818, 18, 216, 54, 8);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = lowTime ? COLORS.redLight : isMaster ? '#ddd6fe' : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        lowTime ? 'LOW TIME WARNING!' : isMaster ? 'MASTER COUNTDOWN' : 'TRAINING TIMER',
        832,
        36
      );

      ctx.fillStyle = timerColor;
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillText(timeStr, 832, 63);

      // Industrial beacon indicator inside timer card when <= 15s
      if (lowTime) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(1012, 45, 9, 0, Math.PI * 2);
        ctx.fillStyle = flash > 0.4 ? COLORS.red : '#7f1d1d';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(1012, 45, 16, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(239, 68, 68, ${0.35 * flash})`;
        ctx.fill();
        ctx.restore();
      }

      // 4. Tutorial Toggle Button
      const tb = this.tutorialBtn;
      const tbHover = this.hoveredButton === 'tutorial';
      this._drawCardShell(ctx, tb.x, tb.y, tb.w, tb.h, tbHover ? P.cyan : P.panelBorder);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TRAINING GUIDE', tb.x + tb.w / 2, tb.y + 21);
      ctx.fillStyle = this.level.tutorialVisible ? P.cyan : P.textLight;
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(this.level.tutorialVisible ? 'HIDE TIP ▲' : 'SHOW TIP ▼', tb.x + tb.w / 2, tb.y + 44);
    }

    _drawStabilityTelemetryStrip(ctx, P, stab) {
      const x = 32;
      const y = 82;
      const w = 1216;
      const h = 38;
      const isStable = stab.powerStatus === 'stable';
      const hasLimitBreach = stab.hasOverload || stab.hasUndervoltage;
      const borderCol = isStable ? COLORS.green : hasLimitBreach ? COLORS.red : P.copperGlow;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 8);

      // 1. Power Stability Meter (Left)
      const visualPct = Math.round(Math.max(0, Math.min(100, this.level.visualStabilityPct)));
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('POWER STABILITY', x + 14, y + 23);

      const meterX = x + 124;
      const meterY = y + 12;
      const meterW = 126;
      const meterH = 14;
      ctx.fillStyle = '#091118';
      this._roundRect(ctx, meterX, meterY, meterW, meterH, 4);
      ctx.fill();
      ctx.strokeStyle = '#293e52';
      ctx.lineWidth = 1;
      ctx.stroke();

      const fillColor = isStable ? COLORS.green : stab.stabilityPct >= 65 ? P.copperGlow : COLORS.red;
      ctx.fillStyle = fillColor;
      this._roundRect(ctx, meterX + 2, meterY + 2, Math.max(4, (meterW - 4) * (visualPct / 100)), meterH - 4, 3);
      ctx.fill();

      ctx.fillStyle = isStable ? COLORS.greenLight : hasLimitBreach ? COLORS.redLight : '#fde68a';
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(`${stab.stabilityPct}% ${isStable ? 'STABLE' : 'UNSTABLE'}`, meterX + meterW + 10, y + 23);

      // 2. Generator Energy Status + Live Waveform (Center)
      const genX = x + 362;
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText('GEN:', genX, y + 23);

      ctx.fillStyle = isStable ? COLORS.greenLight : hasLimitBreach ? COLORS.redLight : P.copperGlow;
      ctx.fillText(`${stab.generatorStatus} (${stab.generatorEfficiencyPct}%)`, genX + 32, y + 23);

      // Live Stability Oscilloscope Waveform
      const waveX = x + 602;
      const waveY = y + 19;
      const waveW = 64;
      ctx.beginPath();
      for (let i = 0; i <= waveW; i += 3) {
        const t = i / waveW;
        const amp = isStable ? 3.5 : hasLimitBreach ? 9.5 : 6.5;
        const jitter = isStable ? 0 : Math.sin(this.time * 27 + i * 0.7) * 2.5;
        const wy = waveY + Math.sin(t * Math.PI * 4 - this.time * (isStable ? 5 : 13)) * amp + jitter;
        if (i === 0) ctx.moveTo(waveX + i, wy);
        else ctx.lineTo(waveX + i, wy);
      }
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 2;
      ctx.stroke();

      // 3. Non-Blocking Warning / Stability Bonus Message (Right)
      ctx.textAlign = 'right';
      ctx.font = 'bold 11px Consolas, monospace';
      if (isStable) {
        ctx.fillStyle = COLORS.greenLight;
        ctx.fillText(`STABLE POWER • BONUS +${this.level.stabilityBonusTotal}`, x + w - 14, y + 23);
      } else {
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 9);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = hasLimitBreach ? COLORS.redLight : '#fde68a';
        ctx.fillText(stab.warningMessage, x + w - 14, y + 23);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    _drawPowerBusbars(ctx, P, balanced, stab) {
      const hasLimit = stab.hasOverload || stab.hasUndervoltage;
      const busColor = balanced ? COLORS.green : hasLimit ? COLORS.red : P.copperGlow;
      const ratioA = this.level.voltageA / this.level.totalVoltage;
      const ratioB = this.level.voltageB / this.level.totalVoltage;

      ctx.save();
      ctx.strokeStyle = '#1f3042';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(406, 252);
      ctx.lineTo(366, 252);
      ctx.moveTo(406, 286);
      ctx.lineTo(366, 286);
      ctx.moveTo(874, 252);
      ctx.lineTo(914, 252);
      ctx.moveTo(874, 286);
      ctx.lineTo(914, 286);
      ctx.stroke();

      ctx.strokeStyle = busColor;
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 14]);
      ctx.lineDashOffset = this.time * (35 + ratioA * 95);
      ctx.beginPath();
      ctx.moveTo(412, 252);
      ctx.lineTo(360, 252);
      ctx.stroke();

      ctx.lineDashOffset = -this.time * (35 + ratioB * 95);
      ctx.beginPath();
      ctx.moveTo(868, 252);
      ctx.lineTo(920, 252);
      ctx.stroke();

      // Instability spark arcs on busbars when power is unstable
      if (!balanced) {
        const sparkJitter = Math.sin(this.time * 34) * 5;
        ctx.setLineDash([]);
        ctx.strokeStyle = hasLimit ? '#fca5a5' : '#fde68a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(398, 252);
        ctx.lineTo(386, 252 + sparkJitter);
        ctx.lineTo(374, 252 - sparkJitter * 0.7);
        ctx.moveTo(882, 252);
        ctx.lineTo(894, 252 - sparkJitter);
        ctx.lineTo(906, 252 + sparkJitter * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawMotorUnit(ctx, cfg) {
      const { x, y, w, h, title, subtitle, voltage, target, error, isMatched, limitWarning, angle, P } = cfg;
      const pulse = 0.65 + Math.sin(this.time * 5) * 0.35;
      const hasLimitBreach = limitWarning && limitWarning !== 'none';
      const stateColor = isMatched ? COLORS.green : hasLimitBreach ? COLORS.red : P.copperGlow;
      const stateTextColor = isMatched ? COLORS.greenLight : hasLimitBreach ? COLORS.redLight : '#fde68a';
      const stateBg = isMatched ? COLORS.greenSoft : hasLimitBreach ? COLORS.redSoft : 'rgba(245, 158, 11, 0.16)';

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, isMatched ? COLORS.green : COLORS.red, 14);

      // Top status bar
      ctx.fillStyle = stateColor;
      ctx.fillRect(x + 20, y + 2, w - 40, 3);

      // Title & Subtitle
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, x + 22, y + 32);

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(subtitle, x + 22, y + 50);

      // Safe-limit / Balanced / Warning Status Pill
      const pillW = 108;
      const pillX = x + w - pillW - 18;
      ctx.fillStyle = stateBg;
      this._roundRect(ctx, pillX, y + 18, pillW, 24, 5);
      ctx.fill();
      ctx.strokeStyle = stateColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      let pillLabel = `WARN ±${error}V`;
      if (isMatched) pillLabel = 'BALANCED';
      else if (limitWarning === 'overload') pillLabel = 'OVERLOAD!';
      else if (limitWarning === 'undervoltage') pillLabel = 'UNDER-VOLT!';

      ctx.fillStyle = stateTextColor;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(pillLabel, pillX + pillW / 2, y + 34);

      // Rotating Dynamo Motor Graphic (subtle vibration jitter during instability/overload)
      const jitterX = !isMatched ? Math.sin(this.time * 42) * (hasLimitBreach ? 1.8 : 0.7) : 0;
      const jitterY = !isMatched ? Math.cos(this.time * 36) * (hasLimitBreach ? 1.4 : 0.5) : 0;
      const rcx = x + w / 2 + jitterX;
      const rcy = y + 144 + jitterY;
      const radius = 62;

      // Outer warning/balanced halo
      ctx.beginPath();
      ctx.arc(rcx, rcy, radius + 18, 0, Math.PI * 2);
      ctx.fillStyle = isMatched
        ? `rgba(34, 197, 94, ${0.12 * pulse})`
        : `rgba(239, 68, 68, ${hasLimitBreach ? 0.18 * pulse : 0.09 * pulse})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(rcx, rcy, radius + 12, 0, Math.PI * 2);
      ctx.fillStyle = '#0d1620';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = isMatched ? COLORS.green : COLORS.red;
      ctx.stroke();

      // Copper stator poles
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.save();
        ctx.translate(rcx, rcy);
        ctx.rotate(a);
        ctx.fillStyle = P.copper;
        ctx.fillRect(-6, -radius - 6, 12, 14);
        ctx.restore();
      }

      // Spinning Rotor Armature
      ctx.save();
      ctx.translate(rcx, rcy);
      ctx.rotate(angle);

      const loadRatio = voltage / this.level.totalVoltage;
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = i % 2 === 0 ? '#4e6c88' : '#364f67';
        this._roundRect(ctx, -7, -radius + 10, 14, radius - 14, 4);
        ctx.fill();
        ctx.restore();
      }

      // Center core proportional to voltage
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = isMatched ? '#14532d' : '#3b151a';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = stateColor;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 8 + loadRatio * 7, 0, Math.PI * 2);
      ctx.fillStyle = stateColor;
      ctx.globalAlpha = 0.45 + loadRatio * 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();

      // Electrical instability spark arcs around stator during overload or imbalance
      if (!isMatched) {
        const arcA = (this.time * 7) % (Math.PI * 2);
        ctx.save();
        ctx.strokeStyle = hasLimitBreach ? '#fca5a5' : '#fde68a';
        ctx.lineWidth = 1.8;
        for (let s = 0; s < (hasLimitBreach ? 3 : 1); s++) {
          const a = arcA + s * 2.1;
          const sx = rcx + Math.cos(a) * (radius + 6);
          const sy = rcy + Math.sin(a) * (radius + 6);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(a + 0.4) * 12, sy + Math.sin(a + 0.4) * 12);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Voltage Readouts Box
      const readY = y + 230;
      ctx.fillStyle = '#091118';
      this._roundRect(ctx, x + 20, readY, w - 40, 82, 8);
      ctx.fill();
      ctx.strokeStyle = isMatched ? COLORS.green : COLORS.red;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('CURRENT VOLTAGE', x + 34, readY + 24);

      ctx.fillStyle = stateTextColor;
      ctx.font = 'bold 30px Consolas, monospace';
      ctx.fillText(`${voltage} V`, x + 34, readY + 60);

      // Target Voltage Display
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('TARGET', x + w - 34, readY + 24);

      ctx.fillStyle = P.copperGlow;
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillText(`${target} V`, x + w - 34, readY + 58);

      // Horizontal Voltage Meter Bar (0V .. 100V) with Safe Limits & Target Marker
      const barX = x + 22;
      const barY = y + 330;
      const barW = w - 44;
      const barH = 22;

      ctx.fillStyle = '#0b131b';
      this._roundRect(ctx, barX, barY, barW, barH, 5);
      ctx.fill();
      ctx.strokeStyle = '#283d52';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Safe limit markers (15V min, 85V max)
      const safeMinX = barX + (this.level.cfg.SAFE_VOLTAGE_MIN / this.level.totalVoltage) * barW;
      const safeMaxX = barX + (this.level.cfg.SAFE_VOLTAGE_MAX / this.level.totalVoltage) * barW;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.fillRect(barX + 2, barY + 2, safeMinX - barX - 2, barH - 4);
      ctx.fillRect(safeMaxX, barY + 2, barX + barW - safeMaxX - 2, barH - 4);

      const fillW = Math.max(0, Math.min(barW, (voltage / this.level.totalVoltage) * barW));
      ctx.fillStyle = isMatched ? COLORS.green : COLORS.red;
      this._roundRect(ctx, barX + 2, barY + 2, Math.max(0, fillW - 4), barH - 4, 4);
      ctx.fill();

      // Target marker on bar
      const targetX = barX + (target / this.level.totalVoltage) * barW;
      ctx.fillStyle = P.copperGlow;
      ctx.fillRect(targetX - 2, barY - 6, 4, barH + 12);

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('0V', barX, barY + 42);
      ctx.textAlign = 'center';
      ctx.fillStyle = P.copperGlow;
      ctx.fillText(`▲ Target ${target}V`, Math.max(barX + 66, Math.min(barX + barW - 68, targetX)), barY + 42);
      ctx.fillStyle = P.textMuted;
      ctx.textAlign = 'right';
      ctx.fillText(`${this.level.totalVoltage}V`, barX + barW, barY + 42);

      ctx.restore();
    }

    _drawCentralFlywheelConsole(ctx, P, stage, cal, stab) {
      const x = 406;
      const y = 128;
      const w = 468;
      const h = 428;
      const balanced = cal.isCorrect;
      const stateColor = balanced ? COLORS.green : COLORS.red;
      const stateTextColor = balanced ? COLORS.greenLight : COLORS.redLight;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, stateColor, 14);

      ctx.fillStyle = stateColor;
      ctx.fillRect(x + 26, y + 2, w - 52, 3);

      // Console Header
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FLYWHEEL POTENTIOMETER', x + w / 2, y + 32);

      ctx.fillStyle = this.level.isMasterChallenge ? '#ddd6fe' : P.textMuted;
      ctx.font = '11px Consolas, monospace';
      const stageSubtitle = this.level.isMasterChallenge
        ? `⚡ MASTER ${this.level.masterStageIndex + 1}/${this.level.masterStages.length}: ${stage.label.toUpperCase()} (±${this.level.cfg.TOLERANCE_VOLTS}V TOL)`
        : `CHALLENGE ${this.level.stageIndex + 1}/${this.level.stages.length}: ${stage.label.toUpperCase()} (±${this.level.cfg.TOLERANCE_VOLTS}V TOL)`;
      ctx.fillText(stageSubtitle, x + w / 2, y + 50);

      // Central Spinning Flywheel
      const fcx = x + w / 2;
      const fcy = y + 146;
      const fR = 72;
      const surge = this.level.surgeSystem;

      // Master Challenge ambient violet energy ring
      if (this.level.isMasterChallenge) {
        const mPulse = 0.4 + 0.6 * Math.sin(this.time * 5);
        ctx.beginPath();
        ctx.arc(fcx, fcy, fR + 18, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(167, 139, 250, ${0.42 * mPulse})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Surge Energy Pulse Shockwaves & Electrical Sparks around Flywheel
      if (surge.phase === 'warning' || surge.phase === 'active') {
        this._drawSurgeEnergyEffects(ctx, fcx, fcy, fR, surge.phase);
      }

      ctx.beginPath();
      ctx.arc(fcx, fcy, fR + 12, 0, Math.PI * 2);
      ctx.fillStyle = balanced ? 'rgba(34, 197, 94, 0.16)' : 'rgba(239, 68, 68, 0.1)';
      ctx.fill();

      ctx.save();
      ctx.translate(fcx, fcy);
      ctx.rotate(this.level.flywheelAngle);

      ctx.beginPath();
      ctx.arc(0, 0, fR, 0, Math.PI * 2);
      ctx.fillStyle = '#182430';
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#385068';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, fR + 7, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = stateColor;
      ctx.stroke();

      ctx.strokeStyle = '#4e6c88';
      ctx.lineWidth = 9;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (fR - 6), Math.sin(a) * (fR - 6));
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = P.copper;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fcd34d';
      ctx.stroke();
      ctx.restore();

      // Slider Section Divider
      ctx.strokeStyle = 'rgba(65, 98, 128, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 24, y + 252);
      ctx.lineTo(x + w - 24, y + 252);
      ctx.stroke();

      // Slider Direction Labels
      ctx.fillStyle = P.cyan;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('← MORE TO MOTOR A', this.sliderTrack.x, y + 278);

      ctx.fillStyle = '#38bdf8';
      ctx.textAlign = 'right';
      ctx.fillText('MORE TO MOTOR B →', this.sliderTrack.x + this.sliderTrack.w, y + 278);

      // Slider Track
      const tr = this.sliderTrack;
      ctx.fillStyle = '#091118';
      this._roundRect(ctx, tr.x, tr.y, tr.w, tr.h, 8);
      ctx.fill();
      ctx.strokeStyle = '#2d4459';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Tick marks along slider track (10% increments)
      for (let i = 0; i <= 10; i++) {
        const tx = tr.x + (i / 10) * tr.w;
        const major = i % 5 === 0;
        ctx.strokeStyle = '#3a536b';
        ctx.lineWidth = major ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(tx, tr.y - (major ? 7 : 4));
        ctx.lineTo(tx, tr.y - 1);
        ctx.stroke();
      }

      // Target Zone Highlight on Slider Track (shifts dynamically to reflect surge counter-position)
      const effectiveTargetA = stage.targetA - this.level.surgeSystem.currentOffsetVolts;
      const targetRatio = Math.max(0, Math.min(1, 1 - effectiveTargetA / this.level.totalVoltage));
      const tolRatio = this.level.cfg.TOLERANCE_VOLTS / this.level.totalVoltage;
      const zoneX = tr.x + Math.max(0, targetRatio - tolRatio) * tr.w;
      const zoneW = Math.max(10, Math.min(tr.w, tolRatio * 2 * tr.w));

      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      this._roundRect(ctx, zoneX, tr.y + 2, zoneW, tr.h - 4, 4);
      ctx.fill();
      ctx.strokeStyle = P.copperGlow;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Movable Slider Thumb (clamped strictly inside track bounds)
      const thumb = this.getSliderThumbCenter();
      const thumbW = 30;
      const thumbH = 44;
      const tx = thumb.x - thumbW / 2;
      const ty = thumb.y - thumbH / 2;

      ctx.fillStyle = this.isDraggingSlider || this.isHoveringSlider ? '#334e68' : '#223446';
      this._roundRect(ctx, tx, ty, thumbW, thumbH, 7);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = balanced
        ? COLORS.green
        : this.isDraggingSlider || this.isHoveringSlider
          ? P.cyan
          : COLORS.red;
      ctx.stroke();

      ctx.fillStyle = balanced ? COLORS.greenLight : P.copperGlow;
      this._roundRect(ctx, thumb.x - 2, ty + 8, 4, thumbH - 16, 2);
      ctx.fill();

      // Fine adjustment buttons (1V steps) & Voltage Split Readout
      this._drawSmallButton(ctx, this.minusBtn, '◀ -1V', this.hoveredButton === 'minus', P);
      this._drawSmallButton(ctx, this.plusBtn, '+1V ▶', this.hoveredButton === 'plus', P);

      ctx.fillStyle = P.textSecondary;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`BUS SPLIT: ${this.level.voltageA}V A  /  ${this.level.voltageB}V B`, x + w / 2, 493);

      // Lock-In / Warning Status Bar
      const lockX = x + 42;
      const lockY = 510;
      const lockW = w - 84;
      const lockH = 34;

      ctx.fillStyle = balanced ? '#071c12' : '#1f0d11';
      this._roundRect(ctx, lockX, lockY, lockW, lockH, 7);
      ctx.fill();
      ctx.strokeStyle = stateColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const holdPct = this.level.getHoldProgress();
      if (holdPct > 0) {
        ctx.fillStyle = COLORS.greenSoft;
        this._roundRect(ctx, lockX + 2, lockY + 2, (lockW - 4) * holdPct, lockH - 4, 5);
        ctx.fill();
      }

      ctx.fillStyle = stateTextColor;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      const surgePhase = this.level.surgeSystem.phase;
      let statusLabel;
      if (surgePhase === 'active') {
        const recPct = Math.round(
          (this.level.surgeSystem.recoveryHoldElapsed / this.level.surgeSystem.recoveryHoldSec) * 100
        );
        statusLabel = balanced
          ? `COUNTERING SURGE — STABILIZING ${recPct}%`
          : `SURGE ACTIVE (${this.level.surgeSystem.activeTimer.toFixed(1)}s) — ADJUST SLIDER!`;
      } else {
        statusLabel = balanced
          ? `STABLE POWER — LOCKING IN ${Math.round(holdPct * 100)}%`
          : stab.hasOverload || stab.hasUndervoltage
            ? `CRITICAL: ${stab.generatorStatus}`
            : `INSTABILITY WARNING (±${cal.maxError}V OFF TARGET)`;
      }
      ctx.fillText(statusLabel, x + w / 2, lockY + 21);

      ctx.restore();
    }

    _drawSurgeEnergyEffects(ctx, fcx, fcy, fR, phase) {
      ctx.save();
      const isActive = phase === 'active';
      const pulseSpeed = isActive ? 2.8 : 1.5;

      // Expanding concentric energy pulse rings
      for (let ring = 0; ring < 2; ring++) {
        const t = (this.time * pulseSpeed + ring * 0.5) % 1;
        const r = fR + 6 + t * (isActive ? 46 : 30);
        ctx.beginPath();
        ctx.arc(fcx, fcy, r, 0, Math.PI * 2);
        ctx.strokeStyle = isActive
          ? `rgba(250, 204, 21, ${(1 - t) * 0.65})`
          : `rgba(245, 158, 11, ${(1 - t) * 0.45})`;
        ctx.lineWidth = isActive ? 3 : 2;
        ctx.stroke();
      }

      // Jagged electrical spark arcs jumping around the flywheel during active surge
      if (isActive) {
        const boltCount = 5;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        for (let b = 0; b < boltCount; b++) {
          const baseAngle = this.time * 4.5 + (b * Math.PI * 2) / boltCount;
          const r1 = fR - 4;
          const rMid = fR + 14 + Math.sin(this.time * 35 + b * 3) * 7;
          const r2 = fR + 28;
          ctx.beginPath();
          ctx.moveTo(fcx + Math.cos(baseAngle) * r1, fcy + Math.sin(baseAngle) * r1);
          ctx.lineTo(
            fcx + Math.cos(baseAngle + 0.16) * rMid,
            fcy + Math.sin(baseAngle + 0.16) * rMid
          );
          ctx.lineTo(
            fcx + Math.cos(baseAngle - 0.08) * r2,
            fcy + Math.sin(baseAngle - 0.08) * r2
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawSurgeAlertBanner(ctx, P) {
      const surge = this.level.surgeSystem;
      if (surge.phase !== 'warning' && surge.phase !== 'active') return;

      const isWarning = surge.phase === 'warning';
      const pulse = 0.55 + 0.45 * Math.sin(this.time * (isWarning ? 10 : 14));
      const bw = 446;
      const bh = 34;
      const bx = (DynamoGame.CONFIG.LOGICAL_WIDTH - bw) / 2;
      const by = 134;

      ctx.save();
      ctx.fillStyle = isWarning ? 'rgba(69, 26, 3, 0.94)' : 'rgba(69, 10, 10, 0.94)';
      this._roundRect(ctx, bx, by, bw, bh, 7);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isWarning ? P.copperGlow : COLORS.red;
      ctx.stroke();

      // Blinking surge beacon dot
      ctx.beginPath();
      ctx.arc(bx + 18, by + bh / 2, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = isWarning ? '#fbbf24' : '#f87171';
      ctx.globalAlpha = pulse;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = isWarning ? '#fef3c7' : '#fee2e2';
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      const msg = isWarning
        ? `⚡ SURGE WARNING: ${surge.directionLabel} IN ${surge.warningTimer.toFixed(1)}s`
        : `⚡ POWER SURGE ACTIVE! RECOVER WITHIN ${surge.activeTimer.toFixed(1)}s`;
      ctx.fillText(msg, bx + bw / 2 + 6, by + 21);
      ctx.restore();
    }

    _drawLowTimeWarningOverlay(ctx) {
      const W = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const H = DynamoGame.CONFIG.LOGICAL_HEIGHT;
      const pulse = 0.45 + 0.55 * Math.sin(this.time * 9);

      ctx.save();
      // Pulsing perimeter warning frame
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.42 * pulse})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, W - 8, H - 8);

      // Dual corner industrial warning beacons (top-left & top-right)
      const beacons = [18, W - 18];
      for (const bx of beacons) {
        const by = 45;
        ctx.beginPath();
        ctx.arc(bx, by, 22, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(239, 68, 68, ${0.26 * pulse})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, Math.PI * 2);
        ctx.fillStyle = pulse > 0.5 ? '#ef4444' : '#f59e0b';
        ctx.fill();
      }
      ctx.restore();
    }

    _drawStageBanner(ctx) {
      const alpha = Math.min(1, this.level.stageBannerTimer);
      const tone = this.level.stageBannerTone || 'success';
      const palette = {
        success: { bg: '#064e3b', border: '#4ade80', text: '#ecfdf5' },
        warning: { bg: '#78350f', border: '#fbbf24', text: '#fef3c7' },
        danger: { bg: '#7f1d1d', border: '#f87171', text: '#fee2e2' },
        master: { bg: '#3b0764', border: '#a78bfa', text: '#f3e8ff' },
      }[tone] || { bg: '#064e3b', border: '#4ade80', text: '#ecfdf5' };

      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = 446;
      const bh = 40;
      const bx = (DynamoGame.CONFIG.LOGICAL_WIDTH - bw) / 2;
      const by = 172;

      ctx.fillStyle = palette.bg;
      this._roundRect(ctx, bx, by, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = palette.text;
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.level.stageBannerText, bx + bw / 2, by + 25);
      ctx.restore();
    }

    _drawTutorialBanner(ctx, P, cal) {
      const bx = 56;
      const by = 576;
      const bw = 1168;
      const bh = 112;

      ctx.save();
      const isMaster = this.level.isMasterChallenge;
      this._drawCardShell(ctx, bx, by, bw, bh, isMaster ? '#a78bfa' : P.cyan, 10);

      ctx.fillStyle = isMaster ? '#ddd6fe' : P.cyan;
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        isMaster
          ? '⚡ FINAL MASTER CHALLENGE // SUCCESS CONDITION'
          : 'TRAINING GUIDE // 100V VOLTAGE CALIBRATION SYSTEM',
        bx + 20,
        by + 26
      );

      ctx.fillStyle = P.textLight;
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      if (isMaster) {
        ctx.fillText(
          '1. SUCCESS CONDITION: Balance all 3 high-precision Master Targets within ±2 V before the 30s Master Countdown reaches 00:00.',
          bx + 20,
          by + 52
        );
        ctx.fillText(
          '2. Stay inside the [15V–85V] safe range and counter incoming Power Surges quickly to unlock Level 2: Twin Motor Challenge!',
          bx + 20,
          by + 74
        );
      } else {
        ctx.fillText(
          '1. Drag the slider (or press ← / → Arrow Keys, hold Shift for 5V jumps) to split the constant 100 V bus across Motor A & B.',
          bx + 20,
          by + 52
        );
        ctx.fillText(
          `2. Complete all ${this.level.stages.length} calibration challenges within 90s to enter the Final Master Challenge.`,
          bx + 20,
          by + 74
        );
      }

      const hint = this.level.getDirectionHint();
      let hintText = `LIVE STATUS: Balanced at ${cal.accuracyPct}% accuracy! Hold steady to lock in.`;
      let hintColor = COLORS.greenLight;
      if (hint === 'left') {
        hintText = `LIVE WARNING: Motor A needs +${cal.errorA} V — move the slider LEFT (←).`;
        hintColor = COLORS.redLight;
      } else if (hint === 'right') {
        hintText = `LIVE WARNING: Motor B needs +${cal.errorB} V — move the slider RIGHT (→).`;
        hintColor = COLORS.redLight;
      }

      ctx.fillStyle = hintColor;
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.fillText(hintText, bx + 20, by + 98);
      ctx.restore();
    }

    _drawSmallButton(ctx, rect, label, isHovered, P) {
      ctx.fillStyle = isHovered ? '#2a4157' : '#192735';
      this._roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fill();
      ctx.strokeStyle = isHovered ? P.cyan : '#375068';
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
      ctx.fillStyle = 'rgba(13, 21, 30, 0.96)';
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

  DynamoGame.TrainingStationRenderer = TrainingStationRenderer;
})(window);
