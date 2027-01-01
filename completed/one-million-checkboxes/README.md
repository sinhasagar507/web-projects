# 1 million Checkboxes

**[Demo Video File](demo/demo.mp4)** | **[Live site](https://one-million-checkboxes-0zzk.onrender.com)**

One million checkboxes shared by everyone, synced live over **Socket.IO**. Tick a box and every other visitor sees it at once. State lives in Redis, so the app can run on several servers.

Anyone can view the board. Only users signed in with Google can tick boxes.

## Tech stack

| Part | Tools |
|---|---|
| Frontend | HTML, CSS, plain JavaScript |
| Backend | Node.js, Express 5, Socket.IO |
| State, Pub/Sub, rate limits | Redis (`ioredis`, `@socket.io/redis-adapter`) |
| Login | Google OpenID Connect (`openid-client`), signed JWT cookie (`jose`) |
| Tests | Node's built-in test runner |
| Hosting | Render (server), Upstash (Redis) |

## Features

- A grid of 1,000,000 checkboxes that draws only the rows near the screen
- Live updates to every connected browser, across several servers
- State survives a refresh or a server restart
- Google login, with read-only access for visitors who are not signed in
- Rate limiting written from scratch, for both HTTP requests and socket events
- Live count of ticked boxes and open connections
- Automatic reconnect, which loads the latest state again

## Architecture

```
 Browser A --- Server 1 ---+          +--- Server 2 --- Browser B
                           |          |
                           +-- Redis -+
              bitmap        checkbox state (125,000 bytes)
              pub/sub       relays broadcasts between servers
              rl:* keys     rate-limit counts shared by all servers
```

| File | Job |
|---|---|
| `server.js` | Creates and connects everything |
| `src/socket.js` | Handles connect, toggle and disconnect |
| `src/auth.js` | Google login and the session cookie |
| `src/rateLimit.js`, `src/state/redisRateLimit.js` | Rate limiter: in memory, or shared in Redis |
| `src/state/memoryStore.js`, `src/state/redisStore.js` | Checkbox state: in memory, or in Redis |
| `src/clientIp.js` | Finds the real client IP behind proxies |
| `public/client.js` | Virtualized grid and live updates |

## WebSocket flow

When a browser connects, the server checks its login, then sends the whole board as one 125,000-byte message.

### What happens on a toggle

1. The browser flips the box at once (optimistic update) and emits `toggle {index, checked}`.
2. The server validates the input, checks login, and checks the rate limit.
3. It saves the bit. Saving comes before broadcasting, because the save can fail.
4. It broadcasts `toggled` to everyone except the sender. The Redis adapter relays it to other servers.
5. It acknowledges the sender. If the answer is no, the browser undoes the flip.

The client sends the **desired value**, not "flip", so two simultaneous clicks resolve as last write wins.

### Events

| Direction | Event | Payload |
|---|---|---|
| Server to client, on connect | `init` | Full bitmap, 125,000 bytes |
| Client to server | `toggle` | `{index, checked}`, acknowledged with `{ok, reason?}` |
| Server to other clients | `toggled` | `{index, checked}` |
| Server to all | `presence` | Number of open connections |

## Auth flow

Google is the OpenID Connect provider. The app uses the authorization code flow with PKCE.

1. **Sign in** opens `/auth/login`. The server creates a `state`, a `nonce` and a PKCE verifier, keeps them in a signed cookie for 10 minutes, and redirects to Google.
2. The user signs in at Google. The app never sees the password.
3. Google redirects to `/auth/callback` with a one-time code.
4. The server checks `state`, exchanges the code for an ID token, and validates its issuer, audience and `nonce`.
5. The server sets its own session: a signed JWT holding the user's Google ID and name, valid for 7 days. The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS.
6. The browser sends that cookie with the socket handshake. The server verifies it once per connection and remembers whether that socket may toggle.
7. A `toggle` from a socket that is not signed in is rejected with `login_required`.

| Route | Job |
|---|---|
| `GET /me` | Says whether login is on, and who is signed in |
| `GET /auth/login` | Starts the login |
| `GET /auth/callback` | Finishes the login |
| `POST /auth/logout` | Clears the session cookie |

## Rate limiting

Written by hand, with no rate-limit package. It counts actions per key in a fixed time window.

| What | Limit | Key in Redis |
|---|---|---|
| Toggles | 5 per 5 seconds | `rl:toggle:user:<id>`, or `rl:toggle:ip:<ip>` when login is off |
| HTTP requests | 100 per minute | `rl:http:<ip>` |

1. **Counter:** each action runs `INCR` on its key.
2. **Expiry:** the first action in a window also sets `PEXPIRE`. When the key expires, the count starts again.
3. **Decision:** a count above the limit is rejected. A toggle gets `rate_limited`, and an HTTP request gets status 429.

Both commands run in one Lua script, so they are atomic: simultaneous requests on different servers cannot both take the last slot, and a crash cannot leave a counter that never expires.

The key is the user, not the socket ID. A user gets a new socket ID with every tab or refresh, so a limit on socket ID would be easy to avoid.

## Design decisions

- **Bitmap:** one bit per box. Bit `i` is in byte `i >> 3` with mask `0x80 >> (i & 7)`, the layout Redis `SETBIT` uses.
- **Virtualized grid:** only rows near the screen exist in the DOM.
- **Early updates:** an update can overtake the snapshot, so the client holds early ones and applies them after `init`.

## Known limits

- The rate limiter uses a fixed window, so a burst across a window edge can reach twice the limit.
- Every toggle is sent to every client. At very large scale, updates should be batched.
- A signed JWT stays valid until it expires (7 days), even after signing out, if someone copied it.

## Run locally

You need Node.js 22, and Docker for Redis.

**Quick start, in memory (no Redis or login):**

```bash
git clone https://github.com/sinhasagar507/one-million-checkboxes.git
cd one-million-checkboxes
npm install
cp .env.example .env
npm run dev              # http://localhost:3000
```

### Redis setup

`npm run db:up` starts Redis 7 in Docker on port 6379, and `npm run db:down` stops it. Then set `STATE_BACKEND=redis` in `.env` and restart the app. To use another Redis, change `REDIS_URL`.

To see two servers share one board:

```bash
npm run db:up
STATE_BACKEND=redis PORT=3000 BASE_URL=http://localhost:3000 npm start
STATE_BACKEND=redis PORT=3001 BASE_URL=http://localhost:3001 npm start   # second terminal
npm run spam http://localhost:3000,http://localhost:3001                 # third terminal: 5 accepted in total
```

### Google login setup

1. In Google Cloud Console, create an OAuth client of type **Web application**.
2. Add the redirect URI `http://localhost:3000/auth/callback`.
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `SESSION_SECRET` in `.env`.

While both Google values are empty, login is off and anyone can toggle.

## Environment variables

[`.env.example`](.env.example) lists them all.

| Name | Needed | Meaning |
|---|---|---|
| `PORT` | No | Port to listen on. Default `3000` |
| `STATE_BACKEND` | No | `memory` or `redis` |
| `REDIS_URL` | With `redis` | Redis address. Use `rediss://` for TLS |
| `BASE_URL` | No | Public address of the app. On Render it is detected |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | For login | Set both, or neither |
| `SESSION_SECRET` | For login | Signs the cookies. At least 32 characters |
| `TRUST_PROXY_HOPS` | Behind a proxy | Number of proxies in front of the server. Default `0` |

## Test

```bash
npm run db:up            # tests use Redis database 15 and clear it
npm test
```

The tests start real servers and cover sync, validation, rate limits across two servers, persistence, and login against a stand-in for Google.

## Deploy (Render + Upstash)

1. Create an Upstash Redis database and copy its `rediss://` URL.
2. In Render, create a Blueprint from this repository. It reads `render.yaml` and asks for the Redis URL and the Google values.
3. Add `https://<your-app>.onrender.com/auth/callback` to the Google client's redirect URIs.
4. Set `TRUST_PROXY_HOPS` to the number of proxies that append to `X-Forwarded-For`. While it is 0, all visitors share one HTTP quota.

On Render's free plan, the server sleeps after 15 idle minutes and takes about a minute to wake.
