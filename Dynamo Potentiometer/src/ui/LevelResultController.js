/**
 * Controls the Level Complete / Time Expired overlay for Level 1: Training Station.
 * Provides Retry and Back to Level Selection actions.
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
        score: document.getElementById('result-score'),
        stages: document.getElementById('result-stages'),
        time: document.getElementById('result-time'),
        bonus: document.getElementById('result-bonus'),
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
        this.els.card.classList.toggle('result-card--timeout', !isComplete);
      }

      if (this.els.eyebrow) {
        this.els.eyebrow.textContent = isComplete
          ? 'LEVEL 1 OBJECTIVE ACHIEVED'
          : 'CALIBRATION SESSION ENDED';
      }

      if (this.els.title) {
        this.els.title.textContent = isComplete ? 'Level Complete!' : 'Time Expired';
      }

      if (this.els.subtitle) {
        const avgAcc = summary.averageAccuracyPct ?? 100;
        this.els.subtitle.textContent = isComplete
          ? `Motor A & Motor B calibrated across all stages with ${avgAcc}% average accuracy.`
          : 'The training timer reached 00:00. Retry to complete all 4 calibration stages.';
      }

      if (this.els.score) {
        this.els.score.textContent = String(summary.score ?? 0);
      }

      if (this.els.stages) {
        this.els.stages.textContent = `${summary.completedStages ?? 0} / ${summary.totalStages ?? 4}`;
      }

      if (this.els.time) {
        this.els.time.textContent = isComplete ? `${summary.timeRemaining ?? 0}s left` : '0s left';
      }

      if (this.els.bonus) {
        const totalBonus = (summary.timeBonus ?? 0) + (summary.accuracyBonusTotal ?? 0);
        this.els.bonus.textContent = isComplete ? `+${totalBonus}` : '+0';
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
