/**
 * Lightweight Publish/Subscribe EventBus for decoupled module communication.
 */
(function (global) {
  'use strict';

  const DynamoGame = (global.DynamoGame = global.DynamoGame || {});

  class EventBus {
    constructor() {
      /** @type {Map<string, Set<Function>>} */
      this._listeners = new Map();
    }

    /**
     * Subscribe to an event.
     * @param {string} eventName
     * @param {Function} handler
     * @returns {Function} Unsubscribe callback
     */
    on(eventName, handler) {
      if (!this._listeners.has(eventName)) {
        this._listeners.set(eventName, new Set());
      }
      this._listeners.get(eventName).add(handler);
      return () => this.off(eventName, handler);
    }

    /**
     * Unsubscribe a handler from an event.
     * @param {string} eventName
     * @param {Function} handler
     */
    off(eventName, handler) {
      const set = this._listeners.get(eventName);
      if (set) {
        set.delete(handler);
      }
    }

    /**
     * Emit an event with optional payload.
     * @param {string} eventName
     * @param {*} payload
     */
    emit(eventName, payload) {
      const set = this._listeners.get(eventName);
      if (!set) return;
      for (const handler of set) {
        handler(payload);
      }
    }
  }

  DynamoGame.EventBus = EventBus;
})(window);
