/**
 * Centralized game state container designed to scale across all 30 phases.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class GameState {
    /**
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.StorageManager} [storage]
     */
    constructor(eventBus, storage) {
      this.eventBus = eventBus;
      this.storage = storage || new DynamoGame.StorageManager();
      const potConfig = DynamoGame.CONFIG.POTENTIOMETER;

      this.screen = 'menu'; // 'menu' | 'levelSelect' | 'game'
      this.activeLevelId = 1;
      this.instructionsOpen = false;
      this.paused = false;
      this.resistanceOhms = potConfig.DEFAULT_OHMS;
    }

    /**
     * Transition between top-level screens.
     * @param {'menu'|'levelSelect'|'game'} screen
     */
    setScreen(screen) {
      if (this.paused) {
        this.setPaused(false);
      }
      if (this.screen === screen) return;
      this.screen = screen;
      this.eventBus.emit('state:screenChanged', { screen });
    }

    /**
     * Check whether a level is unlocked using persistent storage and config.
     * @param {number} levelId
     * @returns {boolean}
     */
    isLevelUnlocked(levelId) {
      const level = DynamoGame.LEVELS_CONFIG.find((item) => item.id === levelId);
      if (!level) return false;
      if (!level.locked) return true;
      return this.storage.isLevelUnlocked(levelId);
    }

    /**
     * Unlock a level and notify UI listeners.
     * @param {number} levelId
     * @returns {boolean} True if newly unlocked
     */
    unlockLevel(levelId) {
      const result = this.storage.unlockLevel(levelId);
      if (result.newlyUnlocked) {
        this.eventBus.emit('progress:levelUnlocked', { levelId });
      }
      return result.newlyUnlocked;
    }

    /**
     * Attempt to launch a level by ID; blocks locked levels.
     * @param {number} levelId
     * @returns {boolean} True if level is unlocked and entered
     */
    startLevel(levelId) {
      const level = DynamoGame.LEVELS_CONFIG.find((item) => item.id === levelId);
      if (!level) return false;

      if (!this.isLevelUnlocked(levelId)) {
        this.eventBus.emit('level:lockedAttempt', { level });
        return false;
      }

      this.activeLevelId = level.id;
      this.eventBus.emit('state:levelSelected', { level });
      this.setScreen('game');
      return true;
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
     * Toggle pause state during active gameplay.
     * @param {boolean} isPaused
     */
    setPaused(isPaused) {
      const next = Boolean(isPaused);
      if (this.paused === next) return;
      this.paused = next;
      this.eventBus.emit('state:pauseChanged', { paused: this.paused });
    }

    isGameplayPaused() {
      return Boolean(this.paused || this.instructionsOpen);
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
