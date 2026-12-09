/**
 * 2D Canvas renderer and pointer hit-testing for Level 1: Training Station.
 * Draws Motor A, Motor B, Central Flywheel Potentiometer with movable slider,
 * live voltage & target readouts, score/progress/timer HUD, and tutorial banner.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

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
        y: 416,
        w: 372,
        h: 16,
      };
      this.minusBtn = { x: 454, y: 458, w: 66, h: 34 };
      this.plusBtn = { x: 760, y: 458, w: 66, h: 34 };
      this.tutorialBtn = { x: 1054, y: 16, w: 194, h: 58 };

      this.isDraggingSlider = false;
      this.isHoveringSlider = false;
      this.hoveredButton = null; // 'minus' | 'plus' | 'tutorial' | null
    }

    update(dt) {
      this.time += dt;
    }

    getSliderThumbCenter() {
      const x = this.sliderTrack.x + this.level.sliderRatio * this.sliderTrack.w;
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
        // Shift left toward Motor A
        this.level.nudgeSlider(-this.level.cfg.SLIDER_STEP);
        return true;
      }

      if (this._pointInRect(pt, this.plusBtn)) {
        // Shift right toward Motor B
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
      const consoleBox = { x: 406, y: 112, w: 468, h: 422 };
      if (!this._pointInRect(evt, consoleBox)) return false;

      const delta = evt.deltaY < 0 ? -this.level.cfg.SLIDER_STEP : this.level.cfg.SLIDER_STEP;
      this.level.nudgeSlider(delta);
      return true;
    }

    _updateSliderFromX(px) {
      const ratio = (px - this.sliderTrack.x) / this.sliderTrack.w;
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
      const balanced = this.level.isBalanced();

      // Subtle atmospheric dim over the turbine hall so gameplay instrumentation pops cleanly
      ctx.save();
      ctx.fillStyle = 'rgba(8, 14, 20, 0.34)';
      ctx.fillRect(0, 0, DynamoGame.CONFIG.LOGICAL_WIDTH, DynamoGame.CONFIG.LOGICAL_HEIGHT);
      ctx.restore();

      this._drawTopStatusCards(ctx, P);
      this._drawPowerBusbars(ctx, P, balanced);

      // Motor A (Left) and Motor B (Right)
      this._drawMotorUnit(ctx, {
        x: 56,
        y: 124,
        w: 310,
        h: 416,
        title: 'MOTOR UNIT A',
        subtitle: 'WEST TURBINE LINE',
        voltage: this.level.voltageA,
        target: stage.targetA,
        angle: this.level.motorAAngle,
        balanced,
        accent: P.cyan,
        P,
      });

      this._drawMotorUnit(ctx, {
        x: 914,
        y: 124,
        w: 310,
        h: 416,
        title: 'MOTOR UNIT B',
        subtitle: 'EAST TURBINE LINE',
        voltage: this.level.voltageB,
        target: stage.targetB,
        angle: this.level.motorBAngle,
        balanced,
        accent: '#38bdf8',
        P,
      });

      // Central Flywheel Potentiometer Console
      this._drawCentralFlywheelConsole(ctx, P, stage, balanced);

      // Stage Calibrated Banner
      if (this.level.stageBannerTimer > 0) {
        this._drawStageBanner(ctx, P);
      }

      // Beginner-friendly Tutorial Strip
      if (this.level.tutorialVisible) {
        this._drawTutorialBanner(ctx, P);
      }
    }

    _drawTopStatusCards(ctx, P) {
      // 1. Score Card
      this._drawCardShell(ctx, 32, 16, 210, 58, P.cyan);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('SCORE', 48, 36);
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 23px Consolas, monospace';
      ctx.fillText(String(this.level.score).padStart(4, '0'), 48, 62);

      // 2. Progress + Total Constant Voltage Card
      this._drawCardShell(ctx, 260, 16, 540, 58, '#22c55e');
      const completed = this.level.getCompletedCount();
      const totalStages = this.level.stages.length;
      const activeStageNum = Math.min(totalStages, this.level.stageIndex + 1);

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`CALIBRATION PROGRESS: STAGE ${activeStageNum} / ${totalStages}`, 276, 35);

      ctx.fillStyle = P.copperGlow;
      ctx.textAlign = 'right';
      ctx.fillText(`TOTAL BUS: ${this.level.totalVoltage} V (CONSTANT)`, 784, 35);

      // 4 segmented stage bars
      const segW = 118;
      const segGap = 11;
      for (let i = 0; i < totalStages; i++) {
        const sx = 276 + i * (segW + segGap);
        const sy = 46;
        const isDone = i < completed;
        const isCurrent = i === this.level.stageIndex && this.level.status === 'playing';
        ctx.fillStyle = isDone ? '#22c55e' : isCurrent ? 'rgba(34, 211, 238, 0.35)' : '#1a2836';
        this._roundRect(ctx, sx, sy, segW, 14, 4);
        ctx.fill();
        if (isCurrent) {
          ctx.strokeStyle = P.cyan;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // 3. Challenge Timer Card
      const secs = Math.ceil(this.level.timeRemaining);
      const mins = Math.floor(secs / 60);
      const rem = secs % 60;
      const timeStr = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
      const timerColor = secs <= 15 ? P.copperGlow : P.cyan;

      this._drawCardShell(ctx, 818, 16, 218, 58, timerColor);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TRAINING TIMER', 834, 36);
      ctx.fillStyle = timerColor;
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillText(timeStr, 834, 63);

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

    _drawPowerBusbars(ctx, P, balanced) {
      const busColor = balanced ? '#22c55e' : P.cyan;
      const ratioA = this.level.voltageA / this.level.totalVoltage;
      const ratioB = this.level.voltageB / this.level.totalVoltage;

      ctx.save();
      // Left conduit: Central Flywheel -> Motor A
      ctx.strokeStyle = '#1f3042';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(406, 240);
      ctx.lineTo(366, 240);
      ctx.moveTo(406, 274);
      ctx.lineTo(366, 274);
      ctx.stroke();

      // Right conduit: Central Flywheel -> Motor B
      ctx.beginPath();
      ctx.moveTo(874, 240);
      ctx.lineTo(914, 240);
      ctx.moveTo(874, 274);
      ctx.lineTo(914, 274);
      ctx.stroke();

      // Animated energy pulses flowing outward to Motor A & Motor B
      ctx.strokeStyle = busColor;
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 14]);
      ctx.lineDashOffset = this.time * (35 + ratioA * 95);
      ctx.beginPath();
      ctx.moveTo(412, 240);
      ctx.lineTo(360, 240);
      ctx.stroke();

      ctx.lineDashOffset = -this.time * (35 + ratioB * 95);
      ctx.beginPath();
      ctx.moveTo(868, 240);
      ctx.lineTo(920, 240);
      ctx.stroke();
      ctx.restore();
    }

    _drawMotorUnit(ctx, cfg) {
      const { x, y, w, h, title, subtitle, voltage, target, angle, balanced, accent, P } = cfg;
      const isMatched = Math.abs(voltage - target) <= this.level.cfg.TOLERANCE_VOLTS;
      const borderCol = isMatched ? '#22c55e' : P.panelBorder;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      // Top status bar
      ctx.fillStyle = isMatched ? '#22c55e' : accent;
      ctx.fillRect(x + 20, y + 2, w - 40, 3);

      // Title & Status LED
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, x + 22, y + 34);

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(subtitle, x + 22, y + 52);

      // Status Pill
      const pillW = 92;
      const pillX = x + w - pillW - 18;
      ctx.fillStyle = isMatched ? 'rgba(34, 197, 94, 0.18)' : 'rgba(15, 25, 36, 0.9)';
      this._roundRect(ctx, pillX, y + 20, pillW, 24, 5);
      ctx.fill();
      ctx.strokeStyle = isMatched ? '#22c55e' : '#334c64';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = isMatched ? '#86efac' : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isMatched ? 'MATCHED' : 'TUNING', pillX + pillW / 2, y + 36);

      // Rotating Dynamo Motor Graphic
      const rcx = x + w / 2;
      const rcy = y + 148;
      const radius = 64;

      // Outer stator housing ring
      ctx.beginPath();
      ctx.arc(rcx, rcy, radius + 12, 0, Math.PI * 2);
      ctx.fillStyle = '#0d1620';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = isMatched ? '#22c55e' : '#2f465e';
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

      // Center illuminated core proportional to voltage
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = isMatched ? '#14532d' : '#162433';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = isMatched ? '#4ade80' : accent;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 8 + loadRatio * 7, 0, Math.PI * 2);
      ctx.fillStyle = isMatched ? '#4ade80' : accent;
      ctx.globalAlpha = 0.45 + loadRatio * 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();

      // Voltage Readouts Box
      const readY = y + 236;
      ctx.fillStyle = '#091118';
      this._roundRect(ctx, x + 20, readY, w - 40, 82, 8);
      ctx.fill();
      ctx.strokeStyle = isMatched ? '#22c55e' : '#2a4055';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('CURRENT VOLTAGE', x + 34, readY + 24);

      ctx.fillStyle = isMatched ? '#4ade80' : P.textLight;
      ctx.font = 'bold 30px Consolas, monospace';
      ctx.fillText(`${voltage} V`, x + 34, readY + 60);

      // Target Voltage Display on right side of readout box
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('TARGET', x + w - 34, readY + 24);

      ctx.fillStyle = P.copperGlow;
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillText(`${target} V`, x + w - 34, readY + 58);

      // Horizontal Voltage Meter Bar with Target Marker
      const barX = x + 22;
      const barY = y + 336;
      const barW = w - 44;
      const barH = 22;

      ctx.fillStyle = '#0b131b';
      this._roundRect(ctx, barX, barY, barW, barH, 5);
      ctx.fill();
      ctx.strokeStyle = '#283d52';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const fillW = Math.max(0, Math.min(barW, (voltage / this.level.totalVoltage) * barW));
      ctx.fillStyle = isMatched ? '#22c55e' : accent;
      this._roundRect(ctx, barX + 2, barY + 2, Math.max(0, fillW - 4), barH - 4, 4);
      ctx.fill();

      // Target tick marker on bar
      const targetX = barX + (target / this.level.totalVoltage) * barW;
      ctx.fillStyle = P.copperGlow;
      ctx.fillRect(targetX - 2, barY - 6, 4, barH + 12);

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('0 V', barX, barY + 42);
      ctx.textAlign = 'center';
      ctx.fillStyle = P.copperGlow;
      ctx.fillText(`▲ Target ${target} V`, Math.max(barX + 54, Math.min(barX + barW - 54, targetX)), barY + 42);
      ctx.fillStyle = P.textMuted;
      ctx.textAlign = 'right';
      ctx.fillText(`${this.level.totalVoltage} V`, barX + barW, barY + 42);

      ctx.restore();
    }

    _drawCentralFlywheelConsole(ctx, P, stage, balanced) {
      const x = 406;
      const y = 110;
      const w = 468;
      const h = 446;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, balanced ? '#22c55e' : P.panelBorder, 14);

      ctx.fillStyle = balanced ? '#22c55e' : P.cyan;
      ctx.fillRect(x + 26, y + 2, w - 52, 3);

      // Console Header
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FLYWHEEL POTENTIOMETER', x + w / 2, y + 32);

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(`STAGE ${this.level.stageIndex + 1}: ${stage.label.toUpperCase()}`, x + w / 2, y + 50);

      // Central Spinning Flywheel
      const fcx = x + w / 2;
      const fcy = y + 150;
      const fR = 76;

      // Flywheel outer glow when balanced
      if (balanced) {
        ctx.beginPath();
        ctx.arc(fcx, fcy, fR + 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
        ctx.fill();
      }

      ctx.save();
      ctx.translate(fcx, fcy);
      ctx.rotate(this.level.flywheelAngle);

      // Heavy outer rim
      ctx.beginPath();
      ctx.arc(0, 0, fR, 0, Math.PI * 2);
      ctx.fillStyle = '#182430';
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#385068';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, fR + 7, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = balanced ? '#4ade80' : P.cyan;
      ctx.stroke();

      // 6 Flywheel spokes
      ctx.strokeStyle = '#4e6c88';
      ctx.lineWidth = 9;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (fR - 6), Math.sin(a) * (fR - 6));
        ctx.stroke();
      }

      // Copper inner hub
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

      // Tick marks along slider track
      for (let i = 0; i <= 12; i++) {
        const tx = tr.x + (i / 12) * tr.w;
        const major = i % 3 === 0;
        ctx.strokeStyle = '#3a536b';
        ctx.lineWidth = major ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(tx, tr.y - (major ? 7 : 4));
        ctx.lineTo(tx, tr.y - 1);
        ctx.stroke();
      }

      // Target Zone Highlight on Slider Track
      const targetRatio = 1 - stage.targetA / this.level.totalVoltage;
      const tolRatio = this.level.cfg.TOLERANCE_VOLTS / this.level.totalVoltage;
      const zoneX = tr.x + Math.max(0, targetRatio - tolRatio) * tr.w;
      const zoneW = Math.min(tr.w, tolRatio * 2 * tr.w);

      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      this._roundRect(ctx, zoneX, tr.y + 2, zoneW, tr.h - 4, 4);
      ctx.fill();
      ctx.strokeStyle = P.copperGlow;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Movable Slider Thumb
      const thumb = this.getSliderThumbCenter();
      const thumbW = 30;
      const thumbH = 44;
      const tx = thumb.x - thumbW / 2;
      const ty = thumb.y - thumbH / 2;

      ctx.fillStyle = this.isDraggingSlider || this.isHoveringSlider ? '#334e68' : '#223446';
      this._roundRect(ctx, tx, ty, thumbW, thumbH, 7);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = balanced ? '#4ade80' : this.isDraggingSlider || this.isHoveringSlider ? P.cyan : '#627d98';
      ctx.stroke();

      // Center grip notch on slider thumb
      ctx.fillStyle = balanced ? '#4ade80' : P.copperGlow;
      this._roundRect(ctx, thumb.x - 2, ty + 8, 4, thumbH - 16, 2);
      ctx.fill();

      // Fine adjustment buttons & Ratio readout
      this._drawSmallButton(ctx, this.minusBtn, '◀ -2%', this.hoveredButton === 'minus', P);
      this._drawSmallButton(ctx, this.plusBtn, '+2% ▶', this.hoveredButton === 'plus', P);

      ctx.fillStyle = P.textSecondary;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      const pctA = Math.round((this.level.voltageA / this.level.totalVoltage) * 100);
      const pctB = 100 - pctA;
      ctx.fillText(`SPLIT: ${pctA}% A  /  ${pctB}% B`, x + w / 2, 480);

      // Lock-In Calibration Feedback Bar
      const lockX = x + 48;
      const lockY = 504;
      const lockW = w - 96;
      const lockH = 34;

      ctx.fillStyle = '#091118';
      this._roundRect(ctx, lockX, lockY, lockW, lockH, 7);
      ctx.fill();
      ctx.strokeStyle = balanced ? '#22c55e' : '#283d52';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const holdPct = this.level.getHoldProgress();
      if (holdPct > 0) {
        ctx.fillStyle = balanced ? 'rgba(34, 197, 94, 0.35)' : 'rgba(34, 211, 238, 0.2)';
        this._roundRect(ctx, lockX + 2, lockY + 2, (lockW - 4) * holdPct, lockH - 4, 5);
        ctx.fill();
      }

      ctx.fillStyle = balanced ? '#86efac' : P.textMuted;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      const statusLabel = balanced
        ? `TARGET MATCHED — LOCKING IN ${Math.round(holdPct * 100)}%`
        : 'ALIGN SLIDER WITH TARGET ZONE';
      ctx.fillText(statusLabel, x + w / 2, lockY + 21);

      ctx.restore();
    }

    _drawStageBanner(ctx, P) {
      const alpha = Math.min(1, this.level.stageBannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = 380;
      const bh = 42;
      const bx = (DynamoGame.CONFIG.LOGICAL_WIDTH - bw) / 2;
      const by = 84;

      ctx.fillStyle = '#064e3b';
      this._roundRect(ctx, bx, by, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ecfdf5';
      ctx.font = 'bold 15px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.level.stageBannerText, bx + bw / 2, by + 26);
      ctx.restore();
    }

    _drawTutorialBanner(ctx, P) {
      const bx = 56;
      const by = 576;
      const bw = 1168;
      const bh = 112;

      ctx.save();
      this._drawCardShell(ctx, bx, by, bw, bh, P.cyan, 10);

      ctx.fillStyle = P.cyan;
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TRAINING GUIDE // HOW TO BALANCE VOLTAGE', bx + 20, by + 26);

      ctx.fillStyle = P.textLight;
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        '1. Drag the central slider (or press ← / → Arrow Keys) to split the constant 240 V power between Motor A and Motor B.',
        bx + 20,
        by + 52
      );
      ctx.fillText(
        '2. Match both Target Voltages within ±5 V and hold steady for 1 second to complete each of the 4 calibration stages.',
        bx + 20,
        by + 74
      );

      // Live adaptive beginner hint
      const hint = this.level.getDirectionHint();
      let hintText = 'LIVE HINT: Target matched! Hold the slider steady to lock in this stage.';
      let hintColor = '#4ade80';
      if (hint === 'left') {
        hintText = 'LIVE HINT: Motor A needs more voltage — move the slider LEFT (←).';
        hintColor = P.copperGlow;
      } else if (hint === 'right') {
        hintText = 'LIVE HINT: Motor B needs more voltage — move the slider RIGHT (→).';
        hintColor = P.copperGlow;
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
