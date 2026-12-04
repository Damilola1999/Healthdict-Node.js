const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const path = require("path");
const appointmentRoutes = require("./routes/appointments");
const paymentRoutes = require("./routes/payment");
const adminRoutes = require("./routes/admin");
const documentRoutes = require("./routes/documents");
const patientRoutes = require("./routes/patients");
const contactRoutes = require("./routes/contact");

const app = express();

/* ---------- Security & parsing ---------- */
app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "20kb" }));

/* ---------- CORS ---------- */
const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error("Not allowed by CORS"));
    },
  })
);

/* ---------- Rate limiting ---------- */
// Generous enough for the admin dashboard, which polls for new appointments.
// Login has its own, stricter limit in routes/admin.js.
app.use(
  "/api/",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

/* ---------- Pages ---------- */
app.use("/admin", express.static(path.join(__dirname, "public", "admin")));
app.use("/documents", express.static(path.join(__dirname, "public", "documents")));

/* ---------- API routes ---------- */
app.get("/", (_req, res) => res.send("Nourish booking API is running"));
app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api/appointments", appointmentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api", paymentRoutes);

/* ---------- Errors ---------- */
app.use((err, _req, res, _next) => {
  if (err.message === "Not allowed by CORS") {
    return res.status(403).json({ message: err.message });
  }
  console.error(err);
  res.status(500).json({ message: "Server error" });
});

module.exports = app;
