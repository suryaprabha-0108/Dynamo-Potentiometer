/**
 * Controls the Level 5: Final Power Restoration introduction modal (Phase 25/30).
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class Level5IntroController {
    constructor(state, eventBus) {
      this.state = state;
      this.eventBus = eventBus;

      this.els = {
        modal: document.getElementById('level5-intro-modal'),
        btnStart: document.getElementById('btn-l5-start'),
        btnBack: document.getElementById('btn-l5-back'),
      };

      this._bindEvents();
    }

    _bindEvents() {
      this.eventBus.on('restoration:showIntro', () => this.show());
      this.eventBus.on('restoration:hideIntro', () => this.hide());
      this.eventBus.on('state:screenChanged', ({ screen }) => {
        if (screen !== 'game') {
          this.hide();
        }
      });

      this.els.btnStart?.addEventListener('click', () => {
        this.hide();
        this.eventBus.emit('restoration:beginMission');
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

  DynamoGame.Level5IntroController = Level5IntroController;
})(window);
