import express from "express";
import Lead from "../models/Lead.js";
import OutreachLog from "../models/OutreachLog.js";
import { protect, salesOnly } from "../middleware/auth.js";
import { sendMail, mailerConfigured } from "../lib/mailer.js";

const router = express.Router();
router.use(protect, salesOnly);

// Keep daily volume low to protect sender reputation (free-tier friendly).
const DAILY_CAP = Number(process.env.OUTREACH_DAILY_CAP || 25);

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
async function sentToday() {
  return OutreachLog.countDocuments({ status: "sent", createdAt: { $gte: startOfToday() } });
}

// GET /api/prospecting/status - what's configured + today's usage
router.get("/status", async (req, res) => {
  res.json({
    finderConfigured: !!process.env.HUNTER_API_KEY,
    senderConfigured: mailerConfigured(),
    dailyCap: DAILY_CAP,
    sentToday: await sentToday(),
  });
});

// GET /api/prospecting/find?domain=example.com - find emails via Hunter.io
router.get("/find", async (req, res) => {
  const domain = String(req.query.domain || "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!domain) return res.status(400).json({ message: "Enter a company domain, e.g. stripe.com" });
  if (!process.env.HUNTER_API_KEY)
    return res.status(400).json({ message: "Email finder not configured — add HUNTER_API_KEY in settings." });

  try {
    const url = `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(domain)}&limit=25&api_key=${process.env.HUNTER_API_KEY}`;
    const r = await fetch(url);
    const data = await r.json();
    if (!r.ok) {
      const msg = data?.errors?.[0]?.details || "Hunter lookup failed";
      return res.status(r.status === 429 ? 429 : 400).json({ message: msg });
    }
    const org = data?.data?.organization || domain;
    const emails = (data?.data?.emails || []).map((e) => ({
      email: e.value,
      name: [e.first_name, e.last_name].filter(Boolean).join(" "),
      position: e.position || "",
      confidence: e.confidence,
      company: org,
    }));
    res.json({ domain, organization: org, emails });
  } catch (err) {
    res.status(502).json({ message: "Could not reach Hunter.io. Try again." });
  }
});

// POST /api/prospecting/save - save selected found emails as leads (dedupe by email)
router.post("/save", async (req, res) => {
  const items = Array.isArray(req.body.leads) ? req.body.leads : [];
  if (!items.length) return res.status(400).json({ message: "No leads to save" });

  const saved = [];
  for (const it of items) {
    if (!it.email) continue;
    const email = String(it.email).toLowerCase().trim();
    let lead = await Lead.findOne({ email });
    if (!lead) {
      lead = new Lead({
        name: it.name || email.split("@")[0],
        email,
        company: it.company || "",
        projectType: it.position || "",
        source: "Prospecting",
        createdBy: req.user._id,
      });
      lead.computeScore();
      await lead.save();
    }
    saved.push(lead);
  }
  res.json({ saved: saved.length });
});

// POST /api/prospecting/send - personalize + send to recipients, enforce daily cap
//   body: { subject, body, recipients: [{ email, name, company, leadId }] }
router.post("/send", async (req, res) => {
  const { subject, body } = req.body;
  const recipients = Array.isArray(req.body.recipients) ? req.body.recipients : [];
  if (!subject || !body) return res.status(400).json({ message: "Subject and body are required" });
  if (!recipients.length) return res.status(400).json({ message: "No recipients selected" });
  if (!mailerConfigured())
    return res.status(400).json({ message: "Email sending not configured — add SMTP settings." });

  const already = await sentToday();
  const remaining = Math.max(0, DAILY_CAP - already);
  if (remaining <= 0)
    return res.status(429).json({ message: `Daily send limit reached (${DAILY_CAP}/day). Try again tomorrow.` });

  const toSend = recipients.slice(0, remaining);
  const results = [];

  for (const rcpt of toSend) {
    const email = String(rcpt.email || "").toLowerCase().trim();
    if (!email) { results.push({ email: rcpt.email, ok: false, error: "No email" }); continue; }

    const firstName = (rcpt.name || "").split(" ")[0] || "there";
    const fill = (s) => s
      .replaceAll("{{name}}", rcpt.name || "there")
      .replaceAll("{{firstName}}", firstName)
      .replaceAll("{{company}}", rcpt.company || "your company");

    const subj = fill(subject);
    const text = fill(body);
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;white-space:pre-wrap">${fill(body).replace(/</g, "&lt;")}</div>`;

    try {
      await sendMail({ to: email, subject: subj, text, html });
      await OutreachLog.create({ to: email, subject: subj, lead: rcpt.leadId || null, sentBy: req.user._id, status: "sent" });
      if (rcpt.leadId) {
        await Lead.updateOne(
          { _id: rcpt.leadId },
          { $set: { lastContactedAt: new Date(), status: "contacted" }, $inc: { outreachCount: 1 } }
        );
      }
      results.push({ email, ok: true });
    } catch (err) {
      await OutreachLog.create({ to: email, subject: subj, sentBy: req.user._id, status: "failed", error: String(err.message || err) });
      results.push({ email, ok: false, error: String(err.message || err) });
    }
  }

  const sent = results.filter((r) => r.ok).length;
  const skipped = recipients.length - toSend.length;
  res.json({
    sent,
    failed: results.length - sent,
    skipped,
    cappedAt: DAILY_CAP,
    sentToday: already + sent,
    results,
    note: skipped > 0 ? `${skipped} skipped — daily cap of ${DAILY_CAP} reached.` : undefined,
  });
});

export default router;
