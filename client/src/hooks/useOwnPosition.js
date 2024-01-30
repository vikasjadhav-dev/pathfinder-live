/**
 * useOwnPosition.js
 * ==================
 * Singleton GPS position hook.
 * Returns the same position object everywhere it's called —
 * the underlying watchPosition is started only ONCE via a module-level
 * singleton pattern, so calling this from both Dashboard and MapContainer
 * does NOT create two GPS watchers.
 *
 * The module-level state is updated via a simple subscriber list.
 */

import { useState, useEffect } from "react";
import SocketService from "../services/SocketService";

// ── Module-level singleton (shared across all callers) ───────────────────────
let _position  = null;
let _error     = null;
let _watchId   = null;
const _subs    = new Set();   // () => void callbacks

function notifyAll() {
  _subs.forEach(fn => fn());
}

function startWatching() {
  if (_watchId !== null) return;
  if (!navigator.geolocation) {
    _error = "Geolocation is not supported by this browser.";
    notifyAll();
    return;
  }

  _watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude: lat, longitude: lng, accuracy, heading, speed } = pos.coords;
      _position = { lat, lng, accuracy, heading, speed };
      _error    = null;

      // Broadcast our position over WebSocket
      SocketService.sendLocation(lat, lng, { accuracy, heading, speed });

      notifyAll();
    },
    (err) => {
      const msgs = {
        1: "Location permission denied. Please allow it in your browser settings.",
        2: "GPS signal unavailable.",
        3: "Location request timed out.",
      };
      _error = msgs[err.code] || "Unknown GPS error.";
      notifyAll();
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
  );
}

// ── React hook ───────────────────────────────────────────────────────────────
export function useOwnPosition(enabled = true) {
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    // Register subscriber — will trigger re-render when GPS updates
    const sub = () => forceUpdate(n => n + 1);
    _subs.add(sub);

    // Start the single GPS watcher (idempotent)
    startWatching();

    return () => {
      _subs.delete(sub);
      // Don't stop watching when one consumer unmounts — other consumers may still need it
    };
  }, [enabled]);

  return {
    position: _position,
    error:    _error,
  };
}

// @version v1-singleton

// @version v2-module-singleton

// @version v1-singleton

// @version v2-module-singleton
