import { describe, expect, it } from "bun:test";
import { foldIcsLine, handler as feedHandler } from "../server/feed.js";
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

  it("folds ICS lines at 75 UTF-8 octets without splitting multibyte characters", () => {
    const longUtf8 =
      "SUMMARY:L'attacco dei giganti S04E28 – È arrivato il giorno dell'alba 🎬 日本語テスト";
    const folded = foldIcsLine(longUtf8);
    const encoder = new TextEncoder();
    for (const part of folded.split("\r\n")) {
      expect(encoder.encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, "")).toBe(longUtf8);
  });

  it("omits localized placeholder episode titles, emits stable UIDs, and respects horizonDays and alarm=0", async () => {
    let capturedFrom = "";
    let capturedTo = "";
    const res = await feedHandler(
      { query: { calName: "Custom Releases", horizonDays: "30", alarm: "0" } },
      {
        config: { calendarName: "Default", horizonDays: 90 },
        data: {
          getCalendarItems: async (from: string, to: string) => {
            capturedFrom = from;
            capturedTo = to;
            return [
              {
                id: "ep:101",
                date: "2026-12-22",
                mediaType: "tv_show",
                title: "Tulsa King",
                episodeLabel: "S04E10",
                episodeTitle: "Exit Interview",
              },
              {
                id: "ep:102",
                date: "2026-12-23",
                mediaType: "tv_show",
                title: "INVINCIBLE",
                episodeLabel: "S05E01",
                episodeTitle: "Episodio 1",
              },
              {
                id: "media:550:2026-12-25",
                date: "2026-12-25",
                mediaType: "movie",
                title: "Dune: Part Two",
              },
            ];
          },
        },
      },
    );

    expect(res.status).toBe(200);
    expect(res.contentType).toBe("text/calendar; charset=utf-8");
    expect(capturedFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(capturedTo).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.body).toContain("X-WR-CALNAME:Custom Releases\r\n");
    expect(res.body).toContain("UID:oryven-ep101@oryven.local\r\n");
    expect(res.body).toContain("SUMMARY:Tulsa King S04E10 – Exit Interview\r\n");
    expect(res.body).toContain("SUMMARY:INVINCIBLE S05E01\r\n");
    expect(res.body).not.toContain("Episodio 1");
    expect(res.body).toContain("SUMMARY:Dune: Part Two\r\n");
    expect(res.body).not.toContain("BEGIN:VALARM");
  });
});
