/**
 * Controls the Level 4: Backspin Crisis introduction screen (Phase 21/30).
 * Explains reverse flywheel spin, the Backspin Torque meter, rotation direction telemetry,
 * and dangerous reverse torque warnings before starting the level.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class Level4IntroController {
    /**
     * @param {DynamoGame.GameState} state
     * @param {DynamoGame.EventBus} eventBus
     */
    constructor(state, eventBus) {
      this.state = state;
      this.eventBus = eventBus;

      this.els = {
        modal: document.getElementById('level4-intro-modal'),
        btnStart: document.getElementById('btn-l4-start'),
        btnBack: document.getElementById('btn-l4-back'),
      };

      this._bindEvents();
    }

    _bindEvents() {
      this.eventBus.on('backspin:showIntro', () => this.show());
      this.eventBus.on('backspin:hideIntro', () => this.hide());
      this.eventBus.on('state:screenChanged', ({ screen }) => {
        if (screen !== 'game') {
          this.hide();
        }
      });

      this.els.btnStart?.addEventListener('click', () => {
        this.hide();
        this.eventBus.emit('backspin:beginMission');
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

  DynamoGame.Level4IntroController = Level4IntroController;
})(window);
