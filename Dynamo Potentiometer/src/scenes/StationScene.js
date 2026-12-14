/**
 * Playable station scene.
 * For Level 1 (Training Station), runs the Motor A / Motor B voltage balancing
 * challenge with the central flywheel potentiometer over the calm turbine hall backdrop.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class StationScene extends DynamoGame.BaseScene {
    constructor(context) {
      super(context);
      this.stationRenderer = new DynamoGame.HydroStationRenderer();
      this.trainingLevel = new DynamoGame.TrainingStationLevel(
        this.eventBus,
        context.storage,
        context.audio
      );
      this.trainingRenderer = new DynamoGame.TrainingStationRenderer(this.trainingLevel);

      this._unsubscribers = [];
      this._keyHoldTimer = 0;
    }

    enter() {
      super.enter();
      this.trainingLevel.reset();
      this.eventBus.emit('training:reset');
      this._keyHoldTimer = 0;

      this._unsubscribers.push(
        this.input.on('down', (pt) => {
          if (this.state.isGameplayPaused()) return;
          this.trainingRenderer.handlePointerDown(pt);
          this._updateCursor();
        }),
        this.input.on('move', (pt) => {
          if (this.state.isGameplayPaused()) return;
          this.trainingRenderer.handlePointerMove(pt);
          this._updateCursor();
        }),
        this.input.on('up', () => {
          this.trainingRenderer.handlePointerUp();
          this._updateCursor();
        }),
        this.input.on('wheel', (evt) => {
          if (this.state.isGameplayPaused()) return;
          if (this.trainingRenderer.handleWheel(evt)) {
            evt.originalEvent.preventDefault();
          }
        }),
        this.input.on('keydown', (evt) => {
          if (this.state.isGameplayPaused() || this.trainingLevel.status !== 'playing') return;
          const baseStep = this.trainingLevel.cfg.SLIDER_STEP;
          const step = evt.originalEvent?.shiftKey ? baseStep * 5 : baseStep;
          const key = evt.key;
          const isRepeat = Boolean(evt.originalEvent && evt.originalEvent.repeat);

          if (key === 'ArrowLeft' || key === 'ArrowDown' || key === 'a' || key === 'A') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.trainingLevel.nudgeSlider(-step);
          } else if (key === 'ArrowRight' || key === 'ArrowUp' || key === 'd' || key === 'D') {
            evt.originalEvent?.preventDefault?.();
            if (!isRepeat) this.trainingLevel.nudgeSlider(step);
          }
        }),
        this.eventBus.on('training:requestRetry', () => {
          this.trainingLevel.reset();
          this.eventBus.emit('training:reset');
        })
      );
    }

    exit() {
      super.exit();
      for (const unsub of this._unsubscribers) {
        unsub();
      }
      this._unsubscribers = [];
      this.trainingRenderer.handlePointerUp();
      this.input.canvas.style.cursor = 'default';
    }

    _updateCursor() {
      const r = this.trainingRenderer;
      if (r.isDraggingSlider) {
        this.input.canvas.style.cursor = 'grabbing';
      } else if (r.isHoveringSlider) {
        this.input.canvas.style.cursor = 'grab';
      } else if (r.hoveredButton) {
        this.input.canvas.style.cursor = 'pointer';
      } else {
        this.input.canvas.style.cursor = 'default';
      }
    }

    update(dt) {
      const paused = this.state.isGameplayPaused();

      // Smooth continuous slider movement when holding arrow keys
      if (!paused && this.trainingLevel.status === 'playing') {
        const leftHeld =
          this.input.isKeyHeld('ArrowLeft') ||
          this.input.isKeyHeld('ArrowDown') ||
          this.input.isKeyHeld('a') ||
          this.input.isKeyHeld('A');
        const rightHeld =
          this.input.isKeyHeld('ArrowRight') ||
          this.input.isKeyHeld('ArrowUp') ||
          this.input.isKeyHeld('d') ||
          this.input.isKeyHeld('D');

        if (leftHeld || rightHeld) {
          this._keyHoldTimer += dt;
          if (this._keyHoldTimer >= 0.16) {
            const speed = this.trainingLevel.cfg.SLIDER_KEYBOARD_SPEED;
            if (leftHeld && !rightHeld) this.trainingLevel.nudgeSlider(-speed * dt);
            if (rightHeld && !leftHeld) this.trainingLevel.nudgeSlider(speed * dt);
          }
        } else {
          this._keyHoldTimer = 0;
        }
      }

      // Calm steady turbine speed for beginner-friendly Training Station
      this.stationRenderer.update(dt, 1.85);
      this.trainingRenderer.update(dt);
      this.trainingLevel.update(dt, { paused });
    }

    render(ctx) {
      this.stationRenderer.render(ctx, { showPanelArea: false });
      this.trainingRenderer.render(ctx);
    }
  }

  DynamoGame.StationScene = StationScene;
})(window);
