import { describe, expect, it } from "bun:test";
import { buildIcsCalendar, escapeIcsText, nextDayIcsDate } from "./ics.ts";

describe("oryven-plugin-ics-calendar", () => {
  it("escapes RFC 5545 special characters", () => {
    expect(escapeIcsText("Dune: Part Two, S1; Ep\\1\nNote")).toBe(
      "Dune: Part Two\\, S1\\; Ep\\\\1\\nNote",
    );
  });

  it("computes exclusive DTEND date for all-day events", () => {
    expect(nextDayIcsDate("2026-12-31")).toBe("20270101");
  });

  it("generates a valid CRLF-delimited VCALENDAR document", () => {
    const ics = buildIcsCalendar(
      [
        {
          id: "sev-s2e1",
          title: "Severance",
          subtitle: "S02E01 · Hello, Ms. Cobel",
          date: "2026-12-20",
          mediaType: "tv_show",
        },
      ],
      { calendarName: "My Oryven", includeAlarm: true },
    );
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("X-WR-CALNAME:My Oryven\r\n");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261220\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20261221\r\n");
    expect(ics).toContain("BEGIN:VALARM\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");
  });
});
