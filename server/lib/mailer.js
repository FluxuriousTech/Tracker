import nodemailer from "nodemailer";

// SMTP config comes from environment variables so no secrets live in the code.
// Required: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
// Optional: SMTP_FROM (defaults to SMTP_USER), SMTP_SECURE ("true" for port 465)
let transporter = null;

export function mailerConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransport() {
  if (!mailerConfigured()) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === "true" || port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

export function fromAddress() {
  return process.env.SMTP_FROM || process.env.SMTP_USER || "";
}

export async function sendMail({ to, subject, text, html }) {
  const t = getTransport();
  if (!t) throw new Error("Email sending is not configured (missing SMTP_* env vars)");
  return t.sendMail({ from: fromAddress(), to, subject, text, html });
}
