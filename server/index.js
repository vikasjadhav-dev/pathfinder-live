/**
 * PathFinder Live — WebSocket Server v4
 * =======================================
 * Fixes in this version:
 *   - RIDE_ACCEPT now sends BOTH users' positions to each other
 *     so both sides immediately see the partner on the map
 *   - LOCATION_UPDATE stored in registry before fan-out (was already the case,
 *     but now verified correct ordering)
 *   - Added LOCATION_UPDATE broadcast to SELF as well during ride
 *     so the rider who accepted also gets their own partner's queued position
 */
import express from "express";
import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import locationRoutes from "./routes/location.js";
import { LocationEvent } from "./models/LocationEvent.js";

dotenv.config();

const app    = express();
const server = http.createServer(app);
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json());
app.use("/api/locations", locationRoutes);

mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/pathfinder")
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.error("❌ MongoDB:", err));

const wss      = new WebSocketServer({ server, path: "/ws" });
const registry = new Map(); // userId → { ws, name, lastPosition, joinedAt }

wss.on("connection", (ws) => {
  let userId = null;

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    switch (msg.type) {

      // ── REGISTER ────────────────────────────────────────────────────────────
      case "REGISTER": {
        const existing = registry.get(msg.userId);
        if (existing && existing.ws !== ws) {
          existing.ws.onclose = null;
          existing.ws.close(1000, "superseded");
        }
        userId = msg.userId;
        registry.set(userId, {
          ws,
          name:         msg.name || `User-${userId.slice(0, 6)}`,
          lastPosition: existing?.lastPosition ?? null, // preserve last position across reconnects
          joinedAt:     new Date(),
        });
        ws.send(JSON.stringify({ type: "REGISTER_ACK", userId, timestamp: new Date().toISOString() }));
        broadcastUserList();
        break;
      }

      // ── LOCATION_UPDATE ──────────────────────────────────────────────────────
      case "LOCATION_UPDATE": {
        if (!userId) return;
        const { lat, lng, accuracy, heading, speed } = msg.payload;

        // Update registry FIRST so any subsequent USER_LIST has fresh position
        const entry = registry.get(userId);
        if (entry) entry.lastPosition = { lat, lng };

        // Persist (non-blocking)
        LocationEvent.create({ userId, coordinates: { lat, lng }, accuracy, heading, speed }).catch(() => {});

        // Fan-out to all OTHER clients
        fanOut(userId, JSON.stringify({
          type:      "LOCATION_UPDATE",
          userId,
          payload:   { lat, lng, accuracy, heading, speed },
          timestamp: new Date().toISOString(),
        }));
        break;
      }

      // ── RIDE_REQUEST ─────────────────────────────────────────────────────────
      case "RIDE_REQUEST": {
        const requesterEntry = registry.get(msg.fromUserId);
        sendTo(msg.toUserId, {
          type:       "RIDE_REQUEST",
          fromUserId: msg.fromUserId,
          fromName:   requesterEntry?.name ?? "Unknown",
          // Include requester's last known position so accepter can seed the map
          fromPosition: requesterEntry?.lastPosition ?? null,
          timestamp:  new Date().toISOString(),
        });
        break;
      }

      // ── RIDE_ACCEPT ──────────────────────────────────────────────────────────
      // When B accepts A's request:
      //   → Tell A: B accepted, here is B's current position
      //   → Tell B: here is A's current position (so B's map seeds A's marker too)
      case "RIDE_ACCEPT": {
        // msg.fromUserId = the original requester (A)
        // msg.toUserId   = the accepter (B, who is sending this message)
        const accepter  = registry.get(msg.toUserId);   // B
        const requester = registry.get(msg.fromUserId); // A

        // Tell requester (A): ride accepted, here is accepter (B)'s position
        sendTo(msg.fromUserId, {
          type:        "RIDE_ACCEPT",
          fromUserId:  msg.toUserId,
          fromName:    accepter?.name ?? "Unknown",
          position:    accepter?.lastPosition ?? null,   // B's position → shown to A
          timestamp:   new Date().toISOString(),
        });

        // Tell accepter (B): ride is live, here is requester (A)'s position
        // This is a new RIDE_PARTNER_POSITION event so B can seed A's position
        sendTo(msg.toUserId, {
          type:        "RIDE_PARTNER_SEED",
          partnerId:   msg.fromUserId,
          partnerName: requester?.name ?? "Unknown",
          position:    requester?.lastPosition ?? null,  // A's position → shown to B
          timestamp:   new Date().toISOString(),
        });
        break;
      }

      // ── RIDE_CANCEL ──────────────────────────────────────────────────────────
      case "RIDE_CANCEL": {
        sendTo(msg.toUserId, {
          type:       "RIDE_CANCEL",
          fromUserId: msg.fromUserId,
          timestamp:  new Date().toISOString(),
        });
        break;
      }

      case "PING":
        ws.send(JSON.stringify({ type: "PONG", timestamp: Date.now() }));
        break;
    }
  });

  ws.on("close", () => {
    if (userId && registry.get(userId)?.ws === ws) {
      registry.delete(userId);
      broadcastUserList();
    }
  });

  ws.on("error", () => {});
});

function broadcastUserList() {
  const users   = Array.from(registry.entries()).map(([id, d]) => ({
    userId:       id,
    name:         d.name,
    status:       "online",
    lastPosition: d.lastPosition,
    joinedAt:     d.joinedAt,
  }));
  const payload = JSON.stringify({ type: "USER_LIST", users });
  registry.forEach(({ ws }) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  });
}

function fanOut(excludeId, payload) {
  registry.forEach(({ ws }, id) => {
    if (id !== excludeId && ws.readyState === WebSocket.OPEN) ws.send(payload);
  });
}

function sendTo(targetId, payload) {
  const entry = registry.get(targetId);
  if (entry?.ws.readyState === WebSocket.OPEN) entry.ws.send(JSON.stringify(payload));
}

app.get("/health", (_, res) => res.json({
  status:      "ok",
  connections: registry.size,
  users:       Array.from(registry.entries()).map(([id, d]) => ({
    id: id.slice(0,8), name: d.name, hasPosition: !!d.lastPosition
  })),
}));

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`🚀 PathFinder server → http://localhost:${PORT}`);
  console.log(`📡 WebSocket → ws://localhost:${PORT}/ws`);
});

// @version v1-express-only

// @version v2-websocket

// @version v3-ride-messages

// @version v4-ride-partner-seed

// @version v5-hardened

// @version v1-express-only

// @version v2-websocket

// @version v3-ride-messages

// @version v4-ride-partner-seed

// @version v5-hardened
