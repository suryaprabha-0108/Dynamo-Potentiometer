/**
 * Renders the distinct Level 3 industrial power station environment:
 * Dark subterranean Foggy Turbine Vault with damp steel archways, spillway water channel,
 * animated Kaplan hydro turbine & central misty generator core, blue-grey overhead lamps,
 * rotating emergency warning beacons, and background mist layers.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class FoggyTurbineBackdropRenderer {
    constructor() {
      this.time = 0;
      this.turbineAngle = 0;
      this.generatorAngle = 0;
      this.beaconAngle = 0;
      this.fogDensity = 0.56;
      this.isWarning = false;
      this.vibrationIntensity = 0;
    }

    setState({
      turbineAngle = 0,
      generatorAngle = 0,
      beaconAngle = 0,
      fogDensity = 0.56,
      isWarning = false,
      vibrationIntensity = 0,
    } = {}) {
      this.turbineAngle = turbineAngle;
      this.generatorAngle = generatorAngle;
      this.beaconAngle = beaconAngle;
      this.fogDensity = fogDensity;
      this.isWarning = Boolean(isWarning);
      this.vibrationIntensity = Math.max(0, Math.min(1, Number(vibrationIntensity) || 0));
    }

    update(dt) {
      this.time += dt;
    }

    render(ctx) {
      const W = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const H = DynamoGame.CONFIG.LOGICAL_HEIGHT;

      this._drawSubterraneanVault(ctx, W, H);
      this._drawSpillwayWaterChannel(ctx, W, H);
      this._drawMainTurbineAndGenerator(ctx, W);
      this._drawEmergencyWarningBeacons(ctx, W);
    }

    _drawSubterraneanVault(ctx, W, H) {
      // Darker slate/blue-grey hydro vault gradient
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#060a10');
      bg.addColorStop(0.55, '#0e1722');
      bg.addColorStop(1, '#070b10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Damp concrete arched support bays
      for (const bx of [170, 640, 1110]) {
        ctx.strokeStyle = '#1b2838';
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.arc(bx, 220, 190, Math.PI, 0);
        ctx.stroke();

        // Steel ribs along arches
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Vertical damp concrete pilings
      for (const px of [44, 385, 895, 1236]) {
        ctx.fillStyle = '#0c131c';
        ctx.fillRect(px - 14, 48, 28, 520);
        ctx.fillStyle = '#1d2b3b';
        ctx.fillRect(px - 18, 48, 4, 520);
        ctx.fillRect(px + 14, 48, 4, 520);
      }

      // Blue-grey volumetric ceiling spotlights cutting into mist
      for (const lx of [280, 640, 1000]) {
        const spot = ctx.createLinearGradient(lx, 42, lx, 440);
        spot.addColorStop(0, 'rgba(148, 163, 184, 0.18)');
        spot.addColorStop(1, 'rgba(148, 163, 184, 0)');
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.moveTo(lx - 42, 42);
        ctx.lineTo(lx + 42, 42);
        ctx.lineTo(lx + 150, 440);
        ctx.lineTo(lx - 150, 440);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(lx - 50, 32, 100, 12);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(lx - 38, 41, 76, 4);
      }
    }

    _drawSpillwayWaterChannel(ctx, W, H) {
      // Lower spillway flow beneath wet catwalk deck
      ctx.fillStyle = '#091520';
      ctx.fillRect(0, 520, W, H - 520);

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
      ctx.lineWidth = 2;
      for (let row = 0; row < 4; row++) {
        const y = 558 + row * 34;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 28) {
          const wy = y + Math.sin(x * 0.025 + this.time * (2.6 + row * 0.4)) * 5;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }

      // Dark grated steel catwalk beam
      ctx.fillStyle = '#131d29';
      ctx.fillRect(0, 520, W, 16);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 520, W, 3);
    }

    _drawMainTurbineAndGenerator(ctx, W) {
      const vibAmp = this.vibrationIntensity * 6.5;
      const vx = vibAmp > 0 ? Math.sin(this.time * 58) * vibAmp : 0;
      const vy = vibAmp > 0 ? Math.cos(this.time * 73) * vibAmp * 0.72 : 0;
      const cx = W / 2 + vx;
      const cy = 286 + vy;

      // Twin heavy overhead penstock pipes feeding subterranean turbine
      ctx.strokeStyle = '#16212e';
      ctx.lineWidth = 42;
      ctx.beginPath();
      ctx.moveTo(140, 110);
      ctx.lineTo(cx - 120, 210 + vy * 0.4);
      ctx.moveTo(W - 140, 110);
      ctx.lineTo(cx + 120, 210 + vy * 0.4);
      ctx.stroke();

      ctx.strokeStyle = this.vibrationIntensity > 0.35 ? 'rgba(239, 68, 68, 0.36)' : 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 18]);
      ctx.lineDashOffset = -this.time * 55;
      ctx.stroke();
      ctx.setLineDash([]);

      // Structural vibration tremor rings when Turbine Stability drops low
      if (this.vibrationIntensity > 0.12) {
        ctx.save();
        const ringAlpha = (0.18 + 0.28 * Math.abs(Math.sin(this.time * 26))) * this.vibrationIntensity;
        ctx.strokeStyle = `rgba(239, 68, 68, ${ringAlpha.toFixed(2)})`;
        ctx.lineWidth = 3;
        for (const rOffset of [138, 152]) {
          ctx.beginPath();
          ctx.arc(cx, cy, rOffset, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Heavy Subterranean Generator Housing
      ctx.fillStyle = '#0f1722';
      ctx.beginPath();
      ctx.arc(cx, cy, 128, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = this.vibrationIntensity > 0.35 ? '#7f1d1d' : '#29394d';
      ctx.stroke();

      // Rotating Turbine Blades inside vault casing
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.turbineAngle);
      for (let i = 0; i < 10; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 10);
        ctx.fillStyle = i % 2 === 0 ? '#2b3d52' : '#1e2c3d';
        ctx.fillRect(-7, -112, 14, 52);
        ctx.restore();
      }
      ctx.restore();

      // Inner Generator Stator Coil spinning counter-phase
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-this.generatorAngle);
      for (let c = 0; c < 6; c++) {
        ctx.save();
        ctx.rotate((c * Math.PI * 2) / 6);
        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = 0.26;
        ctx.fillRect(-5, -62, 10, 24);
        ctx.restore();
      }
      ctx.restore();

      // Cold mist core glow
      const pulse = 0.6 + 0.4 * Math.sin(this.time * 4);
      const coreGlow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 74);
      coreGlow.addColorStop(0, `rgba(56, 189, 248, ${(0.35 * pulse).toFixed(2)})`);
      coreGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, 74, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawEmergencyWarningBeacons(ctx, W) {
      // Mounted Emergency Warning Lights on left & right gantry pillars
      const beacons = [
        { x: 112, y: 120 },
        { x: W - 112, y: 120 },
      ];

      const flashSpeed = this.isWarning ? 7.5 : 3.2;
      const flashAlpha = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * flashSpeed))) * (this.isWarning ? 1 : 0.45);
      const col = this.isWarning ? '239, 68, 68' : '245, 158, 11';

      beacons.forEach((b, idx) => {
        ctx.save();
        // Rotating swept beacon cone slicing through the fog
        const sweep = this.beaconAngle + idx * Math.PI;
        ctx.translate(b.x, b.y);
        ctx.rotate(sweep);
        const coneGrad = ctx.createLinearGradient(0, 0, 210, 0);
        coneGrad.addColorStop(0, `rgba(${col}, ${(0.28 * flashAlpha).toFixed(2)})`);
        coneGrad.addColorStop(1, `rgba(${col}, 0)`);
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(210, -48);
        ctx.lineTo(210, 48);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Dome housing & glowing core
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(b.x - 12, b.y + 6, 24, 8);
        ctx.beginPath();
        ctx.arc(b.x, b.y, 11, Math.PI, 0);
        ctx.fillStyle = `rgba(${col}, ${Math.min(1, flashAlpha + 0.25).toFixed(2)})`;
        ctx.fill();

        const halo = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, 34);
        halo.addColorStop(0, `rgba(${col}, ${(0.45 * flashAlpha).toFixed(2)})`);
        halo.addColorStop(1, `rgba(${col}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 34, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  DynamoGame.FoggyTurbineBackdropRenderer = FoggyTurbineBackdropRenderer;
})(window);
