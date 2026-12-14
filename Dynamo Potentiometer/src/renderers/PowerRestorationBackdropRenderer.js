/**
 * Grand Hydroelectric Dam Grid Core backdrop renderer for Level 5: Final Power Restoration.
 * Visualizes regional transmission towers, energized gold/cyan power conduits lighting up
 * 20% -> 100% per completed stage, central master turbine-generator core, and mist wisps.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class PowerRestorationBackdropRenderer {
    constructor() {
      this.time = 0;
      this.turbineAngle = 0;
      this.generatorAngle = 0;
      this.restoredStages = 0;
      this.fogDensity = 0.22;
      this.hasAlert = false;
    }

    setState({
      turbineAngle = 0,
      generatorAngle = 0,
      restoredStages = 0,
      fogDensity = 0.22,
      hasAlert = false,
    } = {}) {
      this.turbineAngle = turbineAngle;
      this.generatorAngle = generatorAngle;
      this.restoredStages = restoredStages;
      this.fogDensity = fogDensity;
      this.hasAlert = Boolean(hasAlert);
    }

    update(dt) {
      this.time += dt;
    }

    render(ctx) {
      const W = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const H = DynamoGame.CONFIG.LOGICAL_HEIGHT;

      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#070b14');
      bg.addColorStop(0.5, this.hasAlert ? '#18101c' : '#0d1a2a');
      bg.addColorStop(1, '#060a10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Master Grid Conduit Pylons lighting up per energized stage (5 stages -> 100%)
      for (let i = 0; i < 5; i++) {
        const px = 140 + i * 250;
        const energized = i < this.restoredStages;
        ctx.strokeStyle = energized ? 'rgba(251, 191, 36, 0.45)' : 'rgba(71, 85, 105, 0.25)';
        ctx.lineWidth = energized ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(px, 520);
        ctx.lineTo(px, 95);
        ctx.lineTo(W / 2, 275);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, 95, energized ? 10 : 6, 0, Math.PI * 2);
        ctx.fillStyle = energized ? '#fbbf24' : '#334155';
        ctx.fill();
      }

      // Main Hydroelectric Core Generator Hub
      const cx = W / 2;
      const cy = 278;
      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, 165);
      glow.addColorStop(
        0,
        this.hasAlert ? 'rgba(239, 68, 68, 0.26)' : 'rgba(56, 189, 248, 0.28)'
      );
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 165, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0c1522';
      ctx.beginPath();
      ctx.arc(cx, cy, 126, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = this.hasAlert ? '#ef4444' : '#38bdf8';
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.turbineAngle);
      for (let i = 0; i < 12; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 12);
        ctx.fillStyle = i % 2 === 0 ? '#334155' : '#1e293b';
        ctx.fillRect(-6, -110, 12, 48);
        ctx.fillStyle = this.restoredStages >= 3 ? '#fbbf24' : '#38bdf8';
        ctx.fillRect(-2, -108, 4, 16);
        ctx.restore();
      }
      ctx.restore();

      // Spillway Deck
      ctx.fillStyle = '#091522';
      ctx.fillRect(0, 520, W, H - 520);
      ctx.fillStyle = '#182436';
      ctx.fillRect(0, 518, W, 14);
      ctx.fillStyle = '#fbbf24';
      for (let x = 0; x < W; x += 48) {
        ctx.fillRect(x, 518, 22, 3);
      }

      // Dynamic mist overlay when surges elevate fogDensity
      if (this.fogDensity > 0.25) {
        ctx.fillStyle = `rgba(148, 163, 184, ${(this.fogDensity * 0.28).toFixed(2)})`;
        ctx.fillRect(0, 76, W, 450);
      }
    }
  }

  DynamoGame.PowerRestorationBackdropRenderer = PowerRestorationBackdropRenderer;
})(window);
