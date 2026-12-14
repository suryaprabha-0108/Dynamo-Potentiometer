/**
 * Playable 2D Canvas scene for Level 5: Final Power Restoration (Phase 25/30).
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class PowerRestorationScene extends DynamoGame.BaseScene {
    constructor(context) {
      super(context);
      this.backdropRenderer = new DynamoGame.PowerRestorationBackdropRenderer();
      this.restorationLevel = new DynamoGame.PowerRestorationLevel(
        this.eventBus,
        context.storage,
        context.audio
      );
      this.restorationRenderer = new DynamoGame.PowerRestorationRenderer(this.restorationLevel);

      this._unsubscribers = [];
      this._holdTimerA = 0;
      this._holdTimerB = 0;
    }

    enter() {
      super.enter();

      if (!this.state.isLevelUnlocked(5)) {
        const l5 = DynamoGame.LEVELS_CONFIG.find((item) => item.id === 5);
        this.eventBus.emit('level:lockedAttempt', { level: l5 });
        this.state.setScreen('levelSelect');
        return;
      }

      this.restorationLevel.reset();
      this.eventBus.emit('restoration:reset');
      this.eventBus.emit('restoration:showIntro');
      this._holdTimerA = 0;
      this._holdTimerB = 0;

      this._unsubscribers.push(
        this.input.on('down', (pt) => {
          if (this.state.isGameplayPaused() || this.restorationLevel.introOpen) return;
          this.restorationRenderer.handlePointerDown(pt);
          this._updateCursor();
        }),
        this.input.on('move', (pt) => {
          if (this.state.isGameplayPaused() || this.restorationLevel.introOpen) return;
          this.restorationRenderer.handlePointerMove(pt);
          this._updateCursor();
        }),
        this.input.on('up', () => {
          this.restorationRenderer.handlePointerUp();
          this._updateCursor();
        }),
        this.input.on('keydown', (evt) => {
          if (
            this.state.isGameplayPaused() ||
            this.restorationLevel.introOpen ||
            this.restorationLevel.status !== 'playing'
          ) {
            return;
          }

          const step = evt.originalEvent?.shiftKey ? 5 : 1;
          const key = evt.key;
          const isRepeat = Boolean(evt.originalEvent && evt.originalEvent.repeat);

          if (key === 'a' || key === 'A') {
            if (!isRepeat) this.restorationLevel.nudgeVoltageA(-step);
          } else if (key === 'd' || key === 'D') {
            if (!isRepeat) this.restorationLevel.nudgeVoltageA(step);
          } else if (key === 'ArrowLeft') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.restorationLevel.nudgeVoltageB(-step);
          } else if (key === 'ArrowRight') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.restorationLevel.nudgeVoltageB(step);
          } else if (!isRepeat && (evt.code === 'Space' || key === ' ')) {
            evt.originalEvent?.preventDefault?.();
            this.restorationLevel.triggerGridStabilizer();
          } else if (!isRepeat && key === 'Enter') {
            evt.originalEvent?.preventDefault?.();
            this.restorationLevel.submitBalance();
          }
        }),
        this.eventBus.on('restoration:beginMission', () => {
          this.restorationLevel.beginMission();
        }),
        this.eventBus.on('restoration:requestRetry', () => {
          this.restorationLevel.reset();
          this.restorationLevel.beginMission();
          this.eventBus.emit('restoration:reset');
        })
      );
    }

    exit() {
      super.exit();
      for (const unsub of this._unsubscribers) {
        unsub();
      }
      this._unsubscribers = [];
      this.restorationRenderer.handlePointerUp();
      this.input.canvas.style.cursor = 'default';
      this.eventBus.emit('restoration:hideIntro');
    }

    _updateCursor() {
      const r = this.restorationRenderer;
      if (r.dragging) this.input.canvas.style.cursor = 'grabbing';
      else if (r.hoveredButton) this.input.canvas.style.cursor = 'pointer';
      else this.input.canvas.style.cursor = 'default';
    }

    update(dt) {
      const paused = this.state.isGameplayPaused() || this.restorationLevel.introOpen;

      if (!paused && this.restorationLevel.status === 'playing') {
        const speed = this.restorationLevel.cfg.KEYBOARD_SPEED ?? 38;
        const aDown = this.input.isKeyHeld('a') || this.input.isKeyHeld('A');
        const aUp = this.input.isKeyHeld('d') || this.input.isKeyHeld('D');
        if (aDown || aUp) {
          this._holdTimerA += dt;
          if (this._holdTimerA >= 0.16) {
            if (aDown && !aUp) this.restorationLevel.nudgeVoltageA(-speed * dt);
            if (aUp && !aDown) this.restorationLevel.nudgeVoltageA(speed * dt);
          }
        } else {
          this._holdTimerA = 0;
        }

        const bDown = this.input.isKeyHeld('ArrowLeft');
        const bUp = this.input.isKeyHeld('ArrowRight');
        if (bDown || bUp) {
          this._holdTimerB += dt;
          if (this._holdTimerB >= 0.16) {
            if (bDown && !bUp) this.restorationLevel.nudgeVoltageB(-speed * dt);
            if (bUp && !bDown) this.restorationLevel.nudgeVoltageB(speed * dt);
          }
        } else {
          this._holdTimerB = 0;
        }
      }

      this.restorationLevel.update(dt, { paused });
      this.restorationRenderer.update(dt);

      this.backdropRenderer.setState({
        turbineAngle: this.restorationLevel.turbineAngle,
        generatorAngle: this.restorationLevel.generatorAngle,
        restoredStages: this.restorationLevel.getCompletedCount(),
        fogDensity: this.restorationLevel.fogDensity,
        hasAlert: this.restorationLevel.surgePhase !== 'normal' || this.restorationLevel.gridStabilityPct < 50,
      });
      this.backdropRenderer.update(dt);
    }

    render(ctx) {
      this.backdropRenderer.render(ctx);
      this.restorationRenderer.render(ctx);
    }
  }

  DynamoGame.PowerRestorationScene = PowerRestorationScene;
})(window);
