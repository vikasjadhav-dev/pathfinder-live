/**
 * MapContainer.jsx — v4 (uses singleton useOwnPosition)
 */
import { useMemo } from "react";
import MapWrapper from "./MapWrapper.jsx";
import { useOwnPosition } from "../hooks/useOwnPosition.js";
import { RIDE_STATE } from "../hooks/useRide.js";

export default function MapContainer({
  ownUserId,
  userMap,
  focusUserId,
  rideState,
  ridePartner,
  ridePathCoords,
}) {
  const { position: ownPosition, error: gpsError } = useOwnPosition(!!ownUserId);

  const markers = useMemo(() => {
    const result = [];
    userMap.forEach((user, userId) => {
      if (userId === ownUserId)    return;
      if (!user.lastPosition)      return;
      result.push({
        userId,
        lat:   user.lastPosition.lat,
        lng:   user.lastPosition.lng,
        name:  user.name,
        isOwn: false,
      });
    });
    if (ownPosition && ownUserId) {
      result.push({ userId: ownUserId, lat: ownPosition.lat, lng: ownPosition.lng, name: "You", isOwn: true });
    }
    return result;
  }, [userMap, ownPosition, ownUserId]);

  const mapCenter = useMemo(() => {
    if (rideState === RIDE_STATE.ACTIVE && ridePartner?.position) return ridePartner.position;
    if (focusUserId && focusUserId !== ownUserId) {
      const u = userMap.get(focusUserId);
      if (u?.lastPosition) return u.lastPosition;
    }
    if (ownPosition) return { lat: ownPosition.lat, lng: ownPosition.lng };
    return null;
  }, [rideState, ridePartner, focusUserId, ownUserId, userMap, ownPosition]);

  return (
    <div className="relative w-full h-full">
      <MapWrapper
        center={mapCenter}
        zoom={rideState === RIDE_STATE.ACTIVE ? 16 : 15}
        markers={markers}
        ridePath={ridePathCoords}
        ridePartnerId={ridePartner?.userId ?? null}
      />

      {/* User count badge */}
      <div className="absolute top-4 right-4 pointer-events-none
        bg-slate-900/85 backdrop-blur-sm border border-slate-700/60
        rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        <span className="text-slate-500">Users</span>
        <span className="text-white font-bold">{markers.length}</span>
      </div>

      {/* GPS accuracy */}
      {ownPosition?.accuracy != null && (
        <div className="absolute bottom-28 right-4 pointer-events-none
          bg-slate-900/80 backdrop-blur-sm border border-slate-700/50
          rounded-lg px-2 py-1 text-[10px] text-slate-500">
          GPS ±{Math.round(ownPosition.accuracy)}m
        </div>
      )}

      {/* GPS error */}
      {gpsError && (
        <div className="absolute top-16 right-4 max-w-[240px] pointer-events-none
          bg-red-950/90 backdrop-blur-sm border border-red-500/40
          rounded-xl px-3 py-2 text-xs text-red-300">
          ⚠ {gpsError}
        </div>
      )}
    </div>
  );
}

// @version v1-basic

// @version v2-prop-usermap

// @version v1-basic

// @version v2-prop-usermap
