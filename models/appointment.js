const mongoose = require("mongoose");
const { CONSULTATION_TYPES, TIMES } = require("../config/constants");

const appointmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    type: { type: String, required: true, enum: CONSULTATION_TYPES },
    notes: { type: String, trim: true, maxlength: 1000, default: "" },
    date: { type: String, required: true }, // YYYY-MM-DD
    time: { type: String, required: true, enum: TIMES },
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending",
    },
  },
  { timestamps: true }
);

// One booking per slot, which prevents double booking
appointmentSchema.index({ date: 1, time: 1 }, { unique: true });

module.exports = mongoose.model("Appointment", appointmentSchema);
