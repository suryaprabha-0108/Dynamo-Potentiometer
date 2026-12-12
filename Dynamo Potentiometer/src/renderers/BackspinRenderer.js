/**
 * 2D Canvas Instrumentation for Level 4: Backspin Crisis (Phase 21/30).
 * Renders the animated reverse-spinning central flywheel with directional arrows,
 * prominent Backspin Torque meter, Turbine Rotation Direction gauge,
 * dangerous reverse torque warnings, and potentiometer counter-torque controls.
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

      this.sliderTrack = { x: 472, y: 344, w: 336, h: 16 };
      this.minusBtn = { x: 472, y: 374, w: 72, h: 32 };
      this.plusBtn = { x: 736, y: 374, w: 72, h: 32 };
      this.surgeTestBtn = { x: 492, y: 468, w: 296, h: 38 };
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

      if (this._pointInRect(pt, this.surgeTestBtn)) {
        this.level.triggerSurgePulse();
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
      this._drawDirectionPanel(ctx, P, snap);
      this._drawCentralBackspinPanel(ctx, P, snap);
      this._drawTorqueGaugePanel(ctx, P, snap);

      if (this.level.bannerTimer > 0) {
        this._drawBanner(ctx);
      }

      if (this.level.tutorialVisible) {
        this._drawTutorialBanner(ctx, P, snap);
      }
    }

    _drawTopCards(ctx, P, snap) {
      const statusCol =
        snap.torqueStatus === 'danger'
          ? COLORS.red
          : snap.torqueStatus === 'warning'
            ? COLORS.amber
            : COLORS.green;

      // 1. Score & Sector Status Card
      this._drawCardShell(ctx, 32, 16, 240, 58, '#475569');
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 4 ENVIRONMENT', 48, 35);
      ctx.fillStyle = COLORS.redLight;
      ctx.textAlign = 'right';
      ctx.fillText(`BEST ${String(snap.bestScore).padStart(4, '0')}`, 256, 35);
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 21px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('BACKSPIN BAY', 48, 61);

      // 2. Backspin Torque Meter Header Card
      this._drawCardShell(ctx, 288, 16, 480, 58, statusCol);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('REVERSE BACKSPIN TORQUE METER', 304, 34);
      ctx.fillStyle =
        snap.torqueStatus === 'danger'
          ? COLORS.redLight
          : snap.torqueStatus === 'warning'
            ? COLORS.amberLight
            : COLORS.greenLight;
      ctx.textAlign = 'right';
      ctx.fillText(`${snap.reverseTorquePct}% TORQUE • ${snap.rotationDirection}`, 752, 34);

      const barX = 304;
      const barY = 44;
      const barW = 448;
      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, barX, barY, barW, 14, 4);
      ctx.fill();
      ctx.fillStyle = statusCol;
      this._roundRect(
        ctx,
        barX + 2,
        barY + 2,
        Math.max(4, ((barW - 4) * snap.reverseTorquePct) / 100),
        10,
        3
      );
      ctx.fill();

      // 3. Rotation Direction & Warning Alert Card
      this._drawCardShell(ctx, 784, 16, 252, 58, snap.isTorqueDangerous ? COLORS.red : statusCol);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(snap.isTorqueDangerous ? '🚨 TORQUE DANGER!' : 'ROTATION DIRECTION', 800, 35);
      ctx.fillStyle = snap.isReverseSpin ? COLORS.redLight : COLORS.cyanLight;
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillText(
        snap.isReverseSpin
          ? `⟲ REVERSE (${snap.rotorRpm} RPM)`
          : `⟳ FORWARD (+${snap.rotorRpm} RPM)`,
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
      ctx.fillText('BACKSPIN BRIEFING', tb.x + tb.w / 2, tb.y + 21);
      ctx.fillStyle = this.level.tutorialVisible ? COLORS.amberLight : P.textLight;
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(this.level.tutorialVisible ? 'HIDE TIP ▲' : 'SHOW TIP ▼', tb.x + tb.w / 2, tb.y + 44);
    }

    _drawDirectionPanel(ctx, P, snap) {
      const x = 52;
      const y = 112;
      const w = 356;
      const h = 442;
      const borderCol = snap.isReverseSpin ? COLORS.red : COLORS.cyan;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('TURBINE ROTATION', x + 24, y + 32);
      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText('PENSTOCK INTAKE DIRECTION & RPM', x + 24, y + 49);

      // Animated Reverse/Forward Direction Rotor Badge
      const cx = x + w / 2;
      const cy = y + 148;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.fillStyle = '#090c12';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      ctx.rotate(this.level.turbineAngle);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = snap.isReverseSpin ? '#b91c1c' : '#0284c7';
        ctx.fillRect(-5, -52, 10, 28);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = snap.isReverseSpin ? COLORS.redLight : COLORS.cyanLight;
      ctx.stroke();
      ctx.restore();

      // Direction Arc Arrow outside ring
      ctx.save();
      ctx.strokeStyle = snap.isReverseSpin ? COLORS.amberLight : COLORS.greenLight;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (snap.isReverseSpin) {
        // Counter-clockwise indicator arrow at top-left
        ctx.arc(cx, cy, 74, -Math.PI * 0.15, -Math.PI * 0.85, true);
      } else {
        ctx.arc(cx, cy, 74, -Math.PI * 0.85, -Math.PI * 0.15, false);
      }
      ctx.stroke();
      ctx.restore();

      // Digital Direction & RPM Box
      const boxX = x + 24;
      const boxY = y + 242;
      const boxW = w - 48;
      const boxH = 124;
      ctx.fillStyle = '#080c12';
      this._roundRect(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('SPIN DIRECTION', boxX + 16, boxY + 24);
      ctx.fillStyle = snap.isReverseSpin ? COLORS.redLight : COLORS.greenLight;
      ctx.font = 'bold 26px Consolas, monospace';
      ctx.fillText(
        snap.isReverseSpin ? '⟲ REVERSE (CCW)' : '⟳ FORWARD (CW)',
        boxX + 16,
        boxY + 58
      );

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText('SHAFT SPEED', boxX + 16, boxY + 84);
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 20px Consolas, monospace';
      ctx.fillText(
        `${snap.rotorRpm > 0 ? '+' : ''}${snap.rotorRpm} RPM`,
        boxX + 16,
        boxY + 110
      );

      ctx.fillStyle = snap.isReverseSpin ? COLORS.amberLight : COLORS.greenLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        snap.isReverseSpin
          ? '⚠ REVERSE BACKFLOW SPINNING TURBINE'
          : '✓ FORWARD GENERATION STABILIZED',
        x + w / 2,
        y + h - 30
      );
      ctx.restore();
    }

    _drawCentralBackspinPanel(ctx, P, snap) {
      const x = 442;
      const y = 112;
      const w = 396;
      const h = 442;
      const borderCol = snap.isTorqueDangerous
        ? COLORS.red
        : snap.isReverseSpin
          ? COLORS.amber
          : COLORS.green;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BACKSPIN FLYWHEEL CONSOLE', x + w / 2, y + 28);
      ctx.fillStyle = snap.isReverseSpin ? COLORS.redLight : COLORS.cyanLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(
        snap.isReverseSpin
          ? `FLYWHEEL ROTATION: ⟲ COUNTER-CLOCKWISE (REVERSE)`
          : `FLYWHEEL ROTATION: ⟳ CLOCKWISE (FORWARD)`,
        x + w / 2,
        y + 46
      );

      // Animated Reverse-Spinning Flywheel
      const fcx = x + w / 2;
      const fcy = y + 126;
      const fR = 62;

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
        ctx.fillStyle = snap.isReverseSpin ? '#7f1d1d' : '#1e3a5f';
        ctx.fillRect(-5, -fR + 8, 10, fR - 18);
        // Bright spoke tip dot so reverse rotation direction is unmistakable frame by frame
        ctx.fillStyle = snap.isReverseSpin ? COLORS.redLight : COLORS.cyanLight;
        ctx.beginPath();
        ctx.arc(0, -fR + 12, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = snap.isReverseSpin ? COLORS.amberLight : COLORS.cyanLight;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(
        `COUNTER BRAKE: ${snap.voltageA}V  •  AUXILIARY: ${snap.voltageB}V`,
        fcx,
        y + 206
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
      ctx.fillStyle = snap.isTorqueDangerous ? COLORS.redLight : COLORS.cyanLight;
      this._roundRect(ctx, thumb.x - 2, thumb.y - 10, 4, 20, 2);
      ctx.fill();

      this._drawSmallButton(ctx, this.minusBtn, '◀ -1V', this.hoveredButton === 'minus', COLORS.cyan, P);
      this._drawSmallButton(ctx, this.plusBtn, '+1V ▶', this.hoveredButton === 'plus', COLORS.cyan, P);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('KEYS: A/D OR ←/→', x + w / 2, this.minusBtn.y + 21);

      // Test Reverse Torque Surge Pulse Button (Phase 21 interactive verification)
      const sb = this.surgeTestBtn;
      const sbHover = this.hoveredButton === 'surgeTest';
      ctx.fillStyle = sbHover ? '#7f1d1d' : '#450a0a';
      this._roundRect(ctx, sb.x, sb.y, sb.w, sb.h, 8);
      ctx.fill();
      ctx.strokeStyle = COLORS.red;
      ctx.lineWidth = sbHover ? 2.2 : 1.5;
      ctx.stroke();
      ctx.fillStyle = COLORS.redLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡ SIMULATE BACKFLOW SURGE [SPACE]', sb.x + sb.w / 2, sb.y + sb.h / 2);
      ctx.textBaseline = 'alphabetic';

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PHASE 21 // LEVEL 4 ENVIRONMENT ONLINE', x + w / 2, y + 422);
      ctx.restore();
    }

    _drawTorqueGaugePanel(ctx, P, snap) {
      const x = 872;
      const y = 112;
      const w = 356;
      const h = 442;
      const danger = snap.isTorqueDangerous;
      const borderCol = danger
        ? COLORS.red
        : snap.torqueStatus === 'warning'
          ? COLORS.amber
          : COLORS.green;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('BACKSPIN TORQUE', x + 24, y + 32);
      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText('REVERSE PENSTOCK LOAD METER', x + 24, y + 49);

      // Vertical-style Industrial Torque Gauge Box
      const gx = x + 24;
      const gy = y + 84;
      const gw = w - 48;
      const gh = 250;
      ctx.fillStyle = '#080c12';
      this._roundRect(ctx, gx, gy, gw, gh, 10);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CURRENT REVERSE TORQUE', gx + gw / 2, gy + 28);

      ctx.fillStyle = danger
        ? COLORS.redLight
        : snap.torqueStatus === 'warning'
          ? COLORS.amberLight
          : COLORS.greenLight;
      ctx.font = 'bold 46px Consolas, monospace';
      ctx.fillText(`${snap.reverseTorquePct}%`, gx + gw / 2, gy + 84);

      // Wide horizontal Backspin Torque Gauge Bar inside panel
      const mbX = gx + 20;
      const mbY = gy + 114;
      const mbW = gw - 40;
      const mbH = 34;
      ctx.fillStyle = '#111827';
      this._roundRect(ctx, mbX, mbY, mbW, mbH, 7);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const fillCol = danger ? COLORS.red : snap.torqueStatus === 'warning' ? COLORS.amber : COLORS.green;
      ctx.fillStyle = fillCol;
      this._roundRect(
        ctx,
        mbX + 3,
        mbY + 3,
        Math.max(4, ((mbW - 6) * snap.reverseTorquePct) / 100),
        mbH - 6,
        5
      );
      ctx.fill();

      // Danger Threshold marker line at 78%
      const threshX = mbX + (mbW * (this.level.cfg.TORQUE?.DANGER_THRESHOLD ?? 78)) / 100;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(threshX, mbY - 5);
      ctx.lineTo(threshX, mbY + mbH + 5);
      ctx.stroke();

      ctx.fillStyle = danger ? COLORS.redLight : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(
        danger
          ? '🚨 DANGEROUS REVERSE TORQUE (>78%)'
          : snap.torqueStatus === 'warning'
            ? '⚠ ELEVATED BACKSPIN TORQUE'
            : '✓ REVERSE TORQUE CONTAINED',
        gx + gw / 2,
        gy + 178
      );

      // Alert Lamp Box
      const pulse = danger ? 0.55 + 0.45 * Math.sin(this.time * 10) : 0.2;
      ctx.fillStyle = danger
        ? `rgba(239, 68, 68, ${pulse.toFixed(2)})`
        : snap.torqueStatus === 'warning'
          ? 'rgba(245, 158, 11, 0.2)'
          : 'rgba(34, 197, 94, 0.18)';
      this._roundRect(ctx, gx + 20, gy + 196, gw - 40, 36, 7);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(
        danger
          ? 'WARNING: BACKSPIN DANGER!'
          : snap.torqueStatus === 'warning'
            ? 'ALERT: APPLY COUNTER BRAKE'
            : 'STATUS: SAFE RANGE',
        gx + gw / 2,
        gy + 219
      );

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        danger ? 'SLIDE LEFT (A / ←) TO BRAKE' : 'RAW BACKFLOW: ' + snap.rawBackflowTorque + '%',
        x + w / 2,
        y + h - 30
      );
      ctx.restore();
    }

    _drawBanner(ctx) {
      const alpha = Math.min(1, this.level.bannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 13px Consolas, monospace';
      const measured = ctx.measureText(this.level.bannerText || '').width;
      const bw = Math.max(440, Math.min(760, Math.ceil(measured) + 44));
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
      this._drawCardShell(ctx, bx, by, bw, bh, COLORS.red, 10);

      ctx.fillStyle = COLORS.redLight;
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 4 ENVIRONMENT // BACKSPIN CRISIS MONITOR', bx + 20, by + 26);

      ctx.fillStyle = P.textLight;
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        '1. Penstock water backflow drives the flywheel in REVERSE (⟲). Monitor the Backspin Torque meter and Rotation Direction indicators.',
        bx + 20,
        by + 52
      );
      ctx.fillText(
        '2. Slide Left (A / ←) to apply counter-brake excitation and lower dangerous reverse torque, or press [SPACE] to simulate a backflow surge.',
        bx + 20,
        by + 74
      );

      ctx.fillStyle = snap.isTorqueDangerous ? COLORS.redLight : snap.isReverseSpin ? COLORS.amberLight : COLORS.greenLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(`LIVE STATUS: ${this.level.getDirectionHint()}`, bx + 20, by + 100);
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
