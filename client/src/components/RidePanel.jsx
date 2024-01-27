/**
 * RidePanel.jsx — v4
 * ===================
 * Professional Zomato/Uber-style bottom sheet.
 * Four states: WAITING (incoming) | REQUESTING | ACTIVE | IDLE (null)
 *
 * FIXES:
 * - Shows partner coordinates immediately when position is seeded
 * - ETA display with distance calculation
 * - Better "connecting" state while waiting for first GPS fix
 * - Smooth entrance animation
 * - Distance display in km/m
 */
import { useMemo } from "react";
import { RIDE_STATE } from "../hooks/useRide.js";

function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function formatDistance(m) {
  if (m == null || isNaN(m)) return null;
  return m >= 1000 ? `${(m/1000).toFixed(2)} km` : `${Math.round(m)} m`;
}

export default function RidePanel({
  rideState, ridePartner, incomingRequest, eta,
  onAccept, onDecline, onCancel,
  ownPosition,      // passed from Dashboard so we can compute distance-to-partner
}) {
  const partnerPos = ridePartner?.position ?? null;
  const hasPosition = !!partnerPos;

  const distanceToPartner = useMemo(() => {
    if (!ownPosition || !partnerPos) return null;
    return haversineM(ownPosition.lat, ownPosition.lng, partnerPos.lat, partnerPos.lng);
  }, [ownPosition, partnerPos]);

  if (rideState === RIDE_STATE.IDLE) return null;

  // ── INCOMING REQUEST ──────────────────────────────────────────────────────
  if (rideState === RIDE_STATE.WAITING && incomingRequest) {
    return (
      <Panel width={360}>
        {/* Gradient header bar */}
        <div className="h-1 w-full bg-gradient-to-r from-violet-500 via-blue-500 to-cyan-400" />
        <div className="p-5">
          {/* Caller info */}
          <div className="flex items-center gap-3 mb-4">
            <div className="relative">
              <Avatar name={incomingRequest.fromName} color="from-violet-500 to-indigo-600" size="lg" />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-400 rounded-full
                border-2 border-slate-900 animate-pulse" />
            </div>
            <div>
              <p className="text-[10px] text-slate-400 uppercase tracking-widest mb-0.5">
                Incoming Ride Request
              </p>
              <p className="text-white font-bold text-base leading-tight">
                {incomingRequest.fromName}
              </p>
              {incomingRequest.fromPosition && (
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                  {incomingRequest.fromPosition.lat.toFixed(4)}, {incomingRequest.fromPosition.lng.toFixed(4)}
                </p>
              )}
            </div>
          </div>

          <p className="text-slate-400 text-xs mb-5 leading-relaxed">
            wants to share live location with you. You'll see each other's
            movements in real time on the map.
          </p>

          <div className="flex gap-2">
            <button onClick={onDecline}
              className="flex-1 py-3 rounded-xl border border-slate-600 text-slate-300
                text-sm font-medium hover:bg-slate-800 hover:border-slate-500
                transition-all active:scale-95">
              Decline
            </button>
            <button onClick={onAccept}
              className="flex-[2] py-3 px-5 rounded-xl text-white text-sm font-semibold
                shadow-lg shadow-blue-500/20 transition-all active:scale-95
                bg-gradient-to-r from-blue-600 to-indigo-600
                hover:from-blue-500 hover:to-indigo-500">
              Accept Ride ✓
            </button>
          </div>
        </div>
      </Panel>
    );
  }

  // ── REQUESTING (we sent a request) ────────────────────────────────────────
  if (rideState === RIDE_STATE.REQUESTING) {
    return (
      <Panel width={320}>
        <div className="h-1 w-full overflow-hidden bg-slate-700 rounded-t-2xl">
          <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 animate-[shrink_20s_linear_forwards]"
            style={{ animation: "progress 20s linear forwards" }} />
        </div>
        <div className="p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="relative w-10 h-10 shrink-0">
              {/* Pulsing ring */}
              <div className="absolute inset-0 rounded-full border-2 border-amber-400/40 animate-ping" />
              <div className="w-10 h-10 rounded-full border-2 border-amber-400/60
                flex items-center justify-center bg-amber-400/10">
                <div className="w-3 h-3 rounded-full bg-amber-400 animate-pulse" />
              </div>
            </div>
            <div>
              <p className="text-[10px] text-amber-400 uppercase tracking-widest">Sending Request</p>
              <p className="text-white font-semibold">{ridePartner?.name}</p>
            </div>
          </div>
          <p className="text-slate-500 text-xs mb-4">
            Waiting for {ridePartner?.name} to accept…
          </p>
          <button onClick={onCancel}
            className="w-full py-2.5 rounded-xl border border-red-500/30 text-red-400
              text-sm font-medium hover:bg-red-500/10 transition-all active:scale-95">
            Cancel Request
          </button>
        </div>
      </Panel>
    );
  }

  // ── ACTIVE RIDE ───────────────────────────────────────────────────────────
  if (rideState === RIDE_STATE.ACTIVE && ridePartner) {
    return (
      <Panel width={380}>
        {/* Live animated bar */}
        <div className="h-1.5 w-full relative overflow-hidden rounded-t-2xl">
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-600 via-teal-400 to-emerald-600
            animate-[pulse_2s_ease-in-out_infinite]" />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent
            animate-[shimmer_2.5s_linear_infinite]" />
        </div>

        <div className="p-4">
          {/* Header */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <Avatar name={ridePartner.name} color="from-emerald-500 to-teal-600" size="md" glow />
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5
                  bg-emerald-400 rounded-full border-2 border-slate-900 animate-pulse" />
              </div>
              <div>
                <p className="text-white font-bold text-sm">{ridePartner.name}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-emerald-400 text-[11px] font-medium tracking-wide">
                    {hasPosition ? "Live Tracking" : "Connecting…"}
                  </span>
                </div>
              </div>
            </div>

            <button onClick={onCancel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl
                bg-red-500/10 border border-red-500/25 text-red-400
                text-[11px] font-semibold
                hover:bg-red-500/20 hover:border-red-500/40
                transition-all active:scale-95">
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5}
                  d="M6 18L18 6M6 6l12 12"/>
              </svg>
              End Ride
            </button>
          </div>

          {/* Stats grid */}
          <div className="grid grid-cols-3 gap-2 mb-3">
            <StatCard
              icon="📍"
              label="Position"
              value={hasPosition
                ? `${partnerPos.lat.toFixed(3)}°`
                : "Locating"}
              subValue={hasPosition ? `${partnerPos.lng.toFixed(3)}°` : null}
              live={hasPosition}
            />
            <StatCard
              icon="📏"
              label="Distance"
              value={formatDistance(distanceToPartner) ?? (hasPosition ? "Calc…" : "—")}
              live={hasPosition}
            />
            <StatCard
              icon="⏱"
              label="ETA"
              value={eta != null ? `~${eta} min` : (hasPosition ? "Calc…" : "—")}
              live={eta != null}
            />
          </div>

          {/* Coordinate bar */}
          {hasPosition ? (
            <div className="flex items-center gap-2 bg-slate-800/50 border border-slate-700/40
              rounded-xl px-3 py-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="text-[11px] text-slate-300 font-mono flex-1 truncate">
                {partnerPos.lat.toFixed(6)}, {partnerPos.lng.toFixed(6)}
              </span>
              <span className="text-[10px] text-slate-600 shrink-0">GPS</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 bg-slate-800/30 border border-slate-700/30
              rounded-xl px-3 py-2">
              <div className="flex gap-0.5">
                {[0,1,2].map(i => (
                  <div key={i} className="w-1.5 h-1.5 rounded-full bg-slate-600 animate-bounce"
                    style={{ animationDelay: `${i * 150}ms` }} />
                ))}
              </div>
              <span className="text-[11px] text-slate-500">Waiting for partner's GPS signal…</span>
            </div>
          )}
        </div>
      </Panel>
    );
  }

  return null;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function Panel({ children, width }) {
  return (
    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 animate-slide-up"
      style={{ width: `${width}px`, maxWidth: "calc(100vw - 32px)" }}>
      <div className="bg-[#0d1628]/97 backdrop-blur-2xl border border-slate-700/50
        rounded-2xl overflow-hidden shadow-2xl shadow-black/70
        ring-1 ring-white/[0.04]">
        {children}
      </div>
    </div>
  );
}

function Avatar({ name, color, size = "md", glow = false }) {
  const sizes = { sm: "w-8 h-8 text-xs", md: "w-10 h-10 text-sm", lg: "w-12 h-12 text-base" };
  return (
    <div className={`${sizes[size]} rounded-full flex items-center justify-center
      font-bold text-white bg-gradient-to-br ${color}
      ${glow ? "shadow-lg shadow-emerald-500/25" : ""}`}>
      {(name || "?").charAt(0).toUpperCase()}
    </div>
  );
}

function StatCard({ icon, label, value, subValue, live }) {
  return (
    <div className="bg-slate-800/50 border border-slate-700/30 rounded-xl p-2.5 text-center">
      <span className="text-sm">{icon}</span>
      <p className={`text-xs font-bold mt-1 leading-tight truncate
        ${live ? "text-emerald-300" : "text-slate-400"}`}>
        {value}
      </p>
      {subValue && (
        <p className="text-[10px] text-slate-500 leading-tight truncate">{subValue}</p>
      )}
      <p className="text-[9px] text-slate-600 mt-1 uppercase tracking-wide">{label}</p>
    </div>
  );
}

// @version v1-basic-states

// @version v2-coordinates-display

// @version v1-basic-states

// @version v2-coordinates-display
