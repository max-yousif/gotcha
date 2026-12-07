// Gemaakt met npm run build:worker uit api/worker.ts. Niet met de hand aanpassen.

// api/emailTemplate.ts
var THEMES = {
  gotcha: { emoji: "\u{1F52A}", label: "Gotcha", intro: "Jouw doelwit is", color: "#b91c1c" },
  santa: { emoji: "\u{1F385}", label: "Secret Santa", intro: "Jij koopt een cadeau voor", color: "#15803d" },
  valentine: { emoji: "\u{1F498}", label: "Secret Valentine", intro: "Jouw geheime valentijn is", color: "#be185d" }
};
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function buildMail(c) {
  const t = THEMES[c.theme] ?? THEMES.gotcha;
  const event = c.eventName.trim() || t.label;
  const what = c.theme === "gotcha" ? "doelwit" : "geheime persoon";
  const target = c.targetKlas ? `${c.target} (${c.targetKlas})` : c.target;
  const subject = `${t.emoji} Jouw ${what} voor ${event}`;
  const text = [
    `Hallo ${c.name},`,
    "",
    `${t.intro}: ${target}`,
    ...c.targetWish ? [`Verlanglijstje: ${c.targetWish}`] : [],
    "",
    "Vertel het aan niemand!",
    ...c.rules.trim() ? ["", `Spelregels: ${c.rules.trim()}`] : [],
    "",
    `Veel plezier met ${event}!`
  ].join("\n");
  const e = escapeHtml;
  const html = `<!doctype html>
<html lang="nl"><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0" cellpadding="0" cellspacing="0">
<tr><td style="padding:32px;text-align:center">
<div style="font-size:40px">${t.emoji}</div>
<div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#64748b;font-weight:bold">${e(event)}</div>
<p style="font-size:18px;margin:24px 0 8px">Hallo ${e(c.name)},</p>
<p style="margin:0;color:#475569">${e(t.intro)}</p>
<p style="font-size:28px;font-weight:bold;margin:8px 0 0;color:${t.color}">${e(c.target)}</p>
${c.targetKlas ? `<p style="font-size:16px;font-weight:bold;margin:4px 0 0;color:#334155">${e(c.targetKlas)}</p>` : ""}
${c.targetWish ? `<p style="font-size:14px;margin:16px 0 0;color:#334155">\u{1F381} Verlanglijstje: ${e(c.targetWish)}</p>` : ""}
<p style="margin:24px 0 0;font-weight:bold">Vertel het aan niemand!</p>
${c.rules.trim() ? `<p style="margin:16px 0 0;font-size:13px;color:#475569;text-align:left">${e(c.rules.trim())}</p>` : ""}
</td></tr></table>
<p style="font-size:11px;color:#94a3b8;margin-top:16px">Deze e-mail werd automatisch verstuurd. De organisator kent de inhoud niet.</p>
</td></tr></table>
</body></html>`;
  return { subject, html, text };
}

// api/worker.ts
var MAX_MESSAGES = 50;
var BREVO_URL = "https://api.brevo.com/v3/smtp/email";
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var THEMES2 = ["gotcha", "santa", "valentine"];
function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const allow = origin && allowed.includes(origin) ? origin : allowed[0] ?? "";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}
function json(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}
async function samePassword(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
var str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
function validate(body) {
  if (!body || typeof body !== "object") return "Ongeldige aanvraag.";
  const b = body;
  if (!Array.isArray(b.messages) || b.messages.length === 0) return "Geen ontvangers.";
  if (b.messages.length > MAX_MESSAGES) return `Maximaal ${MAX_MESSAGES} e-mails per keer.`;
  const messages = b.messages.map((m) => ({
    to: str(m?.to, 254),
    name: str(m?.name, 100),
    target: str(m?.target, 100),
    targetKlas: str(m?.targetKlas, 30),
    targetWish: str(m?.targetWish, 100)
  }));
  if (messages.some((m) => !EMAIL_RE.test(m.to) || !m.name || !m.target)) return "Ongeldig e-mailadres of lege naam.";
  return {
    password: typeof b.password === "string" ? b.password : "",
    eventName: str(b.eventName, 80),
    theme: THEMES2.includes(b.theme) ? b.theme : "gotcha",
    rules: str(b.rules, 400),
    messages
  };
}
var worker_default = {
  async fetch(request, env) {
    const cors = corsHeaders(request.headers.get("Origin"), env);
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method === "GET" && url.pathname === "/") {
      const missing = ["BREVO_API_KEY", "SENDER_EMAIL", "ORGANIZER_PASSWORD", "ALLOWED_ORIGIN"].filter((k) => !env[k]);
      return json(
        missing.length === 0 ? { ok: true, bericht: "De Gotcha-e-mailserver werkt en is volledig ingesteld." } : { ok: false, bericht: `De server draait, maar deze instellingen ontbreken nog: ${missing.join(", ")}` },
        200,
        // Bevat geen geheimen, dus elke website mag dit lezen (ook als ALLOWED_ORIGIN nog ontbreekt).
        { ...cors, "Access-Control-Allow-Origin": "*" }
      );
    }
    if (request.method !== "POST" || url.pathname !== "/send") return json({ error: "Niet gevonden." }, 404, cors);
    const origin = request.headers.get("Origin");
    const allowed = (env.ALLOWED_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (allowed.length > 0 && (!origin || !allowed.includes(origin))) {
      return json({ error: "Deze website mag geen e-mails versturen via deze server." }, 403, cors);
    }
    if (!env.BREVO_API_KEY || !env.SENDER_EMAIL || !env.ORGANIZER_PASSWORD) {
      return json({ error: "De server is nog niet volledig ingesteld (geheimen ontbreken)." }, 500, cors);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Ongeldige aanvraag." }, 400, cors);
    }
    const req = validate(body);
    if (typeof req === "string") return json({ error: req }, 400, cors);
    if (!await samePassword(req.password, env.ORGANIZER_PASSWORD)) {
      return json({ error: "Het organisatorwachtwoord klopt niet." }, 401, cors);
    }
    const result = { sent: [], failed: [] };
    for (const m of req.messages) {
      const mail = buildMail({ ...m, eventName: req.eventName, theme: req.theme, rules: req.rules });
      try {
        const res = await fetch(BREVO_URL, {
          method: "POST",
          headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            sender: { email: env.SENDER_EMAIL, name: env.SENDER_NAME || req.eventName || "Gotcha" },
            to: [{ email: m.to, name: m.name }],
            subject: mail.subject,
            htmlContent: mail.html,
            textContent: mail.text
          })
        });
        if (res.ok) {
          result.sent.push(m.to);
        } else {
          const detail = await res.json().catch(() => ({}));
          result.failed.push({ to: m.to, error: String(detail.message ?? `Fout ${res.status}`) });
        }
      } catch {
        result.failed.push({ to: m.to, error: "Brevo was niet bereikbaar." });
      }
    }
    return json(result, 200, cors);
  }
};
export {
  MAX_MESSAGES,
  worker_default as default,
  validate
};
