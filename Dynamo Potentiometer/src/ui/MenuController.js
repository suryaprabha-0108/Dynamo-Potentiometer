/**
 * Controls DOM overlays: Main Menu, Level Selection grid, HUD, and Instructions modal.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class MenuController {
    /**
     * @param {DynamoGame.GameState} state
     * @param {DynamoGame.EventBus} eventBus
     */
    constructor(state, eventBus) {
      this.state = state;
      this.eventBus = eventBus;

      this.els = {
        mainMenu: document.getElementById('main-menu'),
        gameHud: document.getElementById('game-hud'),
        levelGrid: document.getElementById('level-grid'),
        btnStartGame: document.getElementById('btn-start-game'),
        btnInstructions: document.getElementById('btn-instructions'),
        btnBackMenu: document.getElementById('btn-back-menu'),
        btnHudInstructions: document.getElementById('btn-hud-instructions'),
        instructionsModal: document.getElementById('instructions-modal'),
        btnCloseInstructions: document.getElementById('btn-close-instructions'),
        btnConfirmInstructions: document.getElementById('btn-confirm-instructions'),
        hudSectorName: document.getElementById('hud-sector-name'),
      };

      this._renderLevelCards();
      this._bindEvents();
      this._syncUI();
    }

    _renderLevelCards() {
      const container = this.els.levelGrid;
      if (!container) return;
      container.innerHTML = '';

      for (const level of DynamoGame.LEVELS_CONFIG) {
        const card = document.createElement('div');
        card.className = 'level-card level-card--locked';
        card.setAttribute('role', 'listitem');
        card.setAttribute('aria-disabled', 'true');
        card.title = `${level.code}: ${level.name} (Locked in Phase 1)`;

        card.innerHTML = `
          <div class="level-card-top">
            <span>${level.code}</span>
            <span class="level-lock-badge" aria-label="Locked">🔒 LOCKED</span>
          </div>
          <div class="level-card-title">${level.name}</div>
          <div class="level-card-meta">${level.subtitle}</div>
        `;

        container.appendChild(card);
      }
    }

    _bindEvents() {
      this.els.btnStartGame?.addEventListener('click', () => {
        this.state.setScreen('game');
      });

      this.els.btnBackMenu?.addEventListener('click', () => {
        this.state.setScreen('menu');
      });

      const openInstructions = () => this.state.setInstructionsOpen(true);
      const closeInstructions = () => this.state.setInstructionsOpen(false);

      this.els.btnInstructions?.addEventListener('click', openInstructions);
      this.els.btnHudInstructions?.addEventListener('click', openInstructions);
      this.els.btnCloseInstructions?.addEventListener('click', closeInstructions);
      this.els.btnConfirmInstructions?.addEventListener('click', closeInstructions);

      this.els.instructionsModal?.addEventListener('click', (e) => {
        if (e.target === this.els.instructionsModal) {
          closeInstructions();
        }
      });

      global.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.state.instructionsOpen) {
          closeInstructions();
        }
      });

      this.eventBus.on('state:screenChanged', () => this._syncUI());
      this.eventBus.on('state:instructionsChanged', () => this._syncUI());
    }

    _syncUI() {
      const inGame = this.state.screen === 'game';

      if (this.els.mainMenu) {
        this.els.mainMenu.classList.toggle('screen-overlay--active', !inGame);
      }

      if (this.els.gameHud) {
        this.els.gameHud.classList.toggle('hidden', !inGame);
      }

      if (this.els.instructionsModal) {
        this.els.instructionsModal.classList.toggle('hidden', !this.state.instructionsOpen);
      }

      if (this.els.hudSectorName) {
        const active = DynamoGame.LEVELS_CONFIG.find((l) => l.id === this.state.activeLevelId);
        if (active) {
          this.els.hudSectorName.textContent = `Sector 0${active.id}: ${active.name}`;
        }
      }
    }
  }

  DynamoGame.MenuController = MenuController;
})(window);
