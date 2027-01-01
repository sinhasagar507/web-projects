import { spawn } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { io } from "socket.io-client";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

// Runs the real server.js as a child process. Returns { url, stop }.
export async function startServer(port, env = {}) {
  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: {
      ...process.env,
      STATE_BACKEND: "memory",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      SESSION_SECRET: "",
      BASE_URL: "",
      TRUST_PROXY_HOPS: "",
      ...env,
      PORT: String(port),
    },
  });
  let log = "";
  await new Promise((resolve, reject) => {
    const onData = (d) => {
      log += d;
      if (log.includes("(state:")) resolve();
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("exit", (code) => reject(new Error(`server exited with ${code}\n${log}`)));
  });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  return {
    url: `http://localhost:${port}`,
    stop: async () => {
      child.kill("SIGTERM");
      await exited;
    },
  };
}

// Connects and waits for the snapshot, so the socket is fully ready.
export async function connect(url, extraHeaders = {}) {
  const socket = io(url, { transports: ["websocket"], forceNew: true, reconnection: false, extraHeaders });
  const init = await new Promise((resolve, reject) => {
    socket.once("init", resolve);
    socket.once("connect_error", reject);
  });
  return { socket, init: new Uint8Array(init) };
}

export const toggle = (socket, index, checked = true) =>
  socket.timeout(3000).emitWithAck("toggle", { index, checked });

export const isSet = (bytes, i) => (bytes[i >> 3] & (0x80 >> (i & 7))) !== 0;

export const nextEvent = (socket, name) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no "${name}" event`)), 3000);
    socket.once(name, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

// A tiny stand-in for Google: discovery, JWKS, and a token endpoint that signs real ID tokens.
export async function startFakeGoogle(port, { sub = "user-1", name = "Test User" } = {}) {
  const issuer = `http://localhost:${port}`;
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  const state = { nonce: undefined, wrongNonce: false };

  const server = http.createServer(async (req, res) => {
    const json = (body) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(body));
    };
    if (req.url === "/.well-known/openid-configuration") {
      return json({
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/jwks`,
        response_types_supported: ["code"],
        id_token_signing_alg_values_supported: ["RS256"],
      });
    }
    if (req.url === "/jwks") return json({ keys: [jwk] });
    if (req.url === "/token") {
      const idToken = await new SignJWT({ name, nonce: state.wrongNonce ? "bad" : state.nonce })
        .setProtectedHeader({ alg: "RS256", kid: "k1" })
        .setIssuer(issuer)
        .setAudience("test-client")
        .setSubject(sub)
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);
      return json({ access_token: "at", token_type: "Bearer", expires_in: 300, id_token: idToken });
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise((resolve) => server.listen(port, resolve));
  return { issuer, state, stop: () => new Promise((resolve) => server.close(resolve)) };
}
