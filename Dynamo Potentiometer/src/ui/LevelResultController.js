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

      this.eventBus.on('twinMotor:timedOut', (summary) => {
        this._show('twinTimedOut', summary);
      });

      this.eventBus.on('foggy:completed', (summary) => {
        this._show('foggyComplete', summary);
      });

      this.eventBus.on('foggy:timedOut', (summary) => {
        this._show('foggyTimedOut', summary);
      });

      this.eventBus.on('foggy:failed', (summary) => {
        this._show('foggyFailed', summary);
      });

      this.eventBus.on('backspin:completed', (summary) => {
        this._show('backspinComplete', summary);
      });

      this.eventBus.on('backspin:timedOut', (summary) => {
        this._show('backspinTimedOut', summary);
      });

      this.eventBus.on('backspin:failed', (summary) => {
        this._show('backspinFailed', summary);
      });

      this.eventBus.on('restoration:completed', (summary) => {
        this._show('gameComplete', summary);
      });

      this.eventBus.on('restoration:timedOut', (summary) => {
        this._show('restorationTimedOut', summary);
      });

      this.eventBus.on('restoration:failed', (summary) => {
        this._show('restorationFailed', summary);
      });

      this.eventBus.on('training:reset', () => {
        this.hide();
      });

      this.eventBus.on('twinMotor:reset', () => {
        this.hide();
      });

      this.eventBus.on('foggy:reset', () => {
        this.hide();
      });

      this.eventBus.on('backspin:reset', () => {
        this.hide();
      });

      this.eventBus.on('restoration:reset', () => {
        this.hide();
      });

      this.eventBus.on('state:screenChanged', ({ screen }) => {
        if (screen !== 'game') {
          this.hide();
        }
      });

      this.els.btnRetry?.addEventListener('click', () => {
        this.hide();
        if (this.state.activeLevelId === 5) {
          this.eventBus.emit('restoration:requestRetry');
        } else if (this.state.activeLevelId === 4) {
          this.eventBus.emit('backspin:requestRetry');
        } else if (this.state.activeLevelId === 3) {
          this.eventBus.emit('foggy:requestRetry');
        } else if (this.state.activeLevelId === 2) {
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
      const isComplete =
        outcome === 'completed' ||
        outcome === 'twinComplete' ||
        outcome === 'foggyComplete' ||
        outcome === 'backspinComplete' ||
        outcome === 'gameComplete';
      const isTwin = outcome === 'twinComplete' || outcome === 'twinTimedOut';
      const isTwinWin = outcome === 'twinComplete';
      const isFoggyWin = outcome === 'foggyComplete';
      const isBackspinWin = outcome === 'backspinComplete';
      const isGameWin = outcome === 'gameComplete';

      if (this.els.card) {
        this.els.card.classList.toggle('result-card--complete', isComplete);
        this.els.card.classList.toggle('result-card--victory', isComplete);
        this.els.card.classList.toggle('result-card--gameover', !isComplete);
      }

      if (this.els.eyebrow) {
        this.els.eyebrow.textContent = isGameWin
          ? 'REGIONAL POWER RESTORED — GAME COMPLETE'
          : outcome === 'restorationFailed'
            ? 'GRID STABILITY COLLAPSED'
            : outcome === 'restorationTimedOut'
              ? 'BLACK-START TIMER EXPIRED'
              : isBackspinWin
          ? 'BACKSPIN CRISIS MASTERED'
          : outcome === 'backspinFailed'
            ? summary.failureReason === 'overload'
              ? 'TURBINE THERMAL OVERLOAD TRIP'
              : 'TORQUE SAFETY COLLAPSED'
            : outcome === 'backspinTimedOut'
              ? summary.isFinalMission
                ? 'FINAL BACKSPIN COUNTDOWN EXPIRED'
                : 'BACKSPIN TIMER EXPIRED'
              : isFoggyWin
          ? 'FOGGY TURBINE MASTERED'
          : outcome === 'foggyFailed'
            ? 'TURBINE STABILITY COLLAPSED'
            : outcome === 'foggyTimedOut'
              ? summary.isFinalMission
                ? 'FINAL FOGGY COUNTDOWN EXPIRED'
                : 'CALIBRATION TIMER EXPIRED'
              : isTwinWin
              ? 'TWIN MOTOR CHALLENGE MASTERED'
              : outcome === 'twinTimedOut'
                ? 'FINAL TWIN COUNTDOWN EXPIRED'
                : isComplete
                  ? 'TRAINING STATION MASTERED'
                  : summary.isMasterChallenge
                    ? 'MASTER COUNTDOWN EXPIRED'
                    : 'TIME EXPIRED — STATION TRIPPED';
      }

      if (this.els.title) {
        this.els.title.textContent = isGameWin
          ? 'All 5 Levels Complete!'
          : isBackspinWin
          ? 'Level 4 Victory!'
          : isFoggyWin
          ? 'Level 3 Victory!'
          : isTwinWin
            ? 'Level 2 Victory!'
            : isComplete
              ? 'Level 1 Victory!'
              : 'Game Over';
      }

      if (this.els.subtitle) {
        if (isGameWin) {
          this.els.subtitle.textContent =
            `All 5 Regional Power Restoration sectors reached 100% power (+${summary.stabilityBonusTotal ?? 0} stability, +${summary.surgeBonusTotal ?? 0} surge bonus, +${summary.timeBonus ?? 0} time bonus). Campaign Total: ${summary.totalCampaignScore ?? summary.score} PTS!`;
        } else if (outcome === 'restorationFailed') {
          this.els.subtitle.textContent =
            `Grid stability collapsed during sector ${(summary.completedStages ?? 0) + 1}/${summary.totalStages ?? 5}. Use [SPACE] Stabilize during surges and retry!`;
        } else if (outcome === 'restorationTimedOut') {
          this.els.subtitle.textContent =
            `Energized ${summary.completedStages ?? 0}/${summary.totalStages ?? 5} grid sectors before the countdown expired. Retry to restore 100% power!`;
        } else if (isBackspinWin) {
          const recs = summary.recoveriesCount ?? 0;
          const shuts = summary.shutdownsCount ?? 0;
          this.els.subtitle.textContent =
            `All 5 Recovery tasks and 5 Final Backspin Mission stages mastered (+${summary.overloadBonusTotal ?? 0} safety, +${summary.recoveryBonusTotal ?? 0} recovery across ${recs} events, +${summary.shutdownBonusTotal ?? 0} shutdown saves across ${shuts}, +${summary.timeBonus ?? 0} time bonus).`;
        } else if (outcome === 'backspinFailed') {
          const stageLabel = summary.isFinalMission
            ? `Final Mission stage ${(summary.finalCompletedCount ?? 0) + 1}/${summary.finalTotalStages ?? 5}`
            : `task ${(summary.completedStages ?? 0) + 1}/${summary.totalStages ?? 5}`;
          this.els.subtitle.textContent =
            summary.failureReason === 'overload'
              ? `Turbine temperature tripped overload (>=112°C) at ${stageLabel}. Use [E] Emergency Shutdown or slide LEFT sooner!`
              : `Torque Safety collapsed to 0% at ${stageLabel}. Keep torque inside green safe limit and retry!`;
        } else if (outcome === 'backspinTimedOut') {
          this.els.subtitle.textContent = summary.isFinalMission
            ? `Reached Final Backspin Mission (${summary.finalCompletedCount ?? 0}/${summary.finalTotalStages ?? 5}). Retry to unlock Level 5!`
            : `Cleared ${summary.completedStages ?? 0}/${summary.totalStages ?? 5} Backspin Recovery tasks before timer expired. Watch pre-surge warnings and retry!`;
        } else if (isFoggyWin) {
          const surges = summary.quickRecoveriesCount ?? 0;
          this.els.subtitle.textContent =
            `All 5 Stability tasks and 5 Final Foggy Mission stages mastered (+${summary.stabilityBonusTotal ?? 0} stability, +${summary.recoveryBonusTotal ?? 0} recovery across ${surges} surge${surges === 1 ? '' : 's'}, +${summary.timeBonus ?? 0} time bonus).`;
        } else if (outcome === 'foggyFailed') {
          this.els.subtitle.textContent = summary.isFinalMission
            ? `Turbine stability collapsed at Final Mission stage ${(summary.finalCompletedCount ?? 0) + 1}/${summary.finalTotalStages ?? 5}. Retry to unlock Level 4!`
            : `Turbine stability collapsed to 0% during task ${(summary.completedStages ?? 0) + 1}/${summary.totalStages ?? 5}. Counter voltage fluctuations & clear heavy fog to keep stability steady!`;
        } else if (outcome === 'foggyTimedOut') {
          this.els.subtitle.textContent = summary.isFinalMission
            ? `Reached Final Foggy Mission (${summary.finalCompletedCount ?? 0}/${summary.finalTotalStages ?? 5}). Retry to master all stages and unlock Level 4!`
            : `Cleared ${summary.completedStages ?? 0}/${summary.totalStages ?? 5} stability tasks before timer expired. Manage purge energy and retry!`;
        } else if (isTwinWin) {
          const safeTasks = summary.noOverloadStages ?? 10;
          const totalTasks = (summary.totalStages ?? 5) + (summary.finalTotalStages ?? 5);
          const recCount = (summary.recoveriesCount ?? 0) + (summary.syncRecoveriesCount ?? 0);
          const fails = summary.syncFailuresCount ?? 0;
          const timeBonus = summary.timeBonus ?? 0;
          this.els.subtitle.textContent =
            `All 5 Twin Motor tasks and 5 Final Challenge stages mastered (+${timeBonus} time bonus, ${safeTasks}/${totalTasks} overload-free, ${recCount} recoveries, ${fails} sync failures).`;
        } else if (outcome === 'twinTimedOut') {
          this.els.subtitle.textContent =
            `Reached Final Twin Challenge (${summary.finalCompletedCount ?? 0}/${summary.finalTotalStages ?? 5}). Retry to stabilize all final stages and unlock Level 3!`;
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
        const showUnlock =
          outcome === 'completed' ||
          outcome === 'twinComplete' ||
          outcome === 'foggyComplete' ||
          outcome === 'backspinComplete' ||
          outcome === 'gameComplete';
        this.els.unlockBanner.classList.toggle('hidden', !showUnlock);
        if (showUnlock) {
          const bannerText =
            outcome === 'gameComplete'
              ? `ALL 5 HYDROELECTRIC SECTORS 100% RESTORED! <strong>Total Campaign Score: ${summary.totalCampaignScore ?? summary.score} PTS</strong>`
              : outcome === 'backspinComplete'
              ? 'LEVEL 5 UNLOCKED: <strong>Final Power Restoration</strong> is now available in Level Selection!'
              : outcome === 'foggyComplete'
                ? 'LEVEL 4 UNLOCKED: <strong>Backspin Crisis</strong> is now available in Level Selection!'
                : outcome === 'twinComplete'
                  ? 'LEVEL 3 UNLOCKED: <strong>Foggy Turbine</strong> is now available in Level Selection!'
                  : 'LEVEL 2 UNLOCKED: <strong>Twin Motor Challenge</strong> is now available in Level Selection!';
          this.els.unlockBanner.innerHTML = `<span class="unlock-banner-icon" aria-hidden="true">&#9889;</span><span>${bannerText}</span>`;
        }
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
