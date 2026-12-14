/**
 * Main Canvas 2D Game Engine.
 * Handles responsive high-DPI resizing, logical coordinate scaling, scene lifecycle,
 * and the requestAnimationFrame loop.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class GameEngine {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {DynamoGame.GameState} state
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.StorageManager} [storage]
     */
    constructor(canvas, state, eventBus, storage, audio) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.state = state;
      this.eventBus = eventBus;
      this.storage = storage || new DynamoGame.StorageManager();
      this.audio = audio || new DynamoGame.AudioManager();

      this.viewport = {
        cssWidth: 1280,
        cssHeight: 720,
        dpr: 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
      };

      this.input = new DynamoGame.InputManager(canvas, (cssX, cssY) => this.toLogicalCoords(cssX, cssY));

      const sceneContext = {
        state: this.state,
        eventBus: this.eventBus,
        input: this.input,
        storage: this.storage,
        audio: this.audio,
      };

      const backdropScene = new DynamoGame.MenuBackdropScene(sceneContext);
      this.scenes = {
        menu: backdropScene,
        levelSelect: backdropScene,
        game1: new DynamoGame.StationScene(sceneContext),
        game2: new DynamoGame.TwinMotorScene(sceneContext),
        game3: new DynamoGame.FoggyTurbineScene(sceneContext),
        game4: new DynamoGame.BackspinScene(sceneContext),
        game5: new DynamoGame.PowerRestorationScene(sceneContext),
      };

      this.activeScene = null;
      this._rafId = null;
      this._lastTimestamp = 0;

      this._onResize = () => this.resize();
      global.addEventListener('resize', this._onResize);

      this.eventBus.on('state:screenChanged', ({ screen }) => {
        this.switchScene(screen);
      });

      this.eventBus.on('state:levelSelected', () => {
        if (this.state.screen === 'game') {
          this.switchScene('game');
        }
      });
    }

    start() {
      this.resize();
      this.switchScene(this.state.screen);
      this._lastTimestamp = performance.now();

      const tick = (now) => {
        const rawDt = (now - this._lastTimestamp) / 1000;
        this._lastTimestamp = now;
        const dt = Math.max(0, Math.min(rawDt, 0.05)); // Clamp to [0, 0.05] to guard against negative/large jumps

        this._update(dt);
        this._render();
        this._rafId = global.requestAnimationFrame(tick);
      };

      this._rafId = global.requestAnimationFrame(tick);
    }

    stop() {
      if (this._rafId !== null) {
        global.cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
      global.removeEventListener('resize', this._onResize);
      this.input.destroy();
    }

    /**
     * Switch active canvas scene.
     * @param {'menu'|'levelSelect'|'game'} sceneKey
     */
    switchScene(sceneKey) {
      const resolvedKey =
        sceneKey === 'game'
          ? this.state.activeLevelId === 5
            ? 'game5'
            : this.state.activeLevelId === 4
              ? 'game4'
              : this.state.activeLevelId === 3
                ? 'game3'
                : this.state.activeLevelId === 2
                  ? 'game2'
                  : 'game1'
          : sceneKey;
      const next = this.scenes[resolvedKey];
      if (!next || next === this.activeScene) return;

      if (this.activeScene) {
        this.activeScene.exit();
      }
      this.activeScene = next;
      this.activeScene.enter();
    }

    /**
     * Resize canvas cleanly for current window dimensions and devicePixelRatio.
     */
    resize() {
      const rect = this.canvas.parentElement
        ? this.canvas.parentElement.getBoundingClientRect()
        : { width: global.innerWidth, height: global.innerHeight };

      const cssW = Math.max(320, Math.floor(rect.width));
      const cssH = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(global.devicePixelRatio || 1, 2);

      this.canvas.width = Math.floor(cssW * dpr);
      this.canvas.height = Math.floor(cssH * dpr);
      this.canvas.style.width = `${cssW}px`;
      this.canvas.style.height = `${cssH}px`;

      const logicalW = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const logicalH = DynamoGame.CONFIG.LOGICAL_HEIGHT;

      // Reserve top clearance for the in-game HUD when calculating fit
      const hudClearance = this.state.screen === 'game' ? 48 : 0;
      const usableH = Math.max(200, cssH - hudClearance);
      const scale = Math.min(cssW / logicalW, usableH / logicalH);

      this.viewport = {
        cssWidth: cssW,
        cssHeight: cssH,
        dpr,
        scale,
        offsetX: (cssW - logicalW * scale) / 2,
        offsetY: hudClearance + (usableH - logicalH * scale) / 2,
      };
    }

    /**
     * Map CSS pixel coordinates to logical 1280x720 scene coordinates.
     * @param {number} cssX
     * @param {number} cssY
     * @returns {{ x: number, y: number }}
     */
    toLogicalCoords(cssX, cssY) {
      return {
        x: (cssX - this.viewport.offsetX) / this.viewport.scale,
        y: (cssY - this.viewport.offsetY) / this.viewport.scale,
      };
    }

    _update(dt) {
      if (this.activeScene) {
        this.activeScene.update(dt);
      }
    }

    _render() {
      const ctx = this.ctx;
      const { cssWidth, cssHeight, dpr, scale, offsetX, offsetY } = this.viewport;
      const logicalW = DynamoGame.CONFIG.LOGICAL_WIDTH;
      const logicalH = DynamoGame.CONFIG.LOGICAL_HEIGHT;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Ambient outer industrial background fill (avoids harsh letterbox bars)
      const outerGrad = ctx.createLinearGradient(0, 0, 0, cssHeight);
      outerGrad.addColorStop(0, '#091017');
      outerGrad.addColorStop(1, '#0e1822');
      ctx.fillStyle = outerGrad;
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      // Transform into centered logical 1280x720 space
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      // Clip to logical scene bounds for clean edges
      ctx.beginPath();
      ctx.rect(0, 0, logicalW, logicalH);
      ctx.clip();

      if (this.activeScene) {
        this.activeScene.render(ctx, { width: logicalW, height: logicalH });
      }

      ctx.restore();
    }
  }

  DynamoGame.GameEngine = GameEngine;
})(window);
