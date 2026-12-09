/**
 * Initial playable station scene for Phase 1.
 * Displays the hydroelectric turbine hall and interactive potentiometer control panel.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class StationScene extends DynamoGame.BaseScene {
    constructor(context) {
      super(context);
      this.stationRenderer = new DynamoGame.HydroStationRenderer();
      this.potentiometerPanel = new DynamoGame.PotentiometerPanel(this.state);
      this._unsubscribers = [];
    }

    enter() {
      super.enter();
      this._unsubscribers.push(
        this.input.on('down', (pt) => {
          if (this.state.instructionsOpen) return;
          this.potentiometerPanel.handlePointerDown(pt);
        }),
        this.input.on('move', (pt) => {
          if (this.state.instructionsOpen) return;
          this.potentiometerPanel.handlePointerMove(pt);
          this._updateCursor();
        }),
        this.input.on('up', () => {
          this.potentiometerPanel.handlePointerUp();
          this._updateCursor();
        }),
        this.input.on('wheel', (evt) => {
          if (this.state.instructionsOpen) return;
          if (this.potentiometerPanel.handleWheel(evt)) {
            evt.originalEvent.preventDefault();
          }
        }),
        this.input.on('keydown', (evt) => {
          if (this.state.instructionsOpen) return;
          this.potentiometerPanel.handleKeyDown(evt.key);
        })
      );
    }

    exit() {
      super.exit();
      for (const unsub of this._unsubscribers) {
        unsub();
      }
      this._unsubscribers = [];
      this.potentiometerPanel.handlePointerUp();
      this.input.canvas.style.cursor = 'default';
    }

    _updateCursor() {
      const panel = this.potentiometerPanel;
      if (panel.isDragging) {
        this.input.canvas.style.cursor = 'grabbing';
      } else if (panel.isHoveringDial) {
        this.input.canvas.style.cursor = 'grab';
      } else if (panel.hoveredButton) {
        this.input.canvas.style.cursor = 'pointer';
      } else {
        this.input.canvas.style.cursor = 'default';
      }
    }

    update(dt) {
      // Subtle visual speed linkage so the turbine hall feels alive during Phase 1 preview
      const ratio = this.state.resistanceOhms / DynamoGame.CONFIG.POTENTIOMETER.MAX_OHMS;
      const speed = 1.4 + (1 - ratio) * 1.6;
      this.stationRenderer.update(dt, speed);
    }

    render(ctx) {
      this.stationRenderer.render(ctx, { showPanelArea: true });
      this.potentiometerPanel.render(ctx);
    }
  }

  DynamoGame.StationScene = StationScene;
})(window);
