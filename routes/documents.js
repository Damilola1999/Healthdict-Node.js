const express = require("express");
const mongoose = require("mongoose");
const Document = require("../models/document");
const { requirePatient } = require("../middleware/auth");

const router = express.Router();

// Everything in this file needs a logged-in patient
router.use(requirePatient);

// GET /api/documents  (patients only)
router.get("/", async (_req, res, next) => {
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

// GET /api/documents/:id/download  (patients only)
router.get("/:id/download", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Document not found." });
    }

    const doc = await Document.findById(req.params.id).select("+data filename");
    if (!doc) return res.status(404).json({ message: "Document not found." });

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${doc.filename.replace(/"/g, "")}"`,
      "Content-Length": doc.data.length,
    });
    res.send(doc.data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
