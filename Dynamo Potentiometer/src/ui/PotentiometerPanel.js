/**
 * Basic Potentiometer Control Panel rendered inside the 2D Canvas game scene.
 * Phase 1 provides visual dials, resistance readout, and foundational dial interaction
 * without full gameplay rules or scoring yet.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class PotentiometerPanel {
    /**
     * @param {DynamoGame.GameState} state
     */
    constructor(state) {
      this.state = state;

      // Logical panel layout on the right side of the 1280x720 scene
      this.bounds = {
        x: 820,
        y: 84,
        w: 420,
        h: 590,
      };

      this.dial = {
        cx: 1030,
        cy: 312,
        radius: 102,
      };

      this.minusBtn = { x: 874, y: 452, w: 64, h: 38 };
      this.plusBtn = { x: 1122, y: 452, w: 64, h: 38 };

      this.isDragging = false;
      this.isHoveringDial = false;
      this.hoveredButton = null; // 'minus' | 'plus' | null
    }

    /**
     * Handle pointer press in logical coordinates.
     * @param {{ x: number, y: number }} pt
     * @returns {boolean} True if interaction was consumed by the panel
     */
    handlePointerDown(pt) {
      if (this._pointInRect(pt, this.minusBtn)) {
        this._nudge(-DynamoGame.CONFIG.POTENTIOMETER.STEP_OHMS);
        return true;
      }
      if (this._pointInRect(pt, this.plusBtn)) {
        this._nudge(DynamoGame.CONFIG.POTENTIOMETER.STEP_OHMS);
        return true;
      }

      const dist = Math.hypot(pt.x - this.dial.cx, pt.y - this.dial.cy);
      if (dist <= this.dial.radius + 24) {
        this.isDragging = true;
        this._updateFromPointerAngle(pt);
        return true;
      }
      return false;
    }

    /**
     * Handle pointer move in logical coordinates.
     * @param {{ x: number, y: number }} pt
     */
    handlePointerMove(pt) {
      const dist = Math.hypot(pt.x - this.dial.cx, pt.y - this.dial.cy);
      this.isHoveringDial = dist <= this.dial.radius + 20;

      if (this._pointInRect(pt, this.minusBtn)) {
        this.hoveredButton = 'minus';
      } else if (this._pointInRect(pt, this.plusBtn)) {
        this.hoveredButton = 'plus';
      } else {
        this.hoveredButton = null;
      }

      if (this.isDragging) {
        this._updateFromPointerAngle(pt);
      }
    }

    handlePointerUp() {
      this.isDragging = false;
    }

    /**
     * Handle mouse wheel adjustment over the control panel.
     * @param {{ x: number, y: number, deltaY: number }} evt
     * @returns {boolean}
     */
    handleWheel(evt) {
      if (!this._pointInRect(evt, this.bounds)) return false;
      const step = evt.deltaY < 0 ? 2 : -2;
      this._nudge(step);
      return true;
    }

    /**
     * Handle keyboard fine tuning when in the game scene.
     * @param {string} key
     * @returns {boolean}
     */
    handleKeyDown(key) {
      const step = DynamoGame.CONFIG.POTENTIOMETER.STEP_OHMS;
      if (key === 'ArrowRight' || key === 'ArrowUp') {
        this._nudge(step);
        return true;
      }
      if (key === 'ArrowLeft' || key === 'ArrowDown') {
        this._nudge(-step);
        return true;
      }
      return false;
    }

    _nudge(delta) {
      this.state.setResistance(this.state.resistanceOhms + delta);
    }

    _updateFromPointerAngle(pt) {
      const { MIN_OHMS, MAX_OHMS, MIN_ANGLE_DEG, MAX_ANGLE_DEG } = DynamoGame.CONFIG.POTENTIOMETER;
      // Angle relative to top (-90 deg in canvas coordinates)
      const rad = Math.atan2(pt.y - this.dial.cy, pt.x - this.dial.cx);
      let degFromTop = (rad * 180) / Math.PI + 90;
      if (degFromTop > 180) degFromTop -= 360;

      const clampedDeg = Math.max(MIN_ANGLE_DEG, Math.min(MAX_ANGLE_DEG, degFromTop));
      const ratio = (clampedDeg - MIN_ANGLE_DEG) / (MAX_ANGLE_DEG - MIN_ANGLE_DEG);
      const ohms = MIN_OHMS + ratio * (MAX_OHMS - MIN_OHMS);
      this.state.setResistance(Math.round(ohms));
    }

    _pointInRect(pt, rect) {
      return pt.x >= rect.x && pt.x <= rect.x + rect.w && pt.y >= rect.y && pt.y <= rect.y + rect.h;
    }

    /**
     * Render the industrial potentiometer control console.
     * @param {CanvasRenderingContext2D} ctx
     */
    render(ctx) {
      const { x, y, w, h } = this.bounds;
      const P = DynamoGame.CONFIG.PALETTE;
      const pot = DynamoGame.CONFIG.POTENTIOMETER;
      const ratio = (this.state.resistanceOhms - pot.MIN_OHMS) / (pot.MAX_OHMS - pot.MIN_OHMS);

      ctx.save();

      // Panel Drop Shadow & Steel Chassis
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;

      ctx.fillStyle = P.panelBg;
      this._roundRect(ctx, x, y, w, h, 14);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      ctx.lineWidth = 2;
      ctx.strokeStyle = P.panelBorder;
      ctx.stroke();

      // Top Cyan Accent Bar
      ctx.fillStyle = P.cyan;
      ctx.fillRect(x + 22, y + 2, w - 44, 3);

      // Corner hex rivets
      const rivets = [
        [x + 16, y + 16],
        [x + w - 16, y + 16],
        [x + 16, y + h - 16],
        [x + w - 16, y + h - 16],
      ];
      for (const [rx, ry] of rivets) {
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#2d4154';
        ctx.fill();
        ctx.strokeStyle = '#101922';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Header Label
      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POTENTIOMETER CONTROL', x + w / 2, y + 38);

      ctx.fillStyle = P.textMuted;
      ctx.font = '12px Consolas, monospace';
      ctx.fillText('EXCITER RHEOSTAT // UNIT 01', x + w / 2, y + 58);

      // Divider
      ctx.strokeStyle = 'rgba(65, 98, 128, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 24, y + 74);
      ctx.lineTo(x + w - 24, y + 74);
      ctx.stroke();

      // Draw Rotary Dial
      this._drawRotaryDial(ctx, ratio, P, pot);

      // Draw Digital Readout & Fine Buttons
      this._drawReadoutAndButtons(ctx, P);

      // Draw Basic Signal Preview Meter (Phase 1 placeholder indicator)
      this._drawSignalMeter(ctx, ratio, P);

      ctx.restore();
    }

    _drawRotaryDial(ctx, ratio, P, pot) {
      const { cx, cy, radius } = this.dial;
      const startAngle = ((pot.MIN_ANGLE_DEG - 90) * Math.PI) / 180;
      const endAngle = ((pot.MAX_ANGLE_DEG - 90) * Math.PI) / 180;
      const activeAngle = startAngle + ratio * (endAngle - startAngle);

      // Outer scale tick marks
      const totalTicks = 20;
      for (let i = 0; i <= totalTicks; i++) {
        const t = i / totalTicks;
        const a = startAngle + t * (endAngle - startAngle);
        const isMajor = i % 5 === 0;
        const innerR = radius + 12;
        const outerR = radius + (isMajor ? 24 : 18);

        ctx.strokeStyle = t <= ratio ? P.cyan : '#3a5066';
        ctx.lineWidth = isMajor ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
        ctx.stroke();
      }

      // Scale min/max labels
      ctx.fillStyle = P.textMuted;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('0 Ω', cx - 102, cy + 106);
      ctx.fillText('100 Ω', cx + 104, cy + 106);

      // Track background arc
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 6, startAngle, endAngle);
      ctx.strokeStyle = '#1b2937';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Active cyan arc
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 6, startAngle, activeAngle);
      ctx.strokeStyle = P.cyan;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Knob metallic body
      const knobGrad = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, radius - 6);
      knobGrad.addColorStop(0, '#445e78');
      knobGrad.addColorStop(0.6, '#233343');
      knobGrad.addColorStop(1, '#121b24');

      ctx.beginPath();
      ctx.arc(cx, cy, radius - 6, 0, Math.PI * 2);
      ctx.fillStyle = knobGrad;
      ctx.fill();

      ctx.lineWidth = this.isDragging || this.isHoveringDial ? 3 : 2;
      ctx.strokeStyle = this.isDragging || this.isHoveringDial ? P.cyan : '#4e6b87';
      ctx.stroke();

      // Inner brushed cap
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 26, 0, Math.PI * 2);
      ctx.fillStyle = '#182430';
      ctx.fill();
      ctx.strokeStyle = '#2f455a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Indicator pointer line on knob
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(activeAngle);
      ctx.fillStyle = P.copperGlow;
      this._roundRect(ctx, 22, -4, radius - 34, 8, 4);
      ctx.fill();
      ctx.restore();

      // Center brass pivot
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = P.copper;
      ctx.fill();
    }

    _drawReadoutAndButtons(ctx, P) {
      // Digital Readout Box
      const boxX = 948;
      const boxY = 446;
      const boxW = 164;
      const boxH = 50;

      ctx.fillStyle = '#091118';
      this._roundRect(ctx, boxX, boxY, boxW, boxH, 8);
      ctx.fill();
      ctx.strokeStyle = '#2d455b';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = '10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('RESISTANCE', boxX + boxW / 2, boxY + 14);

      ctx.fillStyle = P.cyan;
      ctx.font = 'bold 22px Consolas, monospace';
      ctx.fillText(`${Math.round(this.state.resistanceOhms)} Ω`, boxX + boxW / 2, boxY + 37);

      // - and + tactile step buttons
      this._drawButton(ctx, this.minusBtn, '− 2Ω', this.hoveredButton === 'minus', P);
      this._drawButton(ctx, this.plusBtn, '+ 2Ω', this.hoveredButton === 'plus', P);
    }

    _drawButton(ctx, rect, label, isHovered, P) {
      ctx.fillStyle = isHovered ? '#2a4157' : '#1b2b3a';
      this._roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 7);
      ctx.fill();
      ctx.strokeStyle = isHovered ? P.cyan : '#3a546d';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = P.textLight;
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
      ctx.textBaseline = 'alphabetic';
    }

    _drawSignalMeter(ctx, ratio, P) {
      const mx = 856;
      const my = 524;
      const mw = 348;
      const mh = 114;

      ctx.fillStyle = 'rgba(9, 16, 23, 0.85)';
      this._roundRect(ctx, mx, my, mw, mh, 8);
      ctx.fill();
      ctx.strokeStyle = '#293e52';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('EXCITER SIGNAL PREVIEW', mx + 14, my + 24);

      // Inverse signal bar preview (higher resistance => lower excitation current preview)
      const signalPct = Math.round((1 - ratio) * 100);
      ctx.fillStyle = P.copperGlow;
      ctx.textAlign = 'right';
      ctx.fillText(`${signalPct}%`, mx + mw - 14, my + 24);

      // Segmented bar meter
      const barX = mx + 14;
      const barY = my + 38;
      const segments = 18;
      const segGap = 4;
      const segW = (mw - 28 - segGap * (segments - 1)) / segments;

      for (let i = 0; i < segments; i++) {
        const threshold = (i + 1) / segments;
        const active = 1 - ratio >= threshold - 0.02;
        ctx.fillStyle = active ? (i > 13 ? P.copperGlow : P.cyan) : '#192633';
        ctx.fillRect(barX + i * (segW + segGap), barY, segW, 20);
      }

      ctx.fillStyle = P.textMuted;
      ctx.font = '11px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Drag dial, scroll, or use arrow keys (Phase 1 Foundation)', mx + mw / 2, my + 90);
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

  DynamoGame.PotentiometerPanel = PotentiometerPanel;
})(window);
