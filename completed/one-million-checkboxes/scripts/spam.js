// Floods the server from several sockets at once, to show that they all share one quota.
// Usage: node scripts/spam.js [url,url,...] [toggles per socket]
// With login on, pass your session cookie: SESSION_COOKIE=<value> npm run spam
import { io } from "socket.io-client";

const SOCKETS = 3;
const urls = (process.argv[2] || "http://localhost:3000").split(",");
const count = Number(process.argv[3]) || 20;
const cookie = process.env.SESSION_COOKIE;

const sockets = Array.from({ length: SOCKETS }, (_, i) =>
  io(urls[i % urls.length], {
    transports: ["websocket"],
    forceNew: true,
    extraHeaders: cookie ? { cookie: `session=${cookie}` } : {},
  }),
);

await Promise.all(
  sockets.map(
    (socket) =>
      new Promise((resolve) => {
        socket.once("init", resolve);
        socket.once("connect_error", (err) => {
          console.error("connect_error:", err.message);
          process.exit(1);
        });
      }),
  ),
);

const send = (socket, index) => socket.timeout(5000).emitWithAck("toggle", { index, checked: true });

console.log(`${SOCKETS} sockets, ${count} toggles each`);
const results = await Promise.all(sockets.flatMap((s) => Array.from({ length: count }, (_, i) => send(s, i))));
const rejected = results.filter((r) => !r.ok);
console.log(`ok: ${results.length - rejected.length}, rejected: ${rejected.length}`, [
  ...new Set(rejected.map((r) => r.reason)),
]);
console.log("out-of-range index ->", await send(sockets[0], 1_000_000));
sockets.forEach((s) => s.close());
