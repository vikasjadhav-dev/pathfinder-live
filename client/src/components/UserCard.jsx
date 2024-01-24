/**
 * UserCard.jsx — v3
 * ──────────────────
 * A user is "online" if and only if they are in the userMap.
 * No isStale flag — the server removes users on disconnect.
 * The Ride button is always visible for online non-own users when idle.
 */
import { RIDE_STATE } from "../hooks/useRide.js";

export default function UserCard({ user, isOwn, rideState, ridePartner, onClick, onRide }) {
  const { name, lastPosition } = user;

  const isRiding     = rideState === RIDE_STATE.ACTIVE     && ridePartner?.userId === user.userId;
  const isRequesting = rideState === RIDE_STATE.REQUESTING && ridePartner?.userId === user.userId;
  const canRide      = !isOwn && rideState === RIDE_STATE.IDLE;
  const isMyPartner  = !isOwn && (isRiding || isRequesting);

  return (
    <div className={`
      w-full flex items-center gap-3 p-3 rounded-xl transition-all duration-200 group
      ${isRiding     ? "ring-1 ring-emerald-500/40 bg-emerald-500/5" : ""}
      ${isRequesting ? "ring-1 ring-amber-400/40 bg-amber-500/5"     : ""}
      ${isOwn        ? "ring-1 ring-blue-400/30 bg-blue-500/5"       : "hover:bg-white/[0.05]"}
    `}>

      <button onClick={onClick} className="relative shrink-0">
        <div className={`
          w-10 h-10 rounded-full flex items-center justify-center
          text-sm font-bold text-white shadow-lg transition-transform group-hover:scale-105
          ${isOwn    ? "bg-gradient-to-br from-blue-500 to-blue-700"
          : isRiding ? "bg-gradient-to-br from-emerald-500 to-teal-600"
          :            "bg-gradient-to-br from-violet-500 to-indigo-700"}
        `}>
          {(name || "?").charAt(0).toUpperCase()}
        </div>
        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-slate-900 bg-emerald-400 animate-pulse" />
      </button>

      <button onClick={onClick} className="flex-1 min-w-0 text-left">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-sm font-semibold text-slate-100 truncate">{name}</span>
          {isOwn     && <span className="text-[10px] bg-blue-500/30    text-blue-300    px-1.5 py-0.5 rounded-full shrink-0">YOU</span>}
          {isRiding  && <span className="text-[10px] bg-emerald-500/30 text-emerald-300 px-1.5 py-0.5 rounded-full shrink-0 animate-pulse">LIVE</span>}
        </div>
        <p className="text-xs text-slate-400 truncate mt-0.5 font-mono">
          {lastPosition
            ? `${lastPosition.lat.toFixed(4)}, ${lastPosition.lng.toFixed(4)}`
            : "Waiting for GPS…"}
        </p>
      </button>

      <div className="shrink-0 flex flex-col items-end gap-1.5">
        <span className="text-[10px] font-medium text-emerald-400">
          {isRiding ? "Riding" : "Online"}
        </span>

        {!isOwn && (
          canRide ? (
            <button
              onClick={(e) => { e.stopPropagation(); onRide(); }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg
                bg-blue-600/20 border border-blue-500/30 text-blue-300
                text-[10px] font-semibold
                hover:bg-blue-600/40 hover:text-white transition-all active:scale-95"
            >
              <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
              </svg>
              Ride
            </button>
          ) : isMyPartner ? (
            <button
              onClick={(e) => { e.stopPropagation(); onRide(); }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg
                bg-red-500/20 border border-red-500/30 text-red-400
                text-[10px] font-semibold
                hover:bg-red-500/30 transition-all active:scale-95"
            >
              End
            </button>
          ) : (
            <span className="text-[10px] text-slate-600">Busy</span>
          )
        )}
      </div>
    </div>
  );
}

// @version v1-basic

// @version v2-no-stale

// @version v1-basic

// @version v2-no-stale
