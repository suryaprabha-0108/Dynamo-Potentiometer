/**
 * Persistent local storage wrapper for best scores and unlocked level progression.
 * Gracefully falls back to in-memory storage if browser storage is restricted.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  const STORAGE_KEY = 'dynamo_potentiometer_progress_v1';

  class StorageManager {
    constructor() {
      this._memoryFallback = { bestScores: {}, unlockedLevels: [1] };
    }

    _readData() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return { bestScores: {}, unlockedLevels: [1] };
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') {
          return { bestScores: {}, unlockedLevels: [1] };
        }
        const unlocked = Array.isArray(parsed.unlockedLevels)
          ? Array.from(new Set([1, ...parsed.unlockedLevels.map(Number).filter((n) => n >= 1)]))
          : [1];
        return {
          bestScores:
            parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
          unlockedLevels: unlocked,
        };
      } catch (_) {
        return this._memoryFallback;
      }
    }

    _writeData(data) {
      this._memoryFallback = data;
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (_) {
        // Ignore storage quota or security errors; memory fallback remains active
      }
    }

    /**
     * Get the saved best score for a level.
     * @param {number} levelId
     * @returns {number}
     */
    getBestScore(levelId) {
      const data = this._readData();
      const value = Number(data.bestScores[String(levelId)] || 0);
      return Number.isFinite(value) && value > 0 ? value : 0;
    }

    /**
     * Persist a new score if it exceeds the stored best score for the level.
     * @param {number} levelId
     * @param {number} score
     * @returns {{ bestScore: number, isNewBest: boolean }}
     */
    saveBestScore(levelId, score) {
      const numericScore = Math.max(0, Math.round(Number(score) || 0));
      const data = this._readData();
      const key = String(levelId);
      const previous = Number(data.bestScores[key] || 0);

      if (numericScore > previous) {
        data.bestScores[key] = numericScore;
        this._writeData(data);
        return { bestScore: numericScore, isNewBest: true };
      }

      return { bestScore: previous, isNewBest: false };
    }

    /**
     * Get array of unlocked level IDs (Level 1 is always unlocked).
     * @returns {number[]}
     */
    getUnlockedLevels() {
      return this._readData().unlockedLevels.slice();
    }

    /**
     * Check whether a level is currently unlocked.
     * @param {number} levelId
     * @returns {boolean}
     */
    isLevelUnlocked(levelId) {
      return this._readData().unlockedLevels.includes(Number(levelId));
    }

    /**
     * Unlock a level and persist to local storage.
     * @param {number} levelId
     * @returns {{ unlocked: boolean, newlyUnlocked: boolean }}
     */
    unlockLevel(levelId) {
      const id = Number(levelId);
      if (!Number.isFinite(id) || id < 1) {
        return { unlocked: false, newlyUnlocked: false };
      }

      const data = this._readData();
      if (data.unlockedLevels.includes(id)) {
        return { unlocked: true, newlyUnlocked: false };
      }

      data.unlockedLevels.push(id);
      data.unlockedLevels.sort((a, b) => a - b);
      this._writeData(data);
      return { unlocked: true, newlyUnlocked: true };
    }
  }

  DynamoGame.StorageManager = StorageManager;
})(window);
