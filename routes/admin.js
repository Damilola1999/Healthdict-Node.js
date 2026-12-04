const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const rateLimit = require("express-rate-limit");

const Admin = require("../models/admin");
const Appointment = require("../models/appointment");
const Document = require("../models/document");
const ContactMessage = require("../models/contactMessage");
const { requireAdmin } = require("../middleware/auth");
const { TIMES } = require("../config/constants");

const router = express.Router();

// Stricter limit on login attempts to slow down password guessing
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many login attempts. Try again in 15 minutes." },
});

// PDF uploads only: max 10 MB, kept in memory until saved to MongoDB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (file.mimetype !== "application/pdf") {
      return cb(new Error("Only PDF files are allowed."));
    }
    cb(null, true);
  },
});

/* ---------- Login ---------- */

// POST /api/admin/login  { email, password }
router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const admin = await Admin.findOne({ email: String(email).toLowerCase().trim() });
    const ok = admin && (await bcrypt.compare(String(password), admin.passwordHash));

    // Same message whether the email or the password is wrong
    if (!ok) return res.status(401).json({ message: "Incorrect email or password." });

    const token = jwt.sign(
      { sub: admin._id.toString(), email: admin.email, role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );
    res.json({ token, email: admin.email });
  } catch (err) {
    next(err);
  }
});

// Everything below this line needs a valid admin token
router.use(requireAdmin);

/* ---------- Appointments ---------- */

// GET /api/admin/appointments?status=pending&date=2026-12-10
router.get("/appointments", async (req, res, next) => {
  try {
    const filter = {};
    if (["pending", "confirmed", "cancelled"].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) {
      filter.date = req.query.date;
    }

    const appointments = await Appointment.find(filter)
      .sort({ date: 1, time: 1 })
      .lean();
    res.json({ appointments });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/appointments/:id  { status }
router.patch("/appointments/:id", async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!["pending", "confirmed", "cancelled"].includes(status)) {
      return res.status(400).json({ message: "Status must be pending, confirmed or cancelled." });
    }

    const updated = await Appointment.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ message: "Appointment not found." });

    res.json({ appointment: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/admin/appointments/:id
router.delete("/appointments/:id", async (req, res, next) => {
  try {
    const removed = await Appointment.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ message: "Appointment not found." });
    res.json({ message: "Appointment deleted." });
  } catch (err) {
    next(err);
  }
});

/* ---------- Contact messages ---------- */

// GET /api/admin/messages?unread=true
router.get("/messages", async (req, res, next) => {
  try {
    const filter = req.query.unread === "true" ? { read: false } : {};
    const [messages, unread] = await Promise.all([
      ContactMessage.find(filter).sort({ createdAt: -1 }).lean(),
      ContactMessage.countDocuments({ read: false }),
    ]);
    res.json({ messages, unread });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/messages/:id  { read: true | false }
router.patch("/messages/:id", async (req, res, next) => {
  try {
    const read = req.body?.read === true;
    const updated = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { read },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ message: "Message not found." });
    res.json({ message: updated });
  } catch (err) {
    if (err.name === "CastError") return res.status(404).json({ message: "Message not found." });
    next(err);
  }
});

// DELETE /api/admin/messages/:id
router.delete("/messages/:id", async (req, res, next) => {
  try {
    const removed = await ContactMessage.findByIdAndDelete(req.params.id).select("_id");
    if (!removed) return res.status(404).json({ message: "Message not found." });
    res.json({ message: "Message deleted." });
  } catch (err) {
    if (err.name === "CastError") return res.status(404).json({ message: "Message not found." });
    next(err);
  }
});

/* ---------- Documents (PDFs for users to download) ---------- */

// GET /api/admin/documents  (the admin's list of uploaded PDFs)
router.get("/documents", async (_req, res, next) => {
  try {
    const documents = await Document.find()
      .select("title filename size createdAt")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/documents   multipart form: file (PDF), title (text)
router.post(
  "/documents",
  (req, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err) {
        const message =
          err.code === "LIMIT_FILE_SIZE" ? "File is too large. The limit is 10 MB." : err.message;
        return res.status(400).json({ message });
      }
      next();
    });
  },
  async (req, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ message: "Please choose a PDF file." });

      // Check the real file header, not just the browser-supplied type
      if (req.file.buffer.subarray(0, 4).toString() !== "%PDF") {
        return res.status(400).json({ message: "That file is not a valid PDF." });
      }

      const title = (req.body.title || "").trim() || req.file.originalname;

      const doc = await Document.create({
        title,
        filename: req.file.originalname,
        size: req.file.size,
        data: req.file.buffer,
      });

      res.status(201).json({
        document: { _id: doc._id, title: doc.title, filename: doc.filename, size: doc.size, createdAt: doc.createdAt },
      });
    } catch (err) {
      if (err.name === "ValidationError") {
        return res.status(400).json({ message: "Please enter a title." });
      }
      next(err);
    }
  }
);

// DELETE /api/admin/documents/:id
// Removing the record removes it from the users' page too, because that page reads from the same database.
router.delete("/documents/:id", async (req, res, next) => {
  try {
    const removed = await Document.findByIdAndDelete(req.params.id).select("_id");
    if (!removed) return res.status(404).json({ message: "Document not found." });
    res.json({ message: "Document deleted." });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
