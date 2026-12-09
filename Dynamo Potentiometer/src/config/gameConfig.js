/**
 * Global configuration and namespace initialization for Dynamo Potentiometer.
 * Phase 1/30 Foundation.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  DynamoGame.CONFIG = Object.freeze({
    GAME_TITLE: 'DYNAMO POTENTIOMETER',
    VERSION: '0.10.0',
    PHASE: '10/30',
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
    TRAINING_LEVEL: Object.freeze({
      TOTAL_VOLTAGE: 100,
      DEFAULT_SLIDER_RATIO: 0.5,
      SLIDER_KEYBOARD_SPEED: 0.34,
      SLIDER_STEP: 0.01, // 1V precision per step on 100V bus
      TOLERANCE_VOLTS: 2,
      SAFE_VOLTAGE_MIN: 15,
      SAFE_VOLTAGE_MAX: 85,
      HOLD_DURATION_SEC: 1.0,
      TIME_LIMIT_SEC: 90,
      LOW_TIME_WARNING_SEC: 15,
      STAGE_BASE_SCORE: 200,
      STAGE_ACCURACY_BONUS: 100,
      STAGE_STABILITY_BONUS: 50,
      TIME_BONUS_PER_SEC: 5,
      SURGE: Object.freeze({
        INITIAL_GRACE_SEC: 8.0,
        COOLDOWN_MIN_SEC: 11.0,
        COOLDOWN_MAX_SEC: 16.0,
        WARNING_DURATION_SEC: 3.0,
        ACTIVE_DURATION_SEC: 6.0,
        RECOVERY_HOLD_SEC: 0.35,
        MIN_VOLTS: 15,
        MAX_VOLTS: 22,
        RECOVERY_BASE_BONUS: 80,
        RECOVERY_SPEED_BONUS: 90,
        FAIL_STABILITY_PENALTY: 50,
        FAIL_STABILITY_PCT_DROP: 15,
      }),
      STAGES: Object.freeze([
        { id: 1, label: 'Initial Split', targetA: 65, targetB: 35 },
        { id: 2, label: 'East Surge', targetA: 30, targetB: 70 },
        { id: 3, label: 'West Peak', targetA: 80, targetB: 20 },
        { id: 4, label: 'Cross-Feed', targetA: 42, targetB: 58 },
        { id: 5, label: 'Grid Lock', targetA: 55, targetB: 45 },
      ]),
      MASTER_CHALLENGE: Object.freeze({
        TIME_LIMIT_SEC: 30,
        LOW_TIME_WARNING_SEC: 10,
        HOLD_DURATION_SEC: 1.0,
        BASE_SCORE: 300,
        ACCURACY_BONUS: 150,
        STABILITY_BONUS: 75,
        TIME_BONUS_PER_SEC: 10,
        SURGE_DELAY_SEC: 3.5,
        STAGES: Object.freeze([
          { id: 1, label: 'Master High-West', targetA: 84, targetB: 16 },
          { id: 2, label: 'Master Surge Shift', targetA: 18, targetB: 82 },
          { id: 3, label: 'Master Core Sync', targetA: 73, targetB: 27 },
        ]),
      }),
    }),
    TWIN_MOTOR_LEVEL: Object.freeze({
      MAX_VOLTAGE: 100,
      MAX_COMBINED_VOLTAGE: 140,
      DEFAULT_VOLTAGE_A: 50,
      DEFAULT_VOLTAGE_B: 50,
      SLIDER_STEP_VOLTS: 1,
      SLIDER_KEYBOARD_SPEED: 34,
      TOLERANCE_VOLTS: 2,
      HOLD_DURATION_SEC: 1.1,
      STAGE_BASE_SCORE: 200,
      STAGE_ACCURACY_BONUS: 120,
      STAGE_SYNC_BONUS: 80,
      STAGES: Object.freeze([
        { id: 1, label: 'Dual Startup Sync', targetA: 60, targetB: 45, tolerance: 3 },
        { id: 2, label: 'Parallel Load Shift', targetA: 42, targetB: 68, tolerance: 3 },
        { id: 3, label: 'High-Bus Coupling', targetA: 78, targetB: 54, tolerance: 2 },
        { id: 4, label: 'Asymmetric Surge Trim', targetA: 34, targetB: 84, tolerance: 2 },
        { id: 5, label: 'Peak Twin-Bus Lock', targetA: 76, targetB: 62, tolerance: 2 },
      ]),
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
