/**
 * 2D Canvas instrumentation, multi-layered animated fog, partial visibility obfuscation,
 * emergency fog clearing controls, and Level 3 guide overlay for Foggy Turbine (Phase 15/30).
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  const COLORS = Object.freeze({
    mistLight: '#cbd5e1',
    mistSlate: '#94a3b8',
    cyan: '#38bdf8',
    cyanLight: '#bae6fd',
    green: '#22c55e',
    greenLight: '#86efac',
    amber: '#f59e0b',
    amberLight: '#fde68a',
    red: '#ef4444',
    redLight: '#fca5a5',
  });

  class FoggyTurbineRenderer {
    /**
     * @param {DynamoGame.FoggyTurbineLevel} level
     */
    constructor(level) {
      this.level = level;
      this.time = 0;

      // Essential controls kept high-contrast & ergonomic
      this.sliderTrack = { x: 472, y: 332, w: 336, h: 16 };
      this.minusBtn = { x: 472, y: 362, w: 68, h: 30 };
      this.plusBtn = { x: 740, y: 362, w: 68, h: 30 };
      this.submitBtn = { x: 472, y: 480, w: 162, h: 36 };
      this.clearFogBtn = { x: 644, y: 480, w: 164, h: 36 };
      this.tutorialBtn = { x: 1052, y: 16, w: 196, h: 58 };

      this.draggingSlider = false;
      this.hoveringSlider = false;
      this.hoveredButton = null; // 'minus' | 'plus' | 'submit' | 'clearFog' | 'tutorial' | null

      // Layered drifting fog cloud banks
      this.fogBanks = [
        { x: 140, y: 200, r: 220, vx: 18, phase: 0.4, layer: 0 },
        { x: 520, y: 260, r: 260, vx: -14, phase: 1.7, layer: 0 },
        { x: 980, y: 210, r: 240, vx: 16, phase: 3.1, layer: 0 },
        { x: 260, y: 340, r: 250, vx: 26, phase: 0.9, layer: 1 },
        { x: 760, y: 310, r: 280, vx: -22, phase: 2.4, layer: 1 },
        { x: 1120, y: 380, r: 210, vx: 20, phase: 4.0, layer: 1 },
        { x: 380, y: 280, r: 190, vx: 34, phase: 1.2, layer: 2 },
        { x: 900, y: 290, r: 200, vx: -30, phase: 2.9, layer: 2 },
      ];
    }

    update(dt) {
      this.time += dt;
      const W = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const fog = this.level.fogState || this.level.fogSystem.getSnapshot();
      const speedMult = fog.clearingActive ? 3.8 : 1.0;

      for (const b of this.fogBanks) {
        b.x += b.vx * speedMult * dt;
        if (b.x - b.r > W + 80) b.x = -b.r - 40;
        if (b.x + b.r < -80) b.x = W + b.r + 40;
      }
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

      if (this._pointInRect(pt, this.submitBtn)) {
        this.level.submitBalance();
        return true;
      }
      if (this._pointInRect(pt, this.clearFogBtn)) {
        this.level.triggerFogClear();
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
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.submitBtn)) {
        this.hoveredButton = 'submit';
      } else if (this.level.status === 'playing' && this._pointInRect(pt, this.clearFogBtn)) {
        this.hoveredButton = 'clearFog';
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
      const step = evt.deltaY < 0 ? 2 : -2;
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
      const fog = this.level.fogState || this.level.fogSystem.getSnapshot();

      // Atmospheric background mist behind instrument panels
      this._drawFogLayer(ctx, fog, 0);

      // Left & Right Motor Panels (with localized mist obfuscating voltage readouts)
      this._drawMotorCard(ctx, {
        which: 'A',
        x: 52,
        y: 112,
        w: 356,
        h: 432,
        title: 'TURBINE BAY A',
        subtitle: 'LOWER SPILLWAY INTAKE',
        voltage: this.level.voltageA,
        target: this.level.targetA,
        accent: COLORS.cyan,
        fog,
        P,
      });

      this._drawMotorCard(ctx, {
        which: 'B',
        x: 872,
        y: 112,
        w: 356,
        h: 432,
        title: 'TURBINE BAY B',
        subtitle: 'AUXILIARY EXCITER COIL',
        voltage: this.level.voltageB,
        target: this.level.targetB,
        accent: COLORS.amber,
        fog,
        P,
      });

      // Midground drifting mist sweeping across vault & panels
      this._drawFogLayer(ctx, fog, 1);

      // Essential Top Cards & Central Control Console (crisp visibility above foreground mist)
      this._drawTopCards(ctx, P, fog);
      this._drawCentralControlPanel(ctx, P, fog);

      // Subtle foreground light wisps kept clear of buttons & sliders
      this._drawFogLayer(ctx, fog, 2);

      if (this.level.bannerTimer > 0) {
        this._drawBanner(ctx);
      }

      if (this.level.tutorialVisible) {
        this._drawTutorialBanner(ctx, P, fog);
      }
    }

    _drawFogLayer(ctx, fog, layerIdx) {
      const density = fog.visualFogDensity;
      if (density <= 0.05) return;

      ctx.save();
      const baseAlpha =
        layerIdx === 0 ? density * 0.32 : layerIdx === 1 ? density * 0.24 : density * 0.14;

      if (layerIdx === 1) {
        // Subtle blue-grey atmospheric haze wash across turbine hall
        ctx.fillStyle = `rgba(148, 163, 184, ${(density * 0.18).toFixed(3)})`;
        ctx.fillRect(0, 80, DynamoGame.CONFIG.LOGICAL_WIDTH, 490);
      }

      for (const b of this.fogBanks) {
        if (b.layer !== layerIdx) continue;
        const bobY = b.y + Math.sin(this.time * 0.7 + b.phase) * 14;
        const grad = ctx.createRadialGradient(b.x, bobY, b.r * 0.1, b.x, bobY, b.r);
        grad.addColorStop(0, `rgba(186, 204, 224, ${baseAlpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(130, 152, 178, ${(baseAlpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(130, 152, 178, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(b.x, bobY, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawTopCards(ctx, P, fog) {
      const fogColor = fog.isCritical
        ? COLORS.red
        : fog.isDense
          ? COLORS.amber
          : fog.clearingActive
            ? COLORS.cyan
            : '#64748b';

      // 1. Level 3 Score & Best Card
      this._drawCardShell(ctx, 32, 16, 240, 58, '#475569');
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('LEVEL 3 SCORE', 48, 35);
      ctx.fillStyle = COLORS.cyanLight;
      ctx.textAlign = 'right';
      ctx.fillText(`BEST ${String(this.level.bestScore).padStart(4, '0')}`, 256, 35);
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 23px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(this.level.score).padStart(4, '0'), 48, 62);

      // 2. 5-Stage Fog Navigation / Final Mission Progress & Fog Density Card
      const isFinal = Boolean(this.level.isFinalMission);
      const completed = this.level.getCompletedCount();
      const total = isFinal ? this.level.finalStages.length : this.level.stages.length;
      const activeIdx = isFinal ? this.level.finalStageIndex : this.level.stageIndex;
      const activeNum = Math.min(total, activeIdx + 1);
      const cardBorder = isFinal ? (fog.isCritical ? COLORS.red : COLORS.amber) : fogColor;
      this._drawCardShell(ctx, 288, 16, 480, 58, cardBorder);
      ctx.fillStyle = isFinal ? COLORS.amberLight : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        isFinal
          ? `🔥 FINAL MISSION ${activeNum}/${total} (${completed}/${total} DONE)`
          : `FOG TASK ${activeNum}/${total} (${completed}/${total} DONE)`,
        304,
        34
      );

      ctx.fillStyle = this.level.isLowTimeWarning()
        ? COLORS.redLight
        : fog.isCritical
          ? COLORS.redLight
          : fog.isDense
            ? COLORS.amberLight
            : COLORS.cyanLight;
      ctx.textAlign = 'right';
      ctx.fillText(
        `FOG: ${fog.fogPct}% • ${isFinal ? 'FINAL TIME' : 'TIME'}: ${Math.ceil(this.level.getActiveTimeRemaining())}s`,
        752,
        34
      );

      const segGap = 9;
      const segW = Math.floor((448 - (total - 1) * segGap) / total);
      for (let i = 0; i < total; i++) {
        const sx = 304 + i * (segW + segGap);
        const sy = 44;
        const isDone = i < completed;
        const isCurrent = i === activeIdx && this.level.status !== 'completed';
        ctx.fillStyle = isDone
          ? COLORS.green
          : isCurrent
            ? fog.isCritical
              ? 'rgba(239, 68, 68, 0.35)'
              : isFinal
                ? 'rgba(245, 158, 11, 0.35)'
                : 'rgba(56, 189, 248, 0.3)'
            : '#0f1722';
        this._roundRect(ctx, sx, sy, segW, 14, 4);
        ctx.fill();
        if (isCurrent) {
          ctx.strokeStyle = cardBorder;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }

      // 3. Vault Danger & Turbine Stability Card
      const balanced = this.level.isBalanced();
      const stabPct = Math.round(this.level.turbineStability ?? 100);
      const stabStat = this.level.stabilityStatus || 'stable';
      const lowStab = stabStat === 'warning' || stabStat === 'critical';
      const surgeDanger = Boolean(fog.heavySurgeActive || fog.surgeWarningActive || lowStab);
      const warnCol =
        stabStat === 'critical' || fog.isCritical || fog.heavySurgeActive
          ? COLORS.red
          : stabStat === 'warning' || fog.surgeWarningActive || fog.lowEnergy
            ? COLORS.amber
            : balanced
              ? COLORS.green
              : COLORS.amber;
      this._drawCardShell(ctx, 784, 16, 252, 58, warnCol);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        stabStat === 'critical'
          ? '🚨 TURBINE VIBRATION'
          : stabStat === 'warning'
            ? '⚠ LOW STABILITY'
            : fog.heavySurgeActive
              ? '⚡ HEAVY FOG SURGE'
              : fog.surgeWarningActive
                ? '⚠ SURGE WARNING'
                : fog.isCritical
                  ? '⚠ CRITICAL ALERT'
                  : 'TURBINE STATUS',
        800,
        35
      );
      ctx.fillStyle =
        stabStat === 'critical' || fog.isCritical || fog.heavySurgeActive
          ? COLORS.redLight
          : surgeDanger
            ? COLORS.amberLight
            : balanced
              ? COLORS.greenLight
              : COLORS.amberLight;
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillText(
        stabStat === 'critical'
          ? `STABILITY ${stabPct}%!`
          : stabStat === 'warning'
            ? `STAB LOW: ${stabPct}%`
            : fog.clearingActive
              ? 'CLEARING MIST...'
              : fog.heavySurgeActive
                ? `SURGE! FLUCT ${this.level.fluctuationVolts >= 0 ? '+' : ''}${this.level.fluctuationVolts}V`
                : fog.surgeWarningActive
                  ? `HEAVY FOG IN ${Math.ceil(fog.surgeWarningTimer)}s`
                  : fog.isCritical
                    ? 'DANGEROUS FOG!'
                    : fog.lowEnergy
                      ? 'LOW PURGE PWR!'
                      : fog.readoutsHidden
                        ? 'TARGETS HIDDEN'
                        : balanced
                          ? `STABLE (${stabPct}%)`
                          : 'ADJUST VOLTAGE',
        800,
        59
      );

      // 4. Tutorial Toggle Button
      const tb = this.tutorialBtn;
      const tbHover = this.hoveredButton === 'tutorial';
      this._drawCardShell(ctx, tb.x, tb.y, tb.w, tb.h, tbHover ? COLORS.cyan : '#475569');
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('FOG CLEAR GUIDE', tb.x + tb.w / 2, tb.y + 21);
      ctx.fillStyle = this.level.tutorialVisible ? COLORS.cyanLight : P.textLight;
      ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(this.level.tutorialVisible ? 'HIDE TIP ▲' : 'SHOW TIP ▼', tb.x + tb.w / 2, tb.y + 44);
    }

    _drawMotorCard(ctx, cfg) {
      const { which, x, y, w, h, title, subtitle, voltage, target, accent, fog, P } = cfg;
      const balanced = Math.abs(voltage - target) <= this.level.getCurrentTolerance();
      const borderCol = balanced ? COLORS.green : COLORS.red;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      ctx.fillStyle = balanced ? COLORS.green : COLORS.red;
      ctx.fillRect(x + 22, y + 2, w - 44, 3);

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, x + 22, y + 32);

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(subtitle, x + 22, y + 49);

      // Green / Red Voltage Calibration Feedback Badge
      const errV = Math.abs(voltage - target);
      const pillW = 104;
      const pillX = x + w - pillW - 18;
      ctx.fillStyle = balanced ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)';
      this._roundRect(ctx, pillX, y + 18, pillW, 24, 5);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = balanced ? COLORS.greenLight : COLORS.redLight;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(balanced ? 'CALIBRATED' : `OFF ±${errV}V`, pillX + pillW / 2, y + 34);

      // Animated Turbine Dial in upper section
      const rcx = x + w / 2;
      const rcy = y + 128;
      const r = 52;
      ctx.beginPath();
      ctx.arc(rcx, rcy, r + 8, 0, Math.PI * 2);
      ctx.fillStyle = '#090e14';
      ctx.fill();
      ctx.strokeStyle = balanced ? COLORS.green : accent;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.save();
      ctx.translate(rcx, rcy);
      ctx.rotate(this.level.turbineAngle * (which === 'A' ? 1 : -1));
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = '#334155';
        this._roundRect(ctx, -5, -r + 8, 10, r - 12, 3);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Voltage Readout Box (ACTUALLY CONCEALS DESIGNATED HIDDEN INDICATORS BEHIND FOG)
      const stage = this.level.getCurrentStage();
      const hiddenSide = stage.hiddenSide || 'none';
      const isHiddenByFog = Boolean(
        fog.readoutsHidden && (hiddenSide === 'both' || hiddenSide === which)
      );

      const boxX = x + 22;
      const boxY = y + 214;
      const boxW = w - 44;
      const boxH = 112;
      ctx.fillStyle = '#080c12';
      this._roundRect(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.strokeStyle = isHiddenByFog ? COLORS.amber : fog.isDense ? '#334155' : borderCol;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const textAlpha = isHiddenByFog ? 0.1 : Math.max(0.28, 1 - fog.obfuscationAlpha * 0.65);
      ctx.save();
      ctx.globalAlpha = textAlpha;

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`MOTOR ${which} VOLTAGE`, boxX + 16, boxY + 24);
      ctx.fillStyle = balanced ? COLORS.greenLight : COLORS.cyanLight;
      ctx.font = 'bold 30px Consolas, monospace';
      ctx.fillText(isHiddenByFog ? '?? V' : `${voltage} V`, boxX + 16, boxY + 62);

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('TARGET', boxX + boxW - 16, boxY + 24);
      ctx.fillStyle = COLORS.amberLight;
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillText(isHiddenByFog ? '?? V' : `${target} V`, boxX + boxW - 16, boxY + 60);

      // Analog bar inside box
      const barY = boxY + 82;
      const barW = boxW - 32;
      ctx.fillStyle = '#0f1722';
      this._roundRect(ctx, boxX + 16, barY, barW, 14, 4);
      ctx.fill();
      ctx.fillStyle = balanced ? COLORS.green : accent;
      this._roundRect(ctx, boxX + 18, barY + 2, Math.max(0, ((barW - 4) * voltage) / 100), 10, 3);
      ctx.fill();
      ctx.restore();

      // Localized condensation / fog wisps drifting directly over hidden readout when fog rises
      if (isHiddenByFog || fog.obfuscationAlpha > 0.14) {
        ctx.save();
        this._roundRect(ctx, boxX + 1, boxY + 1, boxW - 2, boxH - 2, 9);
        ctx.clip();

        const coverAlpha = isHiddenByFog ? Math.max(0.55, fog.obfuscationAlpha * 0.78) : fog.obfuscationAlpha * 0.35;
        ctx.fillStyle = `rgba(148, 163, 184, ${coverAlpha.toFixed(2)})`;
        ctx.fillRect(boxX, boxY, boxW, boxH);

        for (let m = 0; m < 3; m++) {
          const mx = boxX + ((this.time * (22 + m * 12) + m * 95 + (which === 'B' ? 50 : 0)) % (boxW + 80)) - 40;
          const my = boxY + 32 + m * 24;
          const mist = ctx.createRadialGradient(mx, my, 8, mx, my, 78);
          mist.addColorStop(0, `rgba(203, 213, 225, ${Math.min(0.88, coverAlpha + 0.15).toFixed(2)})`);
          mist.addColorStop(1, 'rgba(203, 213, 225, 0)');
          ctx.fillStyle = mist;
          ctx.beginPath();
          ctx.arc(mx, my, 78, 0, Math.PI * 2);
          ctx.fill();
        }

        if (isHiddenByFog) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 11px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('HIDDEN BY FOG — CLEAR FOG [SPACE]', boxX + boxW / 2, boxY + boxH - 8);
        }
        ctx.restore();
      }

      // Clear status indicator at bottom of card (Green for calibrated, Red for incorrect)
      ctx.fillStyle = isHiddenByFog ? COLORS.amberLight : balanced ? COLORS.greenLight : COLORS.redLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        isHiddenByFog
          ? `MOTOR ${which} HIDDEN (CLEAR TO INSPECT)`
          : balanced
            ? `MOTOR ${which} CALIBRATED (±${this.level.getCurrentTolerance()}V)`
            : `INCORRECT VOLTAGE — ADJUST MOTOR ${which}`,
        x + w / 2,
        y + h - 42
      );

      ctx.restore();
    }

    _drawCentralControlPanel(ctx, P, fog) {
      const x = 442;
      const y = 112;
      const w = 396;
      const h = 448;
      const balanced = this.level.isBalanced();
      const borderCol = fog.isCritical ? COLORS.red : balanced ? COLORS.green : COLORS.cyan;

      ctx.save();
      this._drawCardShell(ctx, x, y, w, h, borderCol, 14);

      const stage = this.level.getCurrentStage();
      const isFinalConsole = Boolean(this.level.isFinalMission);
      const stageCount = isFinalConsole ? this.level.finalStages.length : this.level.stages.length;
      const stageNum = isFinalConsole ? this.level.finalStageIndex + 1 : this.level.stageIndex + 1;
      ctx.fillStyle = isFinalConsole ? COLORS.amberLight : P.textLight;
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isFinalConsole ? '🔥 FINAL FOGGY MISSION' : 'FOG NAVIGATION CONTROL', x + w / 2, y + 28);

      ctx.fillStyle = isFinalConsole ? COLORS.cyanLight : P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(
        `${isFinalConsole ? 'FINAL ' : ''}STAGE ${stageNum}/${stageCount}: ${stage.label.toUpperCase()} (±${this.level.getCurrentTolerance()}V)`,
        x + w / 2,
        y + 45
      );

      // Central Flywheel Visual (vibrates smoothly when turbine stability drops low)
      const vibAmp = (this.level.vibrationIntensity || 0) * 4.5;
      const fxVib = vibAmp > 0 ? Math.sin(this.time * 58) * vibAmp : 0;
      const fyVib = vibAmp > 0 ? Math.cos(this.time * 73) * vibAmp * 0.7 : 0;
      const fcx = x + w / 2 + fxVib;
      const fcy = y + 110 + fyVib;
      const fR = 54;

      ctx.beginPath();
      ctx.arc(fcx, fcy, fR, 0, Math.PI * 2);
      ctx.fillStyle = '#090e14';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle =
        this.level.stabilityStatus === 'critical'
          ? COLORS.red
          : this.level.stabilityStatus === 'warning'
            ? COLORS.amber
            : balanced
              ? COLORS.green
              : COLORS.cyan;
      ctx.stroke();

      ctx.save();
      ctx.translate(fcx, fcy);
      ctx.rotate(this.level.flywheelAngle);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = '#334155';
        ctx.fillRect(-4, -fR + 8, 8, fR - 18);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = COLORS.cyanLight;
      ctx.stroke();
      ctx.restore();

      const fluct = this.level.fluctuationVolts || 0;
      ctx.fillStyle = fluct !== 0 ? COLORS.amberLight : COLORS.cyanLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        fluct !== 0
          ? `⚡ SURGE FLUCTUATION: ${fluct >= 0 ? '+' : ''}${fluct}V (BUS ${this.level.totalVoltage}V)`
          : `TOTAL BUS: ${this.level.totalVoltage} V  •  RECOVERIES: ${this.level.quickRecoveriesCount}`,
        fcx,
        y + 183
      );

      // Essential Potentiometer Slider (100% readable above fog)
      const tr = this.sliderTrack;
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('← MOTOR A', tr.x, tr.y - 14);
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.cyanLight;
      ctx.fillText('FLYWHEEL POTENTIOMETER', tr.x + tr.w / 2, tr.y - 14);
      ctx.fillStyle = P.textMuted;
      ctx.textAlign = 'right';
      ctx.fillText('MOTOR B →', tr.x + tr.w, tr.y - 14);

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
      ctx.strokeStyle = balanced ? COLORS.green : COLORS.red;
      ctx.stroke();
      ctx.fillStyle = balanced ? COLORS.greenLight : COLORS.redLight;
      this._roundRect(ctx, thumb.x - 2, thumb.y - 10, 4, 20, 2);
      ctx.fill();

      // Fine adjustment buttons
      this._drawSmallButton(ctx, this.minusBtn, '◀ -1V', this.hoveredButton === 'minus', COLORS.cyan, P);
      this._drawSmallButton(ctx, this.plusBtn, '+1V ▶', this.hoveredButton === 'plus', COLORS.cyan, P);
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('KEYS: A/D OR ←/→', x + w / 2, this.minusBtn.y + 21);

      // Hold-to-Lock Progress Bar
      const lockX = x + 30;
      const lockY = y + 286;
      const lockW = w - 60;
      const lockH = 20;
      const holdPct = this.level.getHoldProgress();
      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, lockX, lockY, lockW, lockH, 5);
      ctx.fill();
      ctx.strokeStyle = balanced ? COLORS.green : '#334155';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (holdPct > 0) {
        ctx.fillStyle = 'rgba(34, 197, 94, 0.35)';
        this._roundRect(ctx, lockX + 2, lockY + 2, (lockW - 4) * holdPct, lockH - 4, 3);
        ctx.fill();
      }
      ctx.fillStyle = balanced ? COLORS.greenLight : P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        balanced ? `TARGET BALANCED — LOCKING ${Math.round(holdPct * 100)}%` : 'HOLD IN RANGE OR CLICK LOCK [ENTER]',
        x + w / 2,
        lockY + 14
      );

      // Turbine Stability Meter (Phase 19)
      const tsX = x + 30;
      const tsY = y + 311;
      const tsW = w - 60;
      const tsH = 22;
      const stabPct = Math.round(this.level.turbineStability ?? 100);
      const stabStat = this.level.stabilityStatus || 'stable';
      const stabBorder =
        stabStat === 'critical' ? COLORS.red : stabStat === 'warning' ? COLORS.amber : COLORS.green;
      const stabFill =
        stabStat === 'critical'
          ? 'rgba(239, 68, 68, 0.44)'
          : stabStat === 'warning'
            ? 'rgba(245, 158, 11, 0.4)'
            : 'rgba(34, 197, 94, 0.34)';
      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, tsX, tsY, tsW, tsH, 6);
      ctx.fill();
      ctx.strokeStyle = stabBorder;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = stabFill;
      this._roundRect(ctx, tsX + 2, tsY + 2, Math.max(0, ((tsW - 4) * stabPct) / 100), tsH - 4, 4);
      ctx.fill();

      ctx.fillStyle =
        stabStat === 'critical' ? COLORS.redLight : stabStat === 'warning' ? COLORS.amberLight : COLORS.greenLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`TURBINE STABILITY: ${stabPct}%`, tsX + 10, tsY + 15);
      ctx.textAlign = 'right';
      ctx.fillText(
        stabStat === 'critical'
          ? '🚨 VIBRATING!'
          : stabStat === 'warning'
            ? '⚠ LOW STAB'
            : '✓ STABLE',
        tsX + tsW - 10,
        tsY + 15
      );

      // Limited Fog-Clearing Energy Meter
      const ceX = x + 30;
      const ceY = y + 338;
      const ceW = w - 60;
      const ceH = 22;
      const energyPct = fog.energyPct ?? 100;
      const lowEnergy = Boolean(fog.lowEnergy);
      ctx.fillStyle = '#090e14';
      this._roundRect(ctx, ceX, ceY, ceW, ceH, 6);
      ctx.fill();
      ctx.strokeStyle = lowEnergy ? COLORS.amber : '#2e4452';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = lowEnergy ? 'rgba(245, 158, 11, 0.35)' : 'rgba(56, 189, 248, 0.28)';
      this._roundRect(ctx, ceX + 2, ceY + 2, Math.max(0, ((ceW - 4) * energyPct) / 100), ceH - 4, 4);
      ctx.fill();

      ctx.fillStyle = lowEnergy ? COLORS.amberLight : COLORS.cyanLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`PURGE ENERGY: ${energyPct}%`, ceX + 10, ceY + 15);
      ctx.textAlign = 'right';
      ctx.fillStyle = lowEnergy ? COLORS.redLight : P.textMuted;
      ctx.fillText(lowEnergy ? '⚠ LOW ENERGY' : `COST: ${fog.clearCost}%`, ceX + ceW - 10, ceY + 15);

      // Submit Voltage Lock Button
      const sb = this.submitBtn;
      const sbHover = this.hoveredButton === 'submit';
      ctx.fillStyle = balanced ? (sbHover ? '#166534' : '#0c3b23') : (sbHover ? '#334155' : '#0f172a');
      this._roundRect(ctx, sb.x, sb.y, sb.w, sb.h, 8);
      ctx.fill();
      ctx.strokeStyle = balanced ? COLORS.green : '#64748b';
      ctx.lineWidth = sbHover || balanced ? 2 : 1.4;
      ctx.stroke();
      ctx.fillStyle = balanced ? COLORS.greenLight : P.textLight;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓ LOCK [ENTER]', sb.x + sb.w / 2, sb.y + sb.h / 2);
      ctx.textBaseline = 'alphabetic';

      // Emergency Fog Clearing Mechanism Button
      const cb = this.clearFogBtn;
      const cbHover = this.hoveredButton === 'clearFog';
      const cbLabel = fog.clearingActive
        ? `CLEARING (${fog.clearTimer.toFixed(1)}s)`
        : !fog.hasEnoughEnergy
          ? `LOW ENERGY (${energyPct}%)`
          : !fog.clearReady
            ? `COOLDOWN (${fog.cooldownTimer.toFixed(1)}s)`
            : '💨 CLEAR FOG [SPACE]';

      ctx.fillStyle = fog.clearingActive
        ? 'rgba(56, 189, 248, 0.34)'
        : fog.clearReady
          ? cbHover
            ? '#0369a1'
            : '#0c4a6e'
          : '#1e293b';
      this._roundRect(ctx, cb.x, cb.y, cb.w, cb.h, 8);
      ctx.fill();
      ctx.strokeStyle = fog.clearingActive || fog.clearReady ? COLORS.cyan : '#475569';
      ctx.lineWidth = cbHover || fog.clearingActive ? 2.2 : 1.5;
      ctx.stroke();

      ctx.fillStyle = fog.clearingActive || fog.clearReady ? '#f0f9ff' : P.textMuted;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cbLabel, cb.x + cb.w / 2, cb.y + cb.h / 2);
      ctx.textBaseline = 'alphabetic';

      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `STAB BONUS: +${this.level.stabilityBonusTotal}  •  RECOVERIES: ${this.level.quickRecoveriesCount}  •  FAILS: ${this.level.failedAttempts}`,
        x + w / 2,
        y + 428
      );

      ctx.restore();
    }

    _drawBanner(ctx) {
      const alpha = Math.min(1, this.level.bannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 13px Consolas, monospace';
      const measured = ctx.measureText(this.level.bannerText || '').width;
      const bw = Math.max(440, Math.min(720, Math.ceil(measured) + 44));
      const bh = 38;
      const bx = (DynamoGame.CONFIG.LOGICAL_WIDTH - bw) / 2;
      const by = 80;

      const tone = this.level.bannerTone || 'info';
      ctx.fillStyle = tone === 'success' ? '#064e3b' : tone === 'danger' ? '#450a0a' : '#0c4a6e';
      this._roundRect(ctx, bx, by, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = tone === 'success' ? COLORS.green : tone === 'danger' ? COLORS.red : COLORS.cyan;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = tone === 'success' ? '#ecfdf5' : tone === 'danger' ? '#fee2e2' : '#f0f9ff';
      ctx.textAlign = 'center';
      ctx.fillText(this.level.bannerText, bx + bw / 2, by + 24, bw - 28);
      ctx.restore();
    }

    _drawTutorialBanner(ctx, P, fog) {
      const bx = 48;
      const by = 576;
      const bw = 1184;
      const bh = 116;

      ctx.save();
      this._drawCardShell(ctx, bx, by, bw, bh, COLORS.cyan, 10);

      ctx.fillStyle = this.level.isFinalMission ? COLORS.amberLight : COLORS.cyanLight;
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        this.level.isFinalMission
          ? 'LEVEL 3 // FINAL FOGGY MISSION ENGAGED (5 STAGES — UNLOCK LEVEL 4)'
          : 'LEVEL 3 GUIDE // FOG & TURBINE STABILITY CHALLENGE (5 TASKS)',
        bx + 20,
        by + 26
      );

      ctx.fillStyle = P.textLight;
      ctx.font = '14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(
        '1. Watch the Turbine Stability meter: voltage errors, random spikes & heavy fog drain stability and cause vibration — restore balance before 0%!',
        bx + 20,
        by + 52
      );
      ctx.fillText(
        '2. Press [SPACE] or CLEAR FOG to dispel mist & reveal targets (?? V), align A/D or ←/→ for stability bonuses, and press [ENTER] to lock.',
        bx + 20,
        by + 74
      );

      ctx.fillStyle = fog.isCritical ? COLORS.redLight : this.level.isBalanced() ? COLORS.greenLight : COLORS.cyanLight;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(`LIVE HINT: ${this.level.getDirectionHint()}`, bx + 20, by + 100);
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
      ctx.fillStyle = 'rgba(11, 17, 26, 0.94)';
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

  DynamoGame.FoggyTurbineRenderer = FoggyTurbineRenderer;
})(window);
