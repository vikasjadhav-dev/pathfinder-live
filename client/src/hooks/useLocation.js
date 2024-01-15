/**
 * useLocation.js — v4 (stable onUpdate ref)
 * ============================================
 *
 * ROOT CAUSE OF GPS RESTARTING:
 * ──────────────────────────────
 * Old code: onUpdate was passed as a dep to useCallback(handleSuccess, [onUpdate]).
 * In MapContainer, handlePositionUpdate was created with useCallback(fn, []) — stable.
 * BUT: useLocation's internal `start` callback depended on handleSuccess which depended
 * on onUpdate. If onUpdate reference changed (even once), it created a new `start`
 * function → useEffect([enabled, start, stop]) re-fired → clearWatch + new watchPosition.
 * That cleared the GPS watch for the second user immediately after their first fix.
 *
 * FIX: Store onUpdate in a ref. handleSuccess NEVER changes reference.
 * watchPosition is started ONCE and NEVER restarted unless `enabled` toggles.
 */

import { useState, useEffect, useRef } from "react";

function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

export function useLocation({
  enabled = true,
  highAccuracy = true,
  minDistanceMeters = 2,
  onUpdate,
} = {}) {
  const [position, setPosition] = useState(null);
  const [error,    setError]    = useState(null);

  // Store onUpdate in a ref so it's always current without triggering re-subscriptions
  const onUpdateRef        = useRef(onUpdate);
  const lastPositionRef    = useRef(null);
  const watchIdRef         = useRef(null);

  // Keep ref in sync every render — no effect re-runs needed
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (!enabled) {
      // Stop watching
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser.");
      return;
    }

    // Already watching — do NOT start a second watcher
    if (watchIdRef.current !== null) return;

    function handleSuccess(pos) {
      const { latitude: lat, longitude: lng, accuracy, heading, speed } = pos.coords;

      // Distance gate — suppress GPS jitter
      if (lastPositionRef.current) {
        const d = distanceMeters(lastPositionRef.current.lat, lastPositionRef.current.lng, lat, lng);
        if (d < minDistanceMeters) return;
      }

      const newPos = { lat, lng, accuracy, heading, speed };
      lastPositionRef.current = newPos;
      setPosition(newPos);
      setError(null);

      // Call the current onUpdate — never stale because we read from ref
      onUpdateRef.current?.(newPos);
    }

    function handleError(err) {
      const msgs = {
        1: "Location permission denied. Please allow it in your browser settings.",
        2: "GPS signal unavailable.",
        3: "Location request timed out — check your GPS signal.",
      };
      setError(msgs[err.code] || "Unknown location error.");
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      handleSuccess,
      handleError,
      { enableHighAccuracy: highAccuracy, maximumAge: 0, timeout: 15000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [enabled]); // ← ONLY depends on enabled. GPS watch starts once and stays running.

  return { position, error };
}
