/**
 * 2D Canvas Instrumentation for Level 4: Backspin Crisis Final Challenge (Phase 24/30).
 * Renders the animated reverse-spinning central flywheel, 5-stage/Final Mission progress & timer,
 * Torque Safety meter, real-time Turbine Temperature gauge, Safe Torque Range bar,
 * Emergency Shutdown [E] + Surge [Space] + Lock [Enter] controls, and beginner hints.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  const COLORS = Object.freeze({
    cyan: '#38bdf8',
    cyanLight: '#bae6fd',
    green: '#22c55e',
    greenLight: '#86efac',
    amber: '#f59e0b',
    amberLight: '#fde68a',
    red: '#ef4444',
    redLight: '#fca5a5',
  });

  class BackspinRenderer {
    /**
     * @param {DynamoGame.BackspinLevel} level
     */
    constructor(level) {
      this.level = level;
      this.time = 0;

      this.sliderTrack = { x: 472, y: 336, w: 336, h: 16 };
      this.minusBtn = { x: 472, y: 366, w: 72, h: 30 };
      this.plusBtn = { x: 736, y: 366, w: 72, h: 30 };
      this.lockBtn = { x: 466, y: 476, w: 116, h: 38 };
      this.shutdownBtn = { x: 588, y: 476, w: 126, h: 38 };
      this.surgeTestBtn = { x: 720, y: 476, w: 94, h: 38 };
      this.tutorialBtn = { x: 1052, y: 16, w: 196, h: 58 };

      this.draggingSlider = false;
      this.hoveringSlider = false;
      this.hoveredButton = null;
    }

    update(dt) {
      this.time += dt;
    }

    getThumbCenter() {
      return {
        x: this.sliderTrack.x + this.level.visualSliderRatio * this.sliderTrack.w,
        y: this.sliderTrack.y + this.sliderTrack.h / 2,
      };
    }

    handlePointerDown(pt) {
      if (this._pointInRect(pt, this.tutorialBtn)) {
        this.level.toggleTutorial();
        return true;
      }

      if (this.level.status !== 'playing') return false;

      if (this._pointInRect(pt, this.lockBtn)) {
        this.level.submitControl();
        return true;
      }
      if (this._pointInRect(pt, this.shutdownBtn)) {
        this.level.triggerEmergencyShutdown();
        return true;
      }
      if (this._pointInRect(pt, this.surgeTestBtn)) {
        this.level.triggerOverloadEvent();
        return true;
      }
      if (this._pointInRect(pt, this.minusBtn)) {
        this.level.nudgeSlider(-this.level.cfg.SLIDER_STEP_VOLTS);
        return true;
      }
      if (this._pointInRect(pt, this.plusBtn)) {
        this.level.nudgeSlider(this.level.cfg.SLIDER_STEP_VOLTS);
        return true;
      }
      if (this._inSliderHitArea(pt)) {
        this.draggingSlider = true;
        this._updateSliderFromX(pt.x);
        return true;
      }
      return false;
    }

    handlePointerMove(pt) {
      this.hoveringSlider = this.level.status === 'playing' && this._inSliderHitArea(pt);
      if (this._pointInRect(pt, this.tutorialBtn)) {
        this.hoveredButton = 'tutorial';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.lockBtn)) {
        this.hoveredButton = 'lock';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.shutdownBtn)) {
        this.hoveredButton = 'shutdown';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.surgeTestBtn)) {
        this.hoveredButton = 'surgeTest';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.minusBtn)) {
        this.hoveredButton = 'minus';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.plusBtn)) {
        this.hoveredButton = 'plus';
      } else {
        this.hoveredButton = null;
      }

      if (this.draggingSlider) {
        this._updateSliderFromX(pt.x);
      }
    }

    handlePointerUp() {
      this.draggingSlider = false;
    }

    handleWheel(evt) {
      if (this.level.status !== 'playing') return false;
      const step = evt.deltaY < 0 ? -2 : 2;
      this.level.nudgeSlider(step);
      return true;
    }

    _inSliderHitArea(pt) {
      return this._pointInRect(pt, {
        x: this.sliderTrack.x - 18,
        y: this.sliderTrack.y - 24,
        w: this.sliderTrack.w + 36,
        h: 64,
      });
    }

    _updateSliderFromX(px) {
      const clampedX = Math.max(this.sliderTrack.x, Math.min(this.sliderTrack.x + this.sliderTrack.w, px));
      this.level.setSliderRatio((clampedX - this.sliderTrack.x) / this.sliderTrack.w);
    }

    _pointInRect(pt, r) {
      return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
    }

    render(ctx) {
      const P = DynamoGame.CONFIG.PALETTE;
      const snap = this.level.getTelemetrySnapshot();

      this._drawTopCards(ctx, P, snap);
      this._drawDirectionAndSafetyPanel(ctx, P, snap);
      this._drawCentralBackspinPanel(ctx, P, snap);
      this._drawTorqueAndThermalPanel(ctx, P, snap);

      if (this.level.bannerTimer > 0) {
        this._drawBanner(ctx);
      }

      if (this.level.tutorialVisible) {
        this._drawTutorialBanner(ctx, P, snap);
      }
    }

    _drawTopCards(ctx, P, snap) {
      const statusCol = snap.shutdownActive
        ? COLORS.cyan
        : snap.isOverload || snap.isTorqueDangerous
          ? COLORS.red
          : snap.isTorqueSafe
            ? COLORS.green
            : COLORS.amber;

      // 1. Level 4 Score & Best Card
      this._drawCardShell(ctx, 32, 16, 240, 58, '#475569');
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 4 SCORE', 48, 35);
      ctx.fillStyle = COLORS.redLight;
      ctx.textAlign = 'right';
      ctx.fillText(`BEST ${String(snap.bestScore).padStart(4, '0')}`, 256, 35);
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 23px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(snap.score).padStart(4, '0'), 48, 62);

      // 2. 5-Stage / Final Mission Progress & Timer Card
      const isFinal = Boolean(snap.isFinalMission);
      const completed = snap.completedCount ?? 0;
      const total = snap.totalStages ?? 5;
      const activeNum = snap.stageNumber ?? 1;
      const card2Col = isFinal
        ? snap.isOverload
          ? COLORS.red
          : COLORS.amber
        : snap.isEventWarning || snap.isEventActive
          ? COLORS.red
          : statusCol;

      this._drawCardShell(ctx, 288, 16, 480, 58, card2Col);
      ctx.fillStyle = isFinal ? COLORS.amberLight : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        isFinal
          ? `🔥 FINAL BACKSPIN ${activeNum}/${total} (${completed}/${total} DONE)`
          : `BACKSPIN TASK ${activeNum}/${total} (${completed}/${total} DONE)`,
        304,
        34
      );

      ctx.fillStyle = snap.lowTimeWarning
        ? COLORS.redLight
        : snap.isTorqueSafe
          ? COLORS.greenLight
          : COLORS.amberLight;
      ctx.textAlign = 'right';
      ctx.fillText(
        `SAFE <=${snap.safeMaxTorque}% • ${isFinal ? 'FINAL' : 'TIME'}: ${snap.timeRemaining}s`,
        752,
        34
      );

      const segGap = 9;
      const segW = Math.floor((448 - (total - 1) * segGap) / total);
      const activeIdx = isFinal ? this.level.finalStageIndex : this.level.stageIndex;
      for (let i = 0; i < total; i++) {
        const sx = 304 + i * (segW + segGap);
        const sy = 44;
        const isDone = i < completed;
        const isCurrent = i === activeIdx && this.level.status !== 'completed';
        ctx.fillStyle = isDone
          ? COLORS.green
          : isCurrent
            ? snap.isOverload
              ? 'rgba(239, 68, 68, 0.38)'
              : isFinal
                ? 'rgba(245, 158, 11, 0.36)'
                : 'rgba(56, 189, 248, 0.3)'
            : '#0f1722';
        this._roundRect(ctx, sx, sy, segW, 14, 4);
        ctx.fill();
        if (isCurrent) {
          ctx.strokeStyle = card2Col;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }

      // 3. Overload / Shutdown / Direction Status Card
      this._drawCardShell(ctx, 784, 16, 252, 58, statusCol);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        snap.shutdownActive
          ? '🛑 SHUTDOWN COOLING'
          : snap.isOverload
            ? '🔥 TURBINE OVERLOAD!'
            : snap.isEventWarning
              ? '⚠ REVERSE WARNING!'
              : snap.isEventActive
                ? '⚡ SURGE ACTIVE'
                : snap.isTorqueSafe
                  ? '✓ TURBINE SAFE'
                  : '⚠ EXCEEDS SAFE LIMIT',
        800,
        35
      );
      ctx.fillStyle = snap.shutdownActive
        ? COLORS.cyanLight
        : snap.isOverload || snap.isEventWarning || snap.isEventActive
          ? COLORS.redLight
          : snap.isTorqueSafe
            ? COLORS.greenLight
            : COLORS.amberLight;
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillText(
        snap.shutdownActive
          ? `COOLING ${snap.shutdownTimer.toFixed(1)}s (${snap.turbineTempC}°C)`
          : snap.isOverload
            ? `TEMP ${snap.turbineTempC}°C • SHUTDOWN!`
            : snap.isEventWarning
              ? `SURGE IN ${Math.ceil(snap.eventWarningTimer)}s`
              : snap.isEventActive
                ? `RECOVER ${snap.recoveryProgressPct}% (${snap.turbineTempC}°C)`
                : snap.isReverseSpin
                  ? `⟲ REV (${snap.rotorRpm} RPM)`
                  : `⟳ FWD (+${snap.rotorRpm} RPM)`,
        800,
        59
      );

      // 4. Guide Toggle
      const tb = this.tutorialBtn;
      const tbHover = this.hoveredButton === 'tutorial';
      this._drawCardShell(ctx, tb.x, tb.y, tb.w, tb.h, tbHover ? COLORS.red : '#475569');
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SAFETY BRIEFING', tb.x + tb.w / 2, tb.y + 21);
      ctx.fillStyle = this.level.tutorialVisible ? COLORS.amberLight : P.textLight;
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(this.level.tutorialVisible ? 'HIDE TIP ▲' : 'SHOW TIP ▼', tb.x + tb.w / 2, tb.y + 44);
    }

    _drawDirectionAndSafetyPanel(ctx, P, snap) {
      const x = 52;
      const y = 112;
      const w = 356;
      const h = 442;
      const lowSafety = snap.torqueSafetyPct < 45;
      const borderCol = snap.shutdownActive
        ? COLORS.cyan
        : lowSafety || snap.isOverload
          ? COLORS.red
          : snap.isTorqueSafe
            ? COLORS.green
            : COLORS.amber;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('ROTATION & SAFETY', x + 24, y + 32);
      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText('DIRECTION, FLYWHEEL RPM & SAFETY', x + 24, y + 49);

      const cx = x + w / 2;
      const cy = y + 128;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.fillStyle = '#090c12';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      ctx.rotate(this.level.turbineAngle);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = snap.shutdownActive
          ? '#0369a1'
          : snap.isTorqueSafe
            ? '#15803d'
            : snap.isReverseSpin
              ? '#b91c1c'
              : '#0284c7';
        ctx.fillRect(-4, -44, 8, 24);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = snap.shutdownActive ? COLORS.cyanLight : COLORS.amberLight;
      ctx.stroke();
      ctx.restore();

      // Spin Direction & Flywheel Speed Box
      const boxX = x + 24;
      const boxY = y + 198;
      const boxW = w - 48;
      const boxH = 104;
      ctx.fillStyle = '#080c12';
      this._roundRect(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TURBINE DIRECTION', boxX + 16, boxY + 22);
      ctx.fillStyle = snap.shutdownActive
        ? COLORS.cyanLight
        : snap.isReverseSpin
          ? COLORS.redLight
          : COLORS.greenLight;
      ctx.font = 'bold 21px Consolas, monospace';
      ctx.fillText(
        snap.shutdownActive
          ? '🛑 STOPPED (COOLING)'
          : snap.isReverseSpin
            ? '⟲ REVERSE (CCW)'
            : '⟳ FORWARD (CW)',
        boxX + 16,
        boxY + 48
      );

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText('FLYWHEEL SPEED INDICATOR', boxX + 16, boxY + 72);
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 18px Consolas, monospace';
      ctx.fillText(
        `${snap.flywheelRpm > 0 ? '+' : ''}${snap.flywheelRpm} RPM`,
        boxX + 16,
        boxY + 94
      );

      // Dedicated Torque Safety Meter (Phase 24)
      const safY = y + 314;
      const safH = 74;
      const safPct = snap.torqueSafetyPct ?? 100;
      const safCol = safPct >= 65 ? COLORS.green : safPct >= 38 ? COLORS.amber : COLORS.red;
      ctx.fillStyle = '#080c12';
      this._roundRect(ctx, boxX, safY, boxW, safH, 10);
      ctx.fill();
      ctx.strokeStyle = safCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TORQUE SAFETY METER', boxX + 14, safY + 20);
      ctx.fillStyle = safPct >= 65 ? COLORS.greenLight : safPct >= 38 ? COLORS.amberLight : COLORS.redLight;
      ctx.textAlign = 'right';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.fillText(`${safPct}%`, boxX + boxW - 14, safY + 21);

      const sbX = boxX + 14;
      const sbY = safY + 32;
      const sbW = boxW - 28;
      ctx.fillStyle = '#111827';
      this._roundRect(ctx, sbX, sbY, sbW, 18, 5);
      ctx.fill();
      ctx.fillStyle = safCol;
      this._roundRect(ctx, sbX + 2, sbY + 2, Math.max(4, ((sbW - 4) * safPct) / 100), 14, 4);
      ctx.fill();

      ctx.fillStyle = safPct < 38 ? COLORS.redLight : P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        safPct < 38 ? '⚠ CRITICAL SAFETY — SHUTDOWN [E] OR BRAKE!' : 'SAFETY MARGIN OK (>0% REQUIRED)',
        boxX + boxW / 2,
        safY + 65
      );

      ctx.fillStyle = snap.isTorqueSafe ? COLORS.greenLight : COLORS.redLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        snap.shutdownActive
          ? 'EMERGENCY SHUTDOWN ACTIVE'
          : snap.isTorqueSafe
            ? `✓ WITHIN SAFE TORQUE (<=${snap.safeMaxTorque}%)`
            : '✗ HIGH REVERSE SPIN — SLIDE LEFT',
        x + w / 2,
        y + h - 22
      );
      ctx.restore();
    }

    _drawCentralBackspinPanel(ctx, P, snap) {
      const x = 442;
      const y = 112;
      const w = 396;
      const h = 442;
      const isFinal = Boolean(snap.isFinalMission);
      const borderCol = snap.shutdownActive
        ? COLORS.cyan
        : snap.isOverload || snap.isTorqueDangerous
          ? COLORS.red
          : snap.isTorqueSafe
            ? COLORS.green
            : isFinal
              ? COLORS.amber
              : COLORS.amber;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      const stage = this.level.getCurrentStage();
      ctx.fillStyle = isFinal ? COLORS.amberLight : P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isFinal ? '🔥 FINAL BACKSPIN MISSION' : 'BACKSPIN SAFETY CONSOLE', x + w / 2, y + 28);
      ctx.fillStyle = snap.isTorqueSafe ? COLORS.greenLight : COLORS.cyanLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(
        `${isFinal ? 'FINAL ' : ''}STAGE ${snap.stageNumber}/${snap.totalStages}: ${stage.label.toUpperCase()} (SAFE <=${snap.safeMaxTorque}%)`,
        x + w / 2,
        y + 46
      );

      // Animated Reverse-Spinning Flywheel
      const fcx = x + w / 2;
      const fcy = y + 122;
      const fR = 58;

      ctx.beginPath();
      ctx.arc(fcx, fcy, fR, 0, Math.PI * 2);
      ctx.fillStyle = '#090e14';
      ctx.fill();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      ctx.save();
      ctx.translate(fcx, fcy);
      ctx.rotate(this.level.flywheelAngle);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = snap.shutdownActive
          ? '#0369a1'
          : snap.isTorqueSafe
            ? '#15803d'
            : snap.isReverseSpin
              ? '#7f1d1d'
              : '#1e3a5f';
        ctx.fillRect(-5, -fR + 8, 10, fR - 18);
        ctx.fillStyle = snap.isTorqueSafe ? COLORS.greenLight : COLORS.redLight;
        ctx.beginPath();
        ctx.arc(0, -fR + 12, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = snap.isTorqueSafe ? COLORS.greenLight : COLORS.amberLight;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = snap.isOverload ? COLORS.redLight : snap.isTorqueSafe ? COLORS.greenLight : COLORS.amberLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(
        `FLYWHEEL: ${snap.flywheelRpm > 0 ? '+' : ''}${snap.flywheelRpm} RPM  •  TEMP: ${snap.turbineTempC}°C`,
        fcx,
        y + 198
      );

      // Potentiometer Slider
      const tr = this.sliderTrack;
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('← COUNTER BRAKE', tr.x, tr.y - 12);
      ctx.textAlign = 'right';
      ctx.fillText('RELEASE →', tr.x + tr.w, tr.y - 12);

      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, tr.x, tr.y, tr.w, tr.h, 8);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const thumb = this.getThumbCenter();
      ctx.fillStyle = this.draggingSlider || this.hoveringSlider ? '#334155' : '#1e293b';
      this._roundRect(ctx, thumb.x - 14, thumb.y - 18, 28, 36, 7);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = borderCol;
      ctx.stroke();
      ctx.fillStyle = snap.isTorqueSafe ? COLORS.greenLight : COLORS.redLight;
      this._roundRect(ctx, thumb.x - 2, thumb.y - 10, 4, 20, 2);
      ctx.fill();

      this._drawSmallButton(ctx, this.minusBtn, '◀ -1V', this.hoveredButton === 'minus', COLORS.cyan, P);
      this._drawSmallButton(ctx, this.plusBtn, '+1V ▶', this.hoveredButton === 'plus', COLORS.cyan, P);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('KEYS: A/D OR ←/→', x + w / 2, this.minusBtn.y + 20);

      // Recovery & Shutdown Cooling Progress Bar
      const lockX = x + 30;
      const lockY = y + 306;
      const lockW = w - 60;
      const lockH = 26;
      const recRatio = snap.recoveryProgress ?? snap.holdProgress ?? 0;
      const recPct = snap.recoveryProgressPct ?? Math.round(recRatio * 100);
      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, lockX, lockY, lockW, lockH, 6);
      ctx.fill();
      ctx.strokeStyle = snap.shutdownActive
        ? COLORS.cyan
        : snap.isTorqueSafe
          ? COLORS.green
          : snap.isEventActive
            ? COLORS.red
            : '#334155';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (recRatio > 0) {
        ctx.fillStyle = snap.shutdownActive || snap.isEventActive
          ? 'rgba(56, 189, 248, 0.42)'
          : 'rgba(34, 197, 94, 0.36)';
        this._roundRect(ctx, lockX + 2, lockY + 2, (lockW - 4) * recRatio, lockH - 4, 4);
        ctx.fill();
      }
      ctx.fillStyle = snap.shutdownActive || snap.isEventActive ? COLORS.cyanLight : snap.isTorqueSafe ? COLORS.greenLight : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        snap.shutdownActive
          ? `SHUTDOWN RECOVERY: ${recPct}% (${snap.shutdownTimer.toFixed(1)}s)`
          : snap.isEventActive
            ? `SURGE RECOVERY: ${recPct}% (${snap.eventActiveTimer.toFixed(1)}s LEFT)`
            : snap.isTorqueSafe
              ? `STAGE LOCKING: ${recPct}% (+PTS!)`
              : `RECOVERY PROGRESS: ${recPct}% — HOLD <=${snap.safeMaxTorque}%`,
        x + w / 2,
        lockY + 17
      );

      // Three crisp bottom control buttons: Lock Torque, Emergency Shutdown, Surge Test
      const lb = this.lockBtn;
      const lbHover = this.hoveredButton === 'lock';
      ctx.fillStyle = snap.isTorqueSafe && !snap.shutdownActive
        ? (lbHover ? '#166534' : '#0c3b23')
        : (lbHover ? '#334155' : '#0f172a');
      this._roundRect(ctx, lb.x, lb.y, lb.w, lb.h, 8);
      ctx.fill();
      ctx.strokeStyle = snap.isTorqueSafe ? COLORS.green : '#64748b';
      ctx.lineWidth = lbHover || snap.isTorqueSafe ? 2 : 1.4;
      ctx.stroke();
      ctx.fillStyle = snap.isTorqueSafe ? COLORS.greenLight : P.textLight;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓ LOCK [ENTER]', lb.x + lb.w / 2, lb.y + lb.h / 2);

      const eb = this.shutdownBtn;
      const ebHover = this.hoveredButton === 'shutdown';
      const canShut = !snap.shutdownActive && snap.shutdownCooldown <= 0;
      ctx.fillStyle = snap.shutdownActive
        ? '#0c4a6e'
        : canShut
          ? (ebHover ? '#92400e' : '#451a03')
          : '#1e293b';
      this._roundRect(ctx, eb.x, eb.y, eb.w, eb.h, 8);
      ctx.fill();
      ctx.strokeStyle = snap.shutdownActive ? COLORS.cyan : snap.isOverload ? COLORS.red : COLORS.amber;
      ctx.lineWidth = snap.isOverload || ebHover ? 2 : 1.5;
      ctx.stroke();
      ctx.fillStyle = snap.shutdownActive ? COLORS.cyanLight : COLORS.amberLight;
      ctx.fillText(
        snap.shutdownActive
          ? `COOLING ${snap.shutdownTimer.toFixed(1)}s`
          : snap.shutdownCooldown > 0
            ? `CD (${snap.shutdownCooldown.toFixed(1)}s)`
            : '🛑 SHUTDOWN [E]',
        eb.x + eb.w / 2,
        eb.y + eb.h / 2
      );

      const sb = this.surgeTestBtn;
      const sbHover = this.hoveredButton === 'surgeTest';
      ctx.fillStyle = sbHover ? '#7f1d1d' : '#450a0a';
      this._roundRect(ctx, sb.x, sb.y, sb.w, sb.h, 8);
      ctx.fill();
      ctx.strokeStyle = COLORS.red;
      ctx.lineWidth = sbHover ? 2 : 1.4;
      ctx.stroke();
      ctx.fillStyle = COLORS.redLight;
      ctx.fillText('⚡ SURGE', sb.x + sb.w / 2, sb.y + sb.h / 2);
      ctx.textBaseline = 'alphabetic';

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `SAVES: ${snap.recoveriesCount} (+${snap.recoveryBonusTotal}) • SHUTS: ${snap.shutdownsCount} (+${snap.shutdownBonusTotal})`,
        x + w / 2,
        y + 422
      );
      ctx.restore();
    }

    _drawTorqueAndThermalPanel(ctx, P, snap) {
      const x = 872;
      const y = 112;
      const w = 356;
      const h = 442;
      const safe = snap.isTorqueSafe;
      const danger = snap.isTorqueDangerous;
      const borderCol = snap.isOverload ? COLORS.red : safe ? COLORS.green : danger ? COLORS.red : COLORS.amber;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('TORQUE & THERMAL', x + 24, y + 32);
      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(`SAFE TORQUE: 0% – ${snap.safeMaxTorque}%`, x + 24, y + 49);

      // 1. Reverse Torque Gauge Box
      const gx = x + 24;
      const gy = y + 70;
      const gw = w - 48;
      const gh = 186;
      ctx.fillStyle = '#080c12';
      this._roundRect(ctx, gx, gy, gw, gh, 10);
      ctx.fill();
      ctx.strokeStyle = safe ? COLORS.green : danger ? COLORS.red : COLORS.amber;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('REVERSE BACKSPIN TORQUE', gx + gw / 2, gy + 24);

      ctx.fillStyle = safe ? COLORS.greenLight : danger ? COLORS.redLight : COLORS.amberLight;
      ctx.font = 'bold 40px Consolas, monospace';
      ctx.fillText(`${snap.reverseTorquePct}%`, gx + gw / 2, gy + 70);

      const mbX = gx + 18;
      const mbY = gy + 92;
      const mbW = gw - 36;
      const mbH = 30;
      ctx.fillStyle = '#111827';
      this._roundRect(ctx, mbX, mbY, mbW, mbH, 6);
      ctx.fill();

      const safeZoneW = (mbW * snap.safeMaxTorque) / 100;
      ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
      this._roundRect(ctx, mbX + 2, mbY + 2, Math.max(8, safeZoneW - 2), mbH - 4, 4);
      ctx.fill();

      const fillCol = safe ? COLORS.green : danger ? COLORS.red : COLORS.amber;
      ctx.fillStyle = fillCol;
      this._roundRect(
        ctx,
        mbX + 3,
        mbY + 5,
        Math.max(4, ((mbW - 6) * snap.reverseTorquePct) / 100),
        mbH - 10,
        4
      );
      ctx.fill();

      const safeLineX = mbX + safeZoneW;
      ctx.strokeStyle = COLORS.greenLight;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(safeLineX, mbY - 4);
      ctx.lineTo(safeLineX, mbY + mbH + 4);
      ctx.stroke();

      ctx.fillStyle = safe ? COLORS.greenLight : danger ? COLORS.redLight : COLORS.amberLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(
        safe
          ? `✓ OPTIMAL CONTROL (<=${snap.safeMaxTorque}%)`
          : danger
            ? `🚨 EXCEEDS LIMIT BY +${snap.reverseTorquePct - snap.safeMaxTorque}%!`
            : `⚠ ABOVE SAFE LIMIT (<=${snap.safeMaxTorque}%)`,
        gx + gw / 2,
        gy + 152
      );
      ctx.fillStyle = P.textMuted;
      ctx.font = '10px Consolas, monospace';
      ctx.fillText('SAFE MAINTENANCE BONUS: +45 PTS/SEC', gx + gw / 2, gy + 172);

      // 2. Real-Time Turbine Temperature Gauge (Phase 24)
      const ty = y + 268;
      const th = 122;
      const tempC = snap.turbineTempC ?? 44;
      const tripC = this.level.cfg.OVERLOAD?.TRIP_TEMP_C ?? 112;
      const ambC = this.level.cfg.OVERLOAD?.AMBIENT_TEMP_C ?? 44;
      const tempNorm = Math.max(0, Math.min(1, (tempC - ambC) / Math.max(1, tripC - ambC)));
      const tCol = snap.thermalStatus === 'overload' || snap.thermalStatus === 'tripped'
        ? COLORS.red
        : snap.thermalStatus === 'warm'
          ? COLORS.amber
          : COLORS.cyan;

      ctx.fillStyle = '#080c12';
      this._roundRect(ctx, gx, ty, gw, th, 10);
      ctx.fill();
      ctx.strokeStyle = tCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TURBINE TEMPERATURE', gx + 16, ty + 24);
      ctx.textAlign = 'right';
      ctx.fillText(`TRIP ${tripC}°C`, gx + gw - 16, ty + 24);

      ctx.fillStyle = snap.isOverload ? COLORS.redLight : snap.thermalStatus === 'warm' ? COLORS.amberLight : COLORS.cyanLight;
      ctx.textAlign = 'center';
      ctx.font = 'bold 28px Consolas, monospace';
      ctx.fillText(`${tempC}°C`, gx + gw / 2, ty + 58);

      const tbX = gx + 16;
      const tbY = ty + 72;
      const tbW = gw - 32;
      ctx.fillStyle = '#111827';
      this._roundRect(ctx, tbX, tbY, tbW, 18, 5);
      ctx.fill();
      ctx.fillStyle = tCol;
      this._roundRect(ctx, tbX + 2, tbY + 2, Math.max(4, (tbW - 4) * tempNorm), 14, 4);
      ctx.fill();

      ctx.fillStyle = snap.isOverload ? COLORS.redLight : P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText(
        snap.isOverload
          ? '🔥 OVERLOAD! SLIDE LEFT OR [E] SHUTDOWN!'
          : snap.thermalStatus === 'warm'
            ? '⚠ HEATING UP — REDUCE TORQUE'
            : '✓ NOMINAL OPERATING TEMPERATURE',
        gx + gw / 2,
        ty + 109
      );

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`NO-OVERLOAD BONUS: +${snap.overloadBonusTotal} PTS`, x + w / 2, y + h - 22);
      ctx.restore();
    }

    _drawBanner(ctx) {
      const alpha = Math.min(1, this.level.bannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 13px Consolas, monospace';
      const measured = ctx.measureText(this.level.bannerText || '').width;
      const bw = Math.max(440, Math.min(820, Math.ceil(measured) + 44));
      const bh = 38;
      const bx = (DynamoGame.CONFIG.LOGICAL_WIDTH - bw) / 2;
      const by = 80;

      const tone = this.level.bannerTone || 'info';
      ctx.fillStyle = tone === 'success' ? '#064e3b' : tone === 'danger' ? '#450a0a' : '#1e1b4b';
      this._roundRect(ctx, bx, by, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = tone === 'success' ? COLORS.green : tone === 'danger' ? COLORS.red : COLORS.amber;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.fillText(this.level.bannerText, bx + bw / 2, by + 24, bw - 28);
      ctx.restore();
    }

    _drawTutorialBanner(ctx, P, snap) {
      const bx = 48;
      const by = 576;
      const bw = 1184;
      const bh = 116;

      ctx.save();
      this._drawCardShell(ctx, bx, by, bw, bh, snap.isOverload ? COLORS.red : snap.isTorqueSafe ? COLORS.green : COLORS.amber, 10);

      ctx.fillStyle = snap.isFinalMission ? COLORS.amberLight : COLORS.redLight;
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        snap.isFinalMission
          ? 'LEVEL 4 // FINAL BACKSPIN MISSION ENGAGED (5 STAGES — UNLOCK LEVEL 5)'
          : 'LEVEL 4 GUIDE // BACKSPIN RECOVERY, OVERLOAD & SAFETY CHALLENGE (5 TASKS)',
        bx + 20,
        by + 26
      );

      ctx.fillStyle = P.textLight;
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        `1. Keep torque inside green Safe Range (0%–${snap.safeMaxTorque}%) with A / ← to avoid Torque Safety collapse and Turbine Overload (<112°C).`,
        bx + 20,
        by + 52
      );
      ctx.fillText(
        '2. Use [E] EMERGENCY SHUTDOWN during heavy overload spikes to cool down & earn +110 pts, then hold green range or press [ENTER] to lock stages!',
        bx + 20,
        by + 74
      );

      ctx.fillStyle = snap.isOverload ? COLORS.redLight : snap.isTorqueSafe ? COLORS.greenLight : COLORS.amberLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(`BEGINNER HINT: ${this.level.getDirectionHint()}`, bx + 20, by + 100);
      ctx.restore();
    }

    _drawSmallButton(ctx, rect, label, isHovered, accent, P) {
      ctx.fillStyle = isHovered ? '#334155' : '#0f172a';
      this._roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fill();
      ctx.strokeStyle = isHovered ? accent : '#475569';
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
      ctx.fillStyle = 'rgba(13, 15, 22, 0.94)';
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

  DynamoGame.BackspinRenderer = BackspinRenderer;
})(window);
