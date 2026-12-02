const express = require("express");
const Appointment = require("../models/appointment");
const { sendAppointmentEmails } = require("../services/email");
const { CONSULTATION_TYPES, TIMES, EMAIL_RE, DATE_RE } = require("../config/constants");

const router = express.Router();

// GET /api/appointments/booked?date=YYYY-MM-DD
// Returns booked times for a date so the UI can disable them.
router.get("/booked", async (req, res, next) => {
  try {
    const { date } = req.query;
    if (!DATE_RE.test(date || "")) {
      return res.status(400).json({ message: "date must be YYYY-MM-DD" });
    }

    const rows = await Appointment.find({
      date,
      status: { $ne: "cancelled" },
    }).select("time -_id");

    res.json({ date, booked: rows.map((r) => r.time) });
  } catch (err) {
    next(err);
  }
});

// POST /api/appointments
router.post("/", async (req, res) => {
  const { name, email, phone, type, notes = "", date, time } = req.body || {};

  if (!name?.trim() || !email?.trim() || !phone?.trim() || !type) {
    return res.status(400).json({ message: "Please fill in all the required fields." });
  }
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ message: "Please enter a valid email address." });
  }
  if (!CONSULTATION_TYPES.includes(type)) {
    return res.status(400).json({ message: "Invalid consultation type." });
  }
  if (!DATE_RE.test(date || "") || !TIMES.includes(time)) {
    return res.status(400).json({ message: "Please choose a valid date and time." });
  }

  const todayLagos = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  if (date < todayLagos) {
    return res.status(400).json({ message: "Please choose a future date." });
  }

  try {
    const appointment = await Appointment.create({ name, email, phone, type, notes, date, time });
    sendAppointmentEmails(appointment); // fire and forget
    res.status(201).json({ message: "Appointment request received.", id: appointment._id });
  } catch (err) {
    if (err.code === 11000) {
      return res
        .status(409)
        .json({ message: "That time slot has just been taken. Please pick another." });
    }
    console.error(err);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

module.exports = router;
