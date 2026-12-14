/**
 * 2D Canvas Instrumentation for Level 5: Final Power Restoration (Phase 25/30).
 * Combines Twin Motor voltage sliders (Motor A + Motor B), grid power restoration
 * bar (0% -> 100%), mist obfuscation handling, stability & backspin surge recovery button,
 * hold/lock feedback, and beginner hints.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  const COLORS = Object.freeze({
    cyan: '#38bdf8',
    cyanLight: '#bae6fd',
    gold: '#fbbf24',
    goldLight: '#fde68a',
    green: '#22c55e',
    greenLight: '#86efac',
    red: '#ef4444',
    redLight: '#fca5a5',
  });

  class PowerRestorationRenderer {
    /**
     * @param {DynamoGame.PowerRestorationLevel} level
     */
    constructor(level) {
      this.level = level;
      this.time = 0;

      this.sliderTrackA = { x: 88, y: 394, w: 284, h: 16 };
      this.sliderTrackB = { x: 908, y: 394, w: 284, h: 16 };
      this.minusABtn = { x: 88, y: 422, w: 68, h: 28 };
      this.plusABtn = { x: 304, y: 422, w: 68, h: 28 };
      this.minusBBtn = { x: 908, y: 422, w: 68, h: 28 };
      this.plusBBtn = { x: 1124, y: 422, w: 68, h: 28 };

      this.lockBtn = { x: 468, y: 472, w: 164, h: 38 };
      this.stabilizeBtn = { x: 642, y: 472, w: 170, h: 38 };
      this.tutorialBtn = { x: 1052, y: 16, w: 196, h: 58 };

      this.dragging = null; // 'A' | 'B' | null
      this.hoveredButton = null;
    }

    update(dt) {
      this.time += dt;
    }

    handlePointerDown(pt) {
      if (this._pointInRect(pt, this.tutorialBtn)) {
        this.level.toggleTutorial();
        return true;
      }
      if (this.level.status !== 'playing') return false;

      if (this._pointInRect(pt, this.lockBtn)) {
        this.level.submitBalance();
        return true;
      }
      if (this._pointInRect(pt, this.stabilizeBtn)) {
        this.level.triggerGridStabilizer();
        return true;
      }
      if (this._pointInRect(pt, this.minusABtn)) {
        this.level.nudgeVoltageA(-1);
        return true;
      }
      if (this._pointInRect(pt, this.plusABtn)) {
        this.level.nudgeVoltageA(1);
        return true;
      }
      if (this._pointInRect(pt, this.minusBBtn)) {
        this.level.nudgeVoltageB(-1);
        return true;
      }
      if (this._pointInRect(pt, this.plusBBtn)) {
        this.level.nudgeVoltageB(1);
        return true;
      }
      if (this._inSliderHitArea(pt, this.sliderTrackA)) {
        this.dragging = 'A';
        this._updateSliderFromX('A', pt.x);
        return true;
      }
      if (this._inSliderHitArea(pt, this.sliderTrackB)) {
        this.dragging = 'B';
        this._updateSliderFromX('B', pt.x);
        return true;
      }
      return false;
    }

    handlePointerMove(pt) {
      if (this._pointInRect(pt, this.tutorialBtn)) this.hoveredButton = 'tutorial';
      else if (this.level.status === 'playing' && this._pointInRect(pt, this.lockBtn)) this.hoveredButton = 'lock';
      else if (this.level.status === 'playing' && this._pointInRect(pt, this.stabilizeBtn)) this.hoveredButton = 'stabilize';
      else if (this.level.status === 'playing' && this._pointInRect(pt, this.minusABtn)) this.hoveredButton = 'minusA';
      else if (this.level.status === 'playing' && this._pointInRect(pt, this.plusABtn)) this.hoveredButton = 'plusA';
      else if (this.level.status === 'playing' && this._pointInRect(pt, this.minusBBtn)) this.hoveredButton = 'minusB';
      else if (this.level.status === 'playing' && this._pointInRect(pt, this.plusBBtn)) this.hoveredButton = 'plusB';
      else this.hoveredButton = null;

      if (this.dragging) {
        this._updateSliderFromX(this.dragging, pt.x);
      }
    }

    handlePointerUp() {
      this.dragging = null;
    }

    _inSliderHitArea(pt, tr) {
      return this._pointInRect(pt, { x: tr.x - 14, y: tr.y - 20, w: tr.w + 28, h: 56 });
    }

    _updateSliderFromX(which, px) {
      const tr = which === 'A' ? this.sliderTrackA : this.sliderTrackB;
      const ratio = Math.max(0, Math.min(1, (px - tr.x) / tr.w));
      const val = Math.round(ratio * 100);
      if (which === 'A') this.level.setVoltageA(val);
      else this.level.setVoltageB(val);
    }

    _pointInRect(pt, r) {
      return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
    }

    render(ctx) {
      const P = DynamoGame.CONFIG.PALETTE;
      const snap = this.level.getTelemetrySnapshot();

      this._drawTopCards(ctx, P, snap);
      this._drawMotorCard(ctx, 'A', 52, snap, this.sliderTrackA, this.minusABtn, this.plusABtn, P);
      this._drawMotorCard(ctx, 'B', 872, snap, this.sliderTrackB, this.minusBBtn, this.plusBBtn, P);
      this._drawCenterConsole(ctx, P, snap);

      if (this.level.bannerTimer > 0) {
        this._drawBanner(ctx);
      }
      if (this.level.tutorialVisible) {
        this._drawTutorialBanner(ctx, P, snap);
      }
    }

    _drawTopCards(ctx, P, snap) {
      const col = snap.isBalanced ? COLORS.green : snap.surgePhase !== 'normal' ? COLORS.red : COLORS.gold;

      this._drawCardShell(ctx, 32, 16, 240, 58, '#475569');
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 5 SCORE', 48, 35);
      ctx.fillStyle = COLORS.goldLight;
      ctx.textAlign = 'right';
      ctx.fillText(`BEST ${String(snap.bestScore).padStart(4, '0')}`, 256, 35);
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 23px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(snap.score).padStart(4, '0'), 48, 62);

      this._drawCardShell(ctx, 288, 16, 480, 58, col);
      ctx.fillStyle = COLORS.goldLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        `GRID RESTORATION ${snap.stageNumber}/${snap.totalStages} (${snap.gridRestoredPct}% ONLINE)`,
        304,
        34
      );
      ctx.fillStyle = snap.lowTimeWarning ? COLORS.redLight : COLORS.cyanLight;
      ctx.textAlign = 'right';
      ctx.fillText(`STAB ${snap.gridStabilityPct}% • TIME ${snap.timeRemaining}s`, 752, 34);

      const segGap = 9;
      const segW = Math.floor((448 - 4 * segGap) / 5);
      for (let i = 0; i < 5; i++) {
        const sx = 304 + i * (segW + segGap);
        const done = i < snap.completedCount;
        const curr = i === this.level.stageIndex && this.level.status !== 'completed';
        ctx.fillStyle = done ? COLORS.green : curr ? 'rgba(251, 191, 36, 0.35)' : '#0f1722';
        this._roundRect(ctx, sx, 44, segW, 14, 4);
        ctx.fill();
      }

      this._drawCardShell(ctx, 784, 16, 252, 58, col);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(snap.surgePhase === 'active' ? '⚡ GRID SURGE' : 'SECTOR TARGET', 800, 35);
      ctx.fillStyle = snap.isBalanced ? COLORS.greenLight : COLORS.goldLight;
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.fillText(snap.sectorName, 800, 58);

      const tb = this.tutorialBtn;
      this._drawCardShell(ctx, tb.x, tb.y, tb.w, tb.h, this.hoveredButton === 'tutorial' ? COLORS.gold : '#475569');
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BLACK-START GUIDE', tb.x + tb.w / 2, tb.y + 21);
      ctx.fillStyle = this.level.tutorialVisible ? COLORS.goldLight : P.textLight;
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(this.level.tutorialVisible ? 'HIDE TIP ▲' : 'SHOW TIP ▼', tb.x + tb.w / 2, tb.y + 44);
    }

    _drawMotorCard(ctx, which, x, snap, tr, minBtn, plusBtn, P) {
      const y = 112;
      const w = 356;
      const h = 442;
      const val = which === 'A' ? snap.voltageA : snap.voltageB;
      const target = which === 'A' ? snap.targetA : snap.targetB;
      const bal = which === 'A' ? snap.isMotorABalanced : snap.isMotorBBalanced;
      const borderCol = bal ? COLORS.green : COLORS.red;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`MAIN GENERATOR ${which}`, x + 24, y + 32);
      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(which === 'A' ? 'KEYS: A / D  •  LEFT FEED' : 'KEYS: ← / →  •  RIGHT FEED', x + 24, y + 49);

      const boxX = x + 24;
      const boxY = y + 84;
      const boxW = w - 48;
      const boxH = 148;
      ctx.fillStyle = '#080c12';
      this._roundRect(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const obscured = snap.fogPct >= 62 && which === 'B';
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText(`LIVE OUTPUT`, boxX + 16, boxY + 26);
      ctx.textAlign = 'right';
      ctx.fillText(`TARGET (±${snap.tolerance}V)`, boxX + boxW - 16, boxY + 26);

      ctx.textAlign = 'left';
      ctx.fillStyle = bal ? COLORS.greenLight : COLORS.cyanLight;
      ctx.font = 'bold 34px Consolas, monospace';
      ctx.fillText(obscured ? '?? V' : `${val} V`, boxX + 16, boxY + 72);

      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.goldLight;
      ctx.font = 'bold 28px Consolas, monospace';
      ctx.fillText(obscured ? '?? V' : `${target} V`, boxX + boxW - 16, boxY + 70);

      // Bar
      ctx.fillStyle = '#111827';
      this._roundRect(ctx, boxX + 16, boxY + 96, boxW - 32, 18, 5);
      ctx.fill();
      ctx.fillStyle = bal ? COLORS.green : which === 'A' ? COLORS.cyan : COLORS.gold;
      this._roundRect(ctx, boxX + 18, boxY + 98, Math.max(4, ((boxW - 36) * val) / 100), 14, 4);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = obscured ? COLORS.goldLight : bal ? COLORS.greenLight : COLORS.redLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(
        obscured
          ? 'MIST ACTIVE — PRESS [SPACE] TO CLEAR'
          : bal
            ? `✓ GENERATOR ${which} SYNCHRONIZED`
            : `ADJUST ${which === 'A' ? 'A/D' : '←/→'} TOWARD ${target}V`,
        boxX + boxW / 2,
        boxY + 134
      );

      // Slider track
      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, tr.x, tr.y, tr.w, tr.h, 8);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const tx = tr.x + (val / 100) * tr.w;
      const ty = tr.y + tr.h / 2;
      ctx.fillStyle = '#1e293b';
      this._roundRect(ctx, tx - 12, ty - 16, 24, 32, 6);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      const mKey = which === 'A' ? 'minusA' : 'minusB';
      const pKey = which === 'A' ? 'plusA' : 'plusB';
      this._drawSmallButton(ctx, minBtn, '◀ -1V', this.hoveredButton === mKey, COLORS.cyan, P);
      this._drawSmallButton(ctx, plusBtn, '+1V ▶', this.hoveredButton === pKey, COLORS.cyan, P);

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`BUS ALLOCATION: ${val}V / 100V`, x + w / 2, y + h - 30);
      ctx.restore();
    }

    _drawCenterConsole(ctx, P, snap) {
      const x = 442;
      const y = 112;
      const w = 396;
      const h = 442;
      const borderCol = snap.isBalanced ? COLORS.green : snap.surgePhase === 'active' ? COLORS.red : COLORS.gold;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      const st = this.level.getCurrentStage();
      ctx.fillStyle = COLORS.goldLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('REGIONAL GRID RESTORATION', x + w / 2, y + 28);
      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(`STAGE ${snap.stageNumber}/${snap.totalStages}: ${st.label.toUpperCase()}`, x + w / 2, y + 46);

      // Core Rotor & Power Ring
      const cx = x + w / 2;
      const cy = y + 140;
      ctx.beginPath();
      ctx.arc(cx, cy, 64, 0, Math.PI * 2);
      ctx.fillStyle = '#090e14';
      ctx.fill();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = borderCol;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.level.turbineAngle);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = snap.isBalanced ? COLORS.green : COLORS.gold;
        ctx.fillRect(-5, -52, 10, 32);
        ctx.restore();
      }
      ctx.restore();

      ctx.fillStyle = COLORS.goldLight;
      ctx.font = 'bold 20px Consolas, monospace';
      ctx.fillText(`${snap.gridRestoredPct}%`, cx, cy + 7);

      // Grid Stability + Fog Telemetry Bars
      const gx = x + 30;
      const gw = w - 60;
      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, gx, y + 230, gw, 26, 6);
      ctx.fill();
      ctx.strokeStyle = snap.gridStabilityPct < 40 ? COLORS.red : COLORS.green;
      ctx.stroke();
      ctx.fillStyle = snap.gridStabilityPct < 40 ? 'rgba(239, 68, 68, 0.38)' : 'rgba(34, 197, 94, 0.34)';
      this._roundRect(ctx, gx + 2, y + 232, Math.max(4, ((gw - 4) * snap.gridStabilityPct) / 100), 22, 4);
      ctx.fill();
      ctx.fillStyle = COLORS.greenLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`GRID STABILITY: ${snap.gridStabilityPct}%`, cx, y + 247);

      // Hold Progress Bar
      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, gx, y + 266, gw, 26, 6);
      ctx.fill();
      ctx.strokeStyle = snap.isBalanced ? COLORS.green : '#334155';
      ctx.stroke();
      if (snap.holdProgress > 0) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.4)';
        this._roundRect(ctx, gx + 2, y + 268, (gw - 4) * snap.holdProgress, 22, 4);
        ctx.fill();
      }
      ctx.fillStyle = snap.isBalanced ? COLORS.goldLight : P.textMuted;
      ctx.fillText(
        snap.isBalanced
          ? `ENERGIZING SECTOR: ${Math.round(snap.holdProgress * 100)}%`
          : `COMBINED LOAD: ${snap.voltageA + snap.voltageB}V / 150V MAX`,
        cx,
        y + 283
      );

      // Mist & Torque Surge status
      ctx.fillStyle = snap.surgePhase === 'active' ? COLORS.redLight : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(
        `MIST: ${snap.fogPct}%  •  BACKSPIN DRIFT: ${snap.reverseTorqueOffset}V  •  ACCURACY: ${snap.accuracyPct}%`,
        cx,
        y + 320
      );

      // Action Buttons
      const lb = this.lockBtn;
      ctx.fillStyle = snap.isBalanced ? '#0c3b23' : '#0f172a';
      this._roundRect(ctx, lb.x, lb.y, lb.w, lb.h, 8);
      ctx.fill();
      ctx.strokeStyle = snap.isBalanced ? COLORS.green : '#64748b';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = snap.isBalanced ? COLORS.greenLight : P.textLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓ ENERGIZE [ENTER]', lb.x + lb.w / 2, lb.y + lb.h / 2);

      const sb = this.stabilizeBtn;
      ctx.fillStyle = snap.stabilizeCooldown > 0 ? '#1e293b' : '#0c4a6e';
      this._roundRect(ctx, sb.x, sb.y, sb.w, sb.h, 8);
      ctx.fill();
      ctx.strokeStyle = snap.surgePhase === 'active' ? COLORS.red : COLORS.cyan;
      ctx.stroke();
      ctx.fillStyle = COLORS.cyanLight;
      ctx.fillText(
        snap.stabilizeCooldown > 0 ? `STABILIZE (${snap.stabilizeCooldown.toFixed(1)}s)` : '⚡ STABILIZE [SPACE]',
        sb.x + sb.w / 2,
        sb.y + sb.h / 2
      );
      ctx.textBaseline = 'alphabetic';

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText(`SURGE RECOVERIES: ${snap.surgeRecoveriesCount} • COMPLETED: ${snap.completedCount}/5`, cx, y + 422);
      ctx.restore();
    }

    _drawBanner(ctx) {
      const alpha = Math.min(1, this.level.bannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 13px Consolas, monospace';
      const bw = Math.max(460, Math.min(820, Math.ceil(ctx.measureText(this.level.bannerText || '').width) + 44));
      const bx = (DynamoGame.CONFIG.LOGICAL_WIDTH - bw) / 2;
      const by = 80;
      const tone = this.level.bannerTone || 'info';
      ctx.fillStyle = tone === 'success' ? '#064e3b' : tone === 'danger' ? '#450a0a' : '#1e1b4b';
      this._roundRect(ctx, bx, by, bw, 38, 8);
      ctx.fill();
      ctx.strokeStyle = tone === 'success' ? COLORS.green : tone === 'danger' ? COLORS.red : COLORS.gold;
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
      this._drawCardShell(ctx, bx, by, bw, bh, COLORS.gold, 10);
      ctx.fillStyle = COLORS.goldLight;
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 5 // FINAL POWER RESTORATION BRIEFING (5 SECTORS)', bx + 20, by + 26);
      ctx.fillStyle = P.textLight;
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        '1. Balance Generator A (A / D or left slider) and Generator B (← / → or right slider) simultaneously to match targets within tolerance.',
        bx + 20,
        by + 52
      );
      ctx.fillText(
        '2. Press [SPACE] or STABILIZE to clear mist & reverse drift surges, and hold or press [ENTER] to bring all 5 sectors to 100% power!',
        bx + 20,
        by + 74
      );
      ctx.fillStyle = snap.isBalanced ? COLORS.greenLight : COLORS.cyanLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(`GRID HINT: ${this.level.getDirectionHint()}`, bx + 20, by + 100);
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
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
      ctx.textBaseline = 'alphabetic';
    }

    _drawCardShell(ctx, x, y, w, h, borderColor, radius = 10) {
      ctx.fillStyle = 'rgba(10, 14, 22, 0.94)';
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

  DynamoGame.PowerRestorationRenderer = PowerRestorationRenderer;
})(window);
