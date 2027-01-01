import express from "express";
import { SignJWT, jwtVerify } from "jose";
import * as client from "openid-client";

const SESSION_COOKIE = "session";
const LOGIN_COOKIE = "login"; // short-lived, holds state/nonce/PKCE between redirect and callback
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const LOGIN_SECONDS = 10 * 60;

function readCookie(header, name) {
  for (const part of String(header ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
}

// Google login (OpenID Connect, authorization code flow with PKCE).
// The session is a signed JWT in an HttpOnly cookie, so any server can verify it without a lookup.
// Without GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, login is off and anyone can toggle.
export function createAuth(env, baseUrl) {
  const router = express.Router();
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: idSecret, SESSION_SECRET } = env;

  if (!id && !idSecret) {
    router.get("/me", (req, res) => res.json({ authEnabled: false, user: null }));
    return { enabled: false, router, getUser: async () => null };
  }
  if (!id || !idSecret) throw new Error("Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET");
  if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters when login is on");
  }

  const secret = new TextEncoder().encode(SESSION_SECRET);
  const issuer = new URL(env.OIDC_ISSUER || "https://accounts.google.com");
  const redirectUri = new URL("/auth/callback", baseUrl).href;
  const cookie = { httpOnly: true, sameSite: "lax", secure: baseUrl.startsWith("https:"), path: "/" };

  // The audience keeps the two token types apart: a login cookie never works as a session
  const sign = (claims, audience, seconds) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "HS256" })
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(`${seconds}s`)
      .sign(secret);

  async function verify(cookieHeader, name) {
    const token = readCookie(cookieHeader, name);
    if (!token) return null;
    try {
      const { payload } = await jwtVerify(token, secret, { audience: name, algorithms: ["HS256"] });
      return payload;
    } catch {
      return null; // forged, expired, or the wrong type
    }
  }

  async function getUser(cookieHeader) {
    const session = await verify(cookieHeader, SESSION_COOKIE);
    return session && { id: session.sub, name: session.name };
  }

  // Fetched on first login and reused. A failure is not cached, so the next login retries.
  let discovered;
  function getConfig() {
    // Plain HTTP is only for a local test issuer
    const options = issuer.hostname === "localhost" ? { execute: [client.allowInsecureRequests] } : undefined;
    discovered ??= client.discovery(issuer, id, idSecret, undefined, options).catch((err) => {
      discovered = undefined;
      throw err;
    });
    return discovered;
  }

  router.get("/me", async (req, res) => {
    const user = await getUser(req.headers.cookie);
    res.json({ authEnabled: true, user: user && { name: user.name } });
  });

  router.get("/auth/login", async (req, res) => {
    const config = await getConfig();
    const verifier = client.randomPKCECodeVerifier();
    const state = client.randomState();
    const nonce = client.randomNonce();

    const token = await sign({ verifier, state, nonce }, LOGIN_COOKIE, LOGIN_SECONDS);
    res.cookie(LOGIN_COOKIE, token, { ...cookie, maxAge: LOGIN_SECONDS * 1000 });
    res.redirect(
      client.buildAuthorizationUrl(config, {
        redirect_uri: redirectUri,
        scope: "openid profile",
        code_challenge: await client.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
        state,
        nonce,
      }).href,
    );
  });

  router.get("/auth/callback", async (req, res) => {
    const pending = await verify(req.headers.cookie, LOGIN_COOKIE);
    res.clearCookie(LOGIN_COOKIE, cookie);
    try {
      if (!pending) throw new Error("login cookie missing or expired");
      // Checks state, exchanges the code, and validates the ID token (signature source, issuer, audience, nonce)
      const tokens = await client.authorizationCodeGrant(await getConfig(), new URL(req.originalUrl, baseUrl), {
        pkceCodeVerifier: pending.verifier,
        expectedState: pending.state,
        expectedNonce: pending.nonce,
        idTokenExpected: true,
      });
      const { sub, name } = tokens.claims();
      const token = await sign({ sub, name: name ?? "User" }, SESSION_COOKIE, SESSION_SECONDS);
      res.cookie(SESSION_COOKIE, token, { ...cookie, maxAge: SESSION_SECONDS * 1000 });
      res.redirect("/");
    } catch (err) {
      console.error("login failed:", err.message);
      res.status(400).send('Login failed. <a href="/">Back</a>');
    }
  });

  // POST, so another site cannot log users out with a simple link
  router.post("/auth/logout", (req, res) => {
    res.clearCookie(SESSION_COOKIE, cookie);
    res.redirect(303, "/");
  });

  return { enabled: true, router, getUser };
}
