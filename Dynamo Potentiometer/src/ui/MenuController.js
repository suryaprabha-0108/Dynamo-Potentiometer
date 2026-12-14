/**
 * Controls DOM overlays: Main Menu, HUD, and Instructions modal.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class MenuController {
    /**
     * @param {DynamoGame.GameState} state
     * @param {DynamoGame.EventBus} eventBus
     * @param {DynamoGame.AudioManager} [audio]
     * @param {DynamoGame.StorageManager} [storage]
     */
    constructor(state, eventBus, audio, storage) {
      this.state = state;
      this.eventBus = eventBus;
      this.audio = audio || new DynamoGame.AudioManager();
      this.storage = storage || new DynamoGame.StorageManager();

      this.els = {
        mainMenu: document.getElementById('main-menu'),
        gameHud: document.getElementById('game-hud'),
        btnStartGame: document.getElementById('btn-start-game'),
        btnLevelSelect: document.getElementById('btn-level-select'),
        btnOverviewLevels: document.getElementById('btn-overview-levels'),
        btnInstructions: document.getElementById('btn-instructions'),
        btnBackMenu: document.getElementById('btn-back-menu'),
        btnHudLevels: document.getElementById('btn-hud-levels'),
        btnHudInstructions: document.getElementById('btn-hud-instructions'),
        instructionsModal: document.getElementById('instructions-modal'),
        btnCloseInstructions: document.getElementById('btn-close-instructions'),
        btnConfirmInstructions: document.getElementById('btn-confirm-instructions'),
        hudSectorName: document.getElementById('hud-sector-name'),
        hudStatusLed: document.getElementById('hud-status-led'),
        hudStatusText: document.getElementById('hud-status-text'),
        hudChallengeProgress: document.getElementById('hud-challenge-progress'),
        hudTimer: document.getElementById('hud-timer'),
        hudStabilityBar: document.getElementById('hud-stability-bar'),
        hudStabilityPct: document.getElementById('hud-stability-pct'),
        hudSurgePill: document.getElementById('hud-surge-pill'),
        hudSurgeText: document.getElementById('hud-surge-text'),
        btnHudMusic: document.getElementById('btn-hud-music'),
        btnHudAudio: document.getElementById('btn-hud-audio'),
        btnHudPause: document.getElementById('btn-hud-pause'),
        pauseModal: document.getElementById('pause-modal'),
        btnPauseResume: document.getElementById('btn-pause-resume'),
        btnPauseRestart: document.getElementById('btn-pause-restart'),
        btnPauseLevels: document.getElementById('btn-pause-levels'),
        btnPauseMenu: document.getElementById('btn-pause-menu'),
        overviewUnlocked: document.getElementById('overview-unlocked-text'),
        overviewLocked: document.getElementById('overview-locked-text'),
        menuUnlockedFooter: document.getElementById('menu-unlocked-footer'),
      };

      this._bindEvents();
      this._syncUI();
    }

    _bindEvents() {
      this.els.btnStartGame?.addEventListener('click', () => {
        this.state.startLevel(1);
      });

      const openLevelSelect = () => this.state.setScreen('levelSelect');
      this.els.btnLevelSelect?.addEventListener('click', openLevelSelect);
      this.els.btnOverviewLevels?.addEventListener('click', openLevelSelect);
      this.els.btnHudLevels?.addEventListener('click', openLevelSelect);

      this.els.btnBackMenu?.addEventListener('click', () => {
        this.state.setScreen('menu');
      });

      this.els.btnHudMusic?.addEventListener('click', () => {
        const musicOn = this.audio.toggleMusic();
        if (this.els.btnHudMusic) {
          this.els.btnHudMusic.textContent = musicOn ? 'MUS: ON' : 'MUS: OFF';
        }
      });

      this.els.btnHudAudio?.addEventListener('click', () => {
        const muted = this.audio.toggleMute();
        if (this.els.btnHudAudio) {
          this.els.btnHudAudio.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
        }
        if (this.els.btnHudMusic) {
          this.els.btnHudMusic.textContent = !muted && this.audio.musicEnabled ? 'MUS: ON' : 'MUS: OFF';
        }
      });

      const togglePause = () => {
        if (this.state.screen !== 'game') return;
        this.state.setPaused(!this.state.paused);
      };
      this.els.btnHudPause?.addEventListener('click', togglePause);
      this.els.btnPauseResume?.addEventListener('click', () => this.state.setPaused(false));
      this.els.btnPauseRestart?.addEventListener('click', () => {
        this.state.setPaused(false);
        const retryEvents = {
          1: 'training:requestRetry',
          2: 'twinMotor:requestRetry',
          3: 'foggy:requestRetry',
          4: 'backspin:requestRetry',
          5: 'restoration:requestRetry',
        };
        this.eventBus.emit(retryEvents[this.state.activeLevelId] || 'training:requestRetry');
      });
      this.els.btnPauseLevels?.addEventListener('click', () => {
        this.state.setPaused(false);
        this.state.setScreen('levelSelect');
      });
      this.els.btnPauseMenu?.addEventListener('click', () => {
        this.state.setPaused(false);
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
        if (e.key === 'Escape') {
          if (this.state.instructionsOpen) {
            closeInstructions();
          } else if (this.state.screen === 'game') {
            this.state.setPaused(!this.state.paused);
          }
        } else if ((e.key === 'p' || e.key === 'P') && this.state.screen === 'game' && !this.state.instructionsOpen) {
          this.state.setPaused(!this.state.paused);
        }
      });

      this.eventBus.on('state:screenChanged', () => this._syncUI());
      this.eventBus.on('state:levelSelected', () => this._syncUI());
      this.eventBus.on('state:instructionsChanged', () => this._syncUI());
      this.eventBus.on('state:pauseChanged', () => this._syncUI());
      this.eventBus.on('progress:levelUnlocked', () => this._syncUI());
      this.eventBus.on('training:telemetryUpdated', (telemetry) => this._updateHudTelemetry(telemetry));
      this.eventBus.on('twinMotor:telemetryUpdated', (telemetry) => this._updateTwinMotorHud(telemetry));
      this.eventBus.on('foggy:telemetryUpdated', (telemetry) => this._updateFoggyHud(telemetry));
      this.eventBus.on('backspin:telemetryUpdated', (telemetry) => this._updateBackspinHud(telemetry));
      this.eventBus.on('restoration:telemetryUpdated', (telemetry) => this._updateRestorationHud(telemetry));
    }

    _updateRestorationHud(telemetry) {
      if (!telemetry || this.state.activeLevelId !== 5) return;
      const bal = Boolean(telemetry.isBalanced);
      const stabPct = Math.round(telemetry.gridStabilityPct ?? 100);
      const surge = telemetry.surgePhase && telemetry.surgePhase !== 'normal';

      if (this.els.hudStatusLed) {
        this.els.hudStatusLed.classList.toggle('status-led--green', bal && !surge);
        this.els.hudStatusLed.classList.toggle('status-led--amber', !bal && !surge);
        this.els.hudStatusLed.classList.toggle('status-led--red', surge || stabPct < 40);
      }

      if (this.els.hudStatusText) {
        this.els.hudStatusText.classList.toggle('hud-status-text--balanced', bal && !surge);
        this.els.hudStatusText.classList.toggle('hud-status-text--warning', !bal || surge);
        this.els.hudStatusText.textContent = `A:${telemetry.voltageA}V | B:${telemetry.voltageB}V — ${telemetry.gridRestoredPct}% GRID`;
      }

      if (this.els.hudStabilityBar) {
        this.els.hudStabilityBar.style.width = `${stabPct}%`;
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--stable', stabPct >= 65);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--unstable', stabPct >= 38 && stabPct < 65);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--critical', stabPct < 38);
      }

      if (this.els.hudStabilityPct) {
        this.els.hudStabilityPct.textContent = `${stabPct}%`;
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--stable', stabPct >= 65);
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--critical', stabPct < 38);
      }

      if (this.els.hudChallengeProgress) {
        this.els.hudChallengeProgress.textContent = `${telemetry.stageNumber ?? 1}/${telemetry.totalStages ?? 5}`;
        this.els.hudChallengeProgress.parentElement?.classList.add('hud-pill--master');
        const prefixNode = this.els.hudChallengeProgress.previousSibling;
        if (prefixNode && prefixNode.nodeType === 3) {
          prefixNode.textContent = 'GR ';
        }
      }

      if (this.els.hudTimer) {
        const secs = Math.max(0, Number(telemetry.timeRemaining ?? 135));
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        this.els.hudTimer.textContent = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
        this.els.hudTimer.classList.toggle('hud-timer--warning', Boolean(telemetry.lowTimeWarning));
      }

      if (this.els.hudSurgePill && this.els.hudSurgeText) {
        this.els.hudSurgePill.classList.toggle('hidden', !surge);
        if (surge) {
          this.els.hudSurgePill.classList.toggle('hud-surge--warning', true);
          this.els.hudSurgePill.classList.toggle('hud-surge--active', false);
          this.els.hudSurgeText.textContent =
            telemetry.surgePhase === 'warning'
              ? `SURGE ${Math.ceil(telemetry.surgeWarningTimer)}s`
              : 'GRID SURGE!';
        }
      }
    }

    _updateBackspinHud(telemetry) {
      if (!telemetry || this.state.activeLevelId !== 4) return;
      const safe = Boolean(telemetry.isTorqueSafe);
      const danger = Boolean(telemetry.isTorqueDangerous);
      const isOverload = Boolean(telemetry.isOverload);
      const shutdownActive = Boolean(telemetry.shutdownActive);
      const rev = Boolean(telemetry.isReverseSpin);
      const torquePct = Math.round(telemetry.reverseTorquePct ?? 0);
      const safeMax = telemetry.safeMaxTorque ?? 35;
      const safetyPct = Math.round(telemetry.torqueSafetyPct ?? 100);
      const tempC = Math.round(telemetry.turbineTempC ?? 44);

      if (this.els.hudStatusLed) {
        this.els.hudStatusLed.classList.toggle('status-led--green', (safe || shutdownActive) && !isOverload && !danger);
        this.els.hudStatusLed.classList.toggle('status-led--amber', !safe && !danger && !isOverload && !shutdownActive);
        this.els.hudStatusLed.classList.toggle('status-led--red', danger || isOverload);
      }

      if (this.els.hudStatusText) {
        this.els.hudStatusText.classList.toggle('hud-status-text--balanced', (safe || shutdownActive) && !isOverload);
        this.els.hudStatusText.classList.toggle('hud-status-text--warning', (!safe && !shutdownActive) || isOverload);
        const stateTag = shutdownActive
          ? 'SHUTDOWN'
          : isOverload
            ? 'OVERLOAD'
            : safe
              ? 'SAFE'
              : danger
                ? 'DANGER'
                : 'HIGH';
        this.els.hudStatusText.textContent = `TRQ ${torquePct}% • ${tempC}°C — ${stateTag}`;
      }

      if (this.els.hudStabilityBar) {
        this.els.hudStabilityBar.style.width = `${safetyPct}%`;
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--stable', safetyPct >= 65);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--unstable', safetyPct >= 38 && safetyPct < 65);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--critical', safetyPct < 38);
      }

      if (this.els.hudStabilityPct) {
        this.els.hudStabilityPct.textContent = `${safetyPct}%`;
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--stable', safetyPct >= 65);
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--critical', safetyPct < 38);
      }

      if (this.els.hudChallengeProgress) {
        this.els.hudChallengeProgress.textContent = `${telemetry.stageNumber ?? 1}/${telemetry.totalStages ?? 5}`;
        this.els.hudChallengeProgress.parentElement?.classList.toggle(
          'hud-pill--master',
          Boolean(telemetry.isFinalMission)
        );
        const prefixNode = this.els.hudChallengeProgress.previousSibling;
        if (prefixNode && prefixNode.nodeType === 3) {
          prefixNode.textContent = telemetry.isFinalMission ? 'FM ' : 'CH ';
        }
      }

      if (this.els.hudTimer) {
        const secs = Math.max(0, Number(telemetry.timeRemaining ?? 120));
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        this.els.hudTimer.textContent = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
        this.els.hudTimer.classList.toggle('hud-timer--warning', Boolean(telemetry.lowTimeWarning));
      }

      if (this.els.hudSurgePill && this.els.hudSurgeText) {
        const showAlert = Boolean(
          shutdownActive || isOverload || telemetry.isEventWarning || telemetry.isEventActive || !safe || danger
        );
        this.els.hudSurgePill.classList.toggle('hidden', !showAlert);
        if (showAlert) {
          this.els.hudSurgePill.classList.toggle('hud-surge--warning', !shutdownActive && (!safe || isOverload || telemetry.isEventWarning));
          this.els.hudSurgePill.classList.toggle('hud-surge--active', shutdownActive || (safe && telemetry.isEventActive && !isOverload));
          this.els.hudSurgeText.textContent = shutdownActive
            ? `SHUT ${telemetry.shutdownTimer.toFixed(1)}s`
            : isOverload
              ? `OVERLOAD ${tempC}°C`
              : telemetry.isEventWarning
                ? `REV IN ${Math.ceil(telemetry.eventWarningTimer)}s`
                : telemetry.isEventActive
                  ? `REC ${telemetry.recoveryProgressPct}%`
                  : danger
                    ? `DANGER ${torquePct}%`
                    : rev
                      ? `OVER >${safeMax}%`
                      : `TRIM ${torquePct}%`;
        }
      }
    }

    _updateFoggyHud(telemetry) {
      if (!telemetry || this.state.activeLevelId !== 3) return;
      const fog = telemetry.fog || {};
      const balanced = Boolean(telemetry.calibration?.isCorrect);
      const stabPct = Math.round(telemetry.turbineStabilityPct ?? 100);
      const stabStat = telemetry.stabilityStatus || 'stable';
      const isCritStab = stabStat === 'critical';
      const isLowStab = stabStat === 'warning' || isCritStab;

      if (this.els.hudStatusLed) {
        this.els.hudStatusLed.classList.toggle(
          'status-led--green',
          balanced && !fog.isCritical && !fog.heavySurgeActive && !isLowStab
        );
        this.els.hudStatusLed.classList.toggle(
          'status-led--amber',
          ((!balanced && !fog.isCritical && !fog.heavySurgeActive) ||
            (fog.isDense && !fog.isCritical && !fog.heavySurgeActive) ||
            Boolean(fog.surgeWarningActive) ||
            stabStat === 'warning') &&
            !isCritStab
        );
        this.els.hudStatusLed.classList.toggle(
          'status-led--red',
          Boolean(fog.isCritical || fog.heavySurgeActive || isCritStab)
        );
      }

      if (this.els.hudStatusText) {
        this.els.hudStatusText.classList.toggle(
          'hud-status-text--balanced',
          balanced && !fog.isDense && !fog.heavySurgeActive && !isLowStab
        );
        this.els.hudStatusText.classList.toggle(
          'hud-status-text--warning',
          !balanced ||
            Boolean(fog.isDense) ||
            Boolean(fog.heavySurgeActive) ||
            Boolean(fog.surgeWarningActive) ||
            isLowStab
        );
        const fluct = telemetry.fluctuationVolts || 0;
        const fogLabel = isCritStab
          ? `VIBRATING (${stabPct}%)`
          : stabStat === 'warning'
            ? `LOW STAB (${stabPct}%)`
            : fog.clearingActive
              ? 'CLEARING FOG'
              : fog.heavySurgeActive
                ? `SURGE (${fluct >= 0 ? '+' : ''}${fluct}V)`
                : fog.surgeWarningActive
                  ? `SURGE WARN (${Math.ceil(fog.surgeWarningTimer)}s)`
                  : fog.isCritical
                    ? 'CRITICAL FOG'
                    : fog.isDense
                      ? 'DENSE MIST'
                      : balanced
                        ? 'STABLE'
                        : 'ADJUSTING';
        this.els.hudStatusText.textContent = `A: ${telemetry.voltageA}V | B: ${telemetry.voltageB}V — ${fogLabel}`;
      }

      if (this.els.hudStabilityBar) {
        this.els.hudStabilityBar.style.width = `${stabPct}%`;
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--stable', !isLowStab);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--unstable', stabStat === 'warning');
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--critical', isCritStab);
      }

      if (this.els.hudStabilityPct) {
        this.els.hudStabilityPct.textContent = `${stabPct}%`;
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--stable', !isLowStab);
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--critical', isCritStab);
      }

      if (this.els.hudChallengeProgress) {
        this.els.hudChallengeProgress.textContent =
          `${telemetry.stageNumber ?? 1}/${telemetry.totalStages ?? 5}`;
        this.els.hudChallengeProgress.parentElement?.classList.toggle(
          'hud-pill--master',
          Boolean(telemetry.isFinalMission)
        );
        const prefixNode = this.els.hudChallengeProgress.previousSibling;
        if (prefixNode && prefixNode.nodeType === 3) {
          prefixNode.textContent = telemetry.isFinalMission ? 'FM ' : 'CH ';
        }
      }

      if (this.els.hudTimer) {
        const secs = Math.max(0, Number(telemetry.timeRemaining ?? 95));
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        this.els.hudTimer.textContent = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
        this.els.hudTimer.classList.toggle('hud-timer--warning', Boolean(telemetry.lowTimeWarning));
      }

      if (this.els.hudSurgePill && this.els.hudSurgeText) {
        const showAlert = Boolean(
          isLowStab || fog.clearingActive || fog.heavySurgeActive || fog.surgeWarningActive || fog.isCritical || fog.lowEnergy
        );
        this.els.hudSurgePill.classList.toggle('hidden', !showAlert);
        if (showAlert) {
          this.els.hudSurgePill.classList.toggle('hud-surge--warning', !fog.clearingActive || isLowStab);
          this.els.hudSurgePill.classList.toggle('hud-surge--active', Boolean(fog.clearingActive) && !isLowStab);
          this.els.hudSurgeText.textContent = isCritStab
            ? `STAB CRIT ${stabPct}%`
            : stabStat === 'warning'
              ? `LOW STAB ${stabPct}%`
              : fog.clearingActive
                ? `PURGE ${fog.clearTimer.toFixed(1)}s`
                : fog.heavySurgeActive
                  ? `HEAVY SURGE ${fog.fogPct}%`
                  : fog.surgeWarningActive
                    ? `SURGE IN ${Math.ceil(fog.surgeWarningTimer)}s`
                    : fog.isCritical
                      ? `DANGER FOG ${fog.fogPct}%`
                      : `LOW PURGE ${fog.energyPct}%`;
        }
      }
    }

    _updateTwinMotorHud(telemetry) {
      if (!telemetry || this.state.activeLevelId !== 2) return;
      const sync = telemetry.sync;
      const thermal = telemetry.thermal || {};
      const syncFail = telemetry.syncFailure || {};
      const hasCriticalAlert = Boolean(thermal.anyCritical || syncFail.isCriticallyUnstable);
      const hasWarnAlert = Boolean(thermal.anyWarning || syncFail.phase === 'active' || syncFail.phase === 'warning');
      const isSync = sync?.syncStatus === 'synchronized' && !hasCriticalAlert && !hasWarnAlert;
      const isDrift = sync?.syncStatus === 'drifting' && !hasCriticalAlert;
      const stabPct = syncFail.syncStabilityPct ?? sync?.syncPct ?? 0;

      if (this.els.hudStatusLed) {
        this.els.hudStatusLed.classList.toggle('status-led--green', isSync);
        this.els.hudStatusLed.classList.toggle('status-led--amber', !isSync && (isDrift || hasWarnAlert) && !hasCriticalAlert);
        this.els.hudStatusLed.classList.toggle('status-led--red', hasCriticalAlert || (!isSync && !isDrift && !hasWarnAlert));
      }

      if (this.els.hudStatusText) {
        this.els.hudStatusText.classList.toggle('hud-status-text--balanced', isSync);
        this.els.hudStatusText.classList.toggle('hud-status-text--warning', !isSync);
        const label = syncFail.isCriticallyUnstable
          ? `SYNC FAIL ${syncFail.criticalCountdown.toFixed(1)}s`
          : thermal.anyCritical
            ? 'OVERLOAD!'
            : syncFail.phase === 'active'
              ? `SLIP Δ${syncFail.speedDiffRpm} RPM`
              : thermal.anyWarning
                ? 'OVERHEAT'
                : isSync
                  ? 'SYNCHRONIZED'
                  : isDrift
                    ? 'PHASE DRIFT'
                    : 'DESYNCHRONIZED';
        const tempInfo = thermal.A && thermal.B ? ` | ${thermal.A.tempRounded}°/${thermal.B.tempRounded}°C` : '';
        this.els.hudStatusText.textContent =
          `A: ${telemetry.voltageA}V | B: ${telemetry.voltageB}V${tempInfo} — ${label}`;
      }

      if (this.els.hudStabilityBar) {
        this.els.hudStabilityBar.style.width = `${stabPct}%`;
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--stable', isSync);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--unstable', !isSync && !hasCriticalAlert);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--critical', hasCriticalAlert);
      }

      if (this.els.hudStabilityPct) {
        this.els.hudStabilityPct.textContent = `${stabPct}%`;
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--stable', isSync);
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--critical', hasCriticalAlert);
      }

      if (this.els.hudChallengeProgress) {
        if (telemetry.isFinalChallenge) {
          this.els.hudChallengeProgress.textContent =
            `${telemetry.finalStageNumber ?? 1}/${telemetry.finalTotalStages ?? 5}`;
          this.els.hudChallengeProgress.parentElement?.classList.add('hud-pill--master');
          const prefixNode = this.els.hudChallengeProgress.previousSibling;
          if (prefixNode && prefixNode.nodeType === 3) {
            prefixNode.textContent = 'FINAL ';
          }
        } else {
          this.els.hudChallengeProgress.textContent =
            `${telemetry.stageNumber ?? 1}/${telemetry.totalStages ?? 5}`;
          this.els.hudChallengeProgress.parentElement?.classList.remove('hud-pill--master');
          const prefixNode = this.els.hudChallengeProgress.previousSibling;
          if (prefixNode && prefixNode.nodeType === 3) {
            prefixNode.textContent = 'TASK ';
          }
        }
      }

      if (this.els.hudTimer) {
        if (telemetry.isFinalChallenge) {
          const secs = Math.max(0, Number(telemetry.finalTimeRemaining ?? 75));
          const mins = Math.floor(secs / 60);
          const rem = secs % 60;
          this.els.hudTimer.textContent = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
          this.els.hudTimer.classList.toggle('hud-timer--warning', Boolean(telemetry.lowTimeWarning));
        } else {
          const combined = telemetry.combinedVoltage ?? telemetry.voltageA + telemetry.voltageB;
          const maxCombined = telemetry.maxCombinedVoltage ?? 140;
          const atLimit = Boolean(telemetry.limitClamped || telemetry.sync?.atCombinedLimit);
          this.els.hudTimer.textContent = `BUS ${combined}/${maxCombined}V`;
          this.els.hudTimer.classList.toggle('hud-timer--warning', atLimit);
        }
      }

      if (this.els.hudSurgePill && this.els.hudSurgeText) {
        const showEmerg = Boolean(thermal.emergencyActive);
        const showLowCool = Boolean(thermal.lowCoolingEnergy);
        const showAlert = showEmerg || showLowCool;
        this.els.hudSurgePill.classList.toggle('hidden', !showAlert);
        if (showAlert) {
          this.els.hudSurgePill.classList.toggle('hud-surge--warning', showLowCool && !showEmerg);
          this.els.hudSurgePill.classList.toggle('hud-surge--active', showEmerg);
          this.els.hudSurgeText.textContent = showEmerg
            ? `CRYO COOL ${thermal.emergencyTimer.toFixed(1)}s`
            : `LOW COOL PWR ${thermal.coolingEnergy}%`;
        }
      }
    }

    _updateHudTelemetry(telemetry) {
      if (!telemetry) return;
      const isBalanced = Boolean(telemetry.calibration?.isCorrect);
      const stab = telemetry.stability;
      const stabPct = stab?.stabilityPct ?? telemetry.calibration?.accuracyPct ?? 0;
      const hasLimitBreach = Boolean(stab?.hasOverload || stab?.hasUndervoltage);

      if (this.els.hudStatusLed) {
        this.els.hudStatusLed.classList.toggle('status-led--green', isBalanced);
        this.els.hudStatusLed.classList.toggle('status-led--red', !isBalanced);
      }

      if (this.els.hudStatusText) {
        this.els.hudStatusText.classList.toggle('hud-status-text--balanced', isBalanced);
        this.els.hudStatusText.classList.toggle('hud-status-text--warning', !isBalanced);
        let stateLabel = isBalanced ? 'STABLE' : 'UNSTABLE';
        if (stab?.hasOverload && stab?.hasUndervoltage) {
          stateLabel = 'OVERLOAD / UNDER-VOLT';
        } else if (stab?.hasOverload) {
          stateLabel = 'OVERLOAD';
        } else if (stab?.hasUndervoltage) {
          stateLabel = 'UNDER-VOLT';
        }
        this.els.hudStatusText.textContent =
          `A: ${telemetry.voltageA}V | B: ${telemetry.voltageB}V — ${stateLabel}`;
      }

      if (this.els.hudStabilityBar) {
        this.els.hudStabilityBar.style.width = `${stabPct}%`;
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--stable', isBalanced);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--unstable', !isBalanced && !hasLimitBreach);
        this.els.hudStabilityBar.classList.toggle('hud-stability-fill--critical', hasLimitBreach);
      }

      if (this.els.hudStabilityPct) {
        this.els.hudStabilityPct.textContent = `${stabPct}%`;
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--stable', isBalanced);
        this.els.hudStabilityPct.classList.toggle('hud-stability-pct--critical', hasLimitBreach);
      }

      if (this.els.hudChallengeProgress) {
        if (telemetry.isMasterChallenge) {
          this.els.hudChallengeProgress.textContent =
            `${telemetry.masterStageNumber ?? 1}/${telemetry.masterTotalStages ?? 3}`;
          this.els.hudChallengeProgress.parentElement?.classList.add('hud-pill--master');
          const prefixNode = this.els.hudChallengeProgress.previousSibling;
          if (prefixNode && prefixNode.nodeType === 3) {
            prefixNode.textContent = 'FINAL ';
          }
        } else {
          this.els.hudChallengeProgress.textContent =
            `${telemetry.stageNumber ?? 1}/${telemetry.totalStages ?? 5}`;
          this.els.hudChallengeProgress.parentElement?.classList.remove('hud-pill--master');
          const prefixNode = this.els.hudChallengeProgress.previousSibling;
          if (prefixNode && prefixNode.nodeType === 3) {
            prefixNode.textContent = 'CH ';
          }
        }
      }

      if (this.els.hudTimer) {
        const secs = Math.max(0, Number(telemetry.timeRemaining ?? 90));
        const mins = Math.floor(secs / 60);
        const rem = secs % 60;
        this.els.hudTimer.textContent = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
        this.els.hudTimer.classList.toggle('hud-timer--warning', Boolean(telemetry.lowTimeWarning));
      }

      if (this.els.hudSurgePill && this.els.hudSurgeText) {
        const surge = telemetry.surge;
        const showSurge = surge && (surge.phase === 'warning' || surge.phase === 'active');
        this.els.hudSurgePill.classList.toggle('hidden', !showSurge);

        if (showSurge) {
          const isWarn = surge.phase === 'warning';
          this.els.hudSurgePill.classList.toggle('hud-surge--warning', isWarn);
          this.els.hudSurgePill.classList.toggle('hud-surge--active', !isWarn);
          this.els.hudSurgeText.textContent = isWarn
            ? `SURGE IN ${surge.warningTimeLeft.toFixed(1)}s`
            : `SURGE ACTIVE ${surge.activeTimeLeft.toFixed(1)}s`;
        }
      }
    }

    _syncUI() {
      const isMenu = this.state.screen === 'menu';
      const inGame = this.state.screen === 'game';

      if (this.els.mainMenu) {
        this.els.mainMenu.classList.toggle('screen-overlay--active', isMenu);
        this.els.mainMenu.setAttribute('aria-hidden', isMenu ? 'false' : 'true');
      }

      if (this.els.gameHud) {
        this.els.gameHud.classList.toggle('hidden', !inGame);
      }

      if (this.els.instructionsModal) {
        this.els.instructionsModal.classList.toggle('hidden', !this.state.instructionsOpen);
      }

      if (this.els.pauseModal) {
        const showPause = inGame && this.state.paused && !this.state.instructionsOpen;
        this.els.pauseModal.classList.toggle('hidden', !showPause);
        this.els.pauseModal.setAttribute('aria-hidden', showPause ? 'false' : 'true');
      }

      if (this.els.hudSectorName) {
        const active = DynamoGame.LEVELS_CONFIG.find((l) => l.id === this.state.activeLevelId);
        if (active) {
          this.els.hudSectorName.textContent = `Level ${active.id}: ${active.name}`;
        }
      }

      const unlockedIds = this.storage.getUnlockedLevels();
      const totalLevels = DynamoGame.LEVELS_CONFIG.length;
      if (this.els.overviewUnlocked) {
        this.els.overviewUnlocked.textContent = unlockedIds.includes(5)
          ? 'All 5 Sectors Ready'
          : unlockedIds.includes(4)
            ? 'Levels 1–4 Ready'
            : unlockedIds.includes(3)
              ? 'Levels 1–3 Ready'
              : unlockedIds.includes(2)
                ? 'Level 1 & Level 2 Ready'
                : 'Level 1 — Training Station';
      }
      if (this.els.overviewLocked) {
        const remaining = Math.max(0, totalLevels - unlockedIds.length);
        this.els.overviewLocked.textContent =
          remaining > 0 ? `${remaining} Sectors Offline` : 'All Sectors Unlocked';
      }
      if (this.els.menuUnlockedFooter) {
        this.els.menuUnlockedFooter.textContent = `${unlockedIds.length} OF ${totalLevels} SECTORS UNLOCKED // PHASE 25 COMPLETE`;
      }
    }
  }

  DynamoGame.MenuController = MenuController;
})(window);
