/**
 * useRealtimeUsers.js — v3
 * =========================
 *
 * HOW ONLINE PRESENCE WORKS:
 * ──────────────────────────
 * A user is ONLINE if and only if they are in the server's registry Map.
 * The server is the single source of truth. No client-side stale timers.
 *
 * Two events:
 *   USER_LIST       → Replace the entire map with the server's snapshot.
 *                     Sent on: connect, any user join/leave.
 *                     Includes lastPosition for all users so new joiners
 *                     immediately see everyone on the map.
 *
 *   LOCATION_UPDATE → Patch one user's lastPosition in-place.
 *
 * RACE CONDITION FIX (v3):
 * ─────────────────────────
 * Problem: User A connects → sends LOCATION_UPDATE → User B receives it.
 * But if USER_LIST hasn't arrived yet (it's slightly delayed), User B's
 * map doesn't contain User A, so the update is silently dropped.
 *
 * Fix: If LOCATION_UPDATE arrives for an unknown userId, we ADD that user
 * to the map with a placeholder name. When USER_LIST arrives it will fill
 * in the proper name. This means we NEVER drop a position update.
 */

import { useState, useEffect } from "react";
import SocketService from "../services/SocketService";

export function useRealtimeUsers() {
  const [userMap, setUserMap] = useState(new Map());
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const subs = [
      SocketService.on("connect",    () => setConnected(true)),
      SocketService.on("disconnect", () => setConnected(false)),

      /**
       * USER_LIST — full server snapshot.
       * Rebuild the entire map. Anyone in this list is online.
       * We MERGE with any position data we already have from early
       * LOCATION_UPDATEs (race condition: update arrived before list).
       */
      SocketService.on("USER_LIST", ({ users }) => {
        setUserMap((prev) => {
          const next = new Map();
          users.forEach((u) => {
            const prevEntry = prev.get(u.userId);
            next.set(u.userId, {
              name:         u.name,
              status:       "online",
              // Prefer the server's position, but fall back to any we
              // already received via early LOCATION_UPDATEs
              lastPosition: u.lastPosition ?? prevEntry?.lastPosition ?? null,
              joinedAt:     u.joinedAt,
            });
          });
          return next;
        });
      }),

      /**
       * LOCATION_UPDATE — one user moved.
       *
       * Always apply the update. If the user isn't in our map yet
       * (race: update arrived before USER_LIST), add them as a placeholder.
       * USER_LIST will overwrite with the correct name shortly after.
       */
      SocketService.on("LOCATION_UPDATE", ({ userId, payload, timestamp }) => {
        setUserMap((prev) => {
          const next        = new Map(prev);
          const existing    = next.get(userId);
          const newPosition = { lat: payload.lat, lng: payload.lng };

          if (existing) {
            // Normal case: user already known — just update position
            next.set(userId, {
              ...existing,
              lastPosition: newPosition,
              lastSeen:     timestamp,
            });
          } else {
            // Race condition case: update arrived before USER_LIST
            // Add placeholder — USER_LIST will fill in the real name
            next.set(userId, {
              name:         `User-${userId.slice(0, 6)}`,
              status:       "online",
              lastPosition: newPosition,
              lastSeen:     timestamp,
            });
          }

          return next;
        });
      }),
    ];

    return () => subs.forEach((unsub) => unsub());
  }, []); // register once — all handlers use functional setState, no stale closures

  return { userMap, connected };
}

// @version v1-basic

// @version v2-race-condition-fix

// @version v3-no-stale-timers

// @version v1-basic

// @version v2-race-condition-fix

// @version v3-no-stale-timers
