/**
 * Dramatic Level 4 industrial power station turbine room renderer:
 * Deep crimson-slate subterranean surge chamber with heavy reinforced arches,
 * surging reverse-flow penstock jets, backflow chevron indicators, rotating crimson/amber
 * emergency warning beacons, and reverse-spinning main hydro turbine rotor.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class BackspinBackdropRenderer {
    constructor() {
      this.time = 0;
      this.turbineAngle = 0;
      this.generatorAngle = 0;
      this.beaconAngle = 0;
      this.reverseTorquePct = 62;
      this.isReverse = true;
      this.isDanger = false;
      this.isOverload = false;
      this.isShutdown = false;
    }

    setState({
      turbineAngle = 0,
      generatorAngle = 0,
      beaconAngle = 0,
      reverseTorquePct = 62,
      isReverse = true,
      isDanger = false,
      isOverload = false,
      isShutdown = false,
    } = {}) {
      this.turbineAngle = turbineAngle;
      this.generatorAngle = generatorAngle;
      this.beaconAngle = beaconAngle;
      this.reverseTorquePct = reverseTorquePct;
      this.isReverse = Boolean(isReverse);
      this.isDanger = Boolean(isDanger);
      this.isOverload = Boolean(isOverload);
      this.isShutdown = Boolean(isShutdown);
    }

    update(dt) {
      this.time += dt;
    }

    render(ctx) {
      const W = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const H = DynamoGame.CONFIG.LOGICAL_HEIGHT;

      this._drawDramaticTurbineHall(ctx, W, H);
      this._drawReverseTailraceChannel(ctx, W, H);
      this._drawBackspinTurbineAssembly(ctx, W);
      this._drawDangerBeacons(ctx, W);
    }

    _drawDramaticTurbineHall(ctx, W, H) {
      // Deep ember-slate turbine vault atmosphere
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#09070b');
      bg.addColorStop(0.5, this.isDanger ? '#1c0c12' : '#131620');
      bg.addColorStop(1, '#08090e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Dramatic ambient radial core ember glow behind turbine
      const glowAlpha = this.isOverload ? 0.34 : this.isDanger ? 0.28 : this.isReverse ? 0.16 : 0.12;
      const halo = ctx.createRadialGradient(W / 2, 280, 40, W / 2, 280, 460);
      halo.addColorStop(
        0,
        this.isShutdown
          ? 'rgba(56, 189, 248, 0.14)'
          : this.isReverse || this.isOverload
            ? `rgba(239, 68, 68, ${glowAlpha})`
            : `rgba(34, 211, 238, ${glowAlpha})`
      );
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      // Heavy steel blast ribs & arched gantry trusses
      for (const bx of [180, 640, 1100]) {
        ctx.strokeStyle = this.isDanger ? '#3a1a22' : '#242b38';
        ctx.lineWidth = 20;
        ctx.beginPath();
        ctx.arc(bx, 224, 196, Math.PI, 0);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(248, 113, 113, 0.12)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Vertical reinforced structural steel columns
      for (const px of [44, 386, 894, 1236]) {
        ctx.fillStyle = '#0e1118';
        ctx.fillRect(px - 15, 48, 30, 520);
        ctx.fillStyle = this.isDanger ? '#4c1d24' : '#283244';
        ctx.fillRect(px - 19, 48, 4, 520);
        ctx.fillRect(px + 15, 48, 4, 520);
      }

      // Industrial ceiling sodium/crimson spotlight cones
      for (const lx of [280, 640, 1000]) {
        const lightCol = this.isDanger ? '239, 68, 68' : '245, 158, 11';
        const spot = ctx.createLinearGradient(lx, 42, lx, 440);
        spot.addColorStop(0, `rgba(${lightCol}, 0.15)`);
        spot.addColorStop(1, `rgba(${lightCol}, 0)`);
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.moveTo(lx - 40, 42);
        ctx.lineTo(lx + 40, 42);
        ctx.lineTo(lx + 145, 440);
        ctx.lineTo(lx - 145, 440);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#1e2430';
        ctx.fillRect(lx - 48, 32, 96, 12);
        ctx.fillStyle = this.isDanger ? '#f87171' : '#fbbf24';
        ctx.fillRect(lx - 34, 41, 68, 4);
      }
    }

    _drawReverseTailraceChannel(ctx, W, H) {
      // Surging tailrace water backing up under grated turbine deck
      ctx.fillStyle = this.isDanger ? '#170d16' : '#0b1522';
      ctx.fillRect(0, 520, W, H - 520);

      const flowDir = this.isReverse ? 1 : -1;
      const flowSpeed = 3.2 + (this.reverseTorquePct / 100) * 4.5;
      ctx.strokeStyle = this.isReverse
        ? 'rgba(248, 113, 113, 0.24)'
        : 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 2.2;
      for (let row = 0; row < 4; row++) {
        const y = 558 + row * 34;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 26) {
          const wy = y + Math.sin(x * 0.03 - flowDir * this.time * (flowSpeed + row * 0.5)) * 6;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }

      // Steel catwalk deck & hazard stripe border
      ctx.fillStyle = '#151923';
      ctx.fillRect(0, 518, W, 18);
      ctx.fillStyle = this.isDanger ? '#ef4444' : '#f59e0b';
      for (let sx = 0; sx < W; sx += 36) {
        ctx.fillRect(sx, 518, 18, 4);
      }
    }

    _drawBackspinTurbineAssembly(ctx, W) {
      const cx = W / 2;
      const cy = 286;

      // Twin heavy high-pressure penstock intake conduits with animated backflow pulses
      ctx.strokeStyle = '#191d28';
      ctx.lineWidth = 44;
      ctx.beginPath();
      ctx.moveTo(130, 115);
      ctx.lineTo(cx - 122, 212);
      ctx.moveTo(W - 130, 115);
      ctx.lineTo(cx + 122, 212);
      ctx.stroke();

      ctx.strokeStyle = this.isReverse
        ? 'rgba(239, 68, 68, 0.42)'
        : 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 18]);
      // Reverse backflow moves upward away from core cleanly
      ctx.lineDashOffset = (this.isReverse ? 1 : -1) * this.time * (48 + this.reverseTorquePct * 0.8);
      ctx.stroke();
      ctx.setLineDash([]);

      // Reinforced Steel Turbine Casing
      ctx.fillStyle = '#10141e';
      ctx.beginPath();
      ctx.arc(cx, cy, 134, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = this.isDanger ? '#991b1b' : this.isReverse ? '#b45309' : '#1e40af';
      ctx.stroke();

      // Rotating Turbine Blades (Counter-Clockwise in REVERSE, Clockwise in FORWARD)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.turbineAngle);
      for (let i = 0; i < 12; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 12);
        ctx.fillStyle = i % 2 === 0 ? '#374151' : '#1f2937';
        ctx.fillRect(-7, -118, 14, 54);
        ctx.fillStyle = this.isReverse ? 'rgba(248, 113, 113, 0.45)' : 'rgba(56, 189, 248, 0.4)';
        ctx.fillRect(-2, -116, 4, 22);
        ctx.restore();
      }
      ctx.restore();

      // Inner Generator Excitation Rotor
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.generatorAngle);
      for (let c = 0; c < 6; c++) {
        ctx.save();
        ctx.rotate((c * Math.PI * 2) / 6);
        ctx.fillStyle = this.isReverse ? '#ef4444' : '#38bdf8';
        ctx.globalAlpha = 0.28;
        ctx.fillRect(-5, -62, 10, 26);
        ctx.restore();
      }
      ctx.restore();
    }

    _drawDangerBeacons(ctx, W) {
      const beacons = [
        { x: 112, y: 120 },
        { x: W - 112, y: 120 },
      ];
      const speed = this.isDanger ? 9.0 : 3.6;
      const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.time * speed));
      const rgb = this.isDanger ? '239, 68, 68' : '245, 158, 11';

      beacons.forEach((b, idx) => {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(this.beaconAngle + idx * Math.PI);
        const cone = ctx.createLinearGradient(0, 0, 230, 0);
        cone.addColorStop(0, `rgba(${rgb}, ${(0.34 * pulse).toFixed(2)})`);
        cone.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(230, -48);
        ctx.lineTo(230, 48);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${pulse.toFixed(2)})`;
        ctx.fill();
      });
    }
  }

  DynamoGame.BackspinBackdropRenderer = BackspinBackdropRenderer;
})(window);
