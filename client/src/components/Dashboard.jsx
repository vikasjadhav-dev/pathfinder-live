import { useState, useEffect, useRef } from "react";
import MapContainer from "./MapContainer.jsx";
import UserCard from "./UserCard.jsx";
import ConnectionBadge from "./ConnectionBadge.jsx";
import RidePanel from "./RidePanel.jsx";
import { useRealtimeUsers } from "../hooks/useRealtimeUsers.js";
import { useRide, RIDE_STATE } from "../hooks/useRide.js";
import { useOwnPosition } from "../hooks/useOwnPosition.js";
import SocketService from "../services/SocketService.js";

function getOrCreate(key, factory) {
  const v = sessionStorage.getItem(key);
  if (v) return v;
  const n = factory(); sessionStorage.setItem(key, n); return n;
}
const OWN_USER_ID = getOrCreate("pf_userId", () => crypto.randomUUID());
const OWN_USER_NAME = getOrCreate("pf_userName", () => {
  const adj  = ["Swift","Phantom","Crimson","Neon","Echo","Solar","Storm","Apex","Ghost","Nova"];
  const noun = ["Fox","Hawk","Wolf","Rider","Byte","Pulse","Arrow","Spark","Crest","Beam"];
  return `${adj[~~(Math.random()*adj.length)]} ${noun[~~(Math.random()*noun.length)]}`;
});

export default function Dashboard() {
  const { userMap, connected } = useRealtimeUsers();
  const { position: ownPosition } = useOwnPosition(true);

  // Keep a ref to ownPosition so useRide can read it without re-registering listeners
  const ownPositionRef = useRef(null);
  ownPositionRef.current = ownPosition;

  const ride = useRide(ownPositionRef);

  const [focusUserId, setFocusUserId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [eventLog,    setEventLog]    = useState([]);
  const connectedRef = useRef(false);

  // Connect WebSocket once
  useEffect(() => {
    if (connectedRef.current) return;
    connectedRef.current = true;
    SocketService.connect(OWN_USER_ID, { name: OWN_USER_NAME });
    return () => { setTimeout(() => { if (!connectedRef.current) SocketService.disconnect(); }, 200); };
  }, []);

  // Event log
  useEffect(() => {
    const add = (icon, msg) => {
      const t = new Date().toLocaleTimeString([], { hour:"2-digit", minute:"2-digit", second:"2-digit" });
      setEventLog(p => [{ icon, msg, t, id: Date.now() + Math.random() }, ...p.slice(0, 49)]);
    };
    const subs = [
      SocketService.on("LOCATION_UPDATE",   ({ userId }) => add("📍", `${userMap.get(userId)?.name || userId.slice(0,8)} moved`)),
      SocketService.on("RIDE_REQUEST",      ({ fromName }) => add("🚗", `${fromName} wants to ride`)),
      SocketService.on("RIDE_ACCEPT",       ({ fromName }) => add("✅", `${fromName} accepted`)),
      SocketService.on("RIDE_PARTNER_SEED", () => add("🗺️", "Partner position loaded")),
      SocketService.on("RIDE_CANCEL",       () => add("❌", "Ride cancelled")),
    ];
    return () => subs.forEach(u => u());
  }, [userMap]);

  function handleRide(userId, userName) {
    if (ride.rideState === RIDE_STATE.IDLE)          ride.requestRide(userId, userName);
    else if (ride.ridePartner?.userId === userId)    ride.cancelRide();
  }

  const filteredUsers = Array.from(userMap.entries())
    .filter(([, u]) => (u.name || "").toLowerCase().includes(searchQuery.toLowerCase()));
  const isRideActive = ride.rideState === RIDE_STATE.ACTIVE;

  return (
    <div className="flex h-screen overflow-hidden bg-[#060c18]"
      style={{ fontFamily:"'JetBrains Mono','Fira Code',monospace" }}>

      {/* ── SIDEBAR ─────────────────────────────────────────────────────── */}
      <aside className={`relative flex flex-col shrink-0 transition-all duration-300
          border-r border-slate-800/60
          ${sidebarOpen ? "w-[300px]" : "w-0 overflow-hidden"}`}
        style={{ background:"linear-gradient(180deg,#0d1628 0%,#080f1e 100%)" }}>

        <div className="flex flex-col h-full p-4 min-w-[300px]">
          {/* Brand */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ background:"linear-gradient(135deg,#3B82F6,#6366F1)" }}>
                  <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/>
                  </svg>
                </div>
                <div>
                  <h1 className="text-sm font-bold text-white tracking-[0.12em]">PATHFINDER</h1>
                  <p className="text-[9px] text-slate-500 tracking-[0.2em] -mt-0.5">LIVE TRACKING</p>
                </div>
              </div>
              <ConnectionBadge connected={connected} transport="WS" />
            </div>
            {/* Own identity */}
            <div className="rounded-xl p-3 border border-slate-700/40 bg-slate-800/20">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white"
                  style={{ background:"linear-gradient(135deg,#3B82F6,#1D4ED8)" }}>
                  {OWN_USER_NAME.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-blue-300 truncate">{OWN_USER_NAME}</p>
                  <p className="text-[9px] text-slate-600 font-mono truncate">
                    {ownPosition
                      ? `${ownPosition.lat.toFixed(5)}, ${ownPosition.lng.toFixed(5)}`
                      : "Acquiring GPS…"}
                  </p>
                </div>
                <span className={`w-2 h-2 rounded-full shrink-0 ${ownPosition ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
              </div>
            </div>
          </div>

          {/* Active ride banner */}
          {isRideActive && ride.ridePartner && (
            <div className="mb-3 rounded-xl p-3 border border-emerald-500/25 bg-emerald-500/5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs text-emerald-400 font-semibold">Active Ride</span>
                </div>
                <button onClick={ride.cancelRide} className="text-[10px] text-red-400 hover:text-red-300">End</button>
              </div>
              <p className="text-xs text-slate-300 mt-1 truncate">📍 {ride.ridePartner.name}</p>
              {ride.eta != null && <p className="text-[10px] text-emerald-400 mt-0.5">ETA ~{ride.eta} min</p>}
            </div>
          )}

          {/* Search */}
          <div className="relative mb-3">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500"
              fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
            </svg>
            <input type="text" placeholder="Search users…" value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-slate-800/40 border border-slate-700/50 rounded-lg
                pl-8 pr-3 py-2 text-xs text-slate-200 placeholder-slate-600
                outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition"/>
          </div>

          {/* Users header */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] text-slate-500 uppercase tracking-[0.15em]">Users Online</span>
            <span className="text-[9px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/20">
              {userMap.size} online
            </span>
          </div>

          {/* User list */}
          <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5
            scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
            {filteredUsers.length === 0 ? (
              <div className="text-center py-10">
                <div className="w-10 h-10 rounded-full bg-slate-800/60 mx-auto mb-3 flex items-center justify-center">
                  <svg className="w-5 h-5 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
                  </svg>
                </div>
                <p className="text-xs text-slate-600">No users online</p>
                <p className="text-[10px] text-slate-700 mt-1">Open another browser tab</p>
              </div>
            ) : filteredUsers.map(([userId, user]) => (
              <UserCard
                key={userId}
                user={{ ...user, userId }}
                isOwn={userId === OWN_USER_ID}
                rideState={ride.rideState}
                ridePartner={ride.ridePartner}
                onClick={() => setFocusUserId(p => p === userId ? null : userId)}
                onRide={() => handleRide(userId, user.name)}
              />
            ))}
          </div>

          {/* Event log */}
          <div className="mt-3 pt-3 border-t border-slate-800/80">
            <p className="text-[9px] text-slate-600 uppercase tracking-[0.15em] mb-1.5">Event Log</p>
            <div className="h-[68px] overflow-y-auto space-y-0.5 scrollbar-thin scrollbar-thumb-slate-800">
              {eventLog.length === 0
                ? <p className="text-[10px] text-slate-700">No events yet…</p>
                : eventLog.map(e => (
                  <div key={e.id} className="flex gap-2 text-[10px]">
                    <span className="text-slate-700 shrink-0">{e.t}</span>
                    <span className="text-slate-400 truncate">{e.icon} {e.msg}</span>
                  </div>
                ))}
            </div>
          </div>

          <div className="mt-2 pt-2 border-t border-slate-800/60 flex justify-between">
            <span className="text-[9px] text-slate-700">PathFinder Live v5</span>
            <span className="text-[9px] text-slate-700">Native WebSocket</span>
          </div>
        </div>
      </aside>

      {/* ── MAP ─────────────────────────────────────────────────────────── */}
      <main className="relative flex-1 overflow-hidden">
        <button onClick={() => setSidebarOpen(v => !v)}
          className="absolute top-4 left-4 z-10 w-9 h-9 rounded-xl
            bg-slate-900/90 backdrop-blur-sm border border-slate-700
            text-slate-300 hover:text-white hover:bg-slate-800
            transition flex items-center justify-center shadow-xl">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d={sidebarOpen ? "M15 19l-7-7 7-7" : "M9 5l7 7-7 7"}/>
          </svg>
        </button>

        {focusUserId && focusUserId !== OWN_USER_ID && !isRideActive && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10
            bg-slate-900/90 backdrop-blur-sm border border-blue-500/30
            rounded-xl px-4 py-2 flex items-center gap-3 text-xs shadow-lg">
            <span className="text-blue-400 font-semibold">Viewing: {userMap.get(focusUserId)?.name}</span>
            <button onClick={() => setFocusUserId(null)} className="text-slate-500 hover:text-red-400">✕</button>
          </div>
        )}

        <MapContainer
          ownUserId={OWN_USER_ID}
          userMap={userMap}
          focusUserId={focusUserId}
          rideState={ride.rideState}
          ridePartner={ride.ridePartner}
          ridePathCoords={ride.ridePathCoords}
        />

        <RidePanel
          rideState={ride.rideState}
          ridePartner={ride.ridePartner}
          incomingRequest={ride.incomingRequest}
          eta={ride.eta}
          ownPosition={ownPosition}
          onAccept={ride.acceptRide}
          onDecline={ride.declineRide}
          onCancel={ride.cancelRide}
        />
      </main>
    </div>
  );
}

// @version v1-layout

// @version v2-pass-usermap

// @version v1-layout

// @version v2-pass-usermap
