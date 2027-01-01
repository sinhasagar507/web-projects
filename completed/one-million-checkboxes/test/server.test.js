import assert from "node:assert/strict";
import net from "node:net";
import { after, before, describe, test } from "node:test";
import { Redis } from "ioredis";
import { connect, isSet, nextEvent, startFakeGoogle, startServer, toggle } from "./helpers.js";

const REDIS_URL = process.env.TEST_REDIS_URL || "redis://localhost:6379/15";
const LAST = 999_999;

describe("one server, memory state, no login", () => {
  let server;
  before(async () => (server = await startServer(4101, { TRUST_PROXY_HOPS: "1" })));
  after(() => server.stop());
  // Each test acts as a different client IP so quotas do not leak between tests
  const from = (ip) => ({ "x-forwarded-for": ip });

  test("snapshot is 125,000 bytes", async () => {
    const { socket, init } = await connect(server.url, from("10.0.0.1"));
    assert.equal(init.length, 125_000);
    socket.close();
  });

  test("a toggle reaches other clients, not the sender, and is in later snapshots", async () => {
    const a = await connect(server.url, from("10.0.0.2"));
    const b = await connect(server.url, from("10.0.0.3"));
    let echoed = false;
    a.socket.on("toggled", () => (echoed = true));
    const seen = nextEvent(b.socket, "toggled");
    assert.deepEqual(await toggle(a.socket, LAST), { ok: true });
    assert.deepEqual(await seen, { index: LAST, checked: true });
    assert.equal(echoed, false);
    const c = await connect(server.url, from("10.0.0.4"));
    assert.equal(isSet(c.init, LAST), true);
    assert.equal(isSet(c.init, LAST - 1), false);
    for (const x of [a, b, c]) x.socket.close();
  });

  test("invalid payloads are rejected", async () => {
    const { socket } = await connect(server.url, from("10.0.0.5"));
    for (const payload of [null, {}, { index: -1, checked: true }, { index: 1_000_000, checked: true }, { index: 1.5, checked: true }, { index: 1, checked: "yes" }]) {
      assert.deepEqual(await socket.timeout(3000).emitWithAck("toggle", payload), { ok: false, reason: "invalid" });
    }
    socket.close();
  });

  test("tabs from one IP share a quota; a spoofed forwarded entry does not help", async () => {
    const tabs = await Promise.all(
      ["1.1.1.1, 10.0.0.6", "2.2.2.2, 10.0.0.6", "10.0.0.6"].map((ip) => connect(server.url, from(ip))),
    );
    const results = await Promise.all(tabs.flatMap((t) => [1, 2, 3, 4].map((i) => toggle(t.socket, i))));
    assert.equal(results.filter((r) => r.ok).length, 5);
    for (const t of tabs) t.socket.close();
  });

  test("a socket from another website is refused", async () => {
    await assert.rejects(connect(server.url, { origin: "https://evil.example" }));
    const { socket } = await connect(server.url, { origin: server.url });
    socket.close();
  });

  test("HTTP requests are limited per IP, and health checks are not", async () => {
    const get = (path) => fetch(server.url + path, { headers: from("10.0.0.7") }).then((r) => r.status);
    const statuses = await Promise.all(Array.from({ length: 130 }, () => get("/me")));
    assert.equal(statuses.filter((s) => s === 200).length, 100);
    assert.equal(statuses.filter((s) => s === 429).length, 30);
    assert.equal(await get("/health"), 200);
  });
});

describe("two servers sharing Redis", () => {
  let one, two;
  const redis = new Redis(REDIS_URL);
  const env = { STATE_BACKEND: "redis", REDIS_URL };
  before(async () => {
    await redis.flushdb(); // test database 15 only
    [one, two] = await Promise.all([startServer(4102, env), startServer(4103, env)]);
  });
  after(async () => {
    await Promise.all([one.stop(), two.stop()]);
    await redis.flushdb();
    await redis.quit();
  });

  test("updates cross servers, one quota covers both, and state survives a restart", async () => {
    const a = await connect(one.url);
    const b = await connect(two.url);
    const seen = nextEvent(b.socket, "toggled");
    assert.deepEqual(await toggle(a.socket, LAST), { ok: true });
    assert.deepEqual(await seen, { index: LAST, checked: true });

    // 1 of 5 used above, so 4 more succeed across both servers
    const results = await Promise.all([a, b].flatMap((x) => [1, 2, 3, 4, 5].map((i) => toggle(x.socket, i))));
    assert.equal(results.filter((r) => r.ok).length, 4);
    a.socket.close();

    await one.stop();
    one = await startServer(4102, env);
    const c = await connect(one.url);
    assert.equal(c.init.length, 125_000);
    assert.equal(isSet(c.init, LAST), true);
    b.socket.close();
    c.socket.close();
  });
});

test("Redis closing every connection at startup does not stop the server, and it recovers", async () => {
  // Stands in for a refused connection, then forwards to the real Redis once `open`
  let open = false;
  const target = new URL(REDIS_URL);
  const proxy = net.createServer((client) => {
    client.on("error", () => {});
    if (!open) return client.destroy();
    const redis = net.connect(Number(target.port) || 6379, target.hostname);
    redis.on("error", () => client.destroy());
    client.pipe(redis).pipe(client);
  });
  await new Promise((resolve) => proxy.listen(4190, resolve));
  const env = { STATE_BACKEND: "redis", REDIS_URL: `redis://localhost:4190${target.pathname}` };
  const servers = [await startServer(4121, env), await startServer(4122, env)];
  try {
    await new Promise((resolve) => setTimeout(resolve, 1500)); // longer than the retries of one command
    assert.equal((await fetch(`${servers[0].url}/health`)).status, 503);

    open = true;
    const deadline = Date.now() + 8000;
    for (const { url } of servers) {
      while ((await fetch(`${url}/health`)).status !== 200) {
        assert.ok(Date.now() < deadline, "did not recover");
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1000)); // the subscriber reconnects on its own timer
    const [a, b] = await Promise.all(servers.map((s) => connect(s.url)));
    const seen = nextEvent(b.socket, "toggled");
    assert.deepEqual(await toggle(a.socket, 7), { ok: true });
    assert.deepEqual(await seen, { index: 7, checked: true });
    a.socket.close();
    b.socket.close();
  } finally {
    await Promise.all(servers.map((s) => s.stop()));
    proxy.close();
  }
});

describe("login required", () => {
  let server, google;
  before(async () => {
    google = await startFakeGoogle(4105);
    server = await startServer(4104, {
      GOOGLE_CLIENT_ID: "test-client",
      GOOGLE_CLIENT_SECRET: "test-secret",
      SESSION_SECRET: "test-only-secret-test-only-secret-123",
      OIDC_ISSUER: google.issuer,
    });
  });
  after(async () => {
    await server.stop();
    await google.stop();
  });

  const cookieOf = (res, name) =>
    res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0];

  async function login({ tamperState = false } = {}) {
    const start = await fetch(`${server.url}/auth/login`, { redirect: "manual" });
    assert.equal(start.status, 302);
    const authorize = new URL(start.headers.get("location"));
    google.state.nonce = authorize.searchParams.get("nonce");
    assert.equal(authorize.searchParams.get("code_challenge_method"), "S256");
    assert.equal(authorize.searchParams.get("redirect_uri"), `${server.url}/auth/callback`);
    const state = tamperState ? "wrong" : authorize.searchParams.get("state");
    return fetch(`${server.url}/auth/callback?code=abc&state=${state}`, {
      redirect: "manual",
      headers: { cookie: cookieOf(start, "login") },
    });
  }

  test("anonymous users can read but not toggle", async () => {
    const { socket, init } = await connect(server.url);
    assert.equal(init.length, 125_000);
    assert.deepEqual(await toggle(socket, 1), { ok: false, reason: "login_required" });
    socket.close();
  });

  test("a signed-in user can toggle, and /me knows them", async () => {
    const res = await login();
    assert.equal(res.status, 302);
    const cookie = cookieOf(res, "session");
    const me = await fetch(`${server.url}/me`, { headers: { cookie } }).then((r) => r.json());
    assert.deepEqual(me, { authEnabled: true, user: { name: "Test User" } });

    const { socket } = await connect(server.url, { cookie });
    assert.deepEqual(await toggle(socket, 1), { ok: true });
    socket.close();
  });

  test("a forged session, wrong state and wrong nonce are all refused", async () => {
    const { socket } = await connect(server.url, { cookie: "session=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0." });
    assert.deepEqual(await toggle(socket, 1), { ok: false, reason: "login_required" });
    socket.close();

    assert.equal((await login({ tamperState: true })).status, 400);
    google.state.wrongNonce = true;
    const res = await login();
    google.state.wrongNonce = false;
    assert.equal(res.status, 400);
    assert.equal(cookieOf(res, "session"), undefined);
  });

  test("a login cookie cannot be used as a session", async () => {
    const start = await fetch(`${server.url}/auth/login`, { redirect: "manual" });
    const token = cookieOf(start, "login").slice("login=".length);
    const { socket } = await connect(server.url, { cookie: `session=${token}` });
    assert.deepEqual(await toggle(socket, 1), { ok: false, reason: "login_required" });
    socket.close();
  });
});

test("login settings without a strong SESSION_SECRET stop the server from starting", async () => {
  await assert.rejects(
    startServer(4106, { GOOGLE_CLIENT_ID: "x", GOOGLE_CLIENT_SECRET: "y", SESSION_SECRET: "short" }),
    /SESSION_SECRET/,
  );
});
