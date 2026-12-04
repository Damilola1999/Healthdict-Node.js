// Resend uses HTTPS, so it works on Render's free tier (SMTP is often blocked).
const { Resend } = require("resend");

const resend = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;
const FROM = process.env.MAIL_FROM || "Nourish by Hannah <onboarding@resend.dev>";

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );

const prettyDate = (ymd) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

async function sendAppointmentEmails(a) {
  if (!resend) return console.warn("RESEND_API_KEY missing - skipping emails");

  const when = `${prettyDate(a.date)} at ${a.time}`;

  try {
    if (process.env.NOTIFY_EMAIL) {
      await resend.emails.send({
        from: FROM,
        to: process.env.NOTIFY_EMAIL,
        replyTo: a.email,
        subject: `New appointment request: ${a.name} — ${when}`,
        html: `
          <h2>New appointment request</h2>
          <p><b>Name:</b> ${esc(a.name)}</p>
          <p><b>Email:</b> ${esc(a.email)}</p>
          <p><b>Phone:</b> ${esc(a.phone)}</p>
          <p><b>Type:</b> ${esc(a.type)}</p>
          <p><b>When:</b> ${esc(when)}</p>
          <p><b>Notes:</b> ${esc(a.notes) || "—"}</p>`,
      });
    }

    if (process.env.SEND_CLIENT_CONFIRMATION === "true") {
      await resend.emails.send({
        from: FROM,
        to: a.email,
        subject: "We've received your appointment request",
        html: `
          <p>Hi ${esc(a.name)},</p>
          <p>Thank you for booking a <b>${esc(a.type)}</b> consultation with Nourish by Hannah.</p>
          <p>Requested slot: <b>${esc(when)}</b></p>
          <p>We'll confirm shortly by email or WhatsApp.</p>`,
      });
    }
  } catch (err) {
    // Never fail a booking because of an email problem
    console.error("Email error:", err.message);
  }
}

// Alerts the admin when someone uses the contact form
async function sendContactEmail(m) {
  if (!resend || !process.env.NOTIFY_EMAIL) return;

  try {
    await resend.emails.send({
      from: FROM,
      to: process.env.NOTIFY_EMAIL,
      replyTo: m.email,
      subject: `New contact message: ${m.subject || m.name}`,
      html: `
        <h2>New contact message</h2>
        <p><b>Name:</b> ${esc(m.name)}</p>
        <p><b>Email:</b> ${esc(m.email)}</p>
        <p><b>Phone:</b> ${esc(m.phone) || "—"}</p>
        <p><b>Subject:</b> ${esc(m.subject) || "—"}</p>
        <p>${esc(m.message).replace(/\n/g, "<br>")}</p>`,
    });
  } catch (err) {
    console.error("Contact email error:", err.message);
  }
}

module.exports = { sendAppointmentEmails, sendContactEmail };
