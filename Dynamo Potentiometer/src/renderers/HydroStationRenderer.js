/**
 * Renders the industrial hydroelectric turbine station backdrop on HTML5 Canvas.
 * Operates in logical 1280x720 coordinates and animates water, turbine runner, and lighting.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class HydroStationRenderer {
    constructor() {
      this.time = 0;
      this.turbineAngle = 0;

      // Ambient mist particles rising from the tailrace
      this.mistParticles = Array.from({ length: 24 }, (_, idx) => ({
        x: 110 + (idx * 31) % 620,
        y: 590 + (idx * 17) % 60,
        radius: 10 + (idx % 5) * 6,
        speedY: 10 + (idx % 4) * 5,
        alpha: 0.05 + (idx % 3) * 0.03,
        phase: idx * 0.7,
      }));
    }

    /**
     * Advance environmental animations.
     * @param {number} dt Delta time in seconds
     * @param {number} [turbineSpeedRad=2.1] Angular speed of turbine runner
     */
    update(dt, turbineSpeedRad = 2.1) {
      this.time += dt;
      this.turbineAngle = (this.turbineAngle + turbineSpeedRad * dt) % (Math.PI * 2);

      for (const p of this.mistParticles) {
        p.y -= p.speedY * dt;
        p.x += Math.sin(this.time * 1.3 + p.phase) * 8 * dt;
        if (p.y < 515) {
          p.y = 655;
        }
      }
    }

    /**
     * Render the full hydroelectric turbine hall.
     * @param {CanvasRenderingContext2D} ctx
     * @param {{ showPanelArea?: boolean }} [options]
     */
    render(ctx, options = {}) {
      const W = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const H = DynamoGame.CONFIG.LOGICAL_HEIGHT;
      const P = DynamoGame.CONFIG.PALETTE;

      this._drawHallArchitecture(ctx, W, H, P);
      this._drawGantryCrane(ctx, W, P);
      this._drawPenstockPipe(ctx, P);
      this._drawTailraceWater(ctx, W, H, P);
      this._drawTurbineAndDynamo(ctx, P);
      this._drawBusbarsAndConduits(ctx, P, options.showPanelArea);
      this._drawMist(ctx);
      this._drawOverheadLights(ctx, W);
    }

    _drawHallArchitecture(ctx, W, H, P) {
      // Concrete hall wall gradient
      const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
      wallGrad.addColorStop(0, '#0c151e');
      wallGrad.addColorStop(0.55, '#152230');
      wallGrad.addColorStop(1, '#0c141c');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle concrete formwork grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y <= H; y += 72) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // Tall arched turbine hall windows on back concrete wall
      const windowPositions = [210, 440, 670];
      for (const wx of windowPositions) {
        ctx.save();
        ctx.fillStyle = 'rgba(22, 46, 68, 0.45)';
        ctx.strokeStyle = '#25394d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(wx - 46, 360);
        ctx.lineTo(wx - 46, 175);
        ctx.arc(wx, 175, 46, Math.PI, 0, false);
        ctx.lineTo(wx + 46, 360);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Mullions
        ctx.strokeStyle = 'rgba(44, 68, 92, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(wx, 129);
        ctx.lineTo(wx, 360);
        ctx.moveTo(wx - 46, 235);
        ctx.lineTo(wx + 46, 235);
        ctx.moveTo(wx - 46, 295);
        ctx.lineTo(wx + 46, 295);
        ctx.stroke();
        ctx.restore();
      }

      // Vertical steel structural I-beams
      const beamXs = [48, 325, 555, 785];
      for (const bx of beamXs) {
        ctx.fillStyle = '#141e28';
        ctx.fillRect(bx - 12, 50, 24, 535);
        ctx.fillStyle = '#233344';
        ctx.fillRect(bx - 16, 50, 6, 535);
        ctx.fillRect(bx + 10, 50, 6, 535);
      }

      // Concrete turbine deck & pit wall
      ctx.fillStyle = P.concreteDark;
      ctx.fillRect(0, 520, W, 200);

      // Deck walkway surface
      ctx.fillStyle = P.concreteMid;
      ctx.fillRect(0, 512, W, 16);

      // Safety yellow/black hazard trim along turbine pit edge
      ctx.save();
      ctx.fillStyle = '#c58918';
      ctx.fillRect(0, 528, 790, 8);
      ctx.fillStyle = '#111820';
      for (let hx = 0; hx < 790; hx += 28) {
        ctx.beginPath();
        ctx.moveTo(hx, 528);
        ctx.lineTo(hx + 12, 528);
        ctx.lineTo(hx + 4, 536);
        ctx.lineTo(hx - 8, 536);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Safety railing on deck
      ctx.strokeStyle = '#47617a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(20, 480);
      ctx.lineTo(250, 480);
      ctx.moveTo(20, 496);
      ctx.lineTo(250, 496);
      for (let rx = 25; rx <= 245; rx += 44) {
        ctx.moveTo(rx, 480);
        ctx.lineTo(rx, 512);
      }
      ctx.stroke();
    }

    _drawGantryCrane(ctx, W, P) {
      // Overhead crane bridge beam
      ctx.fillStyle = '#1f2e3d';
      ctx.fillRect(0, 74, W, 22);
      ctx.fillStyle = '#8b5e1a';
      ctx.fillRect(0, 92, W, 5);

      // Crane trolley silhouette above dynamo
      ctx.fillStyle = '#283c4f';
      ctx.fillRect(365, 62, 110, 26);
      ctx.strokeStyle = P.steelLight;
      ctx.lineWidth = 2;
      ctx.strokeRect(365, 62, 110, 26);

      // Hook cables
      ctx.strokeStyle = '#526b82';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(412, 88);
      ctx.lineTo(412, 134);
      ctx.moveTo(428, 88);
      ctx.lineTo(428, 134);
      ctx.stroke();

      // Pulley block
      ctx.fillStyle = '#d97742';
      ctx.fillRect(405, 130, 30, 16);
    }

    _drawPenstockPipe(ctx, P) {
      // Heavy steel penstock intake pipe descending from upper left into scroll case
      ctx.save();
      ctx.lineCap = 'round';

      // Outer pipe shadow & body
      const pipeGrad = ctx.createLinearGradient(60, 210, 230, 450);
      pipeGrad.addColorStop(0, '#2a3d4f');
      pipeGrad.addColorStop(0.5, '#3b546b');
      pipeGrad.addColorStop(1, '#1d2b38');

      ctx.strokeStyle = '#0e1720';
      ctx.lineWidth = 78;
      ctx.beginPath();
      ctx.moveTo(-20, 220);
      ctx.lineTo(155, 220);
      ctx.quadraticCurveTo(225, 220, 255, 295);
      ctx.lineTo(315, 445);
      ctx.stroke();

      ctx.strokeStyle = pipeGrad;
      ctx.lineWidth = 66;
      ctx.beginPath();
      ctx.moveTo(-20, 220);
      ctx.lineTo(155, 220);
      ctx.quadraticCurveTo(225, 220, 255, 295);
      ctx.lineTo(315, 445);
      ctx.stroke();

      // Animated water flow pulses inside translucent intake viewport
      ctx.strokeStyle = P.cyan;
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 22]);
      ctx.lineDashOffset = -this.time * 75;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(10, 220);
      ctx.lineTo(155, 220);
      ctx.quadraticCurveTo(225, 220, 255, 295);
      ctx.lineTo(300, 405);
      ctx.stroke();
      ctx.restore();

      // Flanges & rivets on penstock
      const flangeXs = [85, 150];
      for (const fx of flangeXs) {
        ctx.fillStyle = '#1c2a38';
        ctx.fillRect(fx, 180, 14, 80);
        ctx.strokeStyle = '#536f8a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(fx, 180, 14, 80);
      }

      // Analog Intake Pressure Gauge mounted on penstock
      const gx = 122;
      const gy = 166;
      ctx.fillStyle = '#2d4154';
      ctx.fillRect(gx - 4, gy + 18, 8, 16);
      ctx.beginPath();
      ctx.arc(gx, gy, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#121b24';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = P.copper;
      ctx.stroke();

      // Gauge needle subtle oscillation
      const needleAngle = -Math.PI * 0.25 + Math.sin(this.time * 2.2) * 0.1;
      ctx.strokeStyle = P.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(needleAngle) * 15, gy + Math.sin(needleAngle) * 15);
      ctx.stroke();
    }

    _drawTailraceWater(ctx, W, H, P) {
      // Recessed tailrace channel below turbine pit
      ctx.fillStyle = '#091824';
      ctx.fillRect(0, 578, 790, H - 578);

      // Animated water layers
      const layers = [
        { yBase: 598, amp: 5, freq: 0.025, speed: 2.3, color: P.waterDeep },
        { yBase: 616, amp: 4, freq: 0.032, speed: 3.1, color: P.waterMid },
      ];

      for (const layer of layers) {
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= 790; x += 14) {
          const waveY =
            layer.yBase +
            Math.sin(x * layer.freq - this.time * layer.speed) * layer.amp +
            Math.cos(x * 0.015 + this.time * 1.4) * 2;
          ctx.lineTo(x, waveY);
        }
        ctx.lineTo(790, H);
        ctx.closePath();
        ctx.fillStyle = layer.color;
        ctx.fill();
      }

      // Surface cyan foam streaks
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const sx = ((i * 140 + this.time * 65) % 760) + 10;
        const sy = 602 + (i % 3) * 11;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 38, sy);
        ctx.stroke();
      }
    }

    _drawTurbineAndDynamo(ctx, P) {
      const cx = 420;
      const turbineY = 468;
      const dynamoY = 285;

      // Support Concrete Pedestal / Draft Tube Housing
      ctx.fillStyle = '#1b2836';
      ctx.fillRect(cx - 115, 420, 230, 155);
      ctx.strokeStyle = '#334b63';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 115, 420, 230, 155);

      // Vertical coupling shaft between turbine and dynamo
      ctx.fillStyle = '#627d98';
      ctx.fillRect(cx - 14, dynamoY + 55, 28, turbineY - dynamoY - 55);
      ctx.fillStyle = '#9fb3c8';
      ctx.fillRect(cx - 5, dynamoY + 55, 6, turbineY - dynamoY - 55);

      // Scroll Case / Turbine Ring
      ctx.beginPath();
      ctx.arc(cx, turbineY, 82, 0, Math.PI * 2);
      ctx.fillStyle = '#101922';
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#31475c';
      ctx.stroke();

      // Rotating Hydro Turbine Runner Blades
      ctx.save();
      ctx.translate(cx, turbineY);
      ctx.rotate(this.turbineAngle);

      const bladeCount = 10;
      for (let i = 0; i < bladeCount; i++) {
        const angle = (i * Math.PI * 2) / bladeCount;
        ctx.save();
        ctx.rotate(angle);
        ctx.fillStyle = i % 2 === 0 ? '#4e6b87' : '#3a536b';
        ctx.beginPath();
        ctx.moveTo(14, -6);
        ctx.quadraticCurveTo(48, -16, 66, -3);
        ctx.lineTo(62, 10);
        ctx.quadraticCurveTo(38, 2, 14, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Runner Hub
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fillStyle = P.copper;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#f3b07c';
      ctx.stroke();
      ctx.restore();

      // Dynamo Generator Stator Housing (Upper assembly)
      ctx.save();
      const genW = 196;
      const genH = 144;
      const gx = cx - genW / 2;
      const gy = dynamoY - genH / 2;

      // Cooling fins on sides
      ctx.fillStyle = '#243547';
      for (let fy = gy + 16; fy < gy + genH - 16; fy += 14) {
        ctx.fillRect(gx - 12, fy, 12, 8);
        ctx.fillRect(gx + genW, fy, 12, 8);
      }

      // Main generator body
      const genGrad = ctx.createLinearGradient(gx, gy, gx + genW, gy);
      genGrad.addColorStop(0, '#1e2c3a');
      genGrad.addColorStop(0.5, '#2e4358');
      genGrad.addColorStop(1, '#182430');
      ctx.fillStyle = genGrad;
      this._roundRect(ctx, gx, gy, genW, genH, 14);
      ctx.fill();
      ctx.strokeStyle = '#4e6c88';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Copper Winding Inspection Window
      const winX = cx - 64;
      const winY = dynamoY - 26;
      ctx.fillStyle = '#0c131a';
      this._roundRect(ctx, winX, winY, 128, 52, 6);
      ctx.fill();
      ctx.strokeStyle = '#415b75';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Copper coils inside window with subtle electromagnetic glow
      const pulse = 0.72 + Math.sin(this.time * 4) * 0.28;
      for (let c = 0; c < 6; c++) {
        const coilX = winX + 12 + c * 19;
        ctx.fillStyle = P.copper;
        ctx.fillRect(coilX, winY + 8, 12, 36);
        ctx.fillStyle = `rgba(34, 211, 238, ${0.22 * pulse})`;
        ctx.fillRect(coilX + 2, winY + 10, 8, 32);
      }

      // Brass Nameplate
      ctx.fillStyle = '#a16227';
      ctx.fillRect(cx - 52, gy + 12, 104, 18);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DYNAMO UNIT 01', cx, gy + 21);

      // Porcelain High-Voltage Insulators on top of Dynamo
      for (const ix of [cx - 48, cx + 48]) {
        ctx.fillStyle = '#6b849c';
        ctx.fillRect(ix - 8, gy - 26, 16, 26);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(ix - 12, gy - 20, 24, 5);
        ctx.fillRect(ix - 12, gy - 11, 24, 5);
        ctx.beginPath();
        ctx.arc(ix, gy - 28, 5, 0, Math.PI * 2);
        ctx.fillStyle = P.cyan;
        ctx.fill();
      }
      ctx.restore();
    }

    _drawBusbarsAndConduits(ctx, P, showPanelArea) {
      // High-voltage conduit connecting Dynamo insulators to the right-side Control Panel
      const targetX = showPanelArea ? 820 : 1140;

      ctx.save();
      ctx.strokeStyle = '#375068';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(372, 185);
      ctx.lineTo(372, 150);
      ctx.lineTo(targetX, 150);
      ctx.moveTo(468, 185);
      ctx.lineTo(468, 164);
      ctx.lineTo(targetX, 164);
      ctx.stroke();

      // Animated energy pulse traveling along busbar
      ctx.strokeStyle = P.cyan;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 32]);
      ctx.lineDashOffset = -this.time * 95;
      ctx.beginPath();
      ctx.moveTo(468, 164);
      ctx.lineTo(targetX, 164);
      ctx.stroke();
      ctx.restore();
    }

    _drawMist(ctx) {
      ctx.save();
      for (const p of this.mistParticles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(186, 230, 253, ${p.alpha})`;
        ctx.fill();
      }
      ctx.restore();
    }

    _drawOverheadLights(ctx, W) {
      const lampXs = [210, 440, 670, 980];
      for (const lx of lampXs) {
        if (lx > W - 60) continue;
        // Volumetric light cone
        const coneGrad = ctx.createLinearGradient(lx, 48, lx, 380);
        coneGrad.addColorStop(0, 'rgba(34, 211, 238, 0.11)');
        coneGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(lx - 18, 48);
        ctx.lineTo(lx + 18, 48);
        ctx.lineTo(lx + 120, 380);
        ctx.lineTo(lx - 120, 380);
        ctx.closePath();
        ctx.fill();

        // Lamp fixture
        ctx.fillStyle = '#253545';
        ctx.fillRect(lx - 20, 36, 40, 12);
        ctx.fillStyle = '#a5f3fc';
        ctx.fillRect(lx - 14, 46, 28, 4);
      }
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

  DynamoGame.HydroStationRenderer = HydroStationRenderer;
})(window);
