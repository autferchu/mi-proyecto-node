const express = require("express");
const cors = require("cors");
const path = require("path");
const app = express();

const rutasEmpleados = require("./routes/empleadosRoutes");
const { router: rutasAuth, requireAuth } = require("./routes/authRoutes");
const requireSameOrigin = require("./middleware/requireSameOrigin");

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(
  cors({
    origin: true,
    credentials: true
  })
);

app.use(express.json({ limit: "1mb" }));

app.get("/health", (req, res) => {
  res.status(200).json({
    ok: true,
    message: "API funcionando correctamente",
    environment: process.env.NODE_ENV || "development"
  });
});

app.use(express.static(path.join(__dirname, "../public")));

app.use("/api", requireSameOrigin);
app.use("/api/auth", rutasAuth);
app.use("/api", requireAuth, rutasEmpleados);

app.get("/api/test", (req, res) => {
  res.json({
    mensaje: "El servidor responde correctamente"
  });
});

module.exports = app;