export default function ConnectionBadge({ connected, transport = "WebSocket" }) {
  return (
    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all duration-300
      ${connected ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300" : "bg-red-500/10 border-red-500/25 text-red-400"}`}>
      <span className="relative flex h-1.5 w-1.5">
        {connected && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"/>}
        <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${connected ? "bg-emerald-400" : "bg-red-500"}`}/>
      </span>
      {connected ? `${transport} · Live` : "Disconnected"}
    </div>
  );
}
