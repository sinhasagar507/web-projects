import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "socket.io";
import { createAuth } from "./src/auth.js";
import { clientIp } from "./src/clientIp.js";
import { HTTP_RATE_LIMIT, RATE_LIMIT } from "./src/config.js";
import { createRateLimiter } from "./src/rateLimit.js";
import { registerSocketHandlers } from "./src/socket.js";
import { createMemoryStore } from "./src/state/memoryStore.js";

const PORT = Number(process.env.PORT) || 3000;
const BACKEND = process.env.STATE_BACKEND || "memory";
// Render sets RENDER_EXTERNAL_URL by itself: https://render.com/docs/environment-variables
const BASE_URL = process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
const TRUSTED_HOPS = Number(process.env.TRUST_PROXY_HOPS) || 0;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const getIp = (req) => clientIp(req.headers, req.socket.remoteAddress, TRUSTED_HOPS);
const auth = createAuth(process.env, BASE_URL);

const app = express();
const httpServer = http.createServer(app);

// Socket.IO attaches to the same HTTP server and handles the Upgrade request
const io = new Server(httpServer, {
  maxHttpBufferSize: 10_000, // clients only ever send tiny messages
  // Browsers do not apply CORS to WebSockets, so refuse pages from other sites here
  allowRequest: (req, callback) => {
    const { origin, host } = req.headers;
    callback(null, !origin || URL.parse(origin)?.host === host);
  },
});

let store, toggleLimiter, httpLimiter;
let ping = async () => {};
let closeState = () => {};

if (BACKEND === "redis") {
  const { Redis } = await import("ioredis");
  const { createAdapter } = await import("@socket.io/redis-adapter");
  const { createRedisStore } = await import("./src/state/redisStore.js");
  const { createRedisRateLimiter } = await import("./src/state/redisRateLimit.js");

  // The adapter does not catch failed commands, and one would stop the process.
  // null = its commands wait until Redis is back instead of failing.
  const pubClient = new Redis(process.env.REDIS_URL || "redis://localhost:6379", { maxRetriesPerRequest: null });
  // Pub/sub gets its own listening connection, separate from normal commands
  const subClient = pubClient.duplicate();
  // Fail a command quickly when Redis is down, instead of leaving users waiting
  const dataClient = pubClient.duplicate({ maxRetriesPerRequest: 2 });
  const clients = { pub: pubClient, sub: subClient, data: dataClient };
  for (const [name, redis] of Object.entries(clients)) {
    let up = true; // log each outage once, not every retry
    redis.on("ready", () => (up = true));
    redis.on("error", (err) => console.error(`redis ${name}:`, err.message || err.code));
    // Some refusals close the connection without an error, so say which host it was
    redis.on("close", () => {
      if (up) console.error(`redis ${name}: connection closed by ${redis.options.host}:${redis.options.port}`);
      up = false;
    });
  }

  // Adapter relays io.emit / broadcast to every server via Redis pub/sub
  io.adapter(createAdapter(pubClient, subClient));
  store = createRedisStore(dataClient);
  toggleLimiter = createRedisRateLimiter(dataClient, RATE_LIMIT);
  httpLimiter = createRedisRateLimiter(dataClient, HTTP_RATE_LIMIT);
  ping = () => dataClient.ping();
  closeState = () => Object.values(clients).forEach((redis) => redis.disconnect());
} else {
  store = createMemoryStore();
  toggleLimiter = createRateLimiter(RATE_LIMIT);
  httpLimiter = createRateLimiter(HTTP_RATE_LIMIT);
}

// Before the limiter, so the host's health checks are never rejected
app.get("/health", async (req, res) => {
  try {
    await ping();
    res.json({ ok: true, backend: BACKEND });
  } catch {
    res.status(503).json({ ok: false, backend: BACKEND });
  }
});

app.use(async (req, res, next) => {
  try {
    if (!(await httpLimiter.take(`http:${getIp(req)}`))) return res.status(429).send("Too many requests");
  } catch (err) {
    console.error("http limiter failed:", err.message); // still serve the page
  }
  next();
});
app.use(auth.router);
app.use(express.static(path.join(__dirname, "public")));

registerSocketHandlers(io, { store, limiter: toggleLimiter, auth, getIp });

httpServer.listen(PORT, () => {
  console.log(`${BASE_URL}  (state: ${store.name}, login: ${auth.enabled ? "on" : "OFF, anyone can toggle"})`);
});

// Hosts send SIGTERM before replacing the server, for example during a deploy
process.once("SIGTERM", () => {
  io.close(() => {
    closeState();
    process.exit(0);
  });
});
