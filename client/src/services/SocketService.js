/**
 * SocketService.js — v5
 * ======================
 *
 * CRITICAL FIX — GPS fires before WebSocket is ready:
 * ─────────────────────────────────────────────────────
 * Problem: useOwnPosition starts GPS immediately. GPS fires within ~100ms.
 * WebSocket connection + REGISTER handshake takes ~200-500ms.
 * Result: sendLocation() is called when ws.readyState !== OPEN → silently dropped.
 * Server never stores lastPosition for this user.
 * When User B joins, USER_LIST has lastPosition: null for User A.
 *
 * Fix: _locationQueue buffer.
 *   - While not yet registered: push {lat,lng,meta} into _locationQueue
 *   - On REGISTER_ACK received: flush the queue (send the last queued position)
 *   - After that: send directly as normal
 *
 * We only flush the LAST queued position (most recent GPS fix), not all of them.
 */

const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:4000/ws";

class NativeWebSocketService {
  constructor() {
    this.ws               = null;
    this.userId           = null;
    this.userMeta         = {};
    this.listeners        = new Map();
    this.reconnectDelay   = 2000;
    this.reconnectAttempts= 0;
    this.maxReconnects    = 8;
    this._heartbeatInterval = null;
    this._reconnectTimer  = null;
    this._isIntentionalClose = false;
    this._reconnecting    = false;
    this._connected       = false;
    this._registered      = false;   // true after REGISTER_ACK received
    this._locationQueue   = null;    // holds the latest pending location {lat,lng,meta}
  }

  connect(userId, userMeta = {}) {
    if (this._connected && this.userId === userId) return;
    this.userId   = userId;
    this.userMeta = userMeta;
    this._isIntentionalClose = false;
    this._registered = false;
    this._open();
  }

  /**
   * sendLocation — safe to call at ANY time, even before WS is open.
   * If not yet registered, queues the position. On REGISTER_ACK, flushes.
   */
  sendLocation(lat, lng, meta = {}) {
    if (!this._registered) {
      // Buffer the latest position — overwrite any older queued value
      this._locationQueue = { lat, lng, meta };
      return;
    }
    this._send({ type: "LOCATION_UPDATE", payload: { lat, lng, ...meta } });
  }

  requestRide(targetUserId) {
    this._send({ type: "RIDE_REQUEST", fromUserId: this.userId, toUserId: targetUserId });
  }

  acceptRide(fromUserId) {
    this._send({ type: "RIDE_ACCEPT", fromUserId, toUserId: this.userId });
  }

  cancelRide(otherUserId) {
    this._send({ type: "RIDE_CANCEL", fromUserId: this.userId, toUserId: otherUserId });
  }

  on(event, callback) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    this.listeners.get(event)?.delete(callback);
  }

  disconnect() {
    this._isIntentionalClose = true;
    this._registered = false;
    this._clearHeartbeat();
    this._clearReconnectTimer();
    this._connected = false;
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close(1000, "client_disconnect");
      this.ws = null;
    }
  }

  get isConnected() { return this._connected; }

  _open() {
    if (this.ws && (
      this.ws.readyState === WebSocket.CONNECTING ||
      this.ws.readyState === WebSocket.OPEN
    )) return;

    this.ws = new WebSocket(WS_URL);

    this.ws.onopen = () => {
      this._connected      = true;
      this._reconnecting   = false;
      this.reconnectAttempts = 0;
      this.reconnectDelay  = 2000;

      // Send REGISTER — _registered stays false until ACK arrives
      this._send({ type: "REGISTER", userId: this.userId, ...this.userMeta });

      this._clearHeartbeat();
      this._heartbeatInterval = setInterval(() => {
        if (this.ws?.readyState === WebSocket.OPEN) this._send({ type: "PING" });
      }, 25000);

      this._emit("connect", { userId: this.userId });
    };

    this.ws.onmessage = ({ data }) => {
      let msg;
      try { msg = JSON.parse(data); } catch { return; }

      // ── REGISTER_ACK: now we are fully registered ─────────────────────
      if (msg.type === "REGISTER_ACK") {
        this._registered = true;

        // Flush the queued location (the GPS fix that arrived before WS was ready)
        if (this._locationQueue) {
          const { lat, lng, meta } = this._locationQueue;
          this._locationQueue = null;
          // Small delay so server processes REGISTER before LOCATION_UPDATE
          setTimeout(() => {
            this._send({ type: "LOCATION_UPDATE", payload: { lat, lng, ...meta } });
          }, 50);
        }
      }

      this._emit(msg.type, msg);
    };

    this.ws.onclose = (e) => {
      this._connected  = false;
      this._registered = false;
      this._clearHeartbeat();
      this._emit("disconnect", { code: e.code });
      if (!this._isIntentionalClose) this._scheduleReconnect();
    };

    this.ws.onerror = () => { this._emit("error", {}); };
  }

  _scheduleReconnect() {
    if (this._reconnecting) return;
    if (this.reconnectAttempts >= this.maxReconnects) {
      this._emit("max_reconnects", {});
      return;
    }
    this._reconnecting = true;
    this.reconnectAttempts++;
    const delay = Math.min(this.reconnectDelay * this.reconnectAttempts, 15000);
    this._reconnectTimer = setTimeout(() => {
      this._reconnecting = false;
      if (!this._isIntentionalClose) this._open();
    }, delay);
  }

  _clearHeartbeat() { clearInterval(this._heartbeatInterval); this._heartbeatInterval = null; }
  _clearReconnectTimer() { clearTimeout(this._reconnectTimer); this._reconnectTimer = null; this._reconnecting = false; }

  _send(payload) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  _emit(event, data) {
    this.listeners.get(event)?.forEach(cb => { try { cb(data); } catch(e) { console.error(e); } });
  }
}

export const SocketService = new NativeWebSocketService();
export default SocketService;

// @version v1-three-transports

// @version v2-reconnect-fix

// @version v3-location-queue

// @version v1-three-transports

// @version v2-reconnect-fix

// @version v3-location-queue
