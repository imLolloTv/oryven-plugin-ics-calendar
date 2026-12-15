export interface CalendarReleaseEvent {
  id: string;
  title: string;
  subtitle?: string | null;
  date: string; // YYYY-MM-DD
  mediaType: "movie" | "tv_show" | "anime";
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export function formatIcsAllDayDate(dateStr: string): string {
  return dateStr.replace(/-/g, "").slice(0, 8);
}

export function nextDayIcsDate(dateStr: string): string {
  const dt = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10).replace(/-/g, "");
}

export function buildIcsCalendar(
  events: CalendarReleaseEvent[],
  options?: { calendarName?: string; includeAlarm?: boolean; now?: Date },
): string {
  const calName = options?.calendarName?.trim() || "Oryven Releases";
  const dtStamp = (options?.now ?? new Date())
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Oryven//oryven-plugin-ics-calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ];

  for (const ev of events) {
    const start = formatIcsAllDayDate(ev.date);
    const end = nextDayIcsDate(ev.date);
    const summary = ev.subtitle ? `${ev.title} — ${ev.subtitle}` : ev.title;
    lines.push(
      "BEGIN:VEVENT",
      `UID:oryven-${ev.id.replace(/[^A-Za-z0-9_-]/g, "")}@oryven.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(`Tracked in Oryven (${ev.mediaType})`)}`,
    );
    if (options?.includeAlarm) {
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
  return lines.join("\r\n");
}
