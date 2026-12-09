/**
 * Controls the Level Complete and Game Over overlay for Level 1: Training Station.
 * Displays Final Score, Accuracy, Best Score, Challenge Progress, Retry, and Level Selection.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class LevelResultController {
    /**
     * @param {DynamoGame.GameState} state
     * @param {DynamoGame.EventBus} eventBus
     */
    constructor(state, eventBus) {
      this.state = state;
      this.eventBus = eventBus;

      this.els = {
        modal: document.getElementById('level-result-modal'),
        card: document.getElementById('level-result-card'),
        eyebrow: document.getElementById('result-eyebrow'),
        title: document.getElementById('result-title'),
        subtitle: document.getElementById('result-subtitle'),
        newBestBadge: document.getElementById('result-new-best'),
        score: document.getElementById('result-score'),
        accuracy: document.getElementById('result-accuracy'),
        bestScore: document.getElementById('result-best'),
        stages: document.getElementById('result-stages'),
        btnRetry: document.getElementById('btn-result-retry'),
        btnBackLevels: document.getElementById('btn-result-levels'),
      };

      this._bindEvents();
    }

    _bindEvents() {
      this.eventBus.on('training:completed', (summary) => {
        this._show('completed', summary);
      });

      this.eventBus.on('training:timedOut', (summary) => {
        this._show('timedOut', summary);
      });

      this.eventBus.on('training:reset', () => {
        this.hide();
      });

      this.eventBus.on('state:screenChanged', ({ screen }) => {
        if (screen !== 'game') {
          this.hide();
        }
      });

      this.els.btnRetry?.addEventListener('click', () => {
        this.hide();
        this.eventBus.emit('training:requestRetry');
      });

      this.els.btnBackLevels?.addEventListener('click', () => {
        this.hide();
        this.state.setScreen('levelSelect');
      });
    }

    _show(outcome, summary) {
      if (!this.els.modal) return;
      const isComplete = outcome === 'completed';

      if (this.els.card) {
        this.els.card.classList.toggle('result-card--complete', isComplete);
        this.els.card.classList.toggle('result-card--gameover', !isComplete);
      }

      if (this.els.eyebrow) {
        this.els.eyebrow.textContent = isComplete
          ? 'LEVEL 1 OBJECTIVE ACHIEVED'
          : 'TIME EXPIRED — STATION TRIPPED';
      }

      if (this.els.title) {
        this.els.title.textContent = isComplete ? 'Level Complete!' : 'Game Over';
      }

      if (this.els.subtitle) {
        const timeLeft = summary.timeRemaining ?? 0;
        const timeBonus = summary.timeBonus ?? 0;
        const stabBonus = summary.stabilityBonusTotal ?? 0;
        const surgeBonus = summary.surgeBonusTotal ?? 0;
        this.els.subtitle.textContent = isComplete
          ? `All 5 challenges stabilized with ${timeLeft}s left (+${timeBonus} time, +${stabBonus} stability, +${surgeBonus} surge bonus).`
          : 'The 90-second training countdown reached zero before all 5 challenges were balanced.';
      }

      if (this.els.newBestBadge) {
        this.els.newBestBadge.classList.toggle('hidden', !summary.isNewBest);
      }

      if (this.els.score) {
        this.els.score.textContent = String(summary.score ?? 0);
      }

      if (this.els.accuracy) {
        this.els.accuracy.textContent = `${summary.averageAccuracyPct ?? 0}%`;
      }

      if (this.els.bestScore) {
        this.els.bestScore.textContent = String(summary.bestScore ?? summary.score ?? 0);
      }

      if (this.els.stages) {
        this.els.stages.textContent = `${summary.completedStages ?? 0} / ${summary.totalStages ?? 5}`;
      }

      this.els.modal.classList.remove('hidden');
      this.els.modal.setAttribute('aria-hidden', 'false');
    }

    hide() {
      if (!this.els.modal) return;
      this.els.modal.classList.add('hidden');
      this.els.modal.setAttribute('aria-hidden', 'true');
    }
  }

  DynamoGame.LevelResultController = LevelResultController;
})(window);
