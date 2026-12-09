/**
 * Global configuration and namespace initialization for Dynamo Potentiometer.
 * Phase 1/30 Foundation.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  DynamoGame.CONFIG = Object.freeze({
    GAME_TITLE: 'DYNAMO POTENTIOMETER',
    VERSION: '0.2.0',
    PHASE: '2/30',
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
   * 5 hydroelectric facility levels.
   * Phase 2/30: Level 1 (Training Station) is unlocked; Levels 2-5 remain locked.
   */
  DynamoGame.LEVELS_CONFIG = Object.freeze([
    {
      id: 1,
      code: 'LEVEL 01',
      name: 'Training Station',
      subtitle: 'Single-Unit Calibration',
      description:
        'Learn foundational potentiometer tuning in the primary intake bay under steady river flow.',
      difficulty: 'CALIBRATION',
      themeId: 'training',
      locked: false,
    },
    {
      id: 2,
      code: 'LEVEL 02',
      name: 'Twin Motor Challenge',
      subtitle: 'Dual Dynamo Sync',
      description:
        'Balance load distribution across two coupled hydroelectric generators without tripping phase breakers.',
      difficulty: 'MODERATE',
      themeId: 'twin-motor',
      locked: true,
    },
    {
      id: 3,
      code: 'LEVEL 03',
      name: 'Foggy Turbine',
      subtitle: 'Low-Visibility Telemetry',
      description:
        'Navigate dense spillway mist and fluctuating intake pressure using precision instrument readouts.',
      difficulty: 'CHALLENGING',
      themeId: 'foggy',
      locked: true,
    },
    {
      id: 4,
      code: 'LEVEL 04',
      name: 'Backspin Crisis',
      subtitle: 'Reverse Torque Surge',
      description:
        'Counter sudden penstock backflow and stabilize runaway turbine rotation before coil overheating.',
      difficulty: 'CRITICAL',
      themeId: 'backspin',
      locked: true,
    },
    {
      id: 5,
      code: 'LEVEL 05',
      name: 'Final Power Restoration',
      subtitle: 'Full Grid Black-Start',
      description:
        'Synchronize the entire hydroelectric dam core to restore regional grid voltage under peak flood load.',
      difficulty: 'EXTREME',
      themeId: 'restoration',
      locked: true,
    },
  ]);
})(window);
