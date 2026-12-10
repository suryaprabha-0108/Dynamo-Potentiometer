/**
 * Controls the Level 1 Victory and Game Over overlays for Level 1: Training Station.
 * Displays Final Score, Accuracy, Completion Time, Best Score, Level 2 Unlock Banner,
 * and Play Again / Level Selection / Main Menu navigation buttons.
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
        unlockBanner: document.getElementById('result-unlock-banner'),
        score: document.getElementById('result-score'),
        accuracy: document.getElementById('result-accuracy'),
        completionTime: document.getElementById('result-time'),
        bestScore: document.getElementById('result-best'),
        btnRetry: document.getElementById('btn-result-retry'),
        btnBackLevels: document.getElementById('btn-result-levels'),
        btnMainMenu: document.getElementById('btn-result-menu'),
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

      this.eventBus.on('twinMotor:completed', (summary) => {
        this._show('twinComplete', summary);
      });

      this.eventBus.on('training:reset', () => {
        this.hide();
      });

      this.eventBus.on('twinMotor:reset', () => {
        this.hide();
      });

      this.eventBus.on('state:screenChanged', ({ screen }) => {
        if (screen !== 'game') {
          this.hide();
        }
      });

      this.els.btnRetry?.addEventListener('click', () => {
        this.hide();
        if (this.state.activeLevelId === 2) {
          this.eventBus.emit('twinMotor:requestRetry');
        } else {
          this.eventBus.emit('training:requestRetry');
        }
      });

      this.els.btnBackLevels?.addEventListener('click', () => {
        this.hide();
        this.state.setScreen('levelSelect');
      });

      this.els.btnMainMenu?.addEventListener('click', () => {
        this.hide();
        this.state.setScreen('menu');
      });
    }

    _show(outcome, summary) {
      if (!this.els.modal) return;
      const isComplete = outcome === 'completed' || outcome === 'twinComplete';
      const isTwin = outcome === 'twinComplete';

      if (this.els.card) {
        this.els.card.classList.toggle('result-card--complete', isComplete);
        this.els.card.classList.toggle('result-card--victory', isComplete);
        this.els.card.classList.toggle('result-card--gameover', !isComplete);
      }

      if (this.els.eyebrow) {
        this.els.eyebrow.textContent = isTwin
          ? 'TWIN MOTOR BAY // ALL 5 TASKS BALANCED'
          : isComplete
            ? 'TRAINING STATION MASTERED'
            : summary.isMasterChallenge
              ? 'MASTER COUNTDOWN EXPIRED'
              : 'TIME EXPIRED — STATION TRIPPED';
      }

      if (this.els.title) {
        this.els.title.textContent = isTwin
          ? 'Level 2 Challenge Complete!'
          : isComplete
            ? 'Level 1 Victory!'
            : 'Game Over';
      }

      if (this.els.subtitle) {
        if (isTwin) {
          const safeTasks = summary.noOverloadStages ?? summary.totalStages ?? 5;
          const totalTasks = summary.totalStages ?? 5;
          const recCount = (summary.recoveriesCount ?? 0) + (summary.syncRecoveriesCount ?? 0);
          const fails = summary.syncFailuresCount ?? 0;
          this.els.subtitle.textContent =
            `All ${totalTasks} synchronization tasks completed (${summary.averageSyncPct ?? 100}% avg sync, ${safeTasks}/${totalTasks} overload-free, ${recCount} recoveries, ${fails} sync failures).`;
        } else {
          const timeBonus = summary.timeBonus ?? 0;
          const stabBonus = summary.stabilityBonusTotal ?? 0;
          const surgeBonus = summary.surgeBonusTotal ?? 0;
          this.els.subtitle.textContent = isComplete
            ? `All 5 challenges and the Final Master Challenge stabilized (+${timeBonus} time, +${stabBonus} stability, +${surgeBonus} surge bonus).`
            : summary.isMasterChallenge
              ? `Reached Master Challenge (${summary.masterCompletedCount ?? 0}/${summary.masterTotalStages ?? 3}). Try again to unlock Level 2!`
              : `Cleared ${summary.completedStages ?? 0}/${summary.totalStages ?? 5} challenges before time expired.`;
        }
      }

      if (this.els.newBestBadge) {
        this.els.newBestBadge.classList.toggle('hidden', !summary.isNewBest);
      }

      if (this.els.unlockBanner) {
        this.els.unlockBanner.classList.toggle('hidden', outcome !== 'completed');
      }

      if (this.els.score) {
        this.els.score.textContent = String(summary.score ?? 0);
      }

      if (this.els.accuracy) {
        this.els.accuracy.textContent = `${
          isTwin ? (summary.averageAccuracyPct ?? summary.averageSyncPct ?? 100) : (summary.averageAccuracyPct ?? 0)
        }%`;
      }

      if (this.els.completionTime) {
        this.els.completionTime.textContent = `${summary.completionTimeSec ?? 0}s`;
      }

      if (this.els.bestScore) {
        this.els.bestScore.textContent = String(summary.bestScore ?? summary.score ?? 0);
      }

      if (this.els.btnRetry) {
        this.els.btnRetry.textContent = isComplete ? '↻ Play Again' : '↻ Retry';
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
