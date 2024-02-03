/**
 * useRide.js — v5
 * ================
 * KEY FIX for ride path never showing:
 *
 * Problem: ridePathCoords was only seeded from the PARTNER's position.
 * When testing with two browser tabs on the same machine, both users have
 * IDENTICAL coordinates. A polyline needs ≥ 2 DISTINCT points to draw.
 * With only the partner's position seeded, and own position never added,
 * the path was always a single identical point → no line visible.
 *
 * Fix: useRide now accepts ownPosition as a parameter.
 * On ride start (both RIDE_ACCEPT and acceptRide), we seed the path with
 * [ownPosition, partnerPosition] — giving us 2 points immediately, even
 * if both are at the same location (the line just starts at length 0 and
 * grows as the partner moves).
 *
 * For real-world use (delivery tracking): own = customer, partner = delivery
 * boy. Both have different coords, line draws immediately from accept.
 *
 * ALSO: applyPartnerPosition is now a stable ref-based function so it can
 * be called from the LOCATION_UPDATE listener without stale closure issues.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import SocketService from "../services/SocketService";

export const RIDE_STATE = {
  IDLE:       "IDLE",
  REQUESTING: "REQUESTING",
  WAITING:    "WAITING",
  ACTIVE:     "ACTIVE",
};

export function useRide(ownPositionRef) {
  // ownPositionRef: a ref to the current GPS position of this user
  // Passed as a ref (not value) so handlers always read current position

  const [rideState,       setRideState]      = useState(RIDE_STATE.IDLE);
  const [ridePartner,     setRidePartner]     = useState(null);
  const [incomingRequest, setIncomingRequest] = useState(null);
  const [ridePathCoords,  setRidePathCoords]  = useState([]);
  const [eta,             setEta]             = useState(null);

  const ridePartnerRef     = useRef(null);
  const incomingRequestRef = useRef(null);
  const rideStateRef       = useRef(RIDE_STATE.IDLE);
  const prevPartnerPosRef  = useRef(null);

  ridePartnerRef.current     = ridePartner;
  incomingRequestRef.current = incomingRequest;
  rideStateRef.current       = rideState;

  /**
   * Seed the path with own + partner position.
   * Even if they're identical coordinates (same machine testing),
   * we still have 2 array entries. As the partner moves, new points
   * get appended and the line visibly grows.
   */
  function seedPath(partnerPos) {
    const own = ownPositionRef?.current ?? null;
    const points = [];
    if (own) points.push({ lat: own.lat, lng: own.lng });
    if (partnerPos) points.push({ lat: partnerPos.lat, lng: partnerPos.lng });
    // Deduplicate identical points — keep both so array has content, but
    // only draw line if they differ (handled in GoogleMapEngine)
    setRidePathCoords(points);
    prevPartnerPosRef.current = partnerPos ?? own ?? null;
  }

  function applyPartnerPosition(newPos) {
    setRidePartner(prev => prev ? { ...prev, position: newPos } : prev);
    setRidePathCoords(prev => {
      const trail = prev.length >= 500 ? prev.slice(-499) : prev;
      return [...trail, newPos];
    });
    // ETA: distance from prev partner position to new
    const prev = prevPartnerPosRef.current;
    if (prev) {
      const distM = haversineM(prev.lat, prev.lng, newPos.lat, newPos.lng);
      if (distM > 1) {
        const speedMs = 30 / 3.6; // 30 km/h fallback
        setEta(Math.max(1, Math.round(distM / speedMs / 60)));
      }
    }
    prevPartnerPosRef.current = newPos;
  }

  useEffect(() => {
    const subs = [

      SocketService.on("RIDE_REQUEST", ({ fromUserId, fromName, fromPosition }) => {
        setIncomingRequest({ fromUserId, fromName, fromPosition });
        setRideState(RIDE_STATE.WAITING);
      }),

      // Requester (A) receives: B accepted, here is B's position
      SocketService.on("RIDE_ACCEPT", ({ fromUserId, fromName, position }) => {
        const partnerPos = position ?? null;
        setRidePartner({ userId: fromUserId, name: fromName, position: partnerPos });
        seedPath(partnerPos);
        setEta(null);
        setIncomingRequest(null);
        setRideState(RIDE_STATE.ACTIVE);
      }),

      // Accepter (B) receives: A's position seeded after accept
      SocketService.on("RIDE_PARTNER_SEED", ({ partnerId, partnerName, position }) => {
        const partnerPos = position ?? null;
        setRidePartner(prev => {
          if (!prev) return { userId: partnerId, name: partnerName, position: partnerPos };
          return { ...prev, position: partnerPos };
        });
        seedPath(partnerPos);
      }),

      SocketService.on("RIDE_CANCEL", () => {
        prevPartnerPosRef.current = null;
        setRidePartner(null);
        setRidePathCoords([]);
        setIncomingRequest(null);
        setEta(null);
        setRideState(RIDE_STATE.IDLE);
      }),

      // Live position updates during active ride
      SocketService.on("LOCATION_UPDATE", ({ userId, payload }) => {
        const partner = ridePartnerRef.current;
        if (!partner || userId !== partner.userId) return;
        if (rideStateRef.current !== RIDE_STATE.ACTIVE) return;
        applyPartnerPosition({ lat: payload.lat, lng: payload.lng });
      }),
    ];

    return () => subs.forEach(u => u());
  }, []); // register once

  const requestRide = useCallback((targetUserId, targetName) => {
    prevPartnerPosRef.current = null;
    SocketService.requestRide(targetUserId);
    setRidePartner({ userId: targetUserId, name: targetName, position: null });
    setRidePathCoords([]);
    setEta(null);
    setRideState(RIDE_STATE.REQUESTING);
  }, []);

  const acceptRide = useCallback(() => {
    const req = incomingRequestRef.current;
    if (!req) return;
    const partnerPos = req.fromPosition ?? null;
    SocketService.acceptRide(req.fromUserId);
    setRidePartner({ userId: req.fromUserId, name: req.fromName, position: partnerPos });
    seedPath(partnerPos);
    setEta(null);
    setIncomingRequest(null);
    setRideState(RIDE_STATE.ACTIVE);
  }, []); // seedPath reads ownPositionRef at call time

  const declineRide = useCallback(() => {
    const req = incomingRequestRef.current;
    if (!req) return;
    SocketService.cancelRide(req.fromUserId);
    setIncomingRequest(null);
    setRideState(RIDE_STATE.IDLE);
  }, []);

  const cancelRide = useCallback(() => {
    const partner = ridePartnerRef.current;
    if (partner) SocketService.cancelRide(partner.userId);
    prevPartnerPosRef.current = null;
    setRidePartner(null);
    setRidePathCoords([]);
    setIncomingRequest(null);
    setEta(null);
    setRideState(RIDE_STATE.IDLE);
  }, []);

  return {
    rideState, ridePartner, incomingRequest, ridePathCoords, eta,
    requestRide, acceptRide, declineRide, cancelRide,
  };
}

function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6_371_000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 +
    Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// @version v1-basic-lifecycle

// @version v2-seed-own-plus-partner

// @version v3-partner-seed-handler

// @version v4-stale-closure-fix

// @version v1-basic-lifecycle

// @version v2-seed-own-plus-partner

// @version v3-partner-seed-handler

// @version v4-stale-closure-fix
