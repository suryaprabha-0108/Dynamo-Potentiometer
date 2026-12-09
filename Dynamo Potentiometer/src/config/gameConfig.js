/**
 * Global configuration and namespace initialization for Dynamo Potentiometer.
 * Phase 1/30 Foundation.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  DynamoGame.CONFIG = Object.freeze({
    GAME_TITLE: 'DYNAMO POTENTIOMETER',
    VERSION: '0.1.0',
    PHASE: '1/30',
    LOGICAL_WIDTH: 1280,
    LOGICAL_HEIGHT: 720,
    POTENTIOMETER: Object.freeze({
      MIN_OHMS: 0,
      MAX_OHMS: 100,
      DEFAULT_OHMS: 42,
      STEP_OHMS: 2,
      MIN_ANGLE_DEG: -135,
      MAX_ANGLE_DEG: 135,
    }),
    PALETTE: Object.freeze({
      skyTop: '#0b141d',
      skyBottom: '#132333',
      concreteDark: '#1c2733',
      concreteMid: '#263443',
      steelDark: '#16202a',
      steelMid: '#2a3b4c',
      steelLight: '#425970',
      copper: '#d97742',
      copperGlow: '#f59e0b',
      cyan: '#22d3ee',
      cyanSoft: 'rgba(34, 211, 238, 0.25)',
      waterDeep: '#0d4a6b',
      waterMid: '#157099',
      waterFoam: '#7dd3fc',
      panelBg: '#121c26',
      panelBorder: '#354f69',
      textLight: '#eef4f8',
      textMuted: '#8ba3b8',
    }),
  });

  /**
   * 5 planned hydroelectric facility sectors.
   * All sectors remain locked in the Level Selection menu during Phase 1;
   * "Start Game" opens the initial Sector 01 preview scene.
   */
  DynamoGame.LEVELS_CONFIG = Object.freeze([
    {
      id: 1,
      code: 'SEC-01',
      name: 'Intake Hall',
      subtitle: 'Base Flow Calibration',
      locked: true,
      phaseTarget: 'Phase 2+',
    },
    {
      id: 2,
      code: 'SEC-02',
      name: 'Surge Shaft',
      subtitle: 'Pressure Fluctuations',
      locked: true,
      phaseTarget: 'Future Phase',
    },
    {
      id: 3,
      code: 'SEC-03',
      name: 'Twin Pelton Bay',
      subtitle: 'Dual Load Balancing',
      locked: true,
      phaseTarget: 'Future Phase',
    },
    {
      id: 4,
      code: 'SEC-04',
      name: 'Step-Up Yard',
      subtitle: 'High-Voltage Sync',
      locked: true,
      phaseTarget: 'Future Phase',
    },
    {
      id: 5,
      code: 'SEC-05',
      name: 'Spillway Core',
      subtitle: 'Peak Flood Dispatch',
      locked: true,
      phaseTarget: 'Future Phase',
    },
  ]);
})(window);
