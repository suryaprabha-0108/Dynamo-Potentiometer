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
      this._memoryFallback = { bestScores: {}, unlockedLevels: [1], levelProgress: {} };
    }

    _readData() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return { bestScores: {}, unlockedLevels: [1], levelProgress: {} };
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') {
          return { bestScores: {}, unlockedLevels: [1], levelProgress: {} };
        }
        const unlocked = Array.isArray(parsed.unlockedLevels)
          ? Array.from(new Set([1, ...parsed.unlockedLevels.map(Number).filter((n) => n >= 1)]))
          : [1];
        return {
          bestScores:
            parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
          unlockedLevels: unlocked,
          levelProgress:
            parsed.levelProgress && typeof parsed.levelProgress === 'object'
              ? parsed.levelProgress
              : {},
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

    /**
     * Save stage/completion progress metadata for a specific level.
     * @param {number} levelId
     * @param {Object} progress
     */
    saveLevelProgress(levelId, progress) {
      const data = this._readData();
      const key = String(levelId);
      const prev = data.levelProgress[key] || {};
      data.levelProgress[key] = {
        ...prev,
        ...progress,
        bestStagesCleared: Math.max(Number(prev.bestStagesCleared || 0), Number(progress?.stagesCleared || 0)),
        completed: Boolean(prev.completed || progress?.completed),
      };
      this._writeData(data);
      return data.levelProgress[key];
    }

    /**
     * Retrieve saved progress metadata for a level.
     * @param {number} levelId
     */
    getLevelProgress(levelId) {
      const data = this._readData();
      return data.levelProgress[String(levelId)] || null;
    }
  }

  DynamoGame.StorageManager = StorageManager;
})(window);
