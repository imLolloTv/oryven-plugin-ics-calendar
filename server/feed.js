const PLACEHOLDER_EPISODE_RE =
  /^(?:episode|episodio|épisode|episódio|folge|cap[ií]tulo|ep\.?)\s*#?\d+$|^(?:tba|tbd)$/i;

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function nextDayIcsDate(dateStr) {
  const dt = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10).replace(/-/g, "");
}

function escapeIcsText(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * RFC 5545 §3.1: fold lines longer than 75 UTF-8 octets using CRLF + single space,
 * never splitting multibyte UTF-8 sequences.
 */
export function foldIcsLine(line, maxOctets = 75) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= maxOctets) {
    return line;
  }
  const chunks = [];
  let current = "";
  let currentBytes = 0;
  let limit = maxOctets;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      limit = maxOctets;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join("\r\n");
}

function formatSummary(ev) {
  const baseTitle = String(ev.title || "").trim();
  if (ev.episodeLabel) {
    const label = String(ev.episodeLabel).trim();
    const epTitle = ev.episodeTitle ? String(ev.episodeTitle).trim() : "";
    if (epTitle && !PLACEHOLDER_EPISODE_RE.test(epTitle)) {
      return `${baseTitle} ${label} – ${epTitle}`;
    }
    return `${baseTitle} ${label}`;
  }
  return baseTitle;
}

/**
 * Oryven Plugin API custom route handler: GET /api/v1/p/oryven-plugin-ics-calendar/feed.ics
 * Uses ctx.data.getCalendarItems() (requires calendar.read or library.read permission).
 */
export async function handler(req, ctx) {
  const now = new Date();
  const configuredHorizon = Number(ctx.config?.horizonDays);
  const queryHorizon = Number(req.query?.horizonDays);
  const horizonDays = Number.isFinite(queryHorizon) && queryHorizon > 0
    ? Math.min(365, Math.max(7, Math.trunc(queryHorizon)))
    : Number.isFinite(configuredHorizon) && configuredHorizon > 0
      ? Math.min(365, Math.max(7, Math.trunc(configuredHorizon)))
      : 90;

  const from = isoDate(new Date(now.getTime() - 14 * 86_400_000));
  const to = isoDate(new Date(now.getTime() + horizonDays * 86_400_000));
  const items = await ctx.data.getCalendarItems(from, to);

  const calName =
    (req.query?.calName && String(req.query.calName).trim()) ||
    (typeof ctx.config?.calendarName === "string" && ctx.config.calendarName.trim()) ||
    "Oryven Releases";
  const includeAlarm = req.query?.alarm !== "0";
  const dtStamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Oryven//ICS Calendar Plugin//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ];

  for (const ev of items) {
    const start = String(ev.date).replace(/-/g, "").slice(0, 8);
    const end = nextDayIcsDate(String(ev.date));
    const summary = formatSummary(ev);
    const category = ev.mediaType === "movie" ? "Movie" : "TV Episode";
    lines.push(
      "BEGIN:VEVENT",
      `UID:oryven-${String(ev.id).replace(/[^A-Za-z0-9_-]/g, "")}@oryven.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `CATEGORIES:${category}`,
      `DESCRIPTION:${escapeIcsText(`Tracked in Oryven (${category})`)}`,
    );
    if (includeAlarm) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "TRIGGER:-PT0M",
        `DESCRIPTION:${escapeIcsText(summary)}`,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR", "");

  return {
    status: 200,
    contentType: "text/calendar; charset=utf-8",
    headers: {
      "Content-Disposition": 'inline; filename="oryven-releases.ics"',
      "Cache-Control": "private, max-age=900",
    },
    body: lines.map((line) => (line ? foldIcsLine(line) : line)).join("\r\n"),
  };
}

export default handler;
