const mongoose = require("mongoose");

// PDFs are stored in MongoDB, not on disk, so they survive restarts
// (Render's free tier wipes local files on every deploy).
const documentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    filename: { type: String, required: true },
    size: { type: Number, required: true }, // bytes
    data: { type: Buffer, required: true, select: false }, // never sent in list responses
  },
  { timestamps: true }
);

module.exports = mongoose.model("Document", documentSchema);
