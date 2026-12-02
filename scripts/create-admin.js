// Creates or updates an admin account. Run once: node scripts/create-admin.js
// Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first, then delete the password from .env afterwards.
require("dotenv").config();

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Admin = require("../models/admin");

(async () => {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env first.");
    process.exit(1);
  }
  if (password.length < 10) {
    console.error("Use a password of at least 10 characters.");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const passwordHash = await bcrypt.hash(password, 12);
  await Admin.updateOne(
    { email: email.toLowerCase().trim() },
    { $set: { passwordHash } },
    { upsert: true }
  );

  console.log(`Admin account ready for ${email}`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error("Failed:", err.message);
  process.exit(1);
});
