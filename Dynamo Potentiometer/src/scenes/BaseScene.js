/**
 * Base class for all 2D Canvas scenes.
 * Establishes lifecycle hooks for future levels and gameplay phases.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class BaseScene {
    /**
     * @param {{ state: DynamoGame.GameState, eventBus: DynamoGame.EventBus, input: DynamoGame.InputManager }} context
     */
    constructor(context) {
      this.state = context.state;
      this.eventBus = context.eventBus;
      this.input = context.input;
      this.isActive = false;
    }

    /** Called when scene becomes active. */
    enter() {
      this.isActive = true;
    }

    /** Called when scene is exited. */
    exit() {
      this.isActive = false;
    }

    /**
     * Advance animations/simulation by delta time in seconds.
     * @param {number} _dt
     */
    update(_dt) {}

    /**
     * Render scene in logical 1280x720 coordinate space.
     * @param {CanvasRenderingContext2D} _ctx
     * @param {{ width: number, height: number }} _bounds
     */
    render(_ctx, _bounds) {}
  }

  DynamoGame.BaseScene = BaseScene;
})(window);
