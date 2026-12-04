function requireSameOrigin(req, res, next) {
  const origin = req.get("origin");
  if (!origin) return next();

  let requestOrigin;
  try {
    requestOrigin = new URL(origin).origin;
  } catch {
    return res.status(403).json({ error: "Origen de solicitud no permitido" });
  }

  const expectedOrigin = `${req.protocol}://${req.get("host")}`;
  if (requestOrigin !== expectedOrigin) {
    return res.status(403).json({ error: "Origen de solicitud no permitido" });
  }

  return next();
}

module.exports = requireSameOrigin;
