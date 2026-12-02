const express = require("express");
const crypto = require("crypto");

const router = express.Router();
const PAYSTACK_URL = "https://api.paystack.co";

const paystackHeaders = () => ({
  Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
  "Content-Type": "application/json",
});

// POST /api/paystack/initialize
// Body: { email, amount } where amount is in Naira.
router.post("/paystack/initialize", async (req, res) => {
  try {
    const { email, amount } = req.body || {};
    if (!email || !amount || amount <= 0) {
      return res.status(400).json({ message: "email and a positive amount are required" });
    }

    const reference = `HD-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;

    const r = await fetch(`${PAYSTACK_URL}/transaction/initialize`, {
      method: "POST",
      headers: paystackHeaders(),
      body: JSON.stringify({
        email,
        amount: Math.round(amount * 100), // Paystack uses kobo
        currency: "NGN",
        reference,
        split_code: process.env.PAYSTACK_SPLIT_CODE, // 60/40 split
        callback_url: process.env.PAYSTACK_CALLBACK_URL,
      }),
    });
    const data = await r.json();
    if (!data.status) return res.status(400).json(data);

    res.json({
      authorization_url: data.data.authorization_url, // send the user here to pay
      reference: data.data.reference,
    });
  } catch (err) {
    console.error("Paystack initialize error:", err.message);
    res.status(500).json({ message: "Could not start payment. Please try again." });
  }
});

// GET /api/paystack/verify/:reference
// Confirms a payment server-side. Never trust the browser alone.
router.get("/paystack/verify/:reference", async (req, res) => {
  try {
    const r = await fetch(
      `${PAYSTACK_URL}/transaction/verify/${encodeURIComponent(req.params.reference)}`,
      { headers: paystackHeaders() }
    );
    const data = await r.json();

    if (!data.status || data.data?.status !== "success") {
      return res.status(400).json({ paid: false, status: data.data?.status });
    }

    // TODO: check data.data.amount matches the expected price, and that this
    // reference has not already been recorded in your database.

    res.json({
      paid: true,
      amountNaira: data.data.amount / 100,
      split: data.data.split,
    });
  } catch (err) {
    console.error("Paystack verify error:", err.message);
    res.status(500).json({ message: "Could not verify payment. Please try again." });
  }
});

module.exports = router;
