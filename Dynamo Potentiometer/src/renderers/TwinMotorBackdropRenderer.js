/**
 * Renders the distinct Level 2 industrial power station environment:
 * Twin-Bay Pelton Generator Hall with warm gunmetal/copper steelwork,
 * dual overhead penstock conduits, steel truss gantry, twin exhaust fans,
 * and central high-voltage step-up synchronizer transformer.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class TwinMotorBackdropRenderer {
    constructor() {
      this.time = 0;
      this.fanAngle = 0;
      this.isFinalChallenge = false;
      this.hasAlert = false;
    }

    setChallengeState({ isFinalChallenge = false, hasAlert = false } = {}) {
      this.isFinalChallenge = Boolean(isFinalChallenge);
      this.hasAlert = Boolean(hasAlert);
    }

    update(dt) {
      this.time += dt;
      const fanSpeed = this.isFinalChallenge ? 5.8 : 2.6;
      this.fanAngle = (this.fanAngle + fanSpeed * dt) % (Math.PI * 2);
    }

    render(ctx) {
      const W = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const H = DynamoGame.CONFIG.LOGICAL_HEIGHT;

      this._drawSwitchgearHall(ctx, W, H);
      this._drawOverheadTrussAndVents(ctx, W);
      this._drawDualIntakeConduits(ctx, W);
      this._drawCentralTransformerCore(ctx, W);
      this._drawSteelDeckAndConduits(ctx, W, H);
    }

    _drawSwitchgearHall(ctx, W, H) {
      // Warm industrial gunmetal-copper gradient (visually distinct from Level 1 blue concrete)
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#14110f');
      bg.addColorStop(0.55, '#1f1916');
      bg.addColorStop(1, '#100e0d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Corrugated steel wall paneling
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.04)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }

      // Twin industrial skylight bays with warm sodium/amber glow
      for (const sx of [210, 1070]) {
        const glow = ctx.createLinearGradient(sx, 40, sx, 400);
        glow.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
        glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.moveTo(sx - 65, 40);
        ctx.lineTo(sx + 65, 40);
        ctx.lineTo(sx + 165, 400);
        ctx.lineTo(sx - 165, 400);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#2d2219';
        ctx.fillRect(sx - 68, 28, 136, 14);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(sx - 54, 38, 108, 4);
      }

      // Heavy riveted copper-clad support columns
      for (const cx of [38, 396, 884, 1242]) {
        ctx.fillStyle = '#1b1613';
        ctx.fillRect(cx - 12, 50, 24, 540);
        ctx.fillStyle = '#362a22';
        ctx.fillRect(cx - 16, 50, 5, 540);
        ctx.fillRect(cx + 11, 50, 5, 540);
      }
    }

    _drawOverheadTrussAndVents(ctx, W) {
      // Steel truss beam across ceiling
      ctx.fillStyle = '#261f1a';
      ctx.fillRect(0, 68, W, 16);
      ctx.strokeStyle = '#4a3a2e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x < W; x += 48) {
        ctx.moveTo(x, 68);
        ctx.lineTo(x + 24, 84);
        ctx.lineTo(x + 48, 68);
      }
      ctx.stroke();

      // Twin Industrial Cooling Exhaust Fans in upper hall
      for (const fx of [330, 950]) {
        ctx.save();
        ctx.translate(fx, 185);

        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 2);
        ctx.fillStyle = '#120f0d';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#47382c';
        ctx.stroke();

        ctx.rotate(this.fanAngle);
        ctx.fillStyle = '#5c4738';
        for (let b = 0; b < 5; b++) {
          ctx.save();
          ctx.rotate((b * Math.PI * 2) / 5);
          ctx.beginPath();
          ctx.moveTo(4, -5);
          ctx.lineTo(34, -12);
          ctx.lineTo(36, 6);
          ctx.lineTo(4, 5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#d97742';
        ctx.fill();
        ctx.restore();
      }
    }

    _drawDualIntakeConduits(ctx, W) {
      // Symmetrical left & right high-pressure feed pipes feeding Twin Bay A & B
      const drawFeed = (startX, elbowX, endX) => {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#120e0b';
        ctx.lineWidth = 54;
        ctx.beginPath();
        ctx.moveTo(startX, 195);
        ctx.lineTo(elbowX, 195);
        ctx.lineTo(endX, 340);
        ctx.stroke();

        ctx.strokeStyle = '#3a2d24';
        ctx.lineWidth = 44;
        ctx.stroke();

        // Amber/cyan flow pulse
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 22]);
        ctx.lineDashOffset = -this.time * 60;
        ctx.globalAlpha = 0.45;
        ctx.stroke();
        ctx.restore();
      };

      drawFeed(-20, 110, 175);
      drawFeed(W + 20, W - 110, W - 175);
    }

    _drawCentralTransformerCore(ctx, W) {
      const cx = W / 2;
      const cy = 270;

      // Central High-Voltage Coupling Tower behind the Sync Console
      ctx.fillStyle = '#1b1613';
      ctx.fillRect(cx - 120, 140, 240, 290);
      ctx.strokeStyle = '#4a382b';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 120, 140, 240, 290);

      // Copper radiator fins
      ctx.fillStyle = '#854d27';
      for (let fy = 165; fy <= 390; fy += 18) {
        ctx.fillRect(cx - 134, fy, 14, 9);
        ctx.fillRect(cx + 120, fy, 14, 9);
      }

      // Twin high-voltage plasma busbars stretching from center to both bays
      ctx.strokeStyle = '#47362b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(190, 128);
      ctx.lineTo(W - 190, 128);
      ctx.stroke();

      const pulse = 0.5 + 0.5 * Math.sin(this.time * (this.isFinalChallenge ? 9.5 : 4.5));
      ctx.strokeStyle = this.isFinalChallenge
        ? `rgba(34, 211, 238, ${0.55 + pulse * 0.4})`
        : `rgba(245, 158, 11, ${0.35 + pulse * 0.35})`;
      ctx.lineWidth = this.isFinalChallenge ? 4 : 2.5;
      ctx.setLineDash([14, 18]);
      ctx.lineDashOffset = -this.time * (this.isFinalChallenge ? 150 : 80);
      ctx.stroke();
      ctx.setLineDash([]);

      // Dramatic Final Challenge plasma core & rising electric arcs
      if (this.isFinalChallenge) {
        const arcGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 150);
        arcGlow.addColorStop(0, this.hasAlert ? 'rgba(239, 68, 68, 0.36)' : 'rgba(34, 211, 238, 0.32)');
        arcGlow.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.fillStyle = arcGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, 150, 0, Math.PI * 2);
        ctx.fill();

        for (let a = 0; a < 3; a++) {
          const offset = (this.time * 90 + a * 70) % 210;
          const ay = 390 - offset;
          ctx.strokeStyle = a % 2 === 0 ? 'rgba(56, 189, 248, 0.6)' : 'rgba(245, 158, 11, 0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - 95, ay);
          ctx.lineTo(cx - 45, ay - 8 + Math.sin(this.time * 12 + a) * 6);
          ctx.lineTo(cx + 45, ay + 8 + Math.cos(this.time * 11 + a) * 6);
          ctx.lineTo(cx + 95, ay);
          ctx.stroke();
        }
      }
    }

    _drawSteelDeckAndConduits(ctx, W, H) {
      // Industrial grated steel catwalk & lower turbine pit
      ctx.fillStyle = '#191411';
      ctx.fillRect(0, 540, W, H - 540);

      ctx.fillStyle = '#2b221c';
      ctx.fillRect(0, 534, W, 12);

      // Copper-amber hazard stripe along floor deck
      ctx.fillStyle = '#b45309';
      ctx.fillRect(0, 546, W, 6);

      // Grated floor cross-hatching
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 554);
        ctx.lineTo(x + 22, H);
        ctx.stroke();
      }
    }
  }

  DynamoGame.TwinMotorBackdropRenderer = TwinMotorBackdropRenderer;
})(window);
