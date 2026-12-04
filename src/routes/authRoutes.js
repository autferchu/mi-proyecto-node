const crypto = require("crypto");
const express = require("express");

const router = express.Router();
const sessions = new Map();
const loginAttempts = new Map();
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;

function isConfigured() {
  return Boolean(
    process.env.ADMIN_USERNAME
    && process.env.ADMIN_PASSWORD
    && process.env.ADMIN_PASSWORD.length >= 10
  );
}

function matchesCredential(candidate, expected) {
  const candidateHash = crypto.createHash("sha256").update(candidate).digest();
  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(candidateHash, expectedHash);
}

function getSessionToken(req) {
  const cookies = req.headers.cookie || "";
  const match = cookies.match(/(?:^|;\s*)employee_session=([a-f0-9]{64})(?:;|$)/);
  return match ? match[1] : null;
}

function getActiveSession(req) {
  const token = getSessionToken(req);
  if (!token) return null;

  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }

  return { token, session };
}

function cookieOptions() {
  return [
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_DURATION_MS / 1000}`,
    ...(process.env.NODE_ENV === "production" ? ["Secure"] : [])
  ].join("; ");
}

function registerFailedAttempt(ip) {
  const now = Date.now();
  const previous = loginAttempts.get(ip);
  const attempt = previous && previous.resetAt > now
    ? previous
    : { count: 0, resetAt: now + LOGIN_WINDOW_MS };
  attempt.count += 1;
  loginAttempts.set(ip, attempt);
  return attempt.count >= MAX_LOGIN_ATTEMPTS;
}

function requireAuth(req, res, next) {
  if (!isConfigured()) {
    return res.status(503).json({ error: "El acceso no está configurado en el servidor" });
  }

  if (!getActiveSession(req)) {
    return res.status(401).json({ error: "Iniciá sesión para continuar" });
  }

  return next();
}

router.get("/session", (req, res) => {
  if (!isConfigured()) {
    return res.status(503).json({
      error: "Configurá ADMIN_USERNAME y ADMIN_PASSWORD (mínimo 10 caracteres) en el servidor"
    });
  }

  const activeSession = getActiveSession(req);
  return res.json({
    authenticated: Boolean(activeSession),
    ...(activeSession ? { username: activeSession.session.username } : {})
  });
});

router.post("/login", (req, res) => {
  if (!isConfigured()) {
    return res.status(503).json({
      error: "Configurá ADMIN_USERNAME y ADMIN_PASSWORD (mínimo 10 caracteres) en el servidor"
    });
  }

  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Ingresá tu usuario y contraseña" });
  }

  const now = Date.now();
  const previousAttempt = loginAttempts.get(req.ip);
  if (previousAttempt && previousAttempt.resetAt <= now) {
    loginAttempts.delete(req.ip);
  } else if (previousAttempt && previousAttempt.count >= MAX_LOGIN_ATTEMPTS) {
    return res.status(429).json({ error: "Demasiados intentos. Esperá 15 minutos y volvé a intentar." });
  }

  const validCredentials = matchesCredential(username, process.env.ADMIN_USERNAME)
    && matchesCredential(password, process.env.ADMIN_PASSWORD);
  if (!validCredentials) {
    if (registerFailedAttempt(req.ip)) {
      return res.status(429).json({ error: "Demasiados intentos. Esperá 15 minutos y volvé a intentar." });
    }

    return res.status(401).json({ error: "El usuario o la contraseña no son correctos" });
  }

  loginAttempts.delete(req.ip);
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }

  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, {
    username: process.env.ADMIN_USERNAME,
    expiresAt: now + SESSION_DURATION_MS
  });
  res.setHeader("Set-Cookie", `employee_session=${token}; ${cookieOptions()}`);
  return res.json({ authenticated: true, username: process.env.ADMIN_USERNAME });
});

router.post("/logout", (req, res) => {
  const activeSession = getActiveSession(req);
  if (activeSession) sessions.delete(activeSession.token);

  const clearCookie = [
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    ...(process.env.NODE_ENV === "production" ? ["Secure"] : [])
  ].join("; ");
  res.setHeader("Set-Cookie", `employee_session=; ${clearCookie}`);
  return res.json({ authenticated: false });
});

module.exports = { router, requireAuth };
