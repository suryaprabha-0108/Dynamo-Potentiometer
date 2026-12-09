/**
 * Controls the Level 2: Twin Motor Challenge introduction screen.
 * Explains independent Motor A & Motor B controls and synchronization before starting.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class Level2IntroController {
    /**
     * @param {DynamoGame.GameState} state
     * @param {DynamoGame.EventBus} eventBus
     */
    constructor(state, eventBus) {
      this.state = state;
      this.eventBus = eventBus;

      this.els = {
        modal: document.getElementById('level2-intro-modal'),
        btnStart: document.getElementById('btn-l2-start'),
        btnBack: document.getElementById('btn-l2-back'),
      };

      this._bindEvents();
    }

    _bindEvents() {
      this.eventBus.on('twinMotor:showIntro', () => this.show());
      this.eventBus.on('twinMotor:hideIntro', () => this.hide());
      this.eventBus.on('state:screenChanged', ({ screen }) => {
        if (screen !== 'game') {
          this.hide();
        }
      });

      this.els.btnStart?.addEventListener('click', () => {
        this.hide();
        this.eventBus.emit('twinMotor:beginChallenge');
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

  DynamoGame.Level2IntroController = Level2IntroController;
})(window);
