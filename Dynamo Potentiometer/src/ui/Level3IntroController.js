/**
 * Controls the Level 3: Foggy Turbine introduction screen (Phase 15/30).
 * Explains reduced visibility, variable fog density, and the Emergency Fog Clearing mechanism.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class Level3IntroController {
    /**
     * @param {DynamoGame.GameState} state
     * @param {DynamoGame.EventBus} eventBus
     */
    constructor(state, eventBus) {
      this.state = state;
      this.eventBus = eventBus;

      this.els = {
        modal: document.getElementById('level3-intro-modal'),
        btnStart: document.getElementById('btn-l3-start'),
        btnBack: document.getElementById('btn-l3-back'),
      };

      this._bindEvents();
    }

    _bindEvents() {
      this.eventBus.on('foggy:showIntro', () => this.show());
      this.eventBus.on('foggy:hideIntro', () => this.hide());
      this.eventBus.on('state:screenChanged', ({ screen }) => {
        if (screen !== 'game') {
          this.hide();
        }
      });

      this.els.btnStart?.addEventListener('click', () => {
        this.hide();
        this.eventBus.emit('foggy:beginChallenge');
      });

      this.els.btnBack?.addEventListener('click', () => {
        this.hide();
        this.state.setScreen('levelSelect');
      });
    }

    show() {
      if (!this.els.modal) return;
      this.els.modal.classList.remove('hidden');
      this.els.modal.setAttribute('aria-hidden', 'false');
    }

    hide() {
      if (!this.els.modal) return;
      this.els.modal.classList.add('hidden');
      this.els.modal.setAttribute('aria-hidden', 'true');
    }
  }

  DynamoGame.Level3IntroController = Level3IntroController;
})(window);
