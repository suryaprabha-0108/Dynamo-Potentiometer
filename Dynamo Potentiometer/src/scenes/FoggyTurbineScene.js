/**
 * Playable 2D Canvas scene for Level 3: Foggy Turbine (Phase 15/30).
 * Verifies Level 3 unlock state, coordinates the dark subterranean vault backdrop,
 * animated variable fog, partially hidden voltage meters, and emergency fog clearing.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class FoggyTurbineScene extends DynamoGame.BaseScene {
    constructor(context) {
      super(context);
      this.backdropRenderer = new DynamoGame.FoggyTurbineBackdropRenderer();
      this.foggyLevel = new DynamoGame.FoggyTurbineLevel(
        this.eventBus,
        context.storage,
        context.audio
      );
      this.foggyRenderer = new DynamoGame.FoggyTurbineRenderer(this.foggyLevel);

      this._unsubscribers = [];
      this._holdTimer = 0;
    }

    enter() {
      super.enter();

      // Safety gate: verify Level 3 is unlocked before allowing access
      if (!this.state.isLevelUnlocked(3)) {
        const l3 = DynamoGame.LEVELS_CONFIG.find((item) => item.id === 3);
        this.eventBus.emit('level:lockedAttempt', { level: l3 });
        this.state.setScreen('levelSelect');
        return;
      }

      this.foggyLevel.reset();
      this.eventBus.emit('foggy:reset');
      this.eventBus.emit('foggy:showIntro');
      this._holdTimer = 0;

      this._unsubscribers.push(
        this.input.on('down', (pt) => {
          if (this.state.isGameplayPaused() || this.foggyLevel.introOpen) return;
          this.foggyRenderer.handlePointerDown(pt);
          this._updateCursor();
        }),
        this.input.on('move', (pt) => {
          if (this.state.isGameplayPaused() || this.foggyLevel.introOpen) return;
          this.foggyRenderer.handlePointerMove(pt);
          this._updateCursor();
        }),
        this.input.on('up', () => {
          this.foggyRenderer.handlePointerUp();
          this._updateCursor();
        }),
        this.input.on('wheel', (evt) => {
          if (this.state.isGameplayPaused() || this.foggyLevel.introOpen) return;
          if (this.foggyRenderer.handleWheel(evt)) {
            evt.originalEvent.preventDefault();
          }
        }),
        this.input.on('keydown', (evt) => {
          if (
            this.state.isGameplayPaused() ||
            this.foggyLevel.introOpen ||
            this.foggyLevel.status !== 'playing'
          ) {
            return;
          }

          const baseStep = this.foggyLevel.cfg.SLIDER_STEP_VOLTS;
          const step = evt.originalEvent?.shiftKey ? baseStep * 5 : baseStep;
          const key = evt.key;
          const isRepeat = Boolean(evt.originalEvent && evt.originalEvent.repeat);

          if (key === 'a' || key === 'A' || key === 'ArrowLeft') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.foggyLevel.nudgeSlider(-step);
          } else if (key === 'd' || key === 'D' || key === 'ArrowRight') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.foggyLevel.nudgeSlider(step);
          } else if (!isRepeat && (evt.code === 'Space' || key === ' ')) {
            evt.originalEvent?.preventDefault?.();
            this.foggyLevel.triggerFogClear();
          } else if (!isRepeat && key === 'Enter') {
            evt.originalEvent?.preventDefault?.();
            this.foggyLevel.submitBalance();
          }
        }),
        this.eventBus.on('foggy:beginChallenge', () => {
          this.foggyLevel.beginChallenge();
        }),
        this.eventBus.on('foggy:requestRetry', () => {
          this.foggyLevel.reset();
          this.foggyLevel.beginChallenge();
          this.eventBus.emit('foggy:reset');
        })
      );
    }

    exit() {
      super.exit();
      for (const unsub of this._unsubscribers) {
        unsub();
      }
      this._unsubscribers = [];
      this.foggyRenderer.handlePointerUp();
      this.input.canvas.style.cursor = 'default';
      this.eventBus.emit('foggy:hideIntro');
    }

    _updateCursor() {
      const r = this.foggyRenderer;
      if (r.draggingSlider) {
        this.input.canvas.style.cursor = 'grabbing';
      } else if (r.hoveringSlider) {
        this.input.canvas.style.cursor = 'grab';
      } else if (r.hoveredButton) {
        this.input.canvas.style.cursor = 'pointer';
      } else {
        this.input.canvas.style.cursor = 'default';
      }
    }

    update(dt) {
      const paused = this.state.isGameplayPaused() || this.foggyLevel.introOpen;

      if (!paused && this.foggyLevel.status === 'playing') {
        const speed = this.foggyLevel.cfg.SLIDER_KEYBOARD_SPEED;
        const leftHeld =
          this.input.isKeyHeld('a') ||
          this.input.isKeyHeld('A') ||
          this.input.isKeyHeld('ArrowLeft');
        const rightHeld =
          this.input.isKeyHeld('d') ||
          this.input.isKeyHeld('D') ||
          this.input.isKeyHeld('ArrowRight');

        if (leftHeld || rightHeld) {
          this._holdTimer += dt;
          if (this._holdTimer >= 0.16) {
            if (leftHeld && !rightHeld) this.foggyLevel.nudgeSlider(-speed * dt);
            if (rightHeld && !leftHeld) this.foggyLevel.nudgeSlider(speed * dt);
          }
        } else {
          this._holdTimer = 0;
        }
      }

      this.foggyLevel.update(dt, { paused });
      this.foggyRenderer.update(dt);

      const fog = this.foggyLevel.fogState || this.foggyLevel.fogSystem.getSnapshot();
      this.backdropRenderer.setState({
        turbineAngle: this.foggyLevel.turbineAngle,
        generatorAngle: this.foggyLevel.generatorAngle,
        beaconAngle: this.foggyLevel.beaconAngle,
        fogDensity: fog.visualFogDensity,
        isWarning:
          fog.isDense ||
          !this.foggyLevel.isBalanced() ||
          this.foggyLevel.stabilityStatus !== 'stable',
        vibrationIntensity: this.foggyLevel.vibrationIntensity,
      });
      this.backdropRenderer.update(dt);
    }

    render(ctx) {
      this.backdropRenderer.render(ctx);
      this.foggyRenderer.render(ctx);
    }
  }

  DynamoGame.FoggyTurbineScene = FoggyTurbineScene;
})(window);
