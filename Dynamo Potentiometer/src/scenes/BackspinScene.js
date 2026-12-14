/**
 * Playable 2D Canvas scene for Level 4: Backspin Crisis (Phase 21/30).
 * Enforces Level 4 unlock verification (requires Level 3 completion),
 * shows the Level 4 Introduction Screen, and coordinates the dramatic backspin environment.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class BackspinScene extends DynamoGame.BaseScene {
    constructor(context) {
      super(context);
      this.backdropRenderer = new DynamoGame.BackspinBackdropRenderer();
      this.backspinLevel = new DynamoGame.BackspinLevel(
        this.eventBus,
        context.storage,
        context.audio
      );
      this.backspinRenderer = new DynamoGame.BackspinRenderer(this.backspinLevel);

      this._unsubscribers = [];
      this._holdTimer = 0;
    }

    enter() {
      super.enter();

      // Safety gate: verify Level 4 is unlocked before allowing access
      if (!this.state.isLevelUnlocked(4)) {
        const l4 = DynamoGame.LEVELS_CONFIG.find((item) => item.id === 4);
        this.eventBus.emit('level:lockedAttempt', { level: l4 });
        this.state.setScreen('levelSelect');
        return;
      }

      this.backspinLevel.reset();
      this.eventBus.emit('backspin:reset');
      this.eventBus.emit('backspin:showIntro');
      this._holdTimer = 0;

      this._unsubscribers.push(
        this.input.on('down', (pt) => {
          if (this.state.isGameplayPaused() || this.backspinLevel.introOpen) return;
          this.backspinRenderer.handlePointerDown(pt);
          this._updateCursor();
        }),
        this.input.on('move', (pt) => {
          if (this.state.isGameplayPaused() || this.backspinLevel.introOpen) return;
          this.backspinRenderer.handlePointerMove(pt);
          this._updateCursor();
        }),
        this.input.on('up', () => {
          this.backspinRenderer.handlePointerUp();
          this._updateCursor();
        }),
        this.input.on('wheel', (evt) => {
          if (this.state.isGameplayPaused() || this.backspinLevel.introOpen) return;
          if (this.backspinRenderer.handleWheel(evt)) {
            evt.originalEvent?.preventDefault?.();
          }
        }),
        this.input.on('keydown', (evt) => {
          if (
            this.state.isGameplayPaused() ||
            this.backspinLevel.introOpen ||
            this.backspinLevel.status !== 'playing'
          ) {
            return;
          }

          const baseStep = this.backspinLevel.cfg.SLIDER_STEP_VOLTS ?? 1;
          const step = evt.originalEvent?.shiftKey ? baseStep * 5 : baseStep;
          const key = evt.key;
          const isRepeat = Boolean(evt.originalEvent && evt.originalEvent.repeat);

          if (key === 'a' || key === 'A' || key === 'ArrowLeft') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.backspinLevel.nudgeSlider(-step);
          } else if (key === 'd' || key === 'D' || key === 'ArrowRight') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.backspinLevel.nudgeSlider(step);
          } else if (!isRepeat && (evt.code === 'Space' || key === ' ')) {
            evt.originalEvent?.preventDefault?.();
            this.backspinLevel.triggerOverloadEvent();
          } else if (!isRepeat && (key === 'e' || key === 'E')) {
            evt.originalEvent?.preventDefault?.();
            this.backspinLevel.triggerEmergencyShutdown();
          } else if (!isRepeat && key === 'Enter') {
            evt.originalEvent?.preventDefault?.();
            this.backspinLevel.submitControl();
          }
        }),
        this.eventBus.on('backspin:beginMission', () => {
          this.backspinLevel.beginMission();
        }),
        this.eventBus.on('backspin:requestRetry', () => {
          this.backspinLevel.reset();
          this.backspinLevel.beginMission();
          this.eventBus.emit('backspin:reset');
        })
      );
    }

    exit() {
      super.exit();
      for (const unsub of this._unsubscribers) {
        unsub();
      }
      this._unsubscribers = [];
      this.backspinRenderer.handlePointerUp();
      this.input.canvas.style.cursor = 'default';
      this.eventBus.emit('backspin:hideIntro');
    }

    _updateCursor() {
      const r = this.backspinRenderer;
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
      const paused = this.state.isGameplayPaused() || this.backspinLevel.introOpen;

      if (!paused && this.backspinLevel.status === 'playing') {
        const speed = this.backspinLevel.cfg.SLIDER_KEYBOARD_SPEED ?? 38;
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
            if (leftHeld && !rightHeld) this.backspinLevel.nudgeSlider(-speed * dt);
            if (rightHeld && !leftHeld) this.backspinLevel.nudgeSlider(speed * dt);
          }
        } else {
          this._holdTimer = 0;
        }
      }

      this.backspinLevel.update(dt, { paused });
      this.backspinRenderer.update(dt);

      this.backdropRenderer.setState({
        turbineAngle: this.backspinLevel.turbineAngle,
        generatorAngle: this.backspinLevel.generatorAngle,
        beaconAngle: this.backspinLevel.beaconAngle,
        reverseTorquePct: this.backspinLevel.reverseTorquePct,
        isReverse: this.backspinLevel.rotationDirection === 'REVERSE',
        isDanger: this.backspinLevel.torqueStatus === 'danger',
        isOverload: this.backspinLevel.thermalStatus === 'overload',
        isShutdown: this.backspinLevel.shutdownActive,
      });
      this.backdropRenderer.update(dt);
    }

    render(ctx) {
      this.backdropRenderer.render(ctx);
      this.backspinRenderer.render(ctx);
    }
  }

  DynamoGame.BackspinScene = BackspinScene;
})(window);
