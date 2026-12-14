/**
 * Manages the dedicated Level Selection screen, rendering the 5 hydroelectric
 * sector cards with unique visual themes, lock states, and navigation.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  const LOCK_ICON_SVG = `
    <svg class="lock-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2"></rect>
      <path d="M8 11V7a4 4 0 0 1 8 0v4"></path>
      <circle cx="12" cy="16" r="1"></circle>
    </svg>
  `;

  const LEVEL_ARTWORK = Object.freeze({
    training: `
      <svg class="level-emblem" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <circle cx="42" cy="34" r="20" stroke="currentColor" stroke-width="2.5" opacity="0.9"/>
        <circle cx="42" cy="34" r="7" fill="currentColor" opacity="0.85"/>
        <path d="M42 14V24M42 44V54M22 34H32M52 34H62M28 20L35 27M49 41L56 48M56 20L49 27M35 41L28 48" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        <rect x="74" y="16" width="32" height="36" rx="4" stroke="currentColor" stroke-width="2" opacity="0.85"/>
        <circle cx="90" cy="34" r="9" stroke="currentColor" stroke-width="2"/>
        <path d="M90 34L96 28" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    `,
    'twin-motor': `
      <svg class="level-emblem" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <circle cx="36" cy="34" r="18" stroke="currentColor" stroke-width="2.5"/>
        <circle cx="36" cy="34" r="6" fill="currentColor"/>
        <circle cx="84" cy="34" r="18" stroke="currentColor" stroke-width="2.5"/>
        <circle cx="84" cy="34" r="6" fill="currentColor"/>
        <path d="M54 30H66M54 38H66" stroke="#22d3ee" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M24 16H48M72 16H96" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      </svg>
    `,
    foggy: `
      <svg class="level-emblem" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <circle cx="60" cy="30" r="17" stroke="currentColor" stroke-width="2.2" stroke-dasharray="5 4"/>
        <circle cx="60" cy="30" r="6" fill="currentColor" opacity="0.75"/>
        <path d="M18 42C32 37 44 47 58 42C72 37 86 47 102 42" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M24 52C38 48 52 56 66 52C80 48 92 55 104 51" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
        <path d="M22 22H40M80 20H98" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
      </svg>
    `,
    backspin: `
      <svg class="level-emblem" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <path d="M40 20A18 18 0 1 1 36 46" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M35 16L43 20L36 27" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M84 48A18 18 0 1 1 88 22" stroke="#22d3ee" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4 3"/>
        <polygon points="60,18 68,34 52,34" stroke="currentColor" stroke-width="2" fill="none"/>
        <line x1="60" y1="24" x2="60" y2="29" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `,
    restoration: `
      <svg class="level-emblem" viewBox="0 0 120 68" fill="none" aria-hidden="true">
        <path d="M60 10L44 38H58L52 58L76 28H61L60 10Z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M20 50L34 18L44 50M76 50L86 18L100 50" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
        <path d="M24 34H42M78 34H96" stroke="currentColor" stroke-width="2" opacity="0.6"/>
      </svg>
    `,
  });

  class LevelSelectController {
    /**
     * @param {DynamoGame.GameState} state
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.StorageManager} [storage]
     */
    constructor(state, eventBus, storage) {
      this.state = state;
      this.eventBus = eventBus;
      this.storage = storage || new DynamoGame.StorageManager();

      this.els = {
        screen: document.getElementById('level-select-screen'),
        levelGrid: document.getElementById('level-grid'),
        btnBackMenu: document.getElementById('btn-level-back-menu'),
        feedbackBanner: document.getElementById('level-feedback'),
      };

      this._feedbackTimer = null;

      this._renderLevelCards();
      this._bindEvents();
      this._syncVisibility();
    }

    _renderLevelCards() {
      const container = this.els.levelGrid;
      if (!container) return;
      container.innerHTML = '';

      for (const level of DynamoGame.LEVELS_CONFIG) {
        const isUnlocked = this.state.isLevelUnlocked(level.id);
        const card = document.createElement('button');
        card.type = 'button';
        card.dataset.levelId = String(level.id);

        const stateClass = isUnlocked ? 'level-card--unlocked' : 'level-card--locked';
        card.className = `level-card ${stateClass} level-card--theme-${level.themeId}`;
        card.setAttribute('role', 'listitem');
        card.setAttribute('aria-disabled', isUnlocked ? 'false' : 'true');

        if (!isUnlocked) {
          card.title = `${level.code}: ${level.name} — Locked`;
        } else {
          card.title = `Launch ${level.code}: ${level.name}`;
        }

        const badgeMarkup = !isUnlocked
          ? `<span class="level-status-badge level-status-badge--locked">${LOCK_ICON_SVG}<span>LOCKED</span></span>`
          : `<span class="level-status-badge level-status-badge--unlocked"><span>UNLOCKED</span></span>`;

        const footerAction = !isUnlocked
          ? `<span class="level-action-label level-action-label--locked">Awaiting Sector Clearance</span>`
          : `<span class="level-action-label level-action-label--ready">Enter Station &rarr;</span>`;

        const artwork = LEVEL_ARTWORK[level.themeId] || LEVEL_ARTWORK.training;

        const bestScore = isUnlocked ? this.storage.getBestScore(level.id) : 0;
        const difficultyLabel =
          isUnlocked && bestScore > 0 ? `BEST: ${bestScore}` : level.difficulty;

        card.innerHTML = `
          <div class="level-card-visual">
            <div class="level-card-header">
              <span class="level-code">${level.code}</span>
              ${badgeMarkup}
            </div>
            <div class="level-artwork-wrap">
              ${artwork}
            </div>
            ${!isUnlocked ? `<div class="level-lock-overlay" aria-hidden="true">${LOCK_ICON_SVG}</div>` : ''}
          </div>
          <div class="level-card-body">
            <h3 class="level-card-title">${level.name}</h3>
            <div class="level-card-subtitle">${level.subtitle}</div>
            <p class="level-card-desc">${level.description}</p>
          </div>
          <div class="level-card-footer">
            <span class="level-difficulty">${difficultyLabel}</span>
            ${footerAction}
          </div>
        `;

        card.addEventListener('click', () => this._handleCardClick(level, isUnlocked, card));
        container.appendChild(card);
      }
    }

    _handleCardClick(level, isUnlocked, cardEl) {
      if (!isUnlocked) {
        this._triggerLockedFeedback(level, cardEl);
        return;
      }
      if (level.id >= 5) {
        if (this.els.feedbackBanner) {
          this.els.feedbackBanner.textContent =
            `${level.code} (${level.name}) is UNLOCKED! Sector turbine controls open in an upcoming phase.`;
          this.els.feedbackBanner.classList.remove('level-feedback--alert');
        }
        return;
      }
      this.state.startLevel(level.id);
    }

    _triggerLockedFeedback(level, cardEl) {
      cardEl.classList.remove('level-card--shake');
      // Force reflow so rapid clicks replay the shake animation
      void cardEl.offsetWidth;
      cardEl.classList.add('level-card--shake');

      if (this.els.feedbackBanner) {
        this.els.feedbackBanner.textContent =
          level.id === 2
            ? `${level.code} (${level.name}) is locked! Complete Level 1 (Training Station) and its Final Master Challenge to unlock.`
            : level.id === 3
              ? `${level.code} (${level.name}) is locked! Complete Level 2 (Twin Motor Challenge) and its Final Twin Challenge to unlock.`
              : level.id === 4
                ? `${level.code} (${level.name}) is locked! Complete Level 3 (Foggy Turbine) and its Final Foggy Mission to unlock.`
                : level.id === 5
                  ? `${level.code} (${level.name}) is locked! Complete Level 4 (Backspin Crisis) and its Final Backspin Mission to unlock.`
                  : `${level.code} (${level.name}) is currently locked. Complete prior sectors to unlock.`;
        this.els.feedbackBanner.classList.add('level-feedback--alert');
        if (this._feedbackTimer) {
          clearTimeout(this._feedbackTimer);
        }
        this._feedbackTimer = setTimeout(() => {
          if (this.els.feedbackBanner) {
            this.els.feedbackBanner.textContent =
              'Select an unlocked turbine sector to enter the hydroelectric control room.';
            this.els.feedbackBanner.classList.remove('level-feedback--alert');
          }
        }, 3000);
      }
    }

    _bindEvents() {
      this.els.btnBackMenu?.addEventListener('click', () => {
        this.state.setScreen('menu');
      });

      this.eventBus.on('state:screenChanged', ({ screen }) => {
        if (screen === 'levelSelect') {
          this._renderLevelCards();
        }
        this._syncVisibility();
      });

      this.eventBus.on('progress:levelUnlocked', () => {
        this._renderLevelCards();
      });

      this.eventBus.on('level:lockedAttempt', ({ level }) => {
        if (!level) return;
        const cardEl = this.els.levelGrid?.querySelector(`[data-level-id="${level.id}"]`);
        if (cardEl) {
          this._triggerLockedFeedback(level, cardEl);
        }
      });
    }

    _syncVisibility() {
      if (!this.els.screen) return;
      const isActive = this.state.screen === 'levelSelect';
      this.els.screen.classList.toggle('screen-overlay--active', isActive);
      this.els.screen.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    }
  }

  DynamoGame.LevelSelectController = LevelSelectController;
})(window);
