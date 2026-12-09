/**
 * Centralized game state container designed to scale across all 30 phases.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class GameState {
    /**
     * @param {DynamoGame.EventBus} eventBus
     */
    constructor(eventBus) {
      this.eventBus = eventBus;
      const potConfig = DynamoGame.CONFIG.POTENTIOMETER;

      this.screen = 'menu'; // 'menu' | 'game'
      this.activeLevelId = 1;
      this.instructionsOpen = false;
      this.resistanceOhms = potConfig.DEFAULT_OHMS;
    }

    /**
     * Transition between top-level screens.
     * @param {'menu'|'game'} screen
     */
    setScreen(screen) {
      if (this.screen === screen) return;
      this.screen = screen;
      this.eventBus.emit('state:screenChanged', { screen });
    }

    /**
     * Update potentiometer resistance clamped within configured bounds.
     * @param {number} valueOhms
     */
    setResistance(valueOhms) {
      const { MIN_OHMS, MAX_OHMS } = DynamoGame.CONFIG.POTENTIOMETER;
      const clamped = Math.max(MIN_OHMS, Math.min(MAX_OHMS, Number(valueOhms)));
      if (Math.abs(clamped - this.resistanceOhms) < 0.001) return;
      this.resistanceOhms = clamped;
      this.eventBus.emit('potentiometer:changed', { resistanceOhms: clamped });
    }

    /**
     * Toggle instructions modal visibility.
     * @param {boolean} isOpen
     */
    setInstructionsOpen(isOpen) {
      this.instructionsOpen = Boolean(isOpen);
      this.eventBus.emit('state:instructionsChanged', { isOpen: this.instructionsOpen });
    }
  }

  DynamoGame.GameState = GameState;
})(window);
