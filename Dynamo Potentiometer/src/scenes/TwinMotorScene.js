/**
 * Playable 2D Canvas scene for Level 2: Twin Motor Challenge.
 * Enforces Level 2 unlock verification, runs independent Motor A & Motor B controls,
 * and coordinates the Level 2 Introduction Screen and TwinMotorRenderer.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class TwinMotorScene extends DynamoGame.BaseScene {
    constructor(context) {
      super(context);
      this.backdropRenderer = new DynamoGame.TwinMotorBackdropRenderer();
      this.twinLevel = new DynamoGame.TwinMotorLevel(
        this.eventBus,
        context.storage,
        context.audio
      );
      this.twinRenderer = new DynamoGame.TwinMotorRenderer(this.twinLevel);

      this._unsubscribers = [];
      this._holdTimerA = 0;
      this._holdTimerB = 0;
    }

    enter() {
      super.enter();

      // Safety gate: verify Level 2 is unlocked before allowing access
      if (!this.state.isLevelUnlocked(2)) {
        const l2 = DynamoGame.LEVELS_CONFIG.find((item) => item.id === 2);
        this.eventBus.emit('level:lockedAttempt', { level: l2 });
        this.state.setScreen('levelSelect');
        return;
      }

      this.twinLevel.reset();
      this.eventBus.emit('twinMotor:reset');
      this.eventBus.emit('twinMotor:showIntro');
      this._holdTimerA = 0;
      this._holdTimerB = 0;

      this._unsubscribers.push(
        this.input.on('down', (pt) => {
          if (this.state.isGameplayPaused() || this.twinLevel.introOpen) return;
          this.twinRenderer.handlePointerDown(pt);
          this._updateCursor();
        }),
        this.input.on('move', (pt) => {
          if (this.state.isGameplayPaused() || this.twinLevel.introOpen) return;
          this.twinRenderer.handlePointerMove(pt);
          this._updateCursor();
        }),
        this.input.on('up', () => {
          this.twinRenderer.handlePointerUp();
          this._updateCursor();
        }),
        this.input.on('wheel', (evt) => {
          if (this.state.isGameplayPaused() || this.twinLevel.introOpen) return;
          if (this.twinRenderer.handleWheel(evt)) {
            evt.originalEvent.preventDefault();
          }
        }),
        this.input.on('keydown', (evt) => {
          if (
            this.state.isGameplayPaused() ||
            this.twinLevel.introOpen ||
            this.twinLevel.status !== 'playing'
          ) {
            return;
          }

          const baseStep = this.twinLevel.cfg.SLIDER_STEP_VOLTS;
          const step = evt.originalEvent?.shiftKey ? baseStep * 5 : baseStep;
          const key = evt.key;
          const isRepeat = Boolean(evt.originalEvent && evt.originalEvent.repeat);

          // Motor A independent keys: A / D (and W / S)
          if (key === 'a' || key === 'A' || key === 's' || key === 'S') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.twinLevel.nudgeVoltageA(-step);
          } else if (key === 'd' || key === 'D' || key === 'w' || key === 'W') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.twinLevel.nudgeVoltageA(step);
          }

          // Motor B independent keys: ArrowLeft / ArrowRight (and ArrowDown / ArrowUp)
          if (key === 'ArrowLeft' || key === 'ArrowDown') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.twinLevel.nudgeVoltageB(-step);
          } else if (key === 'ArrowRight' || key === 'ArrowUp') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.twinLevel.nudgeVoltageB(step);
          }

          // Independent Cooling Fans (Q / E), Emergency Cooling (Space), Emergency Sync (F)
          if (!isRepeat && (key === 'q' || key === 'Q')) {
            evt.originalEvent?.preventDefault?.();
            this.twinLevel.coolMotorA();
          } else if (!isRepeat && (key === 'e' || key === 'E')) {
            evt.originalEvent?.preventDefault?.();
            this.twinLevel.coolMotorB();
          } else if (!isRepeat && (evt.code === 'Space' || key === ' ')) {
            evt.originalEvent?.preventDefault?.();
            this.twinLevel.triggerEmergencyCooling();
          } else if (!isRepeat && (key === 'f' || key === 'F')) {
            evt.originalEvent?.preventDefault?.();
            this.twinLevel.triggerEmergencySync();
          }
        }),
        this.eventBus.on('twinMotor:beginChallenge', () => {
          this.twinLevel.beginChallenge();
        }),
        this.eventBus.on('twinMotor:requestRetry', () => {
          this.twinLevel.reset();
          this.twinLevel.beginChallenge();
          this.eventBus.emit('twinMotor:reset');
        })
      );
    }

    exit() {
      super.exit();
      for (const unsub of this._unsubscribers) {
        unsub();
      }
      this._unsubscribers = [];
      this.twinRenderer.handlePointerUp();
      this.input.canvas.style.cursor = 'default';
      this.eventBus.emit('twinMotor:hideIntro');
    }

    _updateCursor() {
      const r = this.twinRenderer;
      if (r.draggingTarget) {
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
      const paused = this.state.isGameplayPaused() || this.twinLevel.introOpen;

      if (!paused && this.twinLevel.status === 'playing') {
        const speed = this.twinLevel.cfg.SLIDER_KEYBOARD_SPEED;

        // Continuous held-key movement for Motor A (A/D/W/S)
        const aDown =
          this.input.isKeyHeld('a') ||
          this.input.isKeyHeld('A') ||
          this.input.isKeyHeld('s') ||
          this.input.isKeyHeld('S');
        const aUp =
          this.input.isKeyHeld('d') ||
          this.input.isKeyHeld('D') ||
          this.input.isKeyHeld('w') ||
          this.input.isKeyHeld('W');

        if (aDown || aUp) {
          this._holdTimerA += dt;
          if (this._holdTimerA >= 0.16) {
            if (aDown && !aUp) this.twinLevel.nudgeVoltageA(-speed * dt);
            if (aUp && !aDown) this.twinLevel.nudgeVoltageA(speed * dt);
          }
        } else {
          this._holdTimerA = 0;
        }

        // Continuous held-key movement for Motor B (Arrows)
        const bDown = this.input.isKeyHeld('ArrowLeft') || this.input.isKeyHeld('ArrowDown');
        const bUp = this.input.isKeyHeld('ArrowRight') || this.input.isKeyHeld('ArrowUp');

        if (bDown || bUp) {
          this._holdTimerB += dt;
          if (this._holdTimerB >= 0.16) {
            if (bDown && !bUp) this.twinLevel.nudgeVoltageB(-speed * dt);
            if (bUp && !bDown) this.twinLevel.nudgeVoltageB(speed * dt);
          }
        } else {
          this._holdTimerB = 0;
        }
      }

      this.backdropRenderer.setChallengeState({
        isFinalChallenge: this.twinLevel.isFinalChallenge,
        hasAlert:
          Boolean(this.twinLevel.thermalState?.anyCritical) ||
          Boolean(this.twinLevel.syncFailureState?.isCriticallyUnstable),
      });
      this.backdropRenderer.update(dt);
      this.twinRenderer.update(dt);
      this.twinLevel.update(dt, { paused });
    }

    render(ctx) {
      this.backdropRenderer.render(ctx);
      this.twinRenderer.render(ctx);
    }
  }

  DynamoGame.TwinMotorScene = TwinMotorScene;
})(window);
