const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");

const Patient = require("../models/patient");
const { EMAIL_RE } = require("../config/constants");

const router = express.Router();

// Limits sign-up and login attempts to slow down password guessing
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Please try again in 15 minutes." },
});

const signToken = (patient) =>
  jwt.sign(
    { sub: patient._id.toString(), email: patient.email, role: "patient" },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );

// POST /api/patients/register  { name, email, password }
router.post("/register", authLimiter, async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!name || !EMAIL_RE.test(email)) {
      return res.status(400).json({ message: "Please enter your name and a valid email address." });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters." });
    }
    if (password.length > 200) {
      return res.status(400).json({ message: "Password is too long." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const patient = await Patient.create({ name, email, passwordHash });

    res.status(201).json({ token: signToken(patient), name: patient.name, email: patient.email });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "An account with this email already exists. Please log in." });
    }
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: "Please check your details and try again." });
    }
    next(err);
  }
});

// POST /api/patients/login  { email, password }
router.post("/login", authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const patient = await Patient.findOne({ email }).select("+passwordHash");
    const ok = patient && (await bcrypt.compare(password, patient.passwordHash));

    // Same message whether the email or the password is wrong
    if (!ok) return res.status(401).json({ message: "Incorrect email or password." });

    res.json({ token: signToken(patient), name: patient.name, email: patient.email });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
