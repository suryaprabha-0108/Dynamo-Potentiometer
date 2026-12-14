/**
 * Application entry point for Dynamo Potentiometer (Phase 1/30).
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
      console.error('Failed to locate #game-canvas element.');
      return;
    }

    const eventBus = new DynamoGame.EventBus();
    const storage = new DynamoGame.StorageManager();
    const audio = new DynamoGame.AudioManager();
    const state = new DynamoGame.GameState(eventBus, storage);
    const engine = new DynamoGame.GameEngine(canvas, state, eventBus, storage, audio);
    const menuController = new DynamoGame.MenuController(state, eventBus, audio, storage);
    const levelSelectController = new DynamoGame.LevelSelectController(state, eventBus, storage);
    const level2IntroController = new DynamoGame.Level2IntroController(state, eventBus);
    const level3IntroController = new DynamoGame.Level3IntroController(state, eventBus);
    const level4IntroController = new DynamoGame.Level4IntroController(state, eventBus);
    const level5IntroController = new DynamoGame.Level5IntroController(state, eventBus);
    const levelResultController = new DynamoGame.LevelResultController(state, eventBus);

    // Recalculate viewport framing when switching between Menu and Game HUD
    eventBus.on('state:screenChanged', () => {
      engine.resize();
    });

    engine.start();

    // Expose lightweight debug handle for development & testing
    DynamoGame.app = {
      eventBus,
      storage,
      audio,
      state,
      engine,
      menuController,
      levelSelectController,
      level2IntroController,
      level3IntroController,
      level4IntroController,
      level5IntroController,
      levelResultController,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
