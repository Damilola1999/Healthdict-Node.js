const express = require("express");
const rateLimit = require("express-rate-limit");

const ContactMessage = require("../models/contactMessage");
const { sendContactEmail } = require("../services/email");
const { EMAIL_RE } = require("../config/constants");

const router = express.Router();

// Stops one person from flooding the admin inbox
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many messages sent. Please try again later." },
});

// POST /api/contact  { name, email, phone?, subject?, message }  (public)
router.post("/", contactLimiter, async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = String(req.body?.phone || "").trim();
    const subject = String(req.body?.subject || "").trim();
    const message = String(req.body?.message || "").trim();

    if (!name || !EMAIL_RE.test(email) || !message) {
      return res
        .status(400)
        .json({ message: "Please enter your name, a valid email address and a message." });
    }

    const saved = await ContactMessage.create({ name, email, phone, subject, message });
    sendContactEmail(saved); // fire and forget

    res.status(201).json({ message: "Thank you. Your message has been sent." });
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: "Please check your details and try again." });
    }
    next(err);
  }
});

module.exports = router;
