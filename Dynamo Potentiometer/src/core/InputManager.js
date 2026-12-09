/**
 * Unified mouse, touch, wheel, and keyboard input manager mapped to canvas coordinates.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class InputManager {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {Function} toSceneCoordsFn Maps CSS pixel {x, y} to scene coordinates
     */
    constructor(canvas, toSceneCoordsFn) {
      this.canvas = canvas;
      this.toSceneCoords = toSceneCoordsFn;

      this.pointer = {
        x: 0,
        y: 0,
        isDown: false,
      };

      this.heldKeys = new Set();

      this._handlers = {
        down: new Set(),
        move: new Set(),
        up: new Set(),
        wheel: new Set(),
        keydown: new Set(),
        keyup: new Set(),
      };

      this._bindEvents();
    }

    on(type, fn) {
      if (this._handlers[type]) {
        this._handlers[type].add(fn);
      }
      return () => this._handlers[type]?.delete(fn);
    }

    _emit(type, data) {
      const listeners = this._handlers[type];
      if (!listeners) return;
      for (const fn of listeners) {
        fn(data);
      }
    }

    _extractPoint(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const cssX = clientX - rect.left;
      const cssY = clientY - rect.top;
      return this.toSceneCoords(cssX, cssY);
    }

    _bindEvents() {
      this._onPointerDown = (e) => {
        const pt = this._extractPoint(e.clientX, e.clientY);
        this.pointer.x = pt.x;
        this.pointer.y = pt.y;
        this.pointer.isDown = true;
        if (this.canvas.setPointerCapture && e.pointerId !== undefined) {
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch (_) {
            // Ignore synthetic pointer events without active capture target
          }
        }
        this._emit('down', { x: pt.x, y: pt.y, originalEvent: e });
      };

      this._onPointerMove = (e) => {
        const pt = this._extractPoint(e.clientX, e.clientY);
        this.pointer.x = pt.x;
        this.pointer.y = pt.y;
        this._emit('move', { x: pt.x, y: pt.y, isDown: this.pointer.isDown, originalEvent: e });
      };

      this._onPointerUp = (e) => {
        const pt = this._extractPoint(e.clientX, e.clientY);
        this.pointer.x = pt.x;
        this.pointer.y = pt.y;
        this.pointer.isDown = false;
        this._emit('up', { x: pt.x, y: pt.y, originalEvent: e });
      };

      this._onWheel = (e) => {
        const pt = this._extractPoint(e.clientX, e.clientY);
        this._emit('wheel', {
          x: pt.x,
          y: pt.y,
          deltaY: e.deltaY,
          originalEvent: e,
        });
      };

      this._onKeyDown = (e) => {
        this.heldKeys.add(e.key);
        this._emit('keydown', { key: e.key, originalEvent: e });
      };

      this._onKeyUp = (e) => {
        this.heldKeys.delete(e.key);
        this._emit('keyup', { key: e.key, originalEvent: e });
      };

      this._onBlur = () => {
        this.heldKeys.clear();
        this.pointer.isDown = false;
      };

      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      global.addEventListener('pointermove', this._onPointerMove);
      global.addEventListener('pointerup', this._onPointerUp);
      global.addEventListener('pointercancel', this._onPointerUp);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
      global.addEventListener('keydown', this._onKeyDown);
      global.addEventListener('keyup', this._onKeyUp);
      global.addEventListener('blur', this._onBlur);
    }

    isKeyHeld(key) {
      return this.heldKeys.has(key);
    }

    destroy() {
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      global.removeEventListener('pointermove', this._onPointerMove);
      global.removeEventListener('pointerup', this._onPointerUp);
      global.removeEventListener('pointercancel', this._onPointerUp);
      this.canvas.removeEventListener('wheel', this._onWheel);
      global.removeEventListener('keydown', this._onKeyDown);
      global.removeEventListener('keyup', this._onKeyUp);
      global.removeEventListener('blur', this._onBlur);
    }
  }

  DynamoGame.InputManager = InputManager;
})(window);
