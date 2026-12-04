// Sends a booking request from the site form to the clinic's mailbox through
// Resend. Nothing is stored: the request only travels as an email.
// Environment: RESEND_API_KEY (required), BOOKING_TO, BOOKING_FROM.

const TO = process.env.BOOKING_TO || "info@stkodu.ee";
const FROM = process.env.BOOKING_FROM || "Sotsiaal Kodu <booking@stkodu.ee>";
const LANGUAGES = { et: "eesti", ru: "русский", en: "English" };

const clean = (value, max) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";

const escapeHtml = (value) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

function validate(body) {
  const request = {
    service: clean(body.service, 120),
    date: clean(body.date, 10),
    time: clean(body.time, 5),
    name: clean(body.name, 80),
    method: body.contactMethod === "email" ? "email" : "phone",
    contact: clean(body.contact, 254),
    language: LANGUAGES[body.language] ? body.language : "et",
  };
  const digits = request.contact.replace(/\D/g, "");
  const contactOk =
    request.method === "email"
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.contact)
      : /^\+?[\d\s().-]+$/.test(request.contact) &&
        digits.length >= 7 &&
        digits.length <= 15;
  const ok =
    request.service.length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(request.date) &&
    /^\d{2}:\d{2}$/.test(request.time) &&
    request.name.length >= 2 &&
    contactOk;
  return ok ? request : null;
}

function formatDate(date) {
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false });
  }
  const body =
    typeof req.body === "string" ? safeParse(req.body) : req.body || {};
  // Bots fill the hidden field; pretend success and send nothing.
  if (clean(body.website, 200)) return res.status(200).json({ ok: true });

  const request = validate(body);
  if (!request) return res.status(400).json({ ok: false, error: "invalid" });
  if (!process.env.RESEND_API_KEY) {
    console.error("[booking] RESEND_API_KEY is not set");
    return res.status(500).json({ ok: false, error: "config" });
  }

  const contactLabel = request.method === "email" ? "Email" : "Телефон";
  const rows = [
    ["Услуга", request.service],
    ["Желаемая дата", formatDate(request.date)],
    ["Желаемое время", `${request.time} (Таллин)`],
    ["Имя", request.name],
    [contactLabel, request.contact],
    ["Язык сайта", LANGUAGES[request.language]],
  ];
  const text = [
    "Новая заявка с сайта stkodu.ee",
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "Время ещё не забронировано: свяжитесь с человеком и подтвердите запись.",
  ].join("\n");
  const html = `<p>Новая заявка с сайта stkodu.ee</p><table cellpadding="4">${rows
    .map(
      ([label, value]) =>
        `<tr><td><b>${escapeHtml(label)}</b></td><td>${escapeHtml(value)}</td></tr>`,
    )
    .join(
      "",
    )}</table><p>Время ещё не забронировано: свяжитесь с человеком и подтвердите запись.</p>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM,
      to: [TO],
      subject: `Заявка с сайта: ${request.service}, ${formatDate(request.date)} ${request.time}`,
      text,
      html,
      ...(request.method === "email" ? { reply_to: request.contact } : {}),
    }),
  });
  if (!response.ok) {
    console.error(
      "[booking] Resend error",
      response.status,
      await response.text(),
    );
    return res.status(502).json({ ok: false, error: "send" });
  }
  return res.status(200).json({ ok: true });
}

function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}
