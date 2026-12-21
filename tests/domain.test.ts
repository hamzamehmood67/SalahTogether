import { describe, it, expect, vi } from "vitest";
import {
  PRAYERS,
  DEFAULT_SETTINGS,
  dateKey,
  shiftDate,
  weekStart,
  countDay,
  streak,
  bestStreak,
  badges,
  prayerTimes,
  missedWindow,
  RecordItem,
  Settings,
  METHODS,
  CITIES,
  recommendedMethod,
  placeForTimezone,
  placeSettings,
  gpsPlace,
  searchCities,
  nearestCities,
  clockDiffers,
  methodLabel,
  timeLabel,
  hijriDate,
  qiblaBearing,
  compassPoint,
} from "../src/lib/domain";
const full = (day: string): RecordItem[] =>
  PRAYERS.map((prayer) => ({ date: day, prayer }));
describe("prayer history", () => {
  it("counts each prayer once, even after a retried submission", () =>
    expect(
      countDay(
        [...full("2026-09-29"), { date: "2026-09-29", prayer: "fajr" }],
        "2026-09-29",
      ),
    ).toBe(5));
  it("keeps yesterday’s streak while today is incomplete", () =>
    expect(
      streak(
        [
          ...full("2026-09-27"),
          ...full("2026-09-28"),
          { date: "2026-09-29", prayer: "fajr" },
        ],
        "2026-09-29",
      ),
    ).toBe(2));
  it("breaks a streak at a missing day", () =>
    expect(
      streak([...full("2026-09-26"), ...full("2026-09-28")], "2026-09-29"),
    ).toBe(1));
  it("finds the best streak independently of current progress", () =>
    expect(
      bestStreak([
        ...full("2026-09-26"),
        ...full("2026-09-27"),
        ...full("2026-09-29"),
      ]),
    ).toBe(2));
  it("undo changes derived milestone progress without erasing lifetime history", () => {
    const r = full("2026-09-29");
    expect(badges(r, "2026-09-29").find((b) => b.id === "full")?.have).toBe(1);
    expect(
      badges(r.slice(1), "2026-09-29").find((b) => b.id === "full")?.have,
    ).toBe(0);
    expect(
      badges(r.slice(1), "2026-09-29").find((b) => b.id === "first")?.have,
    ).toBe(4);
  });
  it("retains a previously earned streak badge after a later gap", () => {
    const r = Array.from({ length: 7 }, (_, i) =>
      full(shiftDate("2026-09-01", i)),
    ).flat();
    expect(badges(r, "2026-09-29").find((b) => b.id === "week")?.have).toBe(7);
  });
  it("requires all members for circle unity", () => {
    const circle = {
      id: "c",
      name: "Circle",
      owner: "a",
      goal: 150,
      members: [
        { id: "a", name: "A", records: full("2026-09-29") },
        { id: "b", name: "B", records: full("2026-09-29").slice(1) },
      ],
    };
    expect(
      badges([], "2026-09-29", [circle]).find((b) => b.id === "unity")?.have,
    ).toBe(0);
  });
});
describe("dates and prayer calculations", () => {
  it("uses the member’s local day across midnight", () =>
    expect(dateKey(new Date("2026-09-28T20:00:00Z"), "Asia/Karachi")).toBe(
      "2026-09-29",
    ));
  it("handles leap years and month boundaries", () => {
    expect(shiftDate("2028-03-01", -1)).toBe("2028-02-29");
    expect(shiftDate("2026-01-01", -1)).toBe("2025-12-31");
  });
  it("starts each week on Monday, across month and year boundaries", () => {
    expect(weekStart("2026-09-28")).toBe("2026-09-28");
    expect(weekStart("2026-09-29")).toBe("2026-09-28");
    expect(weekStart("2026-10-04")).toBe("2026-09-28");
    expect(weekStart("2026-01-01")).toBe("2025-12-29");
  });
  it("returns ordered times and changes Asr for the selected preference", () => {
    const hanafi = prayerTimes(DEFAULT_SETTINGS, "2026-09-29");
    const standard = prayerTimes(
      { ...DEFAULT_SETTINGS, hanafi: false },
      "2026-09-29",
    );
    for (let i = 1; i < PRAYERS.length; i++)
      expect(hanafi[PRAYERS[i]].getTime()).toBeGreaterThan(
        hanafi[PRAYERS[i - 1]].getTime(),
      );
    expect(hanafi.asr.getTime()).toBeGreaterThan(standard.asr.getTime());
  });
});
describe("missed prayer windows", () => {
  const day = "2026-09-29",
    t = prayerTimes(DEFAULT_SETTINGS, day),
    at = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60000);
  it("is open from a prayer's start until the next one begins", () => {
    expect(missedWindow(DEFAULT_SETTINGS, "dhuhr", day, at(t.dhuhr, 1))).toBe(
      false,
    );
    expect(missedWindow(DEFAULT_SETTINGS, "dhuhr", day, at(t.asr, -1))).toBe(
      false,
    );
    expect(missedWindow(DEFAULT_SETTINGS, "dhuhr", day, at(t.asr, 1))).toBe(
      true,
    );
  });
  it("closes Fajr at sunrise and Maghrib at Isha", () => {
    expect(missedWindow(DEFAULT_SETTINGS, "fajr", day, at(t.sunrise, -1))).toBe(
      false,
    );
    expect(missedWindow(DEFAULT_SETTINGS, "fajr", day, at(t.sunrise, 1))).toBe(
      true,
    );
    expect(missedWindow(DEFAULT_SETTINGS, "maghrib", day, at(t.isha, 1))).toBe(
      true,
    );
  });
  it("keeps Isha open past midnight until the next Fajr", () => {
    const next = prayerTimes(DEFAULT_SETTINGS, shiftDate(day, 1));
    expect(missedWindow(DEFAULT_SETTINGS, "isha", day, at(next.fajr, -1))).toBe(
      false,
    );
    expect(missedWindow(DEFAULT_SETTINGS, "isha", day, at(next.fajr, 1))).toBe(
      true,
    );
  });
  it("treats every prayer on an earlier day as missed", () => {
    const later = at(t.dhuhr, 24 * 60);
    for (const prayer of ["fajr", "dhuhr", "asr", "maghrib"] as const)
      expect(missedWindow(DEFAULT_SETTINGS, prayer, day, later)).toBe(true);
  });
});
describe("prayer methods by region", () => {
  it.each([
    ["Asia/Karachi", "Karachi", true],
    ["Asia/Kolkata", "Karachi", true],
    ["Asia/Calcutta", "Karachi", true],
    ["Asia/Dhaka", "Karachi", true],
    ["Asia/Kabul", "Karachi", true],
    ["America/New_York", "NorthAmerica", false],
    ["America/Los_Angeles", "NorthAmerica", false],
    ["America/Toronto", "NorthAmerica", false],
    ["America/Indiana/Indianapolis", "NorthAmerica", false],
    ["Europe/London", "MoonsightingCommittee", false],
    ["Europe/Dublin", "MoonsightingCommittee", false],
    ["Europe/Paris", "MuslimWorldLeague", false],
    ["Europe/Berlin", "MuslimWorldLeague", false],
    ["Australia/Sydney", "MuslimWorldLeague", false],
    ["Asia/Riyadh", "UmmAlQura", false],
    ["Asia/Aden", "UmmAlQura", false],
    ["Asia/Qatar", "UmmAlQura", false],
    ["Asia/Kuwait", "MuslimWorldLeague", false],
    ["Asia/Dubai", "Dubai", false],
    ["Asia/Muscat", "Dubai", false],
    ["Africa/Cairo", "Egyptian", false],
    ["Africa/Lagos", "Egyptian", false],
    ["Europe/Istanbul", "Turkey", true],
    ["Asia/Tashkent", "MuslimWorldLeague", true],
    ["Asia/Tehran", "Tehran", false],
    ["Asia/Kuala_Lumpur", "Singapore", false],
    ["Asia/Singapore", "Singapore", false],
    ["Asia/Jakarta", "Singapore", false],
    ["Asia/Brunei", "Singapore", false],
    ["America/Sao_Paulo", "MuslimWorldLeague", false],
    ["UTC", "MuslimWorldLeague", false],
  ])("%s uses %s (Hanafi Asr: %s)", (zone, method, hanafi) =>
    expect(recommendedMethod(zone)).toEqual({ method, hanafi }),
  );
  it("only recommends methods the server accepts, each with a label", () => {
    const allowed = METHODS.map((m) => m.id) as string[];
    expect(allowed.sort()).toEqual(
      [
        "Karachi",
        "MuslimWorldLeague",
        "Egyptian",
        "UmmAlQura",
        "Dubai",
        "MoonsightingCommittee",
        "NorthAmerica",
        "Singapore",
        "Tehran",
        "Turkey",
      ].sort(),
    );
    for (const c of CITIES) expect(allowed).toContain(c.method);
    expect(methodLabel("NorthAmerica")).toBe("ISNA");
    expect(methodLabel("NorthAmerica", true)).toBe("ISNA (North America)");
    expect(methodLabel("Unknown")).toBe("Unknown");
  });
});
describe("cities", () => {
  it("keeps the prototype cities so saved settings still match", () => {
    expect(CITIES.slice(0, 5).map((c) => c.city)).toEqual([
      "Lahore, PK",
      "Karachi, PK",
      "Dubai, AE",
      "London, UK",
      "Toronto, CA",
    ]);
    expect(CITIES[0]).toMatchObject({
      latitude: DEFAULT_SETTINGS.latitude,
      longitude: DEFAULT_SETTINGS.longitude,
      timezone: DEFAULT_SETTINGS.timezone,
      method: "Karachi",
      hanafi: true,
    });
    expect(CITIES[3]).toMatchObject({ method: "MoonsightingCommittee" });
  });
  it("lists each city once, with a valid timezone and a short name", () => {
    expect(new Set(CITIES.map((c) => c.city)).size).toBe(CITIES.length);
    expect(CITIES.length).toBeGreaterThanOrEqual(30);
    for (const c of CITIES) {
      expect(() => dateKey(new Date(), c.timezone)).not.toThrow();
      expect(c.city.length).toBeLessThanOrEqual(80);
      expect(Math.abs(c.latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(c.longitude)).toBeLessThanOrEqual(180);
    }
  });
  it("stores only settings fields when a city is picked", () =>
    expect(Object.keys(placeSettings(searchCities("mecca")[0])).sort()).toEqual(
      ["city", "hanafi", "latitude", "longitude", "method", "timezone"],
    ));
  it("finds cities by name, accents and other spellings", () => {
    expect(searchCities("mecca")[0].city).toBe("Makkah, SA");
    expect(searchCities("medina")[0].city).toBe("Madinah, SA");
    expect(searchCities("sao paulo")[0].city).toBe("São Paulo, BR");
    expect(searchCities("lon")[0].city).toBe("London, UK");
    expect(searchCities("  ")).toEqual([]);
    expect(searchCities("zzzz")).toEqual([]);
  });
  it("orders cities by distance", () =>
    expect(
      nearestCities({ latitude: 51.4, longitude: -0.3 }, 3).map((c) => c.city),
    ).toEqual(["London, UK", "Birmingham, UK", "Manchester, UK"]));
});
describe("starting location from the device", () => {
  const winter = new Date("2026-01-15T12:00:00Z");
  it("starts at the main city in the device's timezone", () => {
    expect(placeForTimezone("America/New_York", winter).city).toBe(
      "New York, US",
    );
    expect(placeForTimezone("America/Chicago", winter).city).toBe(
      "Chicago, US",
    );
    expect(placeForTimezone("Europe/London", winter).city).toBe("London, UK");
    expect(placeForTimezone("Asia/Karachi", winter).city).toBe("Lahore, PK");
    expect(placeForTimezone("Asia/Calcutta", winter).city).toBe("Delhi, IN");
    expect(placeForTimezone("Asia/Riyadh", winter)).toMatchObject({
      city: "Riyadh, SA",
      method: "UmmAlQura",
    });
  });
  it("falls back to a city on the same clock for other timezones", () => {
    // Bogotá is UTC−5 like New York in January.
    expect(utcOffsetOf(placeForTimezone("America/Bogota", winter))).toBe(-300);
    expect(placeForTimezone("Not/AZone", winter).city).toBe("Lahore, PK");
  });
  it("names a GPS position after a nearby city and applies the region's method", () => {
    expect(gpsPlace(40.73, -73.99, "America/New_York")).toEqual({
      city: "Near New York, US",
      latitude: 40.73,
      longitude: -73.99,
      timezone: "America/New_York",
      method: "NorthAmerica",
      hanafi: false,
    });
    expect(gpsPlace(44.98, -93.27, "America/Chicago")).toMatchObject({
      city: "Current location",
      method: "NorthAmerica",
    });
  });
  it("notices a device clock in another UTC offset, not just another name", () => {
    expect(clockDiffers("Asia/Kolkata", "Asia/Calcutta", winter)).toBe(false);
    expect(clockDiffers("America/Toronto", "America/New_York", winter)).toBe(
      false,
    );
    expect(clockDiffers("Asia/Karachi", "America/New_York", winter)).toBe(true);
    expect(clockDiffers("Asia/Karachi", "Not/AZone", winter)).toBe(false);
  });
  function utcOffsetOf(c: { timezone: string }) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: c.timezone,
      timeZoneName: "longOffset",
    })
      .formatToParts(winter)
      .find((p) => p.type === "timeZoneName")!.value;
    const [, sign, h, m] = parts.match(/GMT([+-])(\d\d):(\d\d)/)!;
    return (sign === "-" ? -1 : 1) * (Number(h) * 60 + Number(m));
  }
});
describe("prayer times across DST and high latitudes", () => {
  const at = (d: Date, minutes: number) =>
    new Date(d.getTime() + minutes * 60000);
  const city = (name: string): Settings => ({
    ...DEFAULT_SETTINGS,
    ...placeSettings(CITIES.find((c) => c.city === name)!),
  });
  const checkDay = (s: Settings, day: string) => {
    const t = prayerTimes(s, day);
    const order = [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha];
    for (const time of order) {
      expect(Number.isNaN(time.getTime())).toBe(false);
      // Every prayer falls on the day it belongs to, in the city's own time.
      expect(dateKey(time, s.timezone)).toBe(day);
    }
    for (let i = 1; i < order.length; i++)
      expect(order[i].getTime()).toBeGreaterThan(order[i - 1].getTime());
    return t;
  };
  it.each([
    ["New York, US", "2026-11-01"],
    ["New York, US", "2026-03-08"],
    ["London, UK", "2026-03-29"],
    ["London, UK", "2026-10-25"],
  ])("keeps %s's times in order on the DST change of %s", (name, day) => {
    const s = city(name);
    const t = checkDay(s, day);
    // Isha of the night before stays open until this morning's Fajr.
    expect(missedWindow(s, "isha", shiftDate(day, -1), at(t.fajr, -1))).toBe(
      false,
    );
    expect(missedWindow(s, "isha", shiftDate(day, -1), at(t.fajr, 1))).toBe(
      true,
    );
    expect(missedWindow(s, "fajr", day, at(t.sunrise, -1))).toBe(false);
    expect(missedWindow(s, "fajr", day, at(t.sunrise, 1))).toBe(true);
  });
  it("shows clock times after the change in the local offset", () => {
    const s = city("New York, US");
    // 1 November 2026: clocks went back at 2 AM, so Maghrib is around 4:50 PM EST.
    expect(timeLabel(prayerTimes(s, "2026-11-01").maghrib, s.timezone)).toMatch(
      /^4:\d\d PM$/,
    );
  });
  it.each([
    ["London, UK", "MoonsightingCommittee"],
    ["London, UK", "MuslimWorldLeague"],
    ["London, UK", "NorthAmerica"],
    ["Manchester, UK", "MuslimWorldLeague"],
    ["Oslo, NO", "MuslimWorldLeague"],
  ])(
    "keeps Fajr and Isha on their own day in %s in June (%s)",
    (name, method) => {
      const s = { ...city(name), method };
      const t = checkDay(s, "2026-06-21");
      // Isha ends at the next Fajr, which comes after Isha starts.
      const next = prayerTimes(s, "2026-06-22");
      expect(next.fajr.getTime()).toBeGreaterThan(t.isha.getTime());
      expect(missedWindow(s, "maghrib", "2026-06-21", at(t.isha, 1))).toBe(
        true,
      );
      expect(missedWindow(s, "isha", "2026-06-21", at(next.fajr, -1))).toBe(
        false,
      );
    },
  );
});
describe("Hijri date", () => {
  it("follows the Umm al-Qura calendar for known days", () => {
    expect(hijriDate("2026-02-18")).toBe("1 Ramadan 1447");
    expect(hijriDate("2026-03-20")).toBe("1 Shawwal 1447");
    expect(hijriDate("2026-05-27")).toBe("10 Dhu al-Hijjah 1447");
    expect(hijriDate("2026-06-16")).toBe("1 Muharram 1448");
    expect(hijriDate("2026-09-29")).toBe("18 Rabiʿ al-Thani 1448");
  });
  it("depends only on the civil day, whatever the machine's timezone", () => {
    expect(
      hijriDate(dateKey(new Date("2026-09-29T20:30:00Z"), "Asia/Karachi")),
    ).toBe("19 Rabiʿ al-Thani 1448");
    expect(
      hijriDate(dateKey(new Date("2026-09-29T20:30:00Z"), "America/New_York")),
    ).toBe("18 Rabiʿ al-Thani 1448");
  });
  it("is empty where Intl has no Islamic calendar", async () => {
    const Real = Intl.DateTimeFormat;
    vi.resetModules();
    const spy = vi
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(
        ((locale: string, options: object) =>
          new Real(
            String(locale).replace(/-u-ca-[a-z-]+$/, ""),
            options,
          )) as never,
      );
    try {
      const fresh = await import("../src/lib/domain");
      expect(fresh.hijriDate("2026-09-29")).toBe("");
    } finally {
      spy.mockRestore();
      vi.resetModules();
    }
  });
});
describe("Qibla", () => {
  // Published great-circle bearings to the Kaaba, degrees from true north.
  it.each([
    ["Lahore", 31.5204, 74.3587, 260.4],
    ["London", 51.5074, -0.1278, 119.0],
    ["New York", 40.7128, -74.006, 58.5],
    ["Jakarta", -6.2088, 106.8456, 295.1],
  ])("points the right way from %s", (_, latitude, longitude, expected) => {
    expect(
      Math.abs(qiblaBearing({ latitude, longitude }) - expected),
    ).toBeLessThan(1);
  });
  it("names the nearest compass point", () => {
    expect(compassPoint(260.4)).toBe("west");
    expect(compassPoint(119)).toBe("southeast");
    expect(compassPoint(58.5)).toBe("northeast");
    expect(compassPoint(359)).toBe("north");
    expect(compassPoint(-10)).toBe("north");
  });
});
