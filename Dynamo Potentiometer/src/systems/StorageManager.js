/**
 * Persistent local storage wrapper for best scores and future player progress.
 * Gracefully falls back to in-memory storage if browser storage is restricted.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  const STORAGE_KEY = 'dynamo_potentiometer_progress_v1';

  class StorageManager {
    constructor() {
      this._memoryFallback = { bestScores: {} };
    }

    _readData() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return { bestScores: {} };
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return { bestScores: {} };
        return {
          bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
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
  }

  DynamoGame.StorageManager = StorageManager;
})(window);
