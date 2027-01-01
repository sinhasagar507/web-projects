import { TOTAL } from "./config.js";

export function registerSocketHandlers(io, { store, limiter, auth, getIp }) {
  // fetchSockets() goes through the adapter, so in Redis mode it counts every server
  async function broadcastPresence() {
    try {
      const sockets = await io.fetchSockets();
      io.emit("presence", sockets.length);
    } catch (err) {
      console.error("presence failed:", err.message);
    }
  }

  // Runs once per connection, before "connection": work out who is on the line.
  io.use(async (socket, next) => {
    const user = await auth.getUser(socket.handshake.headers.cookie);
    socket.data.canToggle = !auth.enabled || user !== null;
    // Stays the same across tabs and servers, unlike socket.id
    socket.data.limitKey = user ? `user:${user.id}` : `ip:${getIp(socket.request)}`;
    next();
  });

  // Runs once per new connection (each tab, refresh or reconnect).
  io.on("connection", async (socket) => {
    // Runs each time this client ticks a box. `ack` is the client's callback.
    socket.on("toggle", async (payload, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const { index, checked } = payload ?? {};

      // 1. Never trust client input
      if (!Number.isInteger(index) || index < 0 || index >= TOTAL || typeof checked !== "boolean") {
        return reply({ ok: false, reason: "invalid" });
      }
      // 2. Anonymous users are read-only when login is on
      if (!socket.data.canToggle) return reply({ ok: false, reason: "login_required" });

      try {
        // 3. Too fast?
        if (!(await limiter.take(`toggle:${socket.data.limitKey}`))) {
          return reply({ ok: false, reason: "rate_limited" });
        }
        // 4. Save before announcing, because the save can fail
        await store.set(index, checked);
      } catch (err) {
        console.error("toggle failed:", err.message);
        return reply({ ok: false, reason: "server_error" });
      }

      // 5. Everyone except the sender, who already applied it optimistically
      socket.broadcast.emit("toggled", { index, checked });
      reply({ ok: true });
    });

    socket.on("disconnect", broadcastPresence);

    // Listeners are registered first, so a toggle sent during this await is not lost
    try {
      socket.emit("init", await store.getSnapshot());
    } catch (err) {
      console.error("snapshot failed:", err.message);
      // Closing the transport (not socket.disconnect()) makes the client retry by itself
      return socket.conn.close();
    }
    broadcastPresence();
  });
}
