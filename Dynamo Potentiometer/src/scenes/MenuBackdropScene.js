/**
 * Ambient hydroelectric station backdrop rendered behind the main menu.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class MenuBackdropScene extends DynamoGame.BaseScene {
    constructor(context) {
      super(context);
      this.stationRenderer = new DynamoGame.HydroStationRenderer();
    }

    update(dt) {
      this.stationRenderer.update(dt, 1.35);
    }

    render(ctx) {
      this.stationRenderer.render(ctx, { showPanelArea: false });
    }
  }

  DynamoGame.MenuBackdropScene = MenuBackdropScene;
})(window);
